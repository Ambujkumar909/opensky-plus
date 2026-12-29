const test = require("node:test");
const assert = require("node:assert/strict");
const { cloudSpeech, cloudVoices } = require("../app/cloud-voice");
const {
  createCloudVoice,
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

const pcm = (samples) => new Uint8Array(new Int16Array(samples).buffer);
test("OpenAI’s voice gets the words and nothing else, and hands over whole samples", async () => {
  const sent = [];
  const body = (...parts) =>
    new Response(
      new ReadableStream({
        start(controller) {
          for (const part of parts) controller.enqueue(part);
          controller.close();
        },
      }),
    );
  const collect = async (response, options) => {
    const out = [];
    for await (const part of cloudSpeech("Hello", {
      key: "sk-1",
      voice: "nova",
      speed: 1.25,
      signal: new AbortController().signal,
      request: async (url, init) => (sent.push({ url, ...init }), response),
      ...options,
    }))
      out.push(part);
    return out;
  };
  const sound = pcm(Array.from({ length: 5000 }, (_, i) => i));
  const parts = await collect(
    body(
      sound.subarray(0, 4801),
      sound.subarray(4801, 4803),
      sound.subarray(4803),
    ),
  );
  assert.ok(parts.every(({ length }) => length % 2 === 0));
  assert.deepEqual(Buffer.concat(parts), Buffer.from(sound));
  const [{ url, headers, redirect, body: asked }] = sent;
  assert.equal(url, "https://api.openai.com/v1/audio/speech");
  assert.equal(redirect, "error");
  assert.equal(headers.Authorization, "Bearer sk-1");
  assert.deepEqual(JSON.parse(asked), {
    model: "gpt-4o-mini-tts",
    input: "Hello",
    voice: "nova",
    response_format: "pcm",
    speed: 1.25,
  });
  assert.deepEqual(await collect(body()), []);
  assert.deepEqual(await collect(body(new Uint8Array(1))), []);
  await assert.rejects(
    collect(new Response("no", { status: 401 })),
    (error) => {
      assert.match(error.message, /401/);
      assert.doesNotMatch(error.message, /sk-1/);
      return true;
    },
  );
  await collect(body(), { voice: "constructor" });
  assert.equal(JSON.parse(sent.at(-1).body).voice, cloudVoices[0]);
  assert.throws(() => setOption({}, "cloudVoice", "mine"));
  assert.equal(setOption({}, "cloudVoice", "").cloudVoice, "");
});
test("a cloud voice plays in order, stops at once and falls back to one here", async () => {
  let hear, answer;
  const asked = [];
  const started = [];
  class Context {
    currentTime = 0;
    createBuffer = (_, length) => ({
      duration: length / 24e6,
      copyToChannel() {},
    });
    createBufferSource = () => ({
      connect() {},
      start: (at) => started.push(at),
    });
    close = async () => {
      this.closed = true;
    };
  }
  const sky = {
    on: (_, fn) => (hear = fn),
    invoke: (...args) => {
      asked.push(args);
      return args[2]
        ? new Promise((resolve, reject) => (answer = { resolve, reject }))
        : Promise.resolve();
    },
  };
  const spoken = [];
  const changes = [];
  const speaker = createSpeaker({
    synth: {
      getVoices: () => voices,
      speak: (u) => spoken.push(u.text),
      cancel() {},
    },
    Utterance,
    cloud: createCloudVoice({ sky, Context }),
    changed: (on) => changes.push(on),
    wait: 0,
  });
  const say = (text) =>
    speaker.say(text, { cloudVoice: "ash", language: "en", rate: 1.25 });
  assert.equal(say("One"), true);
  assert.deepEqual(asked.at(-1), ["cloudVoice", 1, "One", "ash", 1.25]);
  hear(1, pcm([1, 2, 3]));
  hear(1, pcm([4]));
  hear(7, pcm([4]));
  assert.equal(started.length, 2);
  assert.ok(started[1] > started[0]);
  answer.resolve();
  await soon(120);
  assert.deepEqual(changes, [true, false]);
  assert.deepEqual(spoken, []);
  // Stop, and what still arrives stays silent.
  say("Two");
  const [, id] = asked.at(-1);
  speaker.stop();
  hear(id, pcm([1]));
  assert.equal(started.length, 2);
  assert.equal(asked.at(-1)[2], undefined);
  answer.reject(Error("aborted"));
  await soon();
  assert.deepEqual(spoken, []);
  assert.equal(speaker.speaking(), false);
  // Refused before a sound.
  say("Three");
  answer.reject(Error("401"));
  await soon();
  assert.deepEqual(spoken, ["Three"]);
  assert.equal(speaker.speaking(), true);
  speaker.stop();
  // Nobody chose it.
  speaker.say("Four", { language: "en" });
  assert.deepEqual(spoken, ["Three", "Four"]);
  assert.equal(asked.filter((args) => args[2]).length, 3);
  speaker.stop();
});
