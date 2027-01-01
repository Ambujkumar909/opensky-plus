// Turns speech into text with a model on this computer. It runs in a process
// of its own, which never uses the network or keeps the sound.
const path = require("node:path");

const [id, folder, library] = process.argv.slice(2);
const file = (name) => path.join(folder, name);
// More is slower on the computers that Freefall measured.
const numThreads = 4;
const configs = {
  parakeet: () => ({
    transducer: {
      encoder: file("encoder.int8.onnx"),
      decoder: file("decoder.int8.onnx"),
      joiner: file("joiner.int8.onnx"),
    },
    modelType: "nemo_transducer",
  }),
  canary: (language) => ({
    canary: {
      encoder: file("encoder.onnx"),
      decoder: file("decoder.int8.onnx"),
      srcLang: language,
      tgtLang: language,
      usePnc: 1,
    },
  }),
};
const config = (language) => ({
  modelConfig: {
    ...configs[id](language),
    tokens: file("tokens.txt"),
    numThreads,
    provider: "cpu",
  },
});
let tiny;
function read({ pcm, rate, language }) {
  const bytes = Buffer.from(pcm);
  const samples = new Float32Array(bytes.length >> 1);
  for (let i = 0; i < samples.length; i++)
    samples[i] = bytes.readInt16LE(i * 2) / 32768;
  if (id !== "tinyasr") return recognize(samples, rate, language);
  tiny ??= require("./tinyasr").open(folder, library);
  return tiny(samples, rate, language);
}
let recognizer, spoken;
function recognize(samples, sampleRate, language) {
  const { OfflineRecognizer } = require("sherpa-onnx-node");
  if (!recognizer) recognizer = new OfflineRecognizer(config(language));
  // Canary has to be told what it hears.
  else if (id === "canary" && language !== spoken)
    recognizer.setConfig(config(language));
  spoken = language;
  const stream = recognizer.createStream();
  stream.acceptWaveform({ samples, sampleRate });
  recognizer.decode(stream);
  return recognizer.getResult(stream).text;
}
// Electron's own process type has a port. Node's has the process itself.
const port = process.parentPort;
const answer = (message) =>
  port ? port.postMessage(message) : process.send(message);
(port ?? process).on("message", (event) => {
  const { id, ...clip } = port ? event.data : event;
  try {
    answer({ id, text: read(clip) });
  } catch (error) {
    answer({ id, error: error.message });
  }
});
