const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createSpeaker,
  pickVoice,
  speakable,
  spokenLanguage,
} = require("../app/speak");
const { setOption } = require("../app/options");

const voice = (voiceURI, lang, extra) => ({
  voiceURI,
  lang,
  name: voiceURI,
  localService: true,
  ...extra,
});
const voices = [
  voice("david", "en-US", { default: true }),
  voice("zira", "en-GB"),
  voice("kalpana", "hi-IN"),
  voice("cloud", "en-US", { localService: false }),
  voice("cloud-ja", "ja-JP", { localService: false }),
];
class Utterance {
  constructor(text) {
    this.text = text;
  }
}
function setup(list = voices, wait = 0) {
  const spoken = [];
  const changes = [];
  let cancels = 0;
  const speaker = createSpeaker({
    synth: {
      getVoices: () => list,
      speak: (u) => spoken.push(u),
      cancel: () => cancels++,
    },
    Utterance,
    changed: (on) => changes.push(on),
    wait,
  });
  return { speaker, spoken, changes, cancels: () => cancels };
}
const soon = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

test("a voice that needs a server is never used", () => {
  assert.equal(pickVoice(voices, "cloud", "en").voiceURI, "david");
  assert.equal(pickVoice(voices, "cloud-ja", "ja"), null);
  // Only a plain yes counts, not a voice that doesn't say.
  assert.equal(
    pickVoice([voice("x", "en", { localService: undefined })], "x", "en"),
    null,
  );
  const { speaker, spoken } = setup([voices[3]]);
  assert.equal(speaker.say("Hello", { language: "en" }), false);
  assert.equal(spoken.length, 0);
  assert.equal(speaker.speaking(), false);
});

test("the voice fits the language of the answer, then the person's choice", () => {
  assert.equal(pickVoice(voices, "zira", "en-US").voiceURI, "zira");
  assert.equal(pickVoice(voices, "zira", "hi").voiceURI, "kalpana");
  assert.equal(pickVoice(voices, "", "en").voiceURI, "david");
  assert.equal(pickVoice(voices, "", "fr"), null);
  assert.equal(pickVoice(voices, "zira", "fr").voiceURI, "zira");
  for (const [text, language, expected] of [
    ["नमस्ते, यह हो गया", "en", "hi"],
    ["Done", "hi-IN", "en"],
    ["終わりました", "en", "ja"],
    ["完成了", "en", "zh"],
    ["끝났어요", "en", "ko"],
    ["Fertig", "de", "de"],
    ["Готово", "uk", "uk"],
    ["Готово", "en", "ru"],
    ["42", "de", "de"],
  ])
    assert.equal(spokenLanguage(text, language), expected, text);
});

test("code, links and marks are not read out, and a long answer is cut", () => {
  assert.equal(
    speakable(
      "**Done.** See [the page](https://a.example/x?y=1)\n- `one`\n```js\nrm()\n```",
    ),
    "Done. See the page one",
  );
  assert.equal(
    speakable("Go to https://www.example.com/a/b?c"),
    "Go to example.com",
  );
  const long = "This is one sentence. ".repeat(80);
  const cut = speakable(long, "The rest is in the bar.");
  assert.ok(cut.length < 640);
  assert.match(cut, /sentence\. The rest is in the bar\.$/);
  assert.ok(speakable("x".repeat(5000), "More.").length < 640);
  assert.equal(speakable("```\ncode"), "");
});

test("speaking ends on Stop, on a new answer and by itself, and says so once", async () => {
  const { speaker, spoken, changes, cancels } = setup();
  assert.equal(speaker.say("One", { language: "en", rate: 1.25 }), true);
  assert.equal(spoken[0].rate, 1.25);
  assert.equal(speaker.speaking(), true);
  speaker.stop();
  speaker.stop();
  assert.equal(cancels(), 1);
  assert.deepEqual(changes, [true, false]);
  // The end of a stopped answer says nothing about the next one.
  speaker.say("Two", { language: "en" });
  spoken[0].onend();
  await soon();
  assert.equal(speaker.speaking(), true);
  spoken[1].onerror();
  await soon();
  assert.equal(speaker.speaking(), false);
  assert.deepEqual(changes, [true, false, true, false]);
});

test("without speech on this computer nothing breaks", () => {
  const speaker = createSpeaker({});
  assert.equal(speaker.say("Hello", { language: "en" }), false);
  speaker.stop();
});

test("only a known speed and a short voice name are kept", () => {
  assert.equal(setOption({}, "speakRate", 0.8).speakRate, 0.8);
  for (const value of [0, 9, "1", null, NaN])
    assert.throws(() => setOption({}, "speakRate", value));
  assert.throws(() => setOption({}, "speakVoice", "x".repeat(301)));
  assert.throws(() => setOption({}, "speakReplies", "yes"));
});
