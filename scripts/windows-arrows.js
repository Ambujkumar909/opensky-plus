// This process gets its own disposable profile from run-window.js.
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { checkRunner, exercise } = require("./windows-arrow-fixture");
checkRunner(process);
const { app, BrowserWindow, screen } = require("electron");
const { firstWheel, firstClick } = require("./windows-wheel-fixture");
const { programOf } = require("../app/controls/front");
const { vaultAreas } = require("../app/vaults");

app.setPath("userData", process.argv[2]);
app.commandLine.appendSwitch("disable-background-networking");
app.on("window-all-closed", () => {});
const timer = setTimeout(() => app.exit(1), 40000);

async function verify() {
  const driver = require("../app/native");
  const primary = screen.getPrimaryDisplay();
  const displayNumber = driver.primaryScreen();
  assert(
    Number.isSafeInteger(displayNumber),
    "Cannot identify the primary display.",
  );
  const pixels = driver.monitorPixels(
    screen.dipToScreenRect(null, primary.bounds),
    primary.scaleFactor,
  );
  assert.equal(driver.screenNumber(pixels), displayNumber);
  console.log("The Windows display number and physical bounds agree.");
  const ffi = require("koffi");
  const user = ffi.load("user32.dll");
  const send = user.func("uint32_t SendInput(uint32_t, const void *, int)");
  const at = user.func("WindowFromPoint", "void *", [
    ffi.struct({ x: "int32_t", y: "int32_t" }),
  ]);
  const ancestor = user.func("void *GetAncestor(void *, uint32_t)");
  const win = new BrowserWindow({
    width: 320,
    height: 160,
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  try {
    const page = win.webContents;
    page.setWindowOpenHandler(() => ({ action: "deny" }));
    page.on("will-navigate", (event) => event.preventDefault());
    const html = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'"><title>Arrow check</title>`;
    await win.loadURL("data:text/html," + encodeURIComponent(html));
    // Keep the fixture local and never log an unrelated key.
    await page.executeJavaScript(`
      window.arrows = [];
      for (const type of ["keydown", "keyup"]) {
        addEventListener(type, e => {
          e.preventDefault();
          const expected = ["ArrowLeft","ArrowUp","ArrowRight","ArrowDown"][e.keyCode - 37];
          if (!e.isTrusted || e.repeat || e.metaKey || e.altKey || e.shiftKey || e.ctrlKey ||
              !expected || e.key !== expected) return window.arrows.push(["unexpected"]);
          window.arrows.push([type, expected, e.code === expected ? expected : e.code ? "other" : ""]);
        });
      }
    `);
    win.show();
    win.focus();
    page.focus();
    await exercise(win, driver, send, console.log);
    // Other keys name themselves too, also inside a shortcut.
    await page.executeJavaScript(`
      window.codes = [];
      addEventListener("keydown", (e) => window.codes.push(e.code));
      void 0;
    `);
    assert(win.isFocused() && !driver.typing() && !driver.pressing());
    driver.press("ctrl+shift+k");
    driver.press("enter");
    let codes;
    for (let i = 0; i < 100 && !(codes?.length >= 4); i++) {
      await delay(20);
      codes = await page.executeJavaScript("window.codes");
    }
    assert.deepEqual(codes, ["ControlLeft", "ShiftLeft", "KeyK", "Enter"]);
    console.log("A shortcut and Return name each of their keys.");
    const target = {
      win,
      driver,
      toPixels: (p) => screen.dipToScreenPoint(p),
      rootAt(p) {
        const child = at(p);
        return child && ancestor(child, 2 /* GA_ROOT */);
      },
    };
    await firstClick(target);
    console.log("One native click reached the center of the local button.");
    const elapsed = await firstWheel(target);
    console.log(
      "One native wheel moved the local Chromium document. Verified in",
      elapsed,
      "ms",
    );
    // Its invisible border must not count as being on the next display.
    win.maximize();
    for (let i = 0; i < 40 && !win.isMaximized(); i++) await delay(50);
    await delay(250);
    const { bounds, scaleFactor } = screen.getDisplayMatching(win.getBounds());
    const area = driver.monitorPixels(
      screen.dipToScreenRect(null, bounds),
      scaleFactor,
    );
    const frame = driver.frameOf(
      ffi.decode(win.getNativeWindowHandle(), "void *"),
    );
    const detail = JSON.stringify({ frame, area });
    assert(win.isMaximized() && frame, detail);
    assert(frame.x >= area.x && frame.y >= area.y, detail);
    assert(frame.x + frame.width <= area.x + area.width, detail);
    assert(frame.y + frame.height <= area.y + area.height, detail);
    console.log("A maximized window stays on its display.");
    // A line break in typed text stays one.
    await win.loadURL("data:text/html,<textarea autofocus></textarea>");
    page.focus();
    await page.executeJavaScript("document.querySelector('textarea').focus()");
    assert(win.isFocused() && !driver.typing() && !driver.pressing());
    for (const character of "one\ntwo") driver.type(character);
    let typed;
    for (let i = 0; i < 100 && typed?.length !== 7; i++) {
      await delay(20);
      typed = await page.executeJavaScript(
        "document.querySelector('textarea').value",
      );
    }
    assert.equal(typed, "one\ntwo");
    console.log("A line break in typed text stays a line break.");
    // Dragging selects this text, as a hand would.
    await win.loadURL(
      "data:text/html," +
        encodeURIComponent(
          "<body style='margin:0;font:40px monospace'><p id=p style='margin:40px'>drag me</p>",
        ),
    );
    const box = await page.executeJavaScript(`(() => {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById("p"));
      const { left, right, top, height } = range.getBoundingClientRect();
      return { left, right, y: top + height / 2 };
    })()`);
    const content = win.getContentBounds();
    const pixel = (x) =>
      screen.dipToScreenPoint({
        x: Math.round(content.x + x),
        y: Math.round(content.y + box.y),
      });
    assert(win.isFocused() && !driver.typing() && !driver.pressing());
    await driver.move(pixel(box.left + 1));
    driver.hold(pixel(box.left + 1));
    try {
      for (let i = 1; i <= 10; i++) {
        driver.haul(pixel(box.left + ((box.right - box.left) * i) / 10));
        await delay(15);
      }
    } finally {
      driver.drop(pixel(box.right));
    }
    let selected;
    for (let i = 0; i < 100 && selected !== "drag me"; i++) {
      await delay(20);
      selected = await page.executeJavaScript("getSelection().toString()");
    }
    assert.equal(selected, "drag me");
    console.log("Dragging selected text in a real window.");
    // The list that finds password managers names this window's program.
    const seen = driver
      .windowsInView()
      .map((window) => ({ ...window, name: programOf(window.pid) }));
    const mine = seen.find(({ pid }) => pid === process.pid);
    assert.match(mine?.name ?? "", /^electron/i, JSON.stringify(seen));
    assert(mine.frame.width > 300, JSON.stringify(seen));
    assert(
      !vaultAreas(seen, area).length,
      "No password manager is open on this runner.",
    );
    assert(
      vaultAreas([{ ...mine, name: "Bitwarden.exe" }], area)[0].w > 0.5,
      "A maximized password manager covers the screen.",
    );
    console.log("The window list names each program and its place.");
    const voices = await page.executeJavaScript(`new Promise((done) => {
      const read = () => speechSynthesis.getVoices().filter((v) => v.localService).map((v) => v.lang);
      if (read().length) return done(read());
      speechSynthesis.onvoiceschanged = () => done(read());
      setTimeout(() => done(read()), 3000);
    })`);
    console.log("Voices on this computer:", voices.join(", ") || "none");
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

app
  .whenReady()
  .then(verify)
  .then(
    () => {
      clearTimeout(timer);
      app.exit(0);
    },
    (error) => {
      console.error(error);
      app.exit(1);
    },
  );
