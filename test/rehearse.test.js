const test = require("node:test");
const assert = require("node:assert/strict");
const {
  describe,
  paceName,
  paceOf,
  rehearse,
  workMode,
} = require("../app/rehearse");
const { setOption } = require("../app/options");
const { actions } = require("../app/commands");
const { translate } = require("../app/i18n");
const tr = (text, values) => translate("en", text, values);

const all = [
  { action: "open", text: "Calculator" },
  { action: "move", x: 1, y: 1 },
  { action: "click", x: 10, y: 20 },
  { action: "double_click", x: 10, y: 20 },
  { action: "right_click", x: 10, y: 20 },
  { action: "scroll", dy: -300 },
  { action: "press", text: "primary+c" },
  { action: "type", text: "hello" },
  { action: "copy_region", x: 1, y: 1, w: 9, h: 9 },
  { action: "record", seconds: 5 },
];
async function play(steps, mode, extra = {}) {
  const shown = [];
  let pauses = 0;
  const said = await rehearse(steps, mode, {
    tr,
    show: async (step) => shown.push(step),
    pause: async () => pauses++,
    find: async () => ({ name: "Accept" }),
    ...extra,
  });
  return { shown, pauses, said };
}

test("practice shows every step as a note, and only as a note", async () => {
  const { shown, pauses, said } = await play(all, "rehearse");
  assert.equal(shown.length, all.length);
  assert.equal(pauses, all.length);
  assert.ok(shown.every(({ action }) => action === "label"));
  assert.match(said, /Nothing was sent/);
  assert.deepEqual(
    shown.map(({ text }) => text.replace(/^\d+ · /, "")),
    [
      "Open Calculator",
      "Move the mouse here",
      "Click “Accept” · asks you first",
      "Double-click “Accept” · asks you first",
      "Right-click “Accept”",
      "Scroll up",
      describe(all[6], null, tr),
      "Type “hello”",
      "Copy a picture of this",
      "Record 5 seconds · asks you first",
    ],
  );
});

test("a guide points at one thing and leaves the rest to the person", async () => {
  const box = { action: "box", x: 1, y: 1, w: 5, h: 5 };
  const { shown, said } = await play([box, all[2], all[7]], "guide");
  assert.equal(shown.length, 2);
  assert.deepEqual(shown[0], box);
  assert.equal(shown[1].text, "Click “Accept”");
  assert.match(said, /Guide mode/);
  assert.equal((await play([box], "guide")).said, "");
});

test("a note never shows a password, hidden characters or a whole essay", async () => {
  const field = () => ({ x: 100, y: 200, w: 50, h: 20, secret: true });
  const typed = (text) => ({ action: "type", text });
  const { shown } = await play([typed("hunter2")], "rehearse", { field });
  assert.doesNotMatch(JSON.stringify(shown), /hunter2/);
  assert.deepEqual([shown[0].x, shown[0].y], [125, 210]);
  assert.match(describe(typed("a\u202eb"), null, tr), /U\+202E/);
  assert.ok(describe(typed("x".repeat(5000)), null, tr).length < 80);
  assert.match(
    describe({ action: "click" }, { name: "Pay\u200b" }, tr),
    /U\+200B/,
  );
});

test("Stop ends a rehearsal between two notes", async () => {
  const shown = [];
  await assert.rejects(
    rehearse(all, "rehearse", {
      tr,
      show: async (step) => shown.push(step),
      pause: async () => {
        throw Error("Cancelled");
      },
    }),
    /Cancelled/,
  );
  assert.equal(shown.length, 1);
});

test("a saved workflow is shown by its button names, without waiting for them", async () => {
  const { shown } = await play(
    [
      { action: "wait for", text: "Save" },
      { action: "click", text: "Save" },
      { action: "wait" },
    ],
    "rehearse",
  );
  assert.deepEqual(
    shown.map(({ text }) => text),
    ["1 · Click “Save”"],
  );
});

test("only known modes and paces are kept, and the old slow switch still counts", () => {
  for (const value of [undefined, null, "", "Act", "practice", {}, 1])
    assert.equal(workMode(value), "act");
  assert.equal(setOption({}, "mode", "guide").mode, "guide");
  assert.throws(() => setOption({}, "mode", "practice"));
  assert.throws(() => setOption({}, "pace", "__proto__"));
  assert.throws(() => setOption({}, "pace", "constructor"));
  assert.equal(paceName({ slow: true }), "careful");
  assert.equal(paceName({ slow: true, pace: "fast" }), "fast");
  assert.equal(paceName({ pace: "toString" }), "normal");
  const [careful, normal, fast] = ["careful", "normal", "fast"].map((pace) =>
    paceOf({ pace }),
  );
  for (const part of ["glide", "rest", "show"])
    assert.ok(careful[part] > normal[part] && normal[part] > fast[part], part);
});

test("every action the AI can ask for has its own note", () => {
  const { tool } = require("../app/commands");
  const listed =
    tool.parameters.properties.steps.items.properties.action.enum || actions;
  for (const action of listed) {
    if (["label", "line", "box", "wait"].includes(action)) continue;
    const step = { action, text: "a", dy: 1, seconds: 2 };
    assert.notEqual(describe(step, null, tr), "Working", action);
  }
});
