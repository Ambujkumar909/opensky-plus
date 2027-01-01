// TinyASR (https://github.com/dkaraush/tinyasr, Apache-2.0, see NOTICE.md),
// unchanged and called through its C interface. Its models are packed, and
// unpacking takes a fraction of a second, so it happens in memory.
const fs = require("node:fs");
const path = require("node:path");
const { gunzipSync } = require("node:zlib");

// Whatever library Jarvis's own build made.
const libraryFile = (platform = process.platform) =>
  ({ win32: "tinyasr.dll", darwin: "libtinyasr.dylib" })[platform] ??
  "libtinyasr.so";
// The installer brings these. `npm run servers` fetches them and compares their
// checksums.
const revision = "688bb321efd4609a4ff1378647faba0a6ce4e48e";
const models = [
  [
    "silero_vad.onnx.gz",
    1936861,
    "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13",
  ],
  [
    "tinylid.bin.gz",
    3877996,
    "40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876",
  ],
  [
    "en-ru-uk.tzf.gz",
    33400935,
    "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53",
  ],
  [
    "hi-mr-ur.tzf.gz",
    31845582,
    "e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed",
  ],
].map(([name, size, digest]) => ({
  name,
  size,
  digest,
  url: `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${revision}/models/${name}`,
}));
const filesFor = (platform) => [
  libraryFile(platform),
  ...models.map(({ name }) => name),
  "LICENSE",
];
const complete = (folder) =>
  filesFor().every((name) => fs.existsSync(path.join(folder, name))) &&
  models.every(
    ({ name, size }) => fs.statSync(path.join(folder, name)).size === size,
  );
const files = { en: "en-ru-uk.tzf.gz", hi: "hi-mr-ur.tzf.gz" };
// It can miss a word that starts or ends with the clip.
const quiet = 0.3;
const threads = 4;
// Which reading of a clip to believe, the one for English or the one for Hindi.
// The second also writes the English words in a Hindi sentence, so Hindi
// letters in it say more than the guess at the language, which is unsure about
// a few words. A command that ends like one in Hindi needs no sure guess.
// Measured on 1,100 recordings in English, Hindi and the two mixed.
const hindi = 0.1;
const english = 0.15;
const asksInHindi =
  /(?:खोलो|खोलिए|करो|कीजिए|जाओ|लो|दो|दीजिए|बताओ|दिखाओ|चलाओ|रोको|रुको|भेजो|लिखो|ढूंढो|ढूँढो|हटाओ|बनाओ)[।.!?]*$/u;
function isHindi(reading, guess) {
  if (!guess || !/\p{Script=Devanagari}/u.test(reading)) return false;
  return guess.language === "hi" && guess.sure >= hindi
    ? true
    : asksInHindi.test(reading) &&
        !(guess.language === "en" && guess.sure > english);
}

// The microphone can run at another rate than the 16 kHz that the models know.
// Each new sample weighs its neighbours, and a lower rate also loses what it
// can't carry. The clip gets its quiet at both ends here.
function at16k(samples, rate) {
  const edge = quiet * 16000;
  const length = Math.ceil((samples.length * 16000) / rate);
  const out = new Float32Array(length + 2 * edge);
  if (rate === 16000) {
    out.set(samples, edge);
    return out;
  }
  const cut = Math.min(1, 16000 / rate);
  const width = Math.ceil(16 / cut);
  // A new sample falls on one of a few places between two old ones.
  const weights = new Map();
  const weigh = (place) =>
    Float32Array.from({ length: 2 * width }, (_, i) => {
      const x = Math.PI * (i + 1 - width - place);
      return (x ? Math.sin(x * cut) / x : cut) * Math.cos(x / width / 2) ** 2;
    });
  for (let i = 0; i < length; i++) {
    const before = Math.floor((i * rate) / 16000);
    const place = (i * rate) % 16000;
    if (!weights.has(place)) weights.set(place, weigh(place / 16000));
    const around = weights.get(place);
    let sum = 0;
    for (let k = 0; k < around.length; k++)
      sum += (samples[before + k + 1 - width] ?? 0) * around[k];
    out[edge + i] = sum;
  }
  return out;
}
function open(folder, library) {
  const koffi = require("koffi");
  const lib = koffi.load(library);
  const load = lib.func(
    "void *tinyasr_load(const uint8_t *, size_t, const uint8_t *, size_t, _Out_ uint8_t *, size_t)",
  );
  const setThreads = lib.func("void tinyasr_set_threads(void *, uint32_t)");
  const start = lib.func(
    "void *tinyasr_file_new(void *, const char *, uint32_t, _Out_ uint8_t *, size_t)",
  );
  const push = lib.func(
    "void tinyasr_file_push(void *, const float *, size_t)",
  );
  const finish = lib.func("void tinyasr_file_finish(void *)");
  const next = lib.func("const char *tinyasr_file_next(void *)");
  const free = lib.func("void tinyasr_file_free(void *)");
  const loadGuess = lib.func("void *tinylid_load(const uint8_t *, size_t)");
  const guessThreads = lib.func("void tinylid_set_threads(void *, uint32_t)");
  const setVoice = lib.func(
    "int32_t tinylid_set_vad(void *, const uint8_t *, size_t)",
  );
  const detect = lib.func(
    "int32_t tinylid_detect(void *, const float *, size_t, const char *, _Out_ uint8_t *, size_t, _Out_ float *)",
  );

  const unpack = (name) => gunzipSync(fs.readFileSync(path.join(folder, name)));
  const made = (make) => {
    const why = Buffer.alloc(512);
    const it = make(why, why.length);
    if (!it)
      throw Error(
        why.toString("utf8").split("\0")[0] || "The speech model stopped.",
      );
    return it;
  };
  const voice = unpack("silero_vad.onnx.gz");
  const loaded = {};
  const model = (language) =>
    (loaded[language] ??= made((...why) => {
      const data = unpack(files[language]);
      return load(data, data.length, voice, voice.length, ...why);
    }));
  let guess;
  // Nothing for a sound without speech.
  function languageOf(clip) {
    if (!guess) {
      const data = unpack("tinylid.bin.gz");
      guess = made(() => loadGuess(data, data.length));
      guessThreads(guess, threads);
      setVoice(guess, voice, voice.length);
    }
    const name = Buffer.alloc(32);
    const sure = [0];
    return detect(guess, clip, clip.length, "en,hi", name, 32, sure) === 1
      ? { language: name.toString("latin1", 0, 2), sure: sure[0] }
      : null;
  }
  function read(clip, language) {
    const heard = made((...why) => {
      const own = model(language);
      setThreads(own, threads);
      return start(own, language, 0, ...why);
    });
    try {
      push(heard, clip, clip.length);
      finish(heard);
      let text = "";
      for (let part; (part = next(heard));)
        for (const { text: words, join } of JSON.parse(part))
          text += (join || !text ? "" : " ") + words;
      return text;
    } finally {
      free(heard);
    }
  }
  // Mono sound, from -1 to 1. Gives the reading to believe first, and then the
  // other one, which can still be right about a short command.
  return (samples, rate, language) => {
    const clip = at16k(samples, rate);
    if (language === "en") return [read(clip, "en")];
    const found = languageOf(clip);
    // The first clip is quiet, and loads what the real ones need.
    model("hi");
    // The model for Hindi can write words for a noise. The one for English
    // wrote none for 260 of them.
    if (!found) return [read(clip, "en")];
    const both = [read(clip, "en"), read(clip, "hi")];
    return language === "hi" || isHindi(both[1], found) ? both.reverse() : both;
  };
}
module.exports = {
  open,
  at16k,
  isHindi,
  models,
  filesFor,
  complete,
  libraryFile,
};
