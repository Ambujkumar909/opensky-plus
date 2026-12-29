// What the pages of the Settings and History windows need around them. In the
// bar, bar.js does this.
const $ = (id) => document.getElementById(id);
let prefs;
const input = document.createElement("input");
const panel = $("bar");
const refresh = () => {};
const closeSheet = () => {};
const stopListening = () => {};
const speaker = globalThis.createSpeaker?.({
  synth: globalThis.speechSynthesis,
  Utterance: globalThis.SpeechSynthesisUtterance,
  cloud: createCloudVoice({ sky, Context: globalThis.AudioContext }),
  changed: () => {},
});
function fail(error) {
  const place = $("settings") || $("detail");
  place.querySelector(".problem")?.remove();
  const text = tr(reason(error));
  place.append(h("p.problem", { role: "alert" }, text));
}
window.addEventListener("keydown", (event) => {
  const { key, metaKey, ctrlKey } = event;
  if (key.toLowerCase() === "w" && (metaKey || ctrlKey)) window.close();
});
