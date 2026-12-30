// The Settings and History windows. They show the same pages as the bar, side
// by side, in Freefall's order (MIT, see NOTICE.md).
const { BrowserWindow, nativeTheme, screen } = require("electron");
const path = require("node:path");

const sizes = { settings: [860, 600], history: [900, 600] };
const mac = process.platform === "darwin";
class Desk {
  constructor({ tr }) {
    this.tr = tr;
    this.windows = {};
  }
  all() {
    return Object.values(this.windows).filter((win) => !win.isDestroyed());
  }
  // Only these two may use the settings channels, never a frame inside them.
  owns(event) {
    return this.all().some(
      ({ webContents }) =>
        event.sender === webContents &&
        event.senderFrame === webContents.mainFrame,
    );
  }
  send(name, data) {
    for (const win of this.all()) win.webContents.send("ui", name, data);
  }
  open(view, page = "") {
    if (!Object.hasOwn(sizes, view)) return;
    const old = this.windows[view];
    if (old && !old.isDestroyed()) {
      if (page) old.webContents.send("ui", "open", page);
      if (old.isMinimized()) old.restore();
      old.show();
      return old.focus();
    }
    const { workArea } = screen.getDisplayNearestPoint(
      screen.getCursorScreenPoint(),
    );
    const width = Math.min(sizes[view][0], workArea.width - 24);
    const height = Math.min(sizes[view][1], workArea.height - 24);
    const win = (this.windows[view] = new BrowserWindow({
      width,
      height,
      useContentSize: true,
      minWidth: Math.min(560, width),
      minHeight: Math.min(360, height),
      x: Math.round(workArea.x + (workArea.width - width) / 2),
      y: Math.round(workArea.y + (workArea.height - height) / 2),
      title: this.tr(view === "history" ? "Jarvis History" : "Jarvis Settings"),
      icon: path.join(__dirname, "../assets/icon.png"),
      backgroundColor: nativeTheme.shouldUseDarkColors ? "#1c1e23" : "#fbfcfe",
      show: false,
      ...(mac && { titleBarStyle: "hiddenInset" }),
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        sandbox: true,
        contextIsolation: true,
      },
    }));
    // Taking the menu away gives its room to the page.
    win.setMenuBarVisibility(false);
    win.setContentSize(width, height);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    win.on("page-title-updated", (event) => event.preventDefault());
    win.once("ready-to-show", () => {
      if (win.isDestroyed()) return;
      win.show();
      win.focus();
    });
    win.on("closed", () => {
      if (this.windows[view] === win) delete this.windows[view];
      this.closed?.(view);
    });
    win.loadFile(path.join(__dirname, view + ".html"), {
      query: { page: String(page) },
    });
  }
  // Out of the way while something is tried in the other windows.
  away(hidden) {
    const win = this.windows.settings;
    if (!win || win.isDestroyed()) return;
    if (hidden) return win.minimize();
    win.restore();
    win.show();
  }
  close() {
    for (const win of this.all()) win.destroy();
  }
}
module.exports = { Desk };
