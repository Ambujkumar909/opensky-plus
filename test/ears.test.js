const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { EventEmitter } = require("node:events");
const { fork } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Ears, Reader, models, totalOf } = require("../app/ears");
const { WhisperServer } = require("../app/whisper");
const {
  usePackagedWhisper,
  canPreviewSpeech,
  readBy,
  ready,
  transcribe,
} = require("../app/local-services");
const tinyasr = require("../app/tinyasr");
const { at16k, isHindi } = tinyasr;
const { wave } = require("../app/speech");
const { spokenStop } = require("../app/languages");
const { setOption } = require("../app/options");

const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-ears-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
// A process that hears what `hear` says.
class Child extends EventEmitter {
  constructor(hear) {
    super();
    this.hear = hear;
    this.got = [];
  }
  postMessage(message) {
    this.got.push(message);
    const reply = this.hear(message, this.got.length);
    if (reply !== undefined)
      setImmediate(() => this.emit("message", { id: message.id, ...reply }));
  }
  kill() {
    this.killed = true;
    setImmediate(() => this.emit("exit", 0));
  }
}
const fake = (hear) => {
  const children = [];
  return {
    children,
    fork: () => {
      const child = new Child(hear);
      children.push(child);
      return child;
    },
  };
};
const live = () => new AbortController().signal;
const clip = (ms = 500) =>
  Buffer.from(wave(Buffer.alloc(ms * 32), 16000).split(",")[1], "base64");
// Files of the right size without their bytes.
const pretend = (ears, id) => {
  for (const { name, size } of models[id].files) {
    const file = path.join(ears.place(id), name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.closeSync(fs.openSync(file, "w"));
    fs.truncateSync(file, size);
  }
};

test("every model is pinned to exact files", () => {
  assert.deepEqual(Object.keys(models), [
    "parakeet",
    "canary",
    "small",
    "turbo",
  ]);
  for (const { files } of [...Object.values(models), { files: tinyasr.models }])
    for (const { name, size, digest, url } of files) {
      assert.match(digest, /^[0-9a-f]{64}$/);
      assert.ok(size > 1000);
      assert.match(
        url,
        /^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\/(?:models\/)?[\w.-]+$/,
      );
      assert.ok(url.endsWith("/" + name));
    }
  assert.throws(() => setOption({}, "speechModel", "constructor"));
  assert.throws(() => setOption({}, "speechModel", "../x"));
  assert.equal(setOption({}, "speechModel", "turbo").speechModel, "turbo");
});
test("a reader answers each clip, whatever order, and stops for nobody else", async () => {
  const held = [];
  const { fork, children } = fake(({ id }, nth) => {
    if (nth === 1) return { text: "" };
    held.push(id);
  });
  const reader = new Reader("/models", "parakeet", { fork });
  await reader.start();
  assert.equal(await reader.start(), "parakeet");
  assert.equal(children.length, 1);
  const stop = new AbortController();
  const [a, b, c] = [
    reader.hear(clip(), "en", live()),
    reader.hear(clip(), "de", stop.signal),
    reader.hear(clip(), "auto", live()),
  ];
  stop.abort(Error("Stopped"));
  await assert.rejects(b, /Stopped/);
  children[0].emit("message", { id: held[2], text: "third" });
  children[0].emit("message", { id: held[1], text: "late" });
  children[0].emit("message", { id: held[0], text: "first" });
  assert.deepEqual(await Promise.all([a, c]), ["first", "third"]);
  assert.equal(children[0].got[1].rate, 16000);
  assert.equal(children[0].got[1].pcm.length, 16000);
  assert.equal(children[0].got[3].language, "auto");
  await assert.rejects(reader.hear(clip(), "en", stop.signal), /Stopped/);
  reader.close();
  await assert.rejects(reader.start(), /closing/);
});
test("only Canary is told which language Automatic is", async (t) => {
  for (const [id, told] of [
    ["canary", "fr"],
    ["tinyasr", "auto"],
  ]) {
    const { fork, children } = fake(() => ({ text: "" }));
    const reader = new Reader("/m", id, {
      fork,
      own: () => "fr",
      language: "auto",
    });
    t.after(() => reader.close());
    await reader.hear(clip(), "auto", (await reader.start(), live()));
    // The quiet first clip loads what the next ones need.
    assert.deepEqual(
      children[0].got.map(({ language }) => language),
      [told, told],
    );
  }
});
test("sound at any rate becomes 16 kHz, with quiet at both ends", () => {
  const tone = (hz, rate) =>
    Float32Array.from({ length: rate }, (_, i) =>
      Math.sin((2 * Math.PI * hz * i) / rate),
    );
  const loud = (samples) =>
    Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
  for (const rate of [16000, 24000, 48000]) {
    const out = at16k(tone(440, rate), rate);
    assert.equal(out.length, 16000 * 1.6);
    assert.equal(loud(out.subarray(0, 4700)), 0);
    assert.equal(loud(out.subarray(-4700)), 0);
    const want = tone(440, 16000);
    for (let i = 100; i < 15900; i++)
      assert.ok(Math.abs(out[i + 4800] - want[i]) < 0.01, `${rate} at ${i}`);
  }
  // What 16 kHz can't carry must not come back as another tone.
  assert.ok(
    loud(at16k(tone(11000, 24000), 24000).subarray(5000, 20000)) < 0.01,
  );
});
test("a crash or a clip that takes too long ends only that clip", async () => {
  let mute = false;
  const { fork, children } = fake(() => (mute ? undefined : { text: "ok" }));
  const reader = new Reader("/m", "canary", { fork, patience: () => 30 });
  await reader.start();
  mute = true;
  const alive = setTimeout(() => {}, 5000);
  const lost = reader.hear(clip(), "en", live());
  children[0].emit("exit", 1);
  await assert.rejects(lost, /stopped/);
  mute = false;
  await reader.start();
  mute = true;
  await assert.rejects(reader.hear(clip(), "en", live()));
  assert.ok(children[1].killed);
  mute = false;
  await reader.start();
  assert.equal(await reader.hear(clip(), "en", live()), "ok");
  assert.equal(children.length, 3);
  clearTimeout(alive);
  reader.close();
});
test("speech goes through the chosen model, and its noise isn’t a request", async (t) => {
  const said = ["Scroll down.", "[Music]", "Thank you."];
  const { fork } = fake((_, nth) => ({ text: nth === 1 ? "" : said.shift() }));
  const reader = new Reader("/m", "parakeet", { fork });
  usePackagedWhisper(reader);
  t.after(() => usePackagedWhisper(null));
  const hear = () =>
    transcribe(
      wave(Buffer.alloc(16000), 16000),
      () => assert.fail("nothing is sent"),
      live(),
      "en",
    );
  assert.equal(await hear(), "Scroll down");
  assert.equal(await hear(), "");
  assert.equal(await hear(), "");
  assert.equal(canPreviewSpeech(1000), true);
  reader.child.emit("exit", 1);
  const { fork: broken } = fake((_, nth) =>
    nth === 1 ? { text: "" } : { error: "bad" },
  );
  reader.fork = broken;
  await assert.rejects(hear(), /Voice stopped unexpectedly/);
  reader.close();
});
test("models arrive one at a time, can be stopped, kept and removed", async (t) => {
  const folder = temp(t);
  let release;
  const got = [];
  const ears = new Ears({
    folder,
    fork: () => {},
    get: async (file, place, { signal, progress }) => {
      got.push(file.name);
      progress(1);
      if (release)
        await new Promise((resolve, reject) => {
          release.push(resolve);
          signal.addEventListener("abort", () =>
            reject(Object.assign(Error("x"), { kind: "cancelled" })),
          );
        });
      fs.mkdirSync(path.dirname(place), { recursive: true });
      fs.closeSync(fs.openSync(place, "w"));
      fs.truncateSync(place, file.size);
      progress(file.size);
    },
  });
  // Without a Whisper program here only two can run.
  assert.deepEqual(
    ears.state().map(({ id, phase }) => [id, phase]),
    [
      ["parakeet", "missing"],
      ["canary", "missing"],
    ],
  );
  assert.equal(await ears.install("turbo"), false);
  assert.equal(await ears.install("constructor"), false);
  release = [];
  const first = ears.install("parakeet");
  assert.equal(await ears.install("canary"), false);
  assert.equal(ears.state()[0].phase, "getting");
  await ears.remove("parakeet");
  assert.equal(ears.state()[0].phase, "getting");
  ears.cancel();
  assert.equal(await first, false);
  assert.equal(ears.state()[0].phase, "missing");
  release = null;
  assert.equal(await ears.install("parakeet"), true);
  assert.deepEqual(ears.state()[0], {
    id: "parakeet",
    total: totalOf(models.parakeet),
    phase: "ready",
    done: 0,
  });
  ears.get = async () => {
    throw Object.assign(Error("x"), { kind: "space" });
  };
  assert.equal(await ears.install("canary"), false);
  assert.equal(ears.state()[1].phase, "space");
  await ears.remove("../parakeet");
  assert.ok(ears.complete("parakeet"));
  await ears.remove("parakeet");
  assert.ok(!fs.existsSync(ears.place("parakeet")));
});
test("the chosen model counts only when it’s whole and knows the language", (t) => {
  const { fork } = fake(() => ({ text: "" }));
  const whisper = new WhisperServer("/programs", {
    platform: "win32",
    arch: "x64",
  });
  const ears = new Ears({ folder: temp(t), fork, whisper });
  t.after(() => ears.close());
  assert.equal(ears.choose("parakeet", "en"), null);
  pretend(ears, "parakeet");
  const reader = ears.choose("parakeet", "en");
  assert.ok(reader instanceof Reader);
  assert.equal(ears.choose("parakeet", "auto"), reader);
  // Hindi goes to the model that comes with Jarvis.
  assert.equal(ears.choose("parakeet", "hi"), null);
  assert.ok(reader.closed);
  assert.equal(ears.choose("parakeet", null), null);
  fs.truncateSync(path.join(ears.place("parakeet"), "tokens.txt"), 5);
  assert.equal(ears.choose("parakeet", "en"), null);
  for (const [id, small] of [
    ["small", true],
    ["turbo", false],
  ]) {
    pretend(ears, id);
    const server = ears.choose(id, "hi");
    assert.equal(server.smallModel, small);
    assert.equal(server.dir, "/programs");
    assert.equal(server.folder(), ears.place(id));
    assert.ok(server.args(1, "/x").includes(models[id].files[0].name));
  }
  assert.equal(whisper.smallModel, false);
  // An Apple silicon Mac already brings Small.
  const mac = new Ears({
    folder: ears.folder,
    fork,
    whisper: new WhisperServer("/p", { platform: "darwin", arch: "arm64" }),
  });
  assert.deepEqual(
    mac.state().map(({ id }) => id),
    ["parakeet", "canary", "turbo"],
  );
});
test("TinyASR comes first where it's whole, for English and Hindi only", (t) => {
  const { fork } = fake(() => ({ text: [""] }));
  const folder = temp(t);
  let home = "en";
  const open = () => {
    const ears = new Ears({ folder, fork, tinyasr: folder, home: () => home });
    t.after(() => ears.close());
    return ears;
  };
  assert.equal(open().choose("", "en"), null);
  for (const name of tinyasr.filesFor()) {
    const size = tinyasr.models.find((model) => model.name === name)?.size;
    fs.writeFileSync(path.join(folder, name), "");
    fs.truncateSync(path.join(folder, name), size ?? 1);
  }
  const ears = open();
  for (const language of ["auto", "en", "hi"])
    assert.equal(ears.choose("", language).id, "tinyasr");
  assert.equal(ears.choose("", "fr"), null);
  // On a French computer, Automatic most likely hears French.
  home = "fr";
  assert.equal(ears.choose("", "auto"), null);
  assert.equal(ears.choose("", "hi").id, "tinyasr");
  // The person can go back to Whisper, and nobody can remove TinyASR.
  assert.equal(ears.choose("whisper", "en"), null);
  assert.ok(!ears.state().some(({ id }) => id === "tinyasr"));
  assert.equal(setOption({}, "speechModel", "whisper").speechModel, "whisper");
  fs.truncateSync(path.join(folder, "hi-mr-ur.tzf.gz"), 5);
  assert.equal(open().choose("", "en"), null);
});
test("Hindi letters and the guess decide between two readings", () => {
  const guess = (language, sure) => ({ language, sure });
  assert.ok(isHindi("मुंबई का मौसम", guess("hi", 0.5)));
  assert.ok(!isHindi("Open Chrome", guess("hi", 0.9)));
  // One English word that came out in Hindi letters.
  assert.ok(!isHindi("अप", guess("hi", 0.05)));
  assert.ok(isHindi("नया टैब खोलो।", guess("en", 0.04)));
  assert.ok(!isHindi("नया टैब खोलो", guess("en", 0.6)));
  assert.ok(!isHindi("रुको", null));
});
// What comes back for one clip, from a model that gives these readings.
async function said(t, readings, language = "auto", clip) {
  const { fork } = fake((_, nth) => ({ text: nth === 1 ? [""] : readings }));
  const reader = new Reader("/m", "tinyasr", { fork });
  t.after(() => reader.close());
  usePackagedWhisper(reader);
  t.after(() => usePackagedWhisper(null));
  const sound = wave(Buffer.alloc(16000), 16000);
  return transcribe(sound, assert.fail, live(), language, undefined, clip);
}
test("a second reading counts only as a whole command that Jarvis knows", async (t) => {
  for (const [readings, text] of [
    [["Open sea teams", "Open settings."], "Open settings"],
    [["Open settings", "Open chrome"], "Open settings"],
    [["Brooker", "रुको।"], "रुको"],
    [["", "रुको"], "रुको"],
    // A noise, and words that type or that nobody knows.
    [["", "Open chrome"], ""],
    [["Tie pallow", "Type hello"], "Tie pallow"],
    [["Find flights", "Find lights"], "Find flights"],
    [["[Music]", "Thank you."], ""],
  ])
    assert.equal(await said(t, readings), text, readings.join(" / "));
});
test("either reading can refuse, and only the first can allow", async (t) => {
  const { Answer, spokenAnswer } = require("../app/controls/answer");
  assert.ok(Answer);
  const words = { yes: "Send", no: "Don’t send" };
  for (const [readings, answer] of [
    [["Allow", "अलाउ"], true],
    [["Allow.", "Allow"], true],
    [["Allow", "No."], false],
    [["Hello", "Allow"], null],
    [["Hello", "Stop"], false],
    [["Send", "Send the other one"], true],
    [["", "Allow"], null],
  ]) {
    let first;
    const clip = {
      useFirstReading: (text) => (first = spokenAnswer(text, words)) === false,
    };
    const result = spokenAnswer(await said(t, readings, "auto", clip), words);
    // As the question itself decides it.
    const given = first === undefined || first === result ? result : null;
    assert.equal(given, answer, readings.join(" / "));
  }
});
// Whisper, as far as a request can tell.
const second = () => {
  const spare = {
    asked: 0,
    start: async () => (spare.asked++, "http://127.0.0.1:1"),
  };
  return spare;
};
const whisperSays = (text) => async () =>
  Response.json({ text, language: "en", segments: [] });
test("Whisper hears the same words when TinyASR fails, in every way it can", async (t) => {
  t.after(() => usePackagedWhisper(null));
  const sound = wave(Buffer.alloc(16000), 16000);
  const hear = (signal = live(), text = "Stop") =>
    transcribe(sound, whisperSays(text), signal, "en");
  const alive = setTimeout(() => {}, 20000);
  for (const [name, behave] of Object.entries({
    "no start": () => ({ error: "no model" }),
    "an error": (nth) => (nth === 1 ? { text: [""] } : { error: "bad" }),
    "no answer": (nth) => (nth === 1 ? { text: [""] } : undefined),
    "a crash": (nth, child) => {
      if (nth === 1) return { text: [""] };
      setImmediate(() => child.emit("exit", 3221225477));
    },
  })) {
    const { fork, children } = fake(() => {});
    const reader = new Reader("/m", "tinyasr", {
      patience: () => 30,
      fork: () => {
        const child = fork();
        child.hear = (_, nth) => behave(nth, child);
        return child;
      },
    });
    const spare = second();
    usePackagedWhisper(reader, spare);
    assert.equal(await hear(), "Stop", name);
    assert.equal(readBy(), "whisper", name);
    assert.equal(spare.asked, 1, name);
    // Once more, and from then on nobody waits for it again.
    assert.equal(await hear(), "Stop", name);
    const before = children.length;
    assert.equal(await hear(), "Stop", name);
    assert.equal(children.length, before, name);
    assert.ok(before >= 1 && before <= 2, name);
    reader.close();
  }
  clearTimeout(alive);
});
test("a label for the quiet after Stop doesn’t hide it", async (t) => {
  t.after(() => usePackagedWhisper(null));
  usePackagedWhisper(second());
  const sound = wave(Buffer.alloc(16000), 16000);
  const text = "Stop. Stop. [BLANK_AUDIO]";
  const heard = await transcribe(sound, whisperSays(text), live(), "en");
  assert.ok(spokenStop(heard), heard);
});
test("one failure is forgiven, and a cancelled clip is none", async (t) => {
  t.after(() => usePackagedWhisper(null));
  let bad = false;
  const { fork } = fake(() => (bad ? { error: "bad" } : { text: ["Yes"] }));
  const reader = new Reader("/m", "tinyasr", { fork });
  t.after(() => reader.close());
  const spare = second();
  usePackagedWhisper(reader, spare);
  const sound = wave(Buffer.alloc(16000), 16000);
  const hear = (signal = live()) =>
    transcribe(sound, whisperSays("Whisper"), signal, "en");
  for (let i = 0; i < 3; i++) {
    bad = true;
    assert.equal(await hear(), "Whisper");
    bad = false;
    assert.equal(await hear(), "Yes");
  }
  const stop = new AbortController();
  const given = hear(stop.signal);
  stop.abort(Error("Cancelled"));
  await assert.rejects(given, /Cancelled/);
  assert.equal(spare.asked, 3);
  // Setup and the bar ask whether anything can listen.
  bad = true;
  reader.stop();
  await ready("whisper");
  assert.equal(spare.asked, 4);
});
// With the real files in JARVIS_SPEECH_MODELS, as the check run has them.
// JARVIS_TINYASR is the folder that the installer brings.
const real = process.env.JARVIS_SPEECH_MODELS;
const brought = process.env.JARVIS_TINYASR;
const runs = (file, args) => {
  const child = fork(file, args, {
    serialization: "advanced",
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  child.postMessage = child.send;
  return child;
};
const checked = (folder, files) => {
  for (const { name, digest } of files)
    assert.equal(
      createHash("sha256")
        .update(fs.readFileSync(path.join(folder, name)))
        .digest("hex"),
      digest,
    );
};
for (const id of ["parakeet", "canary"])
  test(`${id} hears a real sentence`, { skip: !real }, async (t) => {
    const audio = fs.readFileSync(path.join(real, "en.wav"));
    checked(path.join(real, id), models[id].files);
    const reader = new Reader(path.join(real, id), id, { fork: runs });
    t.after(() => reader.close());
    await reader.start();
    assert.match(
      await reader.hear(audio, "en", live()),
      /ask what you can do for your country/i,
    );
    assert.equal(await reader.hear(clip(2000), "en", live()), "");
  });
test(
  "tinyasr hears a real sentence, also after its process was killed",
  { skip: !real || !brought },
  async (t) => {
    const audio = fs.readFileSync(path.join(real, "en.wav"));
    checked(brought, tinyasr.models);
    const ears = new Ears({
      folder: temp(t),
      fork: runs,
      tinyasr: brought,
      home: () => "en",
    });
    t.after(() => ears.close());
    const reader = ears.choose("", "auto");
    assert.equal(reader.id, "tinyasr");
    for (const language of ["auto", "en", "hi", "auto"]) {
      await reader.start();
      const began = performance.now();
      const [first, second] = await reader.hear(audio, language, live());
      t.diagnostic(`${language} ${Math.round(performance.now() - began)} ms`);
      assert.match(
        language === "hi" ? second : first,
        /ask what you can do for your country/i,
      );
      assert.equal((await reader.hear(clip(2000), language, live()))[0], "");
      const lost = reader.hear(audio, language, live());
      reader.child.kill("SIGKILL");
      await assert.rejects(lost);
    }
  },
);
