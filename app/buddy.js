// A small helper beside the person's pointer that shows what Jarvis is doing.
// It takes no clicks and is left out of every picture. Its places and states
// come from Freefall (MIT, see NOTICE.md); the drawing is Jarvis's own.
const { BrowserWindow, screen } = require("electron");
const path = require("node:path");
const { everywhere, onTop } = require("./visibility");

const size = { width: 260, height: 40 };
const offset = { x: 24, y: 20 };
// Where it goes for a pointer: below and to its right, and on the other side
// where the screen ends.
function beside({ x, y }, { workArea }) {
  const right = workArea.x + workArea.width;
  const bottom = workArea.y + workArea.height;
  const flip = x + offset.x + size.width > right;
  return {
    x: flip ? x - offset.x - size.width : x + offset.x,
    y:
      y + offset.y + size.height > bottom
        ? y - offset.y - size.height
        : y + offset.y,
    flip,
  };
}
class Buddy {
  // `hidden` says whether the system really leaves the window out of pictures.
  constructor({ hidden = () => true, cursor, every = 33 }) {
    Object.assign(this, { hidden, cursor, every });
  }
  // Nothing to show means no window and no timer.
  update({ on, follows, state, word }) {
    const wanted = on && (state !== "idle" || follows);
    if (!wanted) return this.close();
    this.now = { state, word: state === "idle" ? "" : word };
    if (!this.win || this.win.isDestroyed()) this.create();
    else this.tell();
  }
  tell() {
    this.win.webContents.send("ui", "buddy", { ...this.now, flip: this.flip });
  }
  create() {
    const win = (this.win = new BrowserWindow({
      ...size,
      frame: false,
      transparent: true,
      resizable: false,
      hasShadow: false,
      focusable: false,
      show: false,
      skipTaskbar: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        sandbox: true,
        contextIsolation: true,
      },
    }));
    onTop(win);
    everywhere(win);
    win.setIgnoreMouseEvents(true);
    win.setContentProtection(true);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    win.webContents.once("did-finish-load", () => {
      if (win !== this.win || win.isDestroyed()) return;
      this.tell();
      this.move();
      win.showInactive();
      // In a picture it would cover what the AI looks for.
      if (!this.hidden(win)) return this.give();
      this.timer = setInterval(() => this.move(), this.every);
    });
    win.loadFile(path.join(__dirname, "buddy.html"));
  }
  // This system can't leave it out, so it stays away until the next start.
  give() {
    this.close();
    this.update = () => {};
  }
  move() {
    if (!this.win || this.win.isDestroyed()) return this.close();
    const point = this.cursor();
    const { x, y, flip } = beside(point, screen.getDisplayNearestPoint(point));
    if (flip !== this.flip) {
      this.flip = flip;
      this.tell();
    }
    if (x === this.at?.x && y === this.at?.y) return;
    this.at = { x, y };
    this.win.setBounds({ x, y, ...size });
  }
  close() {
    clearInterval(this.timer);
    this.at = undefined;
    const { win } = this;
    this.win = null;
    if (win && !win.isDestroyed()) win.destroy();
  }
}
module.exports = { Buddy, beside };
