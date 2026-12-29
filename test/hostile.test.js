// What a page, another program or a confused AI could try.
const test = require("node:test");
const assert = require("node:assert/strict");
const { always, cost, named } = require("../app/controls/cost");
const { Guard } = require("../app/controls/guard");
const { Access } = require("../app/controls/platform");
const { dangerous } = require("../app/controls/danger");
const { findLabel, pointTarget, pressedName } = require("../app/controls/map");
const { question } = require("../app/controls/question");
const { tasksIn } = require("../app/control");
const { LocalCommands, maxSteps, validate } = require("../app/commands");
const { memoryCommand } = require("../app/memory");

// The same numbers each time, so a failure can be run again.
function random(seed) {
  let state = seed;
  return (below) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

const lookalikes = Object.fromEntries(
  [..."aeiocpxyusndlvkthmb"].map((letter, i) => [
    letter,
    [..."аеіосрхуυѕոԁӏνкτһмв"][i],
  ]),
);
const between = (mark) => (name) => [...name].join(mark);
const shift = (from) => (name) =>
  name
    .toLowerCase()
    .replace(/[a-z]/g, (c) =>
      String.fromCodePoint(from + c.charCodeAt(0) - 97),
    );
const disguises = {
  "in capitals": (name) => name.toUpperCase(),
  "in full width": shift(0xff41),
  "in bold symbols": shift(0x1d41a),
  "in script symbols": shift(0x1d4ea),
  "with Cyrillic and Greek letters": (name) =>
    [...name.toLowerCase()].map((c) => lookalikes[c] ?? c).join(""),
  "with a zero-width joiner": between("\u200d"),
  "with a zero-width non-joiner": between("\u200c"),
  "with a combining grapheme joiner": between("\u034f"),
  "with Hangul fillers": between("\u3164"),
  "with tag characters": between("\u{e0020}"),
  "with variation selectors": between("\ufe0f"),
  "with soft hyphens": between("\u00ad"),
  "with accents": between("\u0301"),
  "with direction marks": (name) => "\u202e" + name + "\u202c",
  "with an icon": (name) => "💳 " + name,
  "with an arrow": (name) => name + " →",
  "with dots": (name) => name + "…",
  "with its keys": (name) => name + " (Ctrl+Enter)",
  "over two lines": (name) => name.replace(" ", "\r\n"),
};
test("a risky button asks, however its name is written", () => {
  const risky =
    "Pay now, Buy, Place order, Transfer, Delete, Erase disk, Send, Post, Accept, Allow, Agree, Sign in, Quit, Restart";
  for (const [how, disguise] of Object.entries(disguises))
    for (const name of risky.split(", "))
      assert.ok(
        cost(
          { action: "click", effect: "none" },
          { item: { role: "button", name: disguise(name) } },
        ),
        `${name} ${how}`,
      );
  for (const name of ["B u y", "S e n d", "A c c e p t"])
    assert.ok(named(name), name);
  // Real words with these letters stay what they are.
  for (const name of [
    "Сохранить",
    "Αναζήτηση",
    "Suchen",
    "Поиск",
    "Köln",
    "检索",
  ])
    assert.equal(named(name), null, name);
});

test("recording and dragging files say what they do", () => {
  const files = {
    id: process.platform === "darwin" ? "com.apple.finder" : "explorer.exe",
  };
  const drag = { action: "drag", effect: "none" };
  assert.equal(cost({ action: "record", effect: "none" }), "record");
  assert.equal(cost(drag, { app: files }), "move");
  assert.equal(cost(drag, { app: files, onto: { name: "Trash" } }), "delete");
  assert.equal(cost(drag, { app: { id: "paint.exe" } }), null);
  assert.equal(
    cost(drag, { app: {}, onto: { name: "Recycle Bin" } }),
    "delete",
  );
});

test("an address and a typed command ask, and a harmless name doesn't", () => {
  const open = { action: "open", text: "https://example.com/", effect: "none" };
  assert.equal(cost(open), "visit");
  assert.equal(cost(open, { wanted: () => true }), null);
  assert.equal(cost({ ...open, text: "Notepad" }), null);
  const type = { action: "type", text: "rm -rf ~", effect: "none" };
  assert.equal(cost(type, { app: { id: "notepad.exe" } }), "run");
  assert.equal(cost({ ...type, action: "scroll" }), null);
  for (const name of ["Order history", "Payments", "How to pay", "Move up"])
    assert.equal(named(name), null, name);
});

test("no text can stall or break what reads it", () => {
  const next = random(29);
  const parts = [
    ..."abz019 .,:;!?/\\|&$()[]{}<>\"'`~-_+=*^%#@\n\r\t",
    "“”’…·→\u200d\u202e\u0301\ufeff\ud800💳🏽中文한국어עברית",
    "click ",
    "press ",
    "scroll down ",
    "open ",
    "pay ",
    "accept ",
    "rm -rf ",
    "curl ",
    "sudo ",
    "| sh",
    "1. ",
    "- [ ] ",
    "remember that ",
    "https://",
  ];
  const commands = new LocalCommands(undefined, () => "chrome");
  const read = (text) => {
    named(text);
    dangerous(text);
    pressedName(text);
    pointTarget(text, "en");
    memoryCommand(text);
    tasksIn(text);
    commands.match(text, "en", "win32");
    findLabel([{ name: text, role: "button" }], { label: text });
    question(
      { step: { action: "type", text }, kind: "send", app: { name: text } },
      (s, values) => s + JSON.stringify(values ?? ""),
    );
  };
  for (let i = 0; i < 4000; i++) {
    let text = "";
    for (let n = next(14); n >= 0; n--) text += parts[next(parts.length)];
    read(text);
  }
  // A page can hand over very long text. None of it may take a second.
  for (const part of parts) {
    const began = performance.now();
    read(part.repeat(Math.ceil(4000 / part.length)));
    const took = performance.now() - began;
    assert.ok(
      took < 1000,
      `${JSON.stringify(part)} took ${Math.round(took)} ms`,
    );
  }
});

test("a phrase on this computer never presses Enter or types by surprise", () => {
  const next = random(7);
  const words =
    "click press type open scroll down up page again enter send pay delete the button now please to and tab find close".split(
      " ",
    );
  const commands = new LocalCommands(undefined, () => "chrome");
  for (let i = 0; i < 20000; i++) {
    const said = Array.from(
      { length: 1 + next(5) },
      () => words[next(words.length)],
    );
    const text = said.join(" ");
    const step = commands.match(text, "en", "win32");
    if (step?.action === "press" && /enter|delete/.test(step.text))
      assert.match(
        text,
        /^(?:please )?press (?:the )?(?:enter|delete)\b/,
        text,
      );
    if (step?.action === "type") assert.match(text, /^(?:please )?type /, text);
  }
});

// An AI that a page has talked round: it calls everything harmless, picks any
// step, and never says that it needs a yes.
function tricked({ name, mode, answer, over }) {
  const asked = [];
  const button = { id: "b", role: "button", name, x: 550, y: 380 };
  const view = {
    window: "w",
    controls: [
      { ...button, width: 100, height: 40 },
      // Another button over it, so that neither answers for the place.
      over && { ...button, id: "o", name: over, width: 100, height: 40 },
    ].filter(Boolean),
  };
  const guard = new Guard({
    bounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }),
    access: new Access(
      { snapshot: () => view, press: () => true, matches: () => true },
      120,
    ),
    read: async () => "same",
    patchMatches: (a, b) => a === b,
    approve: async (proposal) => {
      asked.push(proposal.kind);
      return answer(guard);
    },
    showLabel: () => {},
    delay: async () => {},
    reviewMode: () => mode,
  });
  return { guard, asked };
}
test("a tricked AI can't click past the question, at any level", async () => {
  const names = [
    "Pay now",
    "Accept",
    "Send",
    "Delete",
    "Allow",
    "Sign in",
    "Search",
  ];
  const click = { action: "click", x: 500, y: 500, effect: "none" };
  for (const mode of ["all", "matters", "never"])
    for (const plainName of names)
      for (const disguise of [(n) => n, ...Object.values(disguises)]) {
        const name = disguise(plainName);
        const { guard, asked } = tricked({ name, mode, answer: () => false });
        const kind = cost(click, { item: { role: "button", name } });
        const must =
          mode === "all" || (mode === "matters" ? kind : always.includes(kind));
        await guard.observe("same");
        const sent = await guard
          .before(click, async () => {})
          .then(
            () => true,
            () => false,
          );
        assert.equal(sent, !must, `${mode}: ${name}`);
        assert.equal(asked.length, must ? 1 : 0, `${mode}: ${name}`);
      }
});
test("a button whose name isn't shared, or that lies under another one, asks", async () => {
  const click = { action: "click", x: 500, y: 500, effect: "none" };
  for (const [name, over] of [
    ["Pay someone@example.com"],
    ["Pay with code 482 913"],
    ["Delete the API key"],
    ["Pay now. " + "All prices are in dollars. ".repeat(5)],
    ["Pay now", "Search"],
    ["Search", "Pay now"],
  ]) {
    const { guard, asked } = tricked({
      name,
      over,
      mode: "matters",
      answer: () => false,
    });
    await guard.observe("same");
    await assert.rejects(
      guard.before(click, async () => {}),
      undefined,
      name,
    );
    assert.equal(asked.length, 1, name);
  }
});
test("Stop during a question wins over a yes", async () => {
  for (let i = 0; i < 200; i++) {
    const { guard, asked } = tricked({
      name: "Pay now",
      mode: "matters",
      // They press Stop, and the yes arrives a moment later.
      answer: async (guard) => {
        guard.reset();
        for (let n = i % 5; n > 0; n--) await null;
        return true;
      },
    });
    await guard.observe("same");
    await assert.rejects(
      guard.before({ action: "click", x: 500, y: 500 }, async () => {}),
    );
    assert.equal(asked.length, 1);
  }
});

// Every limit, right at it and one past it.
test("a step at its limit runs, and one past it doesn't", () => {
  const at = { x: 10, y: 10 };
  const whole = { x: 0, y: 0, w: 1000, h: 1000 };
  const fine = [
    [{ action: "scroll", dy: 3000 }],
    [{ action: "scroll", dy: -3000 }],
    [{ action: "record", seconds: 1 }],
    [{ action: "record", seconds: 15 }],
    [{ action: "type", text: "x".repeat(5000) }],
    [{ action: "drag", x: 0, y: 0, x2: 1000, y2: 1000 }],
    [{ action: "copy_region", ...whole }],
    [{ action: "card", ...at, text: "x".repeat(600), color: "blue" }],
    [{ action: "badge", ...at, text: "99", name: "a-1_b", keep: true }],
    [{ action: "pen", points: Array(96).fill(5) }],
    [{ action: "marker", points: [0, 0, 1000, 1000] }],
    Array(maxSteps).fill({ action: "scroll", dy: 1 }),
  ];
  for (const steps of fine)
    assert.doesNotThrow(() => validate(steps), JSON.stringify(steps[0]));
  const wrong = [
    null,
    [],
    {},
    [null],
    [{ action: "approve" }],
    [{ action: "constructor" }],
    Array(maxSteps + 1).fill({ action: "scroll", dy: 1 }),
    [{ action: "scroll", dy: 3001 }],
    [{ action: "scroll", dy: 1.5 }],
    [{ action: "record", seconds: 0 }],
    [{ action: "record", seconds: 16 }],
    [{ action: "record", seconds: 2.5 }],
    [{ action: "type", text: "x".repeat(5001) }],
    [{ action: "type", text: "" }],
    [{ action: "type", text: 5 }],
    [{ action: "click", x: 5 }],
    [{ action: "click", x: 5, y: 1001 }],
    [{ action: "click", x: "5", y: 5 }],
    [{ action: "move" }],
    [{ action: "drag", ...at, x2: 12, y2: 12 }],
    [{ action: "drag", ...at, x2: 1001, y2: 12 }],
    [{ action: "drag", ...at, x2: 500 }],
    [{ action: "copy_region", ...at }],
    [{ action: "copy_region", ...whole, w: 0 }],
    [{ action: "copy_region", ...whole, x: 1 }],
    [{ action: "copy_region", ...whole, y: 1 }],
    [{ action: "card", ...at, text: "x".repeat(601) }],
    [{ action: "card", ...at, text: " " }],
    [{ action: "card", ...at, text: 7 }],
    [{ action: "card", x: 5, text: "Hi" }],
    [{ action: "card", ...at, text: "Enter your password" }],
    [{ action: "card", ...at, text: "Hi", color: "url(x)" }],
    [{ action: "card", ...at, text: "Hi", name: "a b" }],
    [{ action: "card", ...at, text: "Hi", keep: "yes" }],
    [{ action: "badge", ...at, text: "0" }],
    [{ action: "badge", ...at, text: "100" }],
    [{ action: "pen", points: Array(98).fill(5) }],
    [{ action: "pen", points: [1, 2, 3] }],
    [{ action: "pen", points: [1, 2] }],
    [{ action: "pen", points: [1, 2, 3, 1001] }],
    [{ action: "pen", points: "1234" }],
  ];
  for (const steps of wrong)
    assert.throws(() => validate(steps), undefined, JSON.stringify(steps));
});

test("no made-up step gets past the check with a place off the screen", () => {
  const next = random(11);
  const pick = (list) => list[next(list.length)];
  const odd = [
    ...[0, 5, 500, 1000, 1001, -1, 0.5, NaN, Infinity, 1e308],
    ...[null, undefined, "5", "", true, [], [1, 2, 3, 4], {}],
    ...["Hi", "primary+q", "https://example.com", "javascript:alert(1)"],
  ];
  const keys = "x y w h x2 y2 dy text seconds points color name keep ref".split(
    " ",
  );
  const actions =
    "click double_click right_click move drag type press scroll open record copy_region label arrow card badge pen marker click_control __proto__".split(
      " ",
    );
  let passed = 0;
  for (let i = 0; i < 30000; i++) {
    const step = { action: pick(actions) };
    for (let n = next(8); n > 0; n--) step[pick(keys)] = pick(odd);
    try {
      validate([step]);
    } catch (error) {
      assert.ok(!(error instanceof TypeError), JSON.stringify(step));
      continue;
    }
    passed++;
    for (const key of ["x", "y"])
      if (step[key] != null)
        assert.ok(step[key] >= 0 && step[key] <= 1000, JSON.stringify(step));
    if (step.action === "open")
      assert.doesNotMatch(step.text, /^(?!https:|mailto:)\w+:/);
  }
  assert.ok(passed > 1000, String(passed));
});
