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
const files = {
  en: "en-ru-uk.tzf.gz",
  hi: "hi-mr-ur.tzf.gz",
};
// It can miss a word that starts or ends with the clip.
const quiet = 0.3;
const threads = 4;
// It tells Hindi from English in nearly every sentence, and is less sure about
// one word. English read as Hindi loses more there, so Hindi takes a little
// more than a guess. Measured on 950 recordings in both languages and mixed.
const hindi = 0.1;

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
  const models = {};
  const model = (language) =>
    (models[language] ??= made((...why) => {
      const data = unpack(files[language]);
      return load(data, data.length, voice, voice.length, ...why);
    }));
  let guess;
  // "en", "hi" or nothing for a sound without speech. The model for Hindi also
  // writes the English words in it.
  function languageOf(samples) {
    if (!guess) {
      const data = unpack("tinylid.bin.gz");
      guess = made(() => loadGuess(data, data.length));
      guessThreads(guess, threads);
      setVoice(guess, voice, voice.length);
    }
    const name = Buffer.alloc(32);
    const sure = [0];
    if (detect(guess, samples, samples.length, "en,hi", name, 32, sure) !== 1)
      return;
    return name.toString("latin1", 0, 2) === "hi" && sure[0] >= hindi
      ? "hi"
      : "en";
  }
  // Mono sound, from -1 to 1.
  return (samples, rate, language) => {
    const clip = at16k(samples, rate);
    // The first clip is quiet, and loads what the real ones need.
    if (language !== "en") model("hi");
    const found = language === "en" ? "en" : languageOf(clip);
    // The model for Hindi can write words for a noise. The one for English
    // wrote none for 260, and knows a few short words that were missed here.
    if (!found && language === "hi") return "";
    const spoken = language === "auto" ? (found ?? "en") : language;
    const heard = made((...why) => {
      const own = model(spoken);
      setThreads(own, threads);
      return start(own, spoken, 0, ...why);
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
  };
}
module.exports = { open, at16k, libraryFile };
