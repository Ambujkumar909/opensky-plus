const { cloudVoices } = require("./cloud-voice");
const { models: speechModels } = require("./ears");
const { languageCode } = require("./languages");
const { pointerMode } = require("./input-guard");
const { modes, paces } = require("./rehearse");

// Settings apply one at a time, as soon as someone changes them. Each has its
// own check, so a window can't store anything else.
const flag = (value) => typeof value === "boolean";
const options = {
  voice: flag,
  autoListen: flag,
  // Goes on listening after a request. Off, each request needs a new press.
  keepListening: flag,
  localVoice: flag,
  // A speech model from app/ears.js, or "" for the one that Jarvis brings.
  // “whisper” is the one that comes with Jarvis, and "" the best of those.
  speechModel: (value) =>
    ["", "whisper"].includes(value) || Object.hasOwn(speechModels, value),
  pace: (value) => typeof value === "string" && Object.hasOwn(paces, value),
  mode: (value) => modes.includes(value),
  shareControls: flag,
  oneWindow: flag,
  automaticUpdates: flag,
  reviewMode: (value) => ["matters", "all", "never"].includes(value),
  speed: (value) => ["", "priority", "ultrafast"].includes(value),
  // Seconds that a question waits. No answer always means no.
  countdown: (value) => Number.isInteger(value) && value >= 1 && value <= 10,
  // The microphone's ID in this profile. An empty one follows the system.
  microphone: (value) => typeof value === "string" && value.length <= 200,
  hideVaults: flag,
  memory: flag,
  history: flag,
  // The helper beside the pointer, also while nothing runs.
  buddy: flag,
  // Other programs on this computer can ask for things. Off until turned on.
  outside: flag,
  // An AI looks at steps that wouldn't ask. It can only add questions.
  secondCheck: flag,
  checkModel: (value) =>
    Object.values(value).every(
      (model) =>
        typeof model === "string" && /^[~a-zA-Z0-9._:/-]{0,160}$/.test(model),
    ),
  buddyFollows: flag,
  // Marks on the screen, and whether the AI's pictures have them.
  draws: flag,
  drawingsSeen: flag,
  pointerPace: (value) => ["slow", "normal", "fast"].includes(value),
  speakReplies: flag,
  speakVoice: (value) => typeof value === "string" && value.length <= 300,
  // One of OpenAI's voices, or "" for a voice on this computer.
  cloudVoice: (value) => value === "" || cloudVoices.includes(value),
  speakRate: (value) => [0.8, 1, 1.25].includes(value),
  pointerMode: (value) => value === pointerMode(value),
  language: (value) =>
    typeof value === "string" && languageCode(value) === value,
  preferences: (value) => typeof value === "string" && value.length <= 3000,
  show: (value) => ["bar", "dock", "both"].includes(value),
  setupStep: (value) =>
    typeof value === "string" && /^[a-z]{1,20}$/.test(value),
};
function setOption(config, name, value) {
  if (!Object.hasOwn(options, name) || !options[name](value))
    throw Error("That setting couldn’t be changed.");
  const next = { ...config, [name]: value };
  // This is their own choice now, so an update leaves it alone.
  if (name === "reviewMode") next.asksLess = true;
  return next;
}
module.exports = { setOption };
