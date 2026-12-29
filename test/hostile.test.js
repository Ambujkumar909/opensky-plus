// What a page, another program or a confused AI could try.
const test = require("node:test");
const assert = require("node:assert/strict");
const { cost, named } = require("../app/controls/cost");
const { dangerous } = require("../app/controls/danger");
const { findLabel, pointTarget, pressedName } = require("../app/controls/map");
const { question } = require("../app/controls/question");
const { tasksIn } = require("../app/control");
const { LocalCommands } = require("../app/commands");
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
