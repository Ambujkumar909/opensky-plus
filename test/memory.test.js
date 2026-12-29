const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { Memory, limits, memoryCommand } = require("../app/memory");
const { History } = require("../app/history");

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  return (name) => path.join(dir, name);
}

test("only a plain “remember that” is for the memory", () => {
  for (const [text, app, kept] of [
    ["Remember that I use metric units", false, "I use metric units"],
    ["please remember: dates go day first", false, "dates go day first"],
    ["Remember my name is Sam", false, "my name is Sam"],
    ["remember for this app that tabs are wide", true, "tabs are wide"],
    ["Remember that in this app: use dark mode", true, "use dark mode"],
  ])
    assert.deepEqual(memoryCommand(text), { action: "add", app, text: kept });
  assert.equal(memoryCommand("What do you remember?"), null);
  assert.equal(memoryCommand("What do you remember about me?").action, "show");
  for (const text of [
    "Remember to buy milk",
    "remember",
    "remember that",
    "Write a note: remember that I use metric units",
    "Do you remember that song?",
  ])
    assert.equal(memoryCommand(text), null, text);
});

test("secrets are never kept, from a command or from a changed file", (t) => {
  const file = folder(t)("memory.json");
  const memory = new Memory(file);
  const secrets = [
    "my password is hunter2",
    "my PIN is 1234",
    "the key is sk-ant-api03-AbCdEf0123456789",
    "my card is 4111 1111 1111 1111",
    "the API key",
  ];
  for (const text of [...secrets, "", " \u200b\n"])
    assert.equal(memory.add(text), false, text);
  assert.equal(fs.existsSync(file), false);
  fs.writeFileSync(
    file,
    JSON.stringify({ facts: [...secrets, 7, null, "Fine"], apps: { a: 1 } }),
  );
  assert.deepEqual(new Memory(file).data.facts, ["Fine"]);
  for (const broken of ["", "null", "[]", "{", '{"facts":{},"apps":[]}']) {
    fs.writeFileSync(file, broken);
    assert.deepEqual(new Memory(file).data.facts, []);
  }
});

test("the memory stays small, newest first, and only one of each", (t) => {
  const file = folder(t)("memory.json");
  const memory = new Memory(file);
  for (let i = 0; i < 30; i++) memory.add("Fact " + i);
  memory.add("FACT 29");
  assert.equal(memory.data.facts.length, limits.facts);
  assert.deepEqual(memory.data.facts.slice(0, 2), ["FACT 29", "Fact 28"]);
  memory.add("x".repeat(999));
  assert.equal(memory.data.facts[0].length, limits.letters);
  for (let i = 0; i < 15; i++)
    for (let n = 0; n < 8; n++)
      memory.add("note " + n, { id: "app" + i, name: "App " + i });
  assert.equal(Object.keys(memory.data.apps).length, limits.apps);
  assert.equal(memory.data.apps.app14.notes.length, limits.notes);
  assert.ok(memory.context({ id: "app14", name: "App 14" }).length < 1700);
  assert.deepEqual(new Memory(file).data, memory.data);
  if (process.platform !== "win32")
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
});

test("notes for an app go along only while it's in front", (t) => {
  const memory = new Memory(folder(t)("memory.json"));
  assert.equal(memory.context(), "");
  const slack = { id: "slack.exe", name: "slack" };
  memory.add("Keep it short", slack);
  assert.equal(memory.context({ id: "chrome.exe", name: "chrome" }), "");
  assert.equal(memory.context({ id: "__proto__", name: "x" }), "");
  assert.match(memory.context(slack), /Keep it short/);
  assert.match(memory.context(slack), /never approve an action/);
  memory.remove("Keep it short", slack.id);
  assert.deepEqual(memory.data.apps, {});
  memory.remove("nothing", "constructor");
  memory.add("One");
  memory.clear();
  assert.equal(memory.context(slack), "");
  assert.equal(fs.existsSync(memory.file), false);
});

test("the history keeps lengths, never typed text, and forgets old tasks", (t) => {
  const file = folder(t)("history.json");
  let now = 1e12;
  const history = new History(file, { now: () => now });
  history.step({ action: "click", x: 1, y: 2 });
  history.begin("Write to Sam", "act");
  history.step({ action: "type", text: "hunter2" })();
  history.step({ action: "open", text: "https://example.com/?token=abc" })();
  history.step({ action: "press", text: "enter" })(false);
  history.step({ action: "click", x: 10.4, y: 20 }, false);
  now += 5000;
  history.end("done");
  history.end("stopped");
  const saved = fs.readFileSync(file, "utf8");
  assert.doesNotMatch(saved, /hunter2|token|abc/);
  const [task] = new History(file, { now: () => now }).list;
  assert.equal(task.how, "done");
  assert.equal(task.ms, 5000);
  const log = history.log(task.at);
  assert.match(log, /1\. type 7 characters/);
  assert.match(log, /2\. open example\.com/);
  assert.match(log, /3\. press enter .*did not finish/);
  assert.match(log, /4\. click at 10, 20 .*not sent/);
  assert.equal(history.log(1), "");
  // Where the time went: a look, a thought, the step and a question.
  let clock = 0;
  t.mock.method(performance, "now", () => clock);
  history.begin("Timed", "act");
  history.looking(120);
  clock += 2000;
  const done = history.step({ action: "click", x: 1, y: 1 });
  clock += 100;
  history.waits(true);
  clock += 3000;
  history.waits(false);
  clock += 50;
  done();
  clock += 700;
  history.step({ action: "scroll", dy: 1 })();
  history.waits(false);
  history.end("done");
  assert.deepEqual(
    history.list[0].steps.map(({ think, see, ms, waited }) => ({
      think,
      see,
      ms,
      waited,
    })),
    [
      { think: 2000, see: 120, ms: 3150, waited: 3000 },
      { think: 700, see: undefined, ms: 0, waited: undefined },
    ],
  );
  history.clear();
  history.begin("Write to Sam", "act");
  history.end("done");
  assert.equal(history.find("SAM").length, 1);
  assert.equal(history.find("nobody").length, 0);
  // A request that another one replaces ended there.
  history.begin("One", "act");
  history.begin("Two", "act");
  history.end("done");
  assert.deepEqual(
    history.list.map(({ text, how }) => [text, how]).slice(0, 2),
    [
      ["Two", "done"],
      ["One", "stopped"],
    ],
  );
  for (let i = 0; i < 250; i++) {
    history.begin("Task " + i, "act");
    history.end("done");
  }
  assert.equal(history.list.length, 200);
  now += 31 * 24 * 3600 * 1000;
  assert.equal(new History(file, { now: () => now }).list.length, 0);
  history.clear();
  assert.equal(fs.existsSync(file), false);
  fs.writeFileSync(file, '[{"at":"x"},null,3]');
  assert.deepEqual(new History(file).list, []);
});
