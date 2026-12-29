// Reads answers aloud with a voice that is on this computer. A voice that sends
// text to a server is never used, not even when there is no other.
const scripts = [
  [/\p{Script=Devanagari}/gu, "hi"],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/gu, "ja"],
  [/\p{Script=Hangul}/gu, "ko"],
  [/\p{Script=Han}/gu, "zh"],
  [/\p{Script=Arabic}/gu, "ar"],
  [/\p{Script=Hebrew}/gu, "he"],
  [/\p{Script=Cyrillic}/gu, "ru"],
];
// An answer in another script than the chosen language needs its own voice.
function spokenLanguage(text, language) {
  const letters = text.match(/\p{L}/gu)?.length || 0;
  for (const [script, id] of scripts)
    if ((text.match(script)?.length || 0) * 3 > letters)
      return id === "ru" && /^(?:uk|bg|sr|be|mk)/.test(language)
        ? language
        : id;
  return scripts.some(([, id]) => language.startsWith(id)) ? "en" : language;
}
// What is worth hearing. Code and addresses are for reading.
function speakable(text, more = "") {
  const plain = String(text)
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\bhttps?:\/\/(?:www\.)?([^\s/]+)\S*/g, "$1")
    .replace(/^\s*(?:[-*•]|#+|>)\s+/gm, "")
    .replace(/[*_`]+/g, "")
    .replace(/[\p{Cc}\p{Cf}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= 600) return plain;
  const cut = plain.slice(0, 600);
  const end = Math.max(
    ...[". ", "! ", "? ", "。", "！", "？", "। "].map((s) =>
      cut.lastIndexOf(s),
    ),
  );
  return (
    cut.slice(0, end > 200 ? end + 1 : cut.lastIndexOf(" ")) +
    " " +
    more
  ).trim();
}
function localVoices(voices) {
  return voices.filter((voice) => voice.localService === true);
}
function pickVoice(voices, chosen, language) {
  const local = localVoices(voices);
  const base = (tag) => tag.toLowerCase().split(/[-_]/)[0];
  const fits = local.filter((v) => base(v.lang) === base(language));
  return (
    fits.find((v) => v.voiceURI === chosen) ||
    fits.find((v) => v.default) ||
    fits[0] ||
    // Nothing speaks this language. A wrong accent beats silence only if they
    // chose that voice themselves.
    local.find((v) => v.voiceURI === chosen) ||
    null
  );
}
// `changed` hears when speaking starts and ends, so the microphone can stay
// deaf meanwhile and Stop can show.
function createSpeaker({ synth, Utterance, changed = () => {}, wait = 300 }) {
  // The list of voices takes a moment to load, and loads only when asked for.
  synth?.getVoices();
  let turn = 0;
  let speaking = false;
  let timer;
  const set = (on) => {
    if (speaking === on) return;
    speaking = on;
    changed(on);
  };
  function stop() {
    turn++;
    clearTimeout(timer);
    if (speaking) synth.cancel();
    set(false);
  }
  function say(text, { voice, language, rate = 1, more }) {
    stop();
    const words = speakable(text, more);
    if (!words || !synth) return false;
    const spoken = spokenLanguage(words, language);
    const picked = pickVoice(synth.getVoices(), voice, spoken);
    if (!picked) return false;
    const mine = turn;
    const utterance = new Utterance(words);
    utterance.voice = picked;
    utterance.lang = picked.lang;
    utterance.rate = rate;
    // The last sound is still in the room when the voice says it's done.
    const end = () => {
      if (mine !== turn) return;
      clearTimeout(timer);
      timer = setTimeout(() => mine === turn && set(false), wait);
    };
    utterance.onend = utterance.onerror = end;
    set(true);
    synth.speak(utterance);
    // A voice that never answers must not keep the microphone deaf.
    timer = setTimeout(stop, 8000 + (words.length * 160) / rate);
    return true;
  }
  return { say, stop, speaking: () => speaking };
}
if (typeof module !== "undefined")
  module.exports = {
    createSpeaker,
    localVoices,
    pickVoice,
    speakable,
    spokenLanguage,
  };
