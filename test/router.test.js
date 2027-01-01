const test = require("node:test");
const assert = require("node:assert/strict");
const { LocalCommands, validate, validateModel } = require("../app/commands");
const { complete } = require("../app/complete");
const { recipe } = require("../app/recipes");
const { handOver, plainOnes, route, withoutAI } = require("../app/router");

const windows = (text) => recipe(text, "win32");
const google = "https://www.google.com/search?q=";
const youtube = "https://www.youtube.com/results?search_query=";

test("one sentence that says everything needs no AI", () => {
  for (const [text, expected] of [
    ["Open example.com in Edge", ["open", "https://example.com/", "edge"]],
    ["Open YouTube in Chrome", ["open", "https://www.youtube.com/", "chrome"]],
    [
      "Open Edge and go to example.com",
      ["open", "https://example.com/", "edge"],
    ],
    [
      "Search the web for the weather in Mumbai",
      ["open", google + "the%20weather%20in%20mumbai", undefined],
    ],
    [
      "Look up Priya Sharma online",
      ["open", google + "priya%20sharma", undefined],
    ],
    ["Open Edge and search for cats", ["open", google + "cats", "edge"]],
    [
      "Hey Jarvis, please open YouTube and search for lofi music.",
      ["open", youtube + "lofi%20music", undefined],
    ],
    [
      "Search for C++ & SQL on YouTube",
      ["open", youtube + "c%2B%2B%20%26%20sql", undefined],
    ],
  ]) {
    const { action, text: href, browser, whole } = windows(text) ?? {};
    assert.deepEqual([action, href, browser], expected, text);
    assert.equal(whole, true);
  }
  assert.equal(
    windows("Open the Bluetooth page in Settings").page,
    "bluetooth",
  );
  assert.equal(windows("Open Wi-Fi settings").page, "network-wifi");
  assert.equal(windows("Minimize this window").action, "minimize");
  assert.equal(windows("Pause the video").action, "pause");
  const copy = windows("Select all the text and copy it");
  assert.deepEqual([copy.text, copy.then.text], ["primary+a", "primary+c"]);
});
test("anything more, or anything unclear, goes to the AI", () => {
  for (const text of [
    "Don't pause the video",
    "Pause the video and minimize the window",
    "Pause",
    "Minimize Chrome",
    "Minimize all windows",
    "Select all the text and delete it",
    "Open example.com in an incognito window",
    "Open report.pdf in Edge",
    "Open example.com in Edge and sign in",
    "Open privacy settings",
    "Open WhatsApp and search for Priya",
    "Search my mail for invoices",
    "Search for files on my computer",
    "Search the web",
    "Search the web for this",
    "Search the web for shoes and open the first one",
    "Search the web for shoes, then buy them",
    "Search the web for the text I selected",
    "Search the web for my order",
    "Search for shoes on Amazon",
    "Search the web for how to take a screenshot in Chrome",
    "Search the web for “red shoes”",
    "Play lofi on YouTube",
    "Google it",
    "Google par mat search karo",
    "Search the web for " + "a".repeat(200),
  ])
    assert.equal(windows(text), undefined, text);
  // Only Windows can do these. A search opens in any browser.
  for (const text of [
    "Pause the video",
    "Minimize this window",
    "Open Bluetooth settings",
    "Open example.com in Edge",
  ])
    assert.equal(recipe(text, "darwin"), undefined, text);
  assert.ok(recipe("Search the web for shoes", "linux"));
});
test("older commands come first, and only the app knows the new ones", () => {
  const all = (front, opens) =>
    new LocalCommands(
      () => 0,
      () => front,
      opens,
      true,
    );
  assert.equal(
    new LocalCommands().match("Search the web for shoes"),
    undefined,
  );
  const app = all("notes.exe", ({ name }) => name === "bluetooth settings");
  const text = "Open Bluetooth settings";
  assert.deepEqual(app.match(text), {
    action: "open",
    text: "bluetooth settings",
  });
  // In a terminal, Ctrl+C ends what runs there.
  const copy = "Select all the text and copy it";
  assert.equal(all("notes.exe").match(copy).text, "primary+a");
  for (const front of ["WindowsTerminal.exe", "powershell.exe", null])
    assert.equal(all(front).match(copy), undefined, front);
});
test("a search waits for the rest of the sentence", () => {
  const app = new LocalCommands(
    () => 0,
    () => "notes.exe",
    undefined,
    true,
  );
  assert.equal(complete("Search the web for shoes", app, "auto"), false);
  assert.equal(complete("Select all the text and copy it", app, "auto"), true);
});
test("no AI can ask for steps that only Jarvis does", () => {
  for (const action of ["minimize", "pause"]) {
    assert.ok(validate([{ action }]));
    assert.throws(
      () => validateModel([{ action, effect: "none" }]),
      /Unsupported action/,
    );
  }
});

test("each request goes to the first place that knows it", () => {
  const shortcuts = new LocalCommands(
    () => 0,
    () => null,
    undefined,
    true,
  );
  const to = (text, more) =>
    route(text, { shortcuts, language: "auto", ...more });
  const workflow = (text) => /^run/.test(text) && "ran";
  const numbers = (text) => text === "scroll down" && "numbered";
  assert.deepEqual(to("run it", { workflow, numbers }), {
    to: "workflow",
    result: "ran",
  });
  assert.deepEqual(to("scroll down", { workflow, numbers }), {
    to: "number",
    result: "numbered",
  });
  assert.deepEqual(to("scroll down", { workflow }).steps, [
    { action: "scroll", dy: 600 },
  ]);
  assert.deepEqual(to("find a flight", { workflow, numbers }), { to: "ai" });
  assert.deepEqual(to("press enter", { allow: plainOnes }), { to: "ai" });
  assert.equal(to("scroll down", { allow: plainOnes }).to, "command");
  const { steps } = to("search the web for shoes", { allow: plainOnes });
  assert.equal(steps[0].text, google + "shoes");
});
test("spoken words without an AI: done once, dropped when stale, or handed over", async () => {
  const run = async (text, { stale = () => false, ...more } = {}) => {
    const log = [];
    const client = {
      shortcuts: new LocalCommands(
        () => 0,
        () => "notes.exe",
        undefined,
        true,
      ),
      language: "auto",
      act: async (steps, here) =>
        void log.push([here, steps.map((s) => s.text ?? s.action).join()]),
      done: (said) => log.push(said),
      arm: () => log.push("armed"),
      ...more,
    };
    return [await withoutAI(client, text, stale), log];
  };
  assert.deepEqual(await run("Select all the text and copy it"), [
    true,
    [[true, "primary+a,primary+c"], "Done · Select all the text and copy it"],
  ]);
  assert.deepEqual(await run("scroll down", { stale: () => true }), [
    true,
    [[true, "scroll"]],
  ]);
  assert.deepEqual(await run("find a flight"), [false, []]);
  assert.deepEqual(await run("find a flight", { point: async () => true }), [
    true,
    ["Marked"],
  ]);
  // It couldn't be done here, so the AI looks at the screen.
  assert.deepEqual(await run("scroll down", { act: async () => handOver }), [
    false,
    ["armed"],
  ]);
  await assert.rejects(
    run("scroll down", {
      act: async () => {
        throw Error("Cancelled");
      },
    }),
    /Cancelled/,
  );
});
