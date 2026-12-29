const test = require("node:test");
const assert = require("node:assert/strict");
const { Updates, findUpdate } = require("../app/updates");
const { translate } = require("../app/i18n");
const page = "https://github.com/Ambujkumar909/opensky-plus/releases";
const release = (version, ...names) => ({
  tag_name: "v" + version,
  assets: names.map((name) => ({
    name: "Deskling-" + version + "-" + name,
    state: "uploaded",
  })),
});
const mac = release("0.10.1", "mac-arm64.dmg");
function fixture(answers = [], overrides = {}) {
  const asked = [],
    offers = [],
    opened = [],
    requests = [];
  const client = new Updates({
    app: { getVersion: () => "0.6.2", isPackaged: true },
    platform: "darwin",
    arch: "arm64",
    request: async (url) => {
      requests.push(url);
      return Response.json([mac]);
    },
    ask: async (question) => {
      asked.push(question);
      return answers.shift();
    },
    shell: { openExternal: async (url) => opened.push(url) },
    offered: () => offers.push(client.offer?.version),
    ...overrides,
  });
  return { client, asked, offers, opened, requests };
}

test("the newest stable release for this system is found, and broken ones are skipped", () => {
  const list = [
    null,
    { tag_name: "v9.0.0" },
    { tag_name: "v9.2.0", assets: [null, { state: "uploaded", name: 1 }] },
    { ...mac, draft: true, tag_name: "v1.0.0" },
    { ...mac, prerelease: true, tag_name: "v2.0.0" },
    release("4.0.0-beta", "mac-arm64.dmg"),
    mac,
    release("0.9.1", "win-x64-Setup.exe", "linux-x64.AppImage"),
  ];
  const latest = (os, arch = "x64", version = "0.8.3") =>
    findUpdate(list, version, os, arch)?.version;
  assert.equal(latest("darwin", "arm64"), "0.10.1");
  assert.equal(latest("darwin"), undefined);
  assert.equal(latest("darwin", "arm64", "0.10.1"), undefined);
  assert.equal(latest("win32"), "0.9.1");
  assert.equal(latest("win32", "x64", "1.0.1"), undefined);
  assert.equal(latest("linux"), "0.9.1");
  assert.equal(latest("sunos"), undefined);
});

test("only this project's releases are asked for, and only its page opens", async () => {
  const { client, asked, opened, requests } = fixture([false, true]);
  await client.check();
  assert.deepEqual(opened, []);
  await client.check();
  assert.equal(asked[1].action, "View release");
  assert.deepEqual(opened, [page + "/tag/v0.10.1"]);
  for (const url of requests)
    assert.match(
      url,
      /^https:\/\/api\.github\.com\/repos\/Ambujkumar909\/opensky-plus\//,
    );
});

test("nothing in the app can download or install a new version", () => {
  const { dependencies, build } = require("../package.json");
  assert.equal(dependencies["electron-updater"], undefined);
  assert.equal(build.publish, null);
  assert.equal(Updates.prototype.download, undefined);
});

test("Chinese prompts keep the version numbers", async () => {
  const { client, asked } = fixture([], {
    tr: (text, values) => translate("zh-Hans", text, values),
  });
  await client.check();
  assert.match(asked[0].title, /Deskling 0\.10\.1/);
  assert.match(asked[0].text, /0\.6\.2/);
});

test("a daily check is quiet, and Later waits until the next one", async () => {
  const { client, asked, offers } = fixture();
  client.schedule(true);
  client.close();
  await client.check(false);
  assert.deepEqual(asked, []);
  assert.deepEqual(offers, ["0.10.1"]);
  client.later();
  assert.equal(client.offer, null);
  await client.check(false);
  assert.equal(client.offer.version, "0.10.1");
});

test("a daily check that fails says nothing, and a manual one offers the page", async () => {
  const { client, asked, offers, opened } = fixture([true], {
    request: async () => {
      throw Error("offline");
    },
  });
  await client.check(false);
  assert.deepEqual([asked, offers], [[], []]);
  await client.check();
  assert.equal(asked[0].action, "View releases");
  assert.deepEqual(opened, [page]);
});

test("Check now joins a daily check that already started", async () => {
  const answer = Promise.withResolvers();
  const { client, asked, offers } = fixture([false], {
    request: () => answer.promise,
  });
  const check = client.check(false);
  await client.check();
  answer.resolve(Response.json([mac]));
  await check;
  assert.equal(asked.length, 1);
  assert.deepEqual(offers, []);
});

test("GitHub hears nothing until someone turns the daily check on", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  for (const [choice, first, isPackaged = true] of [
    [undefined, 0],
    ["true", 0],
    [false, 0],
    [true, 1],
    [true, 0, false],
  ]) {
    const { client, requests } = fixture([], {
      app: { getVersion: () => "0.6.2", isPackaged },
    });
    client.schedule(choice);
    t.mock.timers.tick(30000);
    await new Promise(setImmediate);
    assert.equal(requests.length, first, String(choice));
    t.mock.timers.tick(24 * 60 * 60 * 1000);
    await new Promise(setImmediate);
    assert.equal(requests.length, first * 2, String(choice));
    client.close();
  }
});
