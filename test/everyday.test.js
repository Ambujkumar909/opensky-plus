const test = require("node:test");
const assert = require("node:assert/strict");
const { everyday, judge, report, score } = require("../app/everyday");

const item = (id) => everyday.find((one) => one.id === id);

test("the list has its own names, starts with WhatsApp and names nobody", () => {
  assert.equal(new Set(everyday.map(({ id }) => id)).size, everyday.length);
  assert.ok(everyday.length >= 30);
  assert.deepEqual(
    everyday.slice(0, 2).map(({ text }) => text),
    [
      "Open WhatsApp",
      "Message {person} on WhatsApp in Edge saying this is a test of Jarvis",
    ],
  );
  // Only the one that waits for a name could reach somebody.
  for (const { text } of everyday.slice(2))
    assert.ok(
      !/\b(?:message|send)\b/i.test(text) || /don’t send/.test(text),
      text,
    );
});

test("a result comes from what is there, never from what was said", async () => {
  const onScreen = async (words) => "Display is 96".includes(words);
  assert.equal(await judge(item("sum"), { onScreen }), true);
  assert.equal(
    await judge(item("sum"), {
      said: "The answer is 96",
      onScreen: async () => false,
    }),
    false,
  );
  assert.equal(await judge(item("whatsapp"), { why: "missing" }), true);
  assert.equal(
    await judge(item("whatsapp"), { app: "WhatsApp.Root.exe" }),
    true,
  );
  // The site by itself is exactly what must not happen.
  assert.equal(
    await judge(item("whatsapp"), { app: "msedge.exe", title: "WhatsApp" }),
    false,
  );
  assert.equal(await judge(item("scroll"), {}), null);
  // The flights: a question without a browser in Settings, that one with it.
  const flights = (seen) => judge(item("flights"), seen);
  assert.equal(await flights({ why: "browser", app: "notepad.exe" }), true);
  assert.equal(await flights({ app: "msedge.exe" }), false);
  const own = "msedge.exe";
  assert.equal(await flights({ own, app: "msedge.exe" }), true);
  assert.equal(await flights({ own, app: "chrome.exe" }), false);
  assert.equal(
    await flights({ own, why: "browser", app: "notepad.exe" }),
    false,
  );
});

test("the pass rate counts what was run and nothing else", () => {
  assert.deepEqual(score({}), {
    total: everyday.length,
    run: 0,
    worked: 0,
    percent: null,
    ms: 0,
    requests: 0,
  });
  const results = {
    whatsapp: { ok: true, ms: 1000, requests: 0 },
    sum: { ok: false, ms: 3000, requests: 2, said: "Paused" },
    notepad: { ok: true, ms: 500, ears: "tinyasr", heard: "Open notepad" },
    edge: { ok: false, ms: 1, requests: 1, ears: "whisper", heard: "" },
    // Waits for the person's answer.
    scroll: { ok: null, ms: 100, requests: 0 },
  };
  const all = score(results);
  assert.deepEqual(
    [all.run, all.worked, all.percent, all.ms, all.requests],
    [4, 2, 50, 1125, 3],
  );
  const text = report(results, "Jarvis 1");
  assert.match(text, /Worked: 2 of 4 run/);
  assert.match(
    text,
    /FAILED \| Open Calculator and work out 12 times 8 \| 3\.0 s \| 2 requests.*Paused/,
  );
  assert.match(text, /not run \| Scroll down/);
  assert.match(text, /Open Notepad \(spoken\) .*tinyasr heard: Open notepad/);
  assert.match(text, /Open Edge \(spoken\) .*whisper heard: nothing/);
});
