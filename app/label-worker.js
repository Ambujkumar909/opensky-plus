// Look for white UI text on a colored surface. Runs in an isolated worker that
// stays alive between requests. Never download the engine or model.
const { parentPort } = require("node:worker_threads");
const { readFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { gunzipSync } = require("node:zlib");

function mask({ data, width: w, height: h }) {
  // A summed-area table gives a constant-time local contrast check per pixel.
  const stride = w + 1;
  const sum = new Uint32Array(stride * (h + 1));
  const gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        k = i * 4;
      // Electron's native image bitmap uses BGRA on little-endian desktops.
      gray[i] = (data[k] + data[k + 1] * 6 + data[k + 2] * 3) / 10;
      row += gray[i];
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
    }
  }
  const radius = 16;
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - radius),
      bottom = Math.min(y + radius, h);
    const a = top * stride,
      b = bottom * stride;
    for (let x = 0; x < w; x++) {
      const left = Math.max(0, x - radius),
        right = Math.min(x + radius, w);
      const mean =
        (sum[b + right] - sum[b + left] - sum[a + right] + sum[a + left]) /
        ((right - left) * (bottom - top));
      const i = y * w + x;
      const ink = gray[i] > 194 && gray[i] > mean + 33 && mean < 165;
      data.fill(ink ? 0 : 255, i * 4, i * 4 + 3);
    }
  }
}

let engine;
let loading;

async function createEngine() {
  const { createOCREngine, supportsFastBuild } = await import("tesseract-wasm");
  const wasm = supportsFastBuild()
    ? "tesseract-core.wasm"
    : "tesseract-core-fallback.wasm";
  const instance = await createOCREngine({
    wasmBinary: readFileSync(
      join(dirname(require.resolve("tesseract-wasm")), wasm),
    ),
  });
  try {
    instance.loadModel(
      gunzipSync(
        readFileSync(
          require.resolve("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"),
        ),
      ),
    );
    instance.setVariable("tessedit_pageseg_mode", "11");
    return instance;
  } catch (error) {
    instance.destroy();
    throw error;
  }
}

function getEngine(create = createEngine) {
  if (engine) return Promise.resolve(engine);
  if (!loading) {
    loading = create().then(
      (instance) => {
        engine = instance;
        loading = null;
        return instance;
      },
      (error) => {
        loading = null;
        throw error;
      },
    );
  }
  return loading;
}

function resetEngine() {
  const instance = engine;
  engine = null;
  try {
    instance?.destroy();
  } catch {}
}

// Run one OCR job against a reused engine. The loaded model survives across
// jobs; the image and its OCR results are released as soon as the boxes have
// been read. The engine getter is injectable so tests can use a fake engine.
async function run(job, get = getEngine) {
  let instance;
  try {
    instance = await get();
  } catch {
    return [];
  }
  let words = [];
  try {
    if (!job.whole) mask(job);
    for (const part of job.closer ? partsOf(job) : [job]) {
      const { data, width, height } = part;
      instance.loadImage({ data, width, height });
      const found = instance.getTextBoxes("word");
      if (!job.closer) words = found;
      else words.push(...found.filter((word) => inside(word, part)));
    }
  } catch {
    resetEngine();
    words = [];
  } finally {
    try {
      instance.clearImage?.();
    } catch {}
  }
  return words;
}

// Parts of a picture that overlap by half, so that every short word is whole
// in one of them.
const part = { width: 320, height: 180 };
function* partsOf({ data, width, height }) {
  const steps = (length, size) =>
    Array.from(
      { length: Math.max(1, Math.ceil((2 * length) / size) - 1) },
      (_, i) => (i * size) / 2,
    );
  let number = 0;
  for (const top of steps(height, part.height))
    for (const left of steps(width, part.width)) {
      const w = Math.min(part.width, width - left);
      const h = Math.min(part.height, height - top);
      const cut = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) {
        const from = ((y + top) * width + left) * 4;
        cut.set(data.subarray(from, from + w * 4), y * w * 4);
      }
      yield { data: cut, width: w, height: h, number: ++number };
    }
}
// “96” at the edge can be the end of “1996”.
function inside(word, { width, number }) {
  word.part = number;
  const { left, right } = word.rect;
  return word.confidence >= 0.6 && left > 3 && right < width - 3;
}

async function handle(job) {
  const words = await run(job).catch(() => []);
  parentPort.postMessage({ id: job.id, words });
}

let queue = Promise.resolve();
parentPort?.on("message", (job) => {
  queue = queue.then(() => handle(job)).catch(() => {});
});

module.exports = { run, handle, getEngine, resetEngine };
