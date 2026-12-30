const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { split, quoted, onScreen } = require("../app/proof");
const { usageOf, meter } = require("../app/usage");
const { History } = require("../app/history");
const { run } = require("../app/label-worker");
const { textsOf } = require("../app/pointing");

test("the last line of an answer is the proof, and only that line", () => {
  for (const [answer, text, seen] of [
    ["Sent it.\nSeen: “Running late”", "Sent it.", "Running late"],
    ["12 times 8 is 96. Seen: 96", "12 times 8 is 96.", "96"],
    ["I couldn’t find Priya.\n**Seen:** nothing", "I couldn’t find Priya.", ""],
    ["Seen: Priya", "Done", "Priya"],
    ["It’s open.", "It’s open.", null],
    ["I have seen: a lot", "I have seen: a lot", null],
    ["Seen: a\nMore text", "Seen: a\nMore text", null],
  ])
    assert.deepEqual(split(answer), { text, seen }, answer);
});

test("a quote has to stand on the screen in one piece", () => {
  for (const [seen, text, is] of [
    ["96", "12 × 8 = 96", true],
    ["96", "1960 or 9.6", false],
    ["96", "", false],
    ["₹4,500", "Total ₹4,500.00", true],
    [
      "Yes, running 10 minutes late",
      "now Yes running 10 minutes 1ate 10:42",
      true,
    ],
    // A wrong number is a wrong flight or a wrong price.
    ["Yes, running 10 minutes late", "Yes running 15 minutes late", false],
    ["Message sent to Priya", "Priya to sent message", false],
    ["到达 金奈", "到达 金奈 18:20", true],
    ["…", "anything", false],
  ])
    assert.equal(quoted(seen, text), is, seen);
});

test("Jarvis looks at names first, then reads the picture, and admits it can't", async () => {
  let reads = 0;
  const screen = (names, text, closer = null) => ({
    names: async () => names,
    read: async (near) => (reads++, near ? closer : text && [text]),
  });
  assert.equal(await onScreen("Priya", screen(["Priya Sharma"], "")), true);
  assert.equal(reads, 0);
  assert.equal(await onScreen("Priya", screen([], "Chat with Priya")), true);
  assert.equal(await onScreen("Priya", screen([], "Chat with Prya")), false);
  assert.equal(!!(await onScreen("Priya", screen([], null))), false);
  assert.equal(await onScreen("", screen(["a"], "a")), false);
  // A number that stands alone needs a closer look. A sentence doesn't.
  const alone = screen([], "Calculator 12 x 8 =", ["12 x 8", "96", "7 8 9"]);
  assert.equal(await onScreen("96", alone), true);
  assert.equal(await onScreen("97", alone), false);
  assert.equal(await onScreen("8 96", alone), false);
  reads = 0;
  await onScreen("Total of all rows", alone);
  assert.equal(reads, 1);
});

test("each service's own numbers add up, and missing ones stay missing", () => {
  const openrouter = {
    usage: {
      prompt_tokens: 1000,
      completion_tokens: 20,
      prompt_tokens_details: { cached_tokens: 800 },
      cost: 0.001,
    },
  };
  assert.deepEqual(usageOf(openrouter), {
    in: 1000,
    out: 20,
    cached: 800,
    cost: 0.001,
  });
  assert.equal(usageOf({ choices: [] }), null);
  assert.equal(usageOf(null), null);
  const ai = { requests: 0 };
  meter(ai)(openrouter);
  // Anthropic says what went in first, and what came out at the end.
  const claude = meter(ai);
  claude({
    message: {
      usage: {
        input_tokens: 50,
        cache_read_input_tokens: 900,
        output_tokens: 1,
      },
    },
  });
  claude({ usage: { output_tokens: 30 } });
  meter(ai)({ response: { usage: { input_tokens: 10, output_tokens: 5 } } });
  // This one failed, or the service said nothing.
  meter(ai)({ usage: null });
  assert.deepEqual(ai, {
    requests: 4,
    reported: 3,
    in: 1960,
    out: 55,
    cached: 1700,
    cost: 0.001,
  });
});

test("a paused task goes on as one task, and a late report still counts", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-history-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "history.json");
  const history = new History(file);
  history.begin("Book a table", "act");
  const { at } = history.current;
  history.step({ action: "open", text: "edge" })();
  const report = history.spends();
  history.end("paused");
  report({ usage: { prompt_tokens: 7, completion_tokens: 3 } });
  assert.equal(new History(file).list[0].ai.in, 7);
  history.resume(at);
  assert.equal(history.list.length, 0);
  history.step({ action: "press", text: "enter" })();
  history.spends();
  history.end("done");
  const [task] = new History(file).list;
  assert.equal(task.steps.length, 2);
  assert.equal(task.how, "done");
  assert.equal(task.ai.requests, 2);
  assert.equal(task.from, undefined);
  // Without a task there's nothing to add to.
  assert.doesNotThrow(() => history.spends()({ usage: {} }));
});

test("the reader looks at every part of a picture and drops what an edge cuts", async () => {
  const seen = [];
  const engine = {
    loadImage: (image) => seen.push(image),
    getTextBoxes: () => {
      const { width } = seen.at(-1);
      return [
        { text: "96", confidence: 0.9, rect: { left: 50, right: 90 } },
        {
          text: "19",
          confidence: 0.9,
          rect: { left: width - 30, right: width },
        },
        { text: "x", confidence: 0.3, rect: { left: 50, right: 90 } },
      ];
    },
    clearImage() {},
  };
  const [width, height] = [1280, 720];
  const data = new Uint8ClampedArray(width * height * 4);
  const words = await run(
    { data, width, height, whole: true, closer: true },
    async () => engine,
  );
  assert.equal(seen.length, 49);
  // Together the parts cover all of it.
  assert.equal(words.length, 49);
  assert.deepEqual([...new Set(textsOf(words))], ["96"]);
  assert.equal(textsOf(words).length, 49);
});
