// Password managers and the system's own password windows are painted black in
// every picture before it can go anywhere. The app's file name or bundle ID
// decides, never a window's title. The idea and part of the list come from
// Freefall (MIT), see NOTICE.md.
const names =
  /^(?:1password|bitwarden|keepass|dashlane|lastpass|protonpass|enpass|nordpass|roboform|keeperpassword|passwords$|keychainaccess|securityagent$|strongbox|macpass|credentialuibroker|authenticator$|stickypassword|passwordsafe|pwsafe)/;
const bundles = new Set([
  "com.apple.keychainaccess",
  "com.apple.passwords",
  "com.apple.securityagent",
  "com.1password.1password",
  "com.agilebits.onepassword7",
  "com.agilebits.onepassword-osx",
  "com.bitwarden.desktop",
  "org.keepassxc.keepassxc",
  "com.dashlane.dashlanephonefinal",
  "com.dashlane.dashlane",
  "com.lastpass.lastpass",
  "me.proton.pass.electron",
  "ch.protonmail.pass",
  "com.markmcguill.strongbox",
  "com.markmcguill.strongbox.mac",
  "com.hicknhacksoftware.macpass",
  "com.keepassium.mac",
]);
const isVault = ({ name = "", bundle = "" }) =>
  bundles.has(bundle.toLowerCase()) ||
  names.test(
    name
      .toLowerCase()
      .replace(/\.exe$/, "")
      .replace(/[^\p{L}\p{N}]/gu, ""),
  );

// What is left of a box after another one covers part of it.
function without(box, cover) {
  const left = Math.max(box.x, cover.x);
  const top = Math.max(box.y, cover.y);
  const right = Math.min(box.x + box.width, cover.x + cover.width);
  const bottom = Math.min(box.y + box.height, cover.y + cover.height);
  if (right <= left || bottom <= top) return [box];
  const boxRight = box.x + box.width;
  const boxBottom = box.y + box.height;
  return [
    { x: box.x, y: box.y, width: box.width, height: top - box.y },
    { x: box.x, y: bottom, width: box.width, height: boxBottom - bottom },
    { x: box.x, y: top, width: left - box.x, height: bottom - top },
    { x: right, y: top, width: boxRight - right, height: bottom - top },
  ].filter(({ width, height }) => width > 0 && height > 0);
}
// `windows` go from front to back: { name, bundle, frame, solid }. Only a solid
// window hides what is behind it. The answer is in shares of the screen.
function vaultAreas(windows, screen) {
  const solid = [];
  const found = [];
  for (const window of windows) {
    if (isVault(window)) {
      let parts = [window.frame];
      for (const cover of solid)
        parts = parts.flatMap((part) => without(part, cover));
      found.push(...parts);
    }
    if (window.solid) solid.push(window.frame);
  }
  return found
    .map(({ x, y, width, height }) => ({
      x: (x - screen.x) / screen.width,
      y: (y - screen.y) / screen.height,
      w: width / screen.width,
      h: height / screen.height,
    }))
    .filter(({ x, y, w, h }) => x < 1 && y < 1 && x + w > 0 && y + h > 0);
}
// Paints the areas black in a picture of `region`, a part of the screen in
// thousandths. Four bytes a pixel. A little more than the window, because it can
// be drawn between two pixels.
function paint(pixels, width, height, areas, region) {
  const from = region ?? { x: 0, y: 0, w: 1000, h: 1000 };
  const across = (n) => ((n * 1000 - from.x) / from.w) * width;
  const down = (n) => ((n * 1000 - from.y) / from.h) * height;
  const within = (n, max) => Math.max(0, Math.min(max, n));
  for (const { x, y, w, h } of areas) {
    const left = within(Math.floor(across(x)) - 2, width);
    const right = within(Math.ceil(across(x + w)) + 2, width);
    const top = within(Math.floor(down(y)) - 2, height);
    const bottom = within(Math.ceil(down(y + h)) + 2, height);
    if (right <= left) continue;
    const row = Buffer.alloc((right - left) * 4);
    for (let i = 3; i < row.length; i += 4) row[i] = 255;
    for (let line = top; line < bottom; line++)
      row.copy(pixels, (line * width + left) * 4);
  }
  return pixels;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Takes a picture with the areas painted over. `find` reads where they are, and
// is asked again afterwards, because a window can open or move meanwhile.
async function takeCovered(kind, arg, { find, take, cover }) {
  let before = find();
  // A video has many pictures, and nobody can paint them all.
  const busy = "Close your password manager first.";
  if (kind === "record") {
    if (before.length) throw Error(busy);
    const video = await take();
    if (find().length) throw Error(busy);
    return video;
  }
  for (let tries = 0; ; tries++) {
    const picture = await take();
    const after = find();
    if (!same(before, after) && tries < 2) {
      before = after;
      continue;
    }
    const areas = same(before, after) ? after : [...before, ...after];
    if (!areas.length) return picture;
    if (kind === "zoom")
      return {
        ...picture,
        frame: cover(picture.frame, areas),
        image: cover(picture.image, areas, picture.region),
      };
    return cover(picture, areas, kind === "crop" ? arg : undefined);
  }
}
module.exports = { isVault, paint, takeCovered, vaultAreas, without };
