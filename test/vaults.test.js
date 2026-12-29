const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isVault,
  paint,
  takeCovered,
  vaultAreas,
  without,
} = require("../app/vaults");

const screen = { x: 0, y: 0, width: 1000, height: 1000 };
const box = (x, y, width, height) => ({ x, y, width, height });
const area = (list) => list.reduce((n, b) => n + b.width * b.height, 0);

test("password managers are known by their program, not by a title", () => {
  for (const name of [
    "1Password.exe",
    "Bitwarden.exe",
    "KeePassXC.exe",
    "KeePass.exe",
    "Proton Pass.exe",
    "Dashlane",
    "CredentialUIBroker.exe",
    "Passwords",
    "Keychain Access",
  ])
    assert.ok(isVault({ name }), name);
  assert.ok(
    isVault({ name: "Schlüsselbund", bundle: "com.apple.keychainaccess" }),
  );
  for (const name of [
    "chrome.exe",
    "Passwords and Accounts",
    "notepad.exe",
    "",
    "Dash.exe",
  ])
    assert.equal(isVault({ name }), false, name);
  assert.equal(isVault({}), false);
});

test("a covered part of a window isn't painted, and the rest always is", () => {
  const vault = { name: "Bitwarden.exe", frame: box(100, 100, 400, 400) };
  const over = (frame, solid = true) => ({ name: "chrome.exe", frame, solid });
  const full = vaultAreas([vault], screen);
  assert.deepEqual(full, [{ x: 0.1, y: 0.1, w: 0.4, h: 0.4 }]);
  assert.deepEqual(
    vaultAreas([over(box(0, 0, 1000, 1000)), vault], screen),
    [],
  );
  // Something see-through hides nothing, nor does a window behind it.
  assert.deepEqual(
    vaultAreas([over(box(0, 0, 1000, 1000), false), vault], screen),
    full,
  );
  assert.deepEqual(
    vaultAreas([vault, over(box(0, 0, 1000, 1000))], screen),
    full,
  );
  // On another screen it isn't in this picture.
  assert.deepEqual(
    vaultAreas([{ ...vault, frame: box(-900, 0, 500, 500) }], screen),
    [],
  );
});

test("cutting boxes never loses or adds a pixel", () => {
  let seed = 7;
  const next = (max) => (seed = (seed * 48271) % 2147483647) % max;
  for (let round = 0; round < 400; round++) {
    const any = () => box(next(20), next(20), 1 + next(12), 1 + next(12));
    const start = any();
    const covers = Array.from({ length: next(5) }, any);
    let parts = [start];
    for (const cover of covers) parts = parts.flatMap((p) => without(p, cover));
    const inside = (b, x, y) =>
      x >= b.x && y >= b.y && x < b.x + b.width && y < b.y + b.height;
    let left = 0;
    for (let x = 0; x < 40; x++)
      for (let y = 0; y < 40; y++) {
        const wanted =
          inside(start, x, y) && !covers.some((c) => inside(c, x, y));
        left += wanted;
        assert.equal(parts.filter((p) => inside(p, x, y)).length, +wanted);
      }
    assert.equal(area(parts), left);
  }
});

test("the paint covers the whole window, also in a cut-out, and stays inside", () => {
  const shot = (w, h) => Buffer.alloc(w * h * 4, 200);
  const black = (pixels, w, x, y) =>
    [...pixels.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)].join() ===
    "0,0,0,255";
  const areas = [{ x: 0.5, y: 0.5, w: 0.25, h: 0.25 }];
  const all = paint(shot(100, 100), 100, 100, areas);
  assert.ok(black(all, 100, 50, 50) && black(all, 100, 74, 74));
  assert.ok(!black(all, 100, 40, 60) && !black(all, 100, 80, 60));
  // The right half of the screen, twice as large.
  const part = paint(shot(100, 200), 100, 200, areas, {
    x: 500,
    y: 0,
    w: 500,
    h: 1000,
  });
  assert.ok(black(part, 100, 0, 100) && black(part, 100, 49, 149));
  assert.ok(!black(part, 100, 60, 120));
  // Windows reach over the edges.
  paint(shot(10, 10), 10, 10, [{ x: -5, y: -5, w: 50, h: 50 }]);
  paint(shot(10, 10), 10, 10, [{ x: 3, y: 3, w: 1, h: 1 }]);
});

function camera(list) {
  const seen = [];
  let at = 0;
  const areas = list.map((n) => (n ? [{ x: n / 10, y: 0, w: 0.1, h: 1 }] : []));
  const run = (kind, arg, take = async () => "picture") =>
    takeCovered(kind, arg, {
      find: () => areas[Math.min(at++, areas.length - 1)],
      take: async () => (seen.push("take"), take()),
      cover: (picture, found, region) => ({ picture, found, region }),
    });
  return { run, seen };
}
test("a window that opens while the picture is taken is still painted over", async () => {
  const calm = camera([0, 0]);
  assert.equal(await calm.run("frame"), "picture");
  const opened = camera([0, 3, 3]);
  const { found } = await opened.run("frame");
  assert.equal(opened.seen.length, 2);
  assert.equal(found.length, 1);
  // One that never rests is painted everywhere it was.
  const lively = camera([1, 2, 3, 4, 5]);
  assert.equal((await lively.run("frame")).found.length, 2);
  assert.equal(lively.seen.length, 3);
});
test("a close-up, a cut-out and a video are covered too", async () => {
  const region = { x: 0, y: 0, w: 500, h: 500 };
  const zoom = await camera([1, 1]).run("zoom", region, async () => ({
    frame: "whole",
    image: "part",
    region,
  }));
  assert.equal(zoom.frame.region, undefined);
  assert.equal(zoom.image.region, region);
  assert.equal((await camera([1, 1]).run("crop", region)).region, region);
  for (const list of [
    [1, 1],
    [0, 1],
  ])
    await assert.rejects(camera(list).run("record", 5), /password manager/);
  assert.equal(await camera([0, 0]).run("record", 5), "picture");
});
