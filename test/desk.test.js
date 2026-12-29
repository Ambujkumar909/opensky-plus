const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { readFileSync } = require("node:fs");
const { compileFunction } = require("node:vm");
const { createRequire } = require("node:module");
const { Hold, codeOf } = require("../app/held");
const { Tracker } = require("../app/tracker");
const { Hotkey } = require("../app/hotkey");

const tr = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (_, name) => values[name]);

test("the talk key is found by its place on each keyboard", () => {
  for (const [shortcut, win, mac] of [
    ["Control+Space", 0x20, 49],
    ["Alt+K", 75, 40],
    ["Control+Shift+A", 65, 0],
    ["Alt+0", 48, 29],
    ["Alt+M", 77, 46],
    ["Control+9", 57, 25],
    ["F5", 0x74, 96],
    ["Control+Up", 38, 126],
  ]) {
    assert.equal(codeOf(shortcut, "win32"), win, shortcut);
    assert.equal(codeOf(shortcut, "darwin"), mac, shortcut);
    assert.equal(codeOf(shortcut, "linux"), null);
  }
  for (const odd of [null, "", "Control+-", "Control+é", "F99"])
    assert.equal(codeOf(odd, "darwin"), null, String(odd));
});

test("only a held key talks, and letting go is told once", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0,
    down = true;
  t.mock.method(performance, "now", () => now);
  const pass = (ms) => {
    for (let i = 0; i < ms; i += 30) {
      now += 30;
      t.mock.timers.tick(30);
    }
  };
  const said = [];
  const hold = new Hold({ platform: "win32", down: () => down });
  const watch = () =>
    hold.watch(
      "Control+Space",
      () => said.push("held"),
      () => said.push("released"),
    );
  // A short press.
  watch();
  pass(150);
  down = false;
  pass(600);
  assert.deepEqual(said, []);
  assert.equal(hold.repeating, false);
  down = true;
  watch();
  pass(300);
  assert.deepEqual(said, ["held"]);
  pass(3000);
  // What the system sends again meanwhile is the same press.
  assert.equal(hold.repeating, true);
  down = false;
  pass(300);
  assert.deepEqual(said, ["held", "released"]);
  // Where keys can't be read, nothing is held.
  new Hold({ platform: "linux", down: () => true }).watch(
    "Control+Space",
    () => said.push("no"),
    () => said.push("no"),
  );
  pass(900);
  assert.equal(said.length, 2);
});

test("the box follows a request from the first word to its answer", () => {
  let now = 1000,
    changes = 0,
    later;
  const tracker = new Tracker({
    tr,
    now: () => now,
    changed: () => changes++,
    later: (fn, ms) => ((later = { fn, ms }), 0),
  });
  const state = () => tracker.view().state;
  assert.equal(state(), "idle");
  tracker.begin("Send it");
  assert.equal(state(), "thinking");
  const typed = tracker.step({ action: "type", text: "hunter2 🔑" });
  assert.equal(state(), "working");
  now += 700;
  typed();
  const enter = tracker.step({ action: "press", text: "enter" });
  tracker.event("review", { any: 1 });
  assert.equal(state(), "waiting");
  assert.equal(tracker.view().task.steps[1].status, "waiting");
  tracker.event("status", "Working");
  tracker.event("review", null);
  assert.equal(state(), "working");
  now += 300;
  enter(false);
  const { steps } = tracker.view().task;
  assert.deepEqual(
    steps.map(({ status, ms }) => [status, ms]),
    [
      ["done", 700],
      ["failed", 300],
    ],
  );
  // What was typed can be a password.
  assert.equal(steps[0].text, "Type 9 characters");
  assert(!JSON.stringify(tracker.view()).includes("hunter"));
  tracker.event("end", { kind: "reply", text: "Sent." });
  assert.deepEqual(tracker.view().answer, { text: "Sent." });
  assert.equal(tracker.view().task, null);
  assert.equal(state(), "done");
  assert.equal(later.ms, 2000);
  later.fn();
  assert.equal(state(), "idle");
  assert(changes > 5);
  tracker.dismiss();
  assert.equal(tracker.view().answer, null);
});

test("Stop, pauses and problems leave the box in the right state", () => {
  const tracker = new Tracker({ tr, changed() {}, later: () => 0 });
  const after = (...events) => {
    tracker.begin("x");
    tracker.step({ action: "click", x: 1, y: 1 });
    for (const [name, data] of events) tracker.event(name, data);
    const { state, answer, task } = tracker.view();
    return [state, answer, task];
  };
  assert.deepEqual(after(["cancel"], ["reset"]), ["idle", null, null]);
  assert.deepEqual(after(["end", { kind: "paused", text: "" }]), [
    "paused",
    null,
    null,
  ]);
  assert.deepEqual(
    after(["end", { kind: "notice", notice: { title: "Oh", text: "No" } }]),
    ["error", { title: "Oh", text: "No", problem: true }, null],
  );
  assert.deepEqual(after(["end", { kind: "missed" }]), ["idle", null, null]);
  // A step that ends after Stop changes nothing.
  tracker.begin("x");
  const late = tracker.step({ action: "scroll", dy: 5 });
  tracker.event("cancel");
  late();
  assert.equal(tracker.view().state, "idle");
  // What a new request cancels is the one before it.
  tracker.begin("one");
  tracker.begin("two");
  tracker.starting = true;
  tracker.event("cancel");
  tracker.starting = false;
  assert.equal(tracker.view().task.text, "two");
  assert.deepEqual(
    tracker.tasks.slice(0, 2).map(({ text, outcome }) => [text, outcome]),
    [
      ["two", null],
      ["one", "stopped"],
    ],
  );
  tracker.event("end", { kind: "reply", text: "Which one?" });
  assert.equal(tracker.tasks[0].outcome, "needs_input");
  // Only so many are kept, however long it works.
  tracker.begin("long");
  for (let i = 0; i < 500; i++) tracker.step({ action: "scroll", dy: 1 })();
  assert.equal(tracker.task.steps.length, 200);
  assert.equal(tracker.view().task.steps.length, 8);
});

test("a second shortcut can be off, and never takes another's place", async () => {
  const held = new Set();
  const keys = {
    register: (value) => !held.has(value) && !!held.add(value),
    unregister: (value) => held.delete(value),
    isRegistered: (value) => held.has(value),
  };
  const make = (usual) =>
    new Hotkey(keys, () => {}, { platform: "win32", usual });
  const talk = make();
  const box = make(["Control+Shift+Space"]);
  const stop = make([]);
  assert.equal(await talk.start(), "Control+Space");
  assert.equal(await box.start(), "Control+Shift+Space");
  assert.equal(await stop.start(), null);
  assert.equal((await stop.change("Control+Space")).error, "taken");
  assert.equal(stop.current, null);
  const saved = [];
  assert.deepEqual(await stop.change("Alt+S", (v) => saved.push(v)), {
    value: "Alt+S",
  });
  stop.pause();
  stop.clear((v) => saved.push(v));
  assert.deepEqual(saved, ["Alt+S", ""]);
  assert.deepEqual([...held], ["Control+Space", "Control+Shift+Space"]);
  stop.resume();
  assert.equal(held.has("Alt+S"), false);
});

// Load a module of windows with a stand-in for Electron.
function withElectron(name, electron) {
  const filename = require.resolve("../app/" + name);
  const load = createRequire(filename);
  const module = { exports: {} };
  compileFunction(
    readFileSync(filename, "utf8"),
    ["require", "module", "process", "__dirname"],
    { filename },
  )(
    (id) => (id === "electron" ? electron : load(id)),
    module,
    { ...process, platform: "win32" },
    require("node:path").dirname(filename),
  );
  return module.exports;
}
function electron() {
  const made = [];
  const area = { x: 0, y: 0, width: 1000, height: 800 };
  return {
    made,
    nativeTheme: { shouldUseDarkColors: true },
    screen: {
      point: { x: 100, y: 100 },
      getCursorScreenPoint() {
        return this.point;
      },
      getDisplayNearestPoint: () => ({ workArea: area }),
    },
    BrowserWindow: class extends EventEmitter {
      constructor(options) {
        super();
        this.options = options;
        this.calls = [];
        this.webContents = Object.assign(new EventEmitter(), {
          mainFrame: {},
          setWindowOpenHandler: (fn) => (this.opens = fn),
          send: (...message) => this.calls.push(message),
        });
        for (const name of [
          "show",
          "showInactive",
          "focus",
          "restore",
          "setBounds",
          "setAlwaysOnTop",
          "setVisibleOnAllWorkspaces",
          "setIgnoreMouseEvents",
          "setContentProtection",
          "setMenuBarVisibility",
          "setContentSize",
        ])
          this[name] = (...args) => this.calls.push([name, ...args]);
        made.push(this);
      }
      loadFile(file, more) {
        this.file = file;
        this.more = more;
      }
      isDestroyed = () => !!this.gone;
      isMinimized = () => false;
      destroy() {
        this.gone = true;
        this.emit("closed");
      }
    },
  };
}

test("Settings and History are one window each, for their own page only", () => {
  const fake = electron();
  const { Desk } = withElectron("desk.js", fake);
  const desk = new Desk({ tr });
  desk.open("settings", "voice");
  const [win] = fake.made;
  assert.deepEqual([win.options.width, win.options.height], [860, 600]);
  assert.equal(win.more.query.page, "voice");
  assert.deepEqual(win.opens(), { action: "deny" });
  let stopped = 0;
  win.webContents.emit("will-navigate", { preventDefault: () => stopped++ });
  assert.equal(stopped, 1);
  desk.open("settings", "safety");
  assert.equal(fake.made.length, 1);
  assert.deepEqual(win.calls.at(-3), ["ui", "open", "safety"]);
  desk.open("history");
  assert.equal(fake.made[1].options.width, 900);
  desk.open("../evil");
  assert.equal(fake.made.length, 2);

  const { webContents } = win;
  const from = (sender, senderFrame) => desk.owns({ sender, senderFrame });
  assert.equal(from(webContents, webContents.mainFrame), true);
  // A frame inside the page, another page, or a closed window.
  assert.equal(from(webContents, {}), false);
  assert.equal(from({ mainFrame: 1 }, 1), false);
  win.destroy();
  assert.equal(from(webContents, webContents.mainFrame), false);
  desk.send("prefs", {});
  desk.close();
  assert.equal(desk.all().length, 0);
});

test("the buddy stays on the screen, out of the way and out of pictures", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const fake = electron();
  const { Buddy, beside } = withElectron("buddy.js", fake);
  const display = fake.screen.getDisplayNearestPoint();
  for (let x = 0; x <= 1000; x += 50)
    for (let y = 0; y <= 800; y += 50) {
      const at = beside({ x, y }, display);
      assert(at.x >= 0 && at.x + 260 <= 1000, `${x},${y}`);
      assert(at.y >= 0 && at.y + 40 <= 800, `${x},${y}`);
      // Never under the pointer.
      assert(at.x > x || at.x + 260 < x);
    }
  const buddy = new Buddy({
    cursor: () => fake.screen.getCursorScreenPoint(),
  });
  const show = (state, more) =>
    buddy.update({ on: true, follows: false, state, word: "Word", ...more });
  show("idle");
  assert.equal(fake.made.length, 0);
  show("working");
  const [win] = fake.made;
  const did = (name) => win.calls.filter(([call]) => call === name);
  assert.deepEqual(did("setContentProtection"), [
    ["setContentProtection", true],
  ]);
  assert.deepEqual(did("setIgnoreMouseEvents"), [
    ["setIgnoreMouseEvents", true],
  ]);
  assert.equal(win.options.focusable, false);
  win.webContents.emit("did-finish-load");
  assert.equal(did("showInactive").length, 1);
  const moves = did("setBounds").length;
  t.mock.timers.tick(330);
  assert.equal(did("setBounds").length, moves, "a still pointer moves nothing");
  fake.screen.point = { x: 990, y: 790 };
  t.mock.timers.tick(33);
  assert.equal(did("setBounds").length, moves + 1);
  assert.equal(win.calls.findLast(([c]) => c === "ui")[2].flip, true);
  show("idle", { follows: true });
  assert.equal(win.calls.findLast(([c]) => c === "ui")[2].word, "");
  show("done", { on: false });
  assert.equal(win.isDestroyed(), true);

  // A system that won't leave it out of pictures doesn't get it at all.
  const seen = new Buddy({
    cursor: () => ({ x: 1, y: 1 }),
    hidden: () => false,
  });
  seen.update({ on: true, state: "working", word: "" });
  const other = fake.made.at(-1);
  other.webContents.emit("did-finish-load");
  assert.equal(other.isDestroyed(), true);
  const count = fake.made.length;
  seen.update({ on: true, state: "working", word: "" });
  assert.equal(fake.made.length, count);
});
