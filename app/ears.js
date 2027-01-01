// Speech models that people can add to the one Jarvis brings. Each is a pinned
// download, and after that nothing leaves this computer to turn speech into
// text. The choice and its states follow Freefall's Models on this Mac
// (LocalSpeechModel, SpeechInstall and local_speech.py, MIT, see NOTICE.md).
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { download } = require("./download");
const { WhisperServer } = require("./whisper");

const from = (repository, revision) => (file, size, digest) => ({
  name: file,
  size,
  digest,
  url: `https://huggingface.co/${repository}/resolve/${revision}/${file}`,
});
const parakeet = from(
  "csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8",
  "1b9656b62082e659d631466eedad15e7fa75b2e0",
);
const canary = from(
  "csukuangfj/sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr",
  "f938439a315c5bf63dad25f1827af4e095a280dc",
);
const canarySmall = from(
  "csukuangfj/sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8",
  "9077164e0d3dd1d5353743e89ceaa1d3a770838c",
);
const tinyasr = from(
  "TelegramMessenger/TinyASR",
  "688bb321efd4609a4ff1378647faba0a6ce4e48e/models",
);
const whisper = from(
  "ggerganov/whisper.cpp",
  "5359861c739e955e79d9a303bcbc70fb988958b1",
);
const models = {
  tinyasr: {
    files: [
      tinyasr(
        "silero_vad.onnx.gz",
        1936861,
        "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13",
      ),
      tinyasr(
        "tinylid.bin.gz",
        3877996,
        "40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876",
      ),
      tinyasr(
        "en-ru-uk.tzf.gz",
        33400935,
        "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53",
      ),
      tinyasr(
        "hi-mr-ur.tzf.gz",
        31845582,
        "e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed",
      ),
    ],
    // It knows more, and these are the ones that were tried here.
    languages: "auto en hi",
  },
  parakeet: {
    files: [
      parakeet(
        "tokens.txt",
        93939,
        "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d",
      ),
      parakeet(
        "decoder.int8.onnx",
        11845274,
        "0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5",
      ),
      parakeet(
        "joiner.int8.onnx",
        6355277,
        "cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98",
      ),
      parakeet(
        "encoder.int8.onnx",
        653312901,
        "75746d7d8c3c386eb12e4a853f97bc821c577f2635aba078777ed3466c5dfd2f",
      ),
    ],
    // It finds out which of these it hears.
    languages:
      "auto bg hr cs da nl en et fi fr de el hu it lv lt mt pl pt ro sk sl es sv ru uk",
  },
  canary: {
    // The small encoder can invent words on processors without VNNI, so this
    // one is the full encoder with the small decoder, as in Freefall.
    files: [
      canary(
        "tokens.txt",
        53555,
        "2dae6fc7815f9640645e0c765522b278ee0cef49b482d91f6913e334628d3e77",
      ),
      canarySmall(
        "decoder.int8.onnx",
        74437848,
        "e41a2ab9c0c2fe81a1e8ade5a45fb02a74bc4db7d1f91b89a54a25e2cf79cba2",
      ),
      canary(
        "encoder.onnx",
        461454900,
        "7b43326c56fe621e6fa9c1e876bd8bc912aa5e1d934b6695a329466ebbf9ca3f",
      ),
    ],
    languages: "auto en fr de es",
  },
  small: {
    files: [
      whisper(
        "ggml-small-q5_1.bin",
        190085487,
        "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
      ),
    ],
  },
  turbo: {
    files: [
      whisper(
        "ggml-large-v3-turbo-q5_0.bin",
        574041195,
        "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2",
      ),
    ],
  },
};
const totalOf = ({ files }) => files.reduce((sum, { size }) => sum + size, 0);

const stopped = () => Error("The speech model stopped.");
// A reader in a process of its own: the library ends its whole process when
// something is wrong with a model. It answers in place of a Whisper server.
class Reader {
  constructor(
    folder,
    id,
    { fork, own = () => "en", patience = 30000, language = "en", library },
  ) {
    Object.assign(this, { folder, id, fork, own, patience });
    Object.assign(this, { language, library });
    this.waiting = new Map();
    this.next = 0;
  }
  start() {
    if (this.closed) return Promise.reject(Error("Jarvis is closing."));
    this.starting ??= this.launch().catch((error) => {
      this.starting = null;
      throw error;
    });
    return this.starting;
  }
  async launch() {
    const child = (this.child = this.fork(
      path.join(__dirname, "ears-worker.js"),
      [this.id, this.folder, ...(this.library ? [this.library] : [])],
    ));
    child.on("message", ({ id, text, error }) => {
      const asked = this.waiting.get(id);
      this.waiting.delete(id);
      if (error) asked?.reject(Error(error));
      else asked?.resolve(text);
    });
    child.once("exit", () => {
      if (this.child !== child) return;
      this.drop();
    });
    // Half a second of silence loads everything before anyone speaks.
    const began = performance.now();
    await this.ask(
      Buffer.alloc(16000),
      16000,
      this.told(this.language),
      AbortSignal.timeout(60000),
    );
    this.inferenceMs = Math.min(300, performance.now() - began);
    return this.id;
  }
  ask(pcm, rate, language, signal) {
    const { child } = this;
    if (!child) return Promise.reject(stopped());
    const id = this.next++;
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const give = () => {
        this.waiting.delete(id);
        reject(signal.reason);
      };
      signal.addEventListener("abort", give, { once: true });
      const done = (end) => (value) => {
        signal.removeEventListener("abort", give);
        end(value);
      };
      this.waiting.set(id, { resolve: done(resolve), reject: done(reject) });
      child.postMessage({ id, pcm, rate, language });
    });
  }
  // Canary can’t find out by itself.
  told(language) {
    return language === "auto" && this.id === "canary" ? this.own() : language;
  }
  // A mono PCM16 WAV file, as the app makes it.
  async hear(audio, language, signal) {
    const limit = AbortSignal.timeout(this.patience);
    const began = performance.now();
    try {
      const text = await this.ask(
        audio.subarray(44),
        audio.readUInt32LE(24),
        this.told(language),
        AbortSignal.any([signal, limit]),
      );
      this.inferenceMs = performance.now() - began;
      return text;
    } catch (error) {
      // Stuck, so the next request starts a new one.
      if (limit.aborted && !signal.aborted) this.stop();
      throw error;
    }
  }
  stop() {
    const { child } = this;
    this.drop();
    child?.kill();
  }
  drop() {
    this.child = this.starting = null;
    for (const { reject } of this.waiting.values()) reject(stopped());
    this.waiting.clear();
  }
  close() {
    this.closed = true;
    this.stop();
  }
}

class Ears {
  // `whisper` is the folder with Jarvis's own speech server, and `library` the
  // file with TinyASR, where they exist.
  constructor({
    folder,
    fork,
    whisper,
    library,
    changed = () => {},
    get = download,
    has = (id) =>
      id === "tinyasr" ? !!library : id !== "small" || !whisper?.smallModel,
    ...options
  }) {
    Object.assign(this, { folder, fork, whisper, library, changed });
    Object.assign(this, { get, has, options });
    this.failed = {};
  }
  supported(id) {
    if (!Object.hasOwn(models, id) || !this.has(id)) return false;
    return models[id].languages ? !!this.fork : !!this.whisper;
  }
  place(id) {
    return path.join(this.folder, id);
  }
  // Each file was checked before it got its name.
  complete(id) {
    return (
      this.supported(id) &&
      models[id].files.every(
        ({ name, size }) =>
          fs.statSync(path.join(this.place(id), name), {
            throwIfNoEntry: false,
          })?.size === size,
      )
    );
  }
  understands(id, language) {
    const { languages } = models[id];
    return !languages || languages.split(" ").includes(language);
  }
  state() {
    return Object.entries(models)
      .filter(([id]) => this.supported(id))
      .map(([id, model]) => ({
        id,
        total: totalOf(model),
        phase:
          this.job?.id === id
            ? "getting"
            : this.complete(id)
              ? "ready"
              : (this.failed[id] ?? "missing"),
        done: this.job?.id === id ? this.job.done : 0,
      }));
  }
  // One at a time. Resolves to whether it's here now.
  async install(id) {
    if (this.job || !this.supported(id) || this.complete(id)) return false;
    delete this.failed[id];
    const controller = new AbortController();
    const job = (this.job = { id, done: 0, controller });
    this.changed();
    let before = 0,
      last = 0;
    try {
      for (const file of models[id].files) {
        await this.get(file, path.join(this.place(id), file.name), {
          signal: controller.signal,
          progress: (done) => {
            job.done = before + done;
            if (Date.now() - last < 250) return;
            last = Date.now();
            this.changed();
          },
        });
        before += file.size;
      }
    } catch (error) {
      if (error.kind !== "cancelled") this.failed[id] = error.kind || "failed";
    }
    this.job = null;
    this.changed();
    return this.complete(id);
  }
  cancel() {
    this.job?.controller.abort();
  }
  async remove(id) {
    if (!Object.hasOwn(models, id) || this.job?.id === id) return;
    if (this.active?.id === id) this.stop();
    // Windows can hold a file for a moment after its program ended.
    for (let left = 5; ;) {
      try {
        fs.rmSync(this.place(id), { recursive: true, force: true });
        break;
      } catch (error) {
        if (!--left) throw error;
        await delay(200);
      }
    }
    delete this.failed[id];
    this.changed();
  }
  // What turns speech into text now: the chosen model where it's here and
  // knows the language, or else null for the one that Jarvis brings.
  choose(id, language) {
    const wanted =
      id && this.complete(id) && this.understands(id, language) ? id : null;
    if (this.active?.id === wanted) return this.active.engine;
    this.stop();
    if (!wanted) return null;
    const engine = models[wanted].languages
      ? new Reader(this.place(wanted), wanted, {
          fork: this.fork,
          language,
          ...(wanted === "tinyasr" && { library: this.library }),
          ...this.options,
        })
      : new WhisperServer(this.whisper.dir, {
          ...this.whisper.settings,
          weights: {
            dir: this.place(wanted),
            file: models[wanted].files[0].name,
            small: wanted === "small",
          },
        });
    this.active = { id: wanted, engine };
    return engine;
  }
  stop() {
    this.active?.engine.close();
    this.active = null;
  }
  close() {
    this.cancel();
    this.stop();
  }
}
module.exports = { Ears, Reader, models, totalOf };
