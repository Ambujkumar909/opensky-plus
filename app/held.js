// Whether the key of a shortcut is still down. The system tells an app when its
// shortcut is pressed, and never when somebody lets go.
const named = {
  win32: {
    Space: 0x20,
    Enter: 0x0d,
    Tab: 9,
    Left: 37,
    Up: 38,
    Right: 39,
    Down: 40,
  },
  darwin: {
    Space: 49,
    Enter: 36,
    Tab: 48,
    Left: 123,
    Right: 124,
    Down: 125,
    Up: 126,
  },
};
// Where the keys are on a Mac, by number.
const macKeys = "ASDFHGZXCV-BQWERYT123465-97-80-OU-IP-LJ-K----NM";
const macFunctions = [
  122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111, 105, 107, 113, 106,
  64, 79, 80, 90,
];
function codeOf(shortcut, platform = process.platform) {
  const key = String(shortcut).split("+").pop();
  const known = named[platform]?.[key];
  if (known !== undefined) return known;
  const f = /^F(\d+)$/.exec(key);
  if (platform === "win32")
    return f ? 0x6f + +f[1] : /^[A-Z0-9]$/.test(key) ? key.charCodeAt(0) : null;
  if (platform !== "darwin") return null;
  if (f) return macFunctions[f[1] - 1] ?? null;
  const at = /^[A-Z0-9]$/.test(key) ? macKeys.indexOf(key) : -1;
  return at < 0 ? null : at;
}
let read;
function isDown(code) {
  if (read === undefined) {
    read = null;
    try {
      const ffi = require("koffi");
      if (process.platform === "win32") {
        const state = ffi
          .load("user32.dll")
          .func("int16_t GetAsyncKeyState(int)");
        read = (key) => state(key) < 0;
      } else if (process.platform === "darwin") {
        const state = ffi
          .load(
            "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics",
          )
          .func("bool CGEventSourceKeyState(int, uint16_t)");
        read = (key) => state(0, key);
      }
    } catch {
      // A press then works as it does on Linux, and nothing can be held.
    }
  }
  return read ? read(code) : false;
}
// A short press and a held one are different things. Calls `held` once the keys
// have been down long enough, and then `released`.
class Hold {
  constructor({ down = isDown, platform, after = 300, every = 30 } = {}) {
    Object.assign(this, { down, platform, after, every });
  }
  watch(shortcut, held, released) {
    this.close();
    const code = codeOf(shortcut, this.platform);
    if (code == null || !this.down(code)) return;
    const began = performance.now();
    let on = false;
    this.timer = setInterval(() => {
      const down = this.down(code);
      if (down && !on && performance.now() - began >= this.after) {
        on = true;
        held();
      }
      if (down) return;
      this.close();
      if (on) released();
    }, this.every);
  }
  // Some systems send a shortcut again and again while its keys are down.
  get repeating() {
    return !!this.timer;
  }
  close() {
    clearInterval(this.timer);
    this.timer = null;
  }
}
module.exports = { Hold, codeOf };
