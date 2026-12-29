// Reads answers aloud with a voice that is on this computer. A voice that sends
// text to a server is used only if the person chose OpenAI's, never because
// there is no other.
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
// Plays what the main process streams from OpenAI. `play` resolves once the last
// sound is out, to whether there was any.
function createCloudVoice({ sky, Context }) {
  let context,
    turn = 0,
    until = 0;
  sky.on("speech", (id, bytes) => {
    if (id !== turn || !context) return;
    const samples = new Int16Array(bytes.slice().buffer);
    const buffer = context.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(
      Float32Array.from(samples, (sample) => sample / 32768),
      0,
    );
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    until = Math.max(until, context.currentTime + 0.05);
    source.start(until);
    until += buffer.duration;
  });
  const quiet = () => {
    context?.close().catch(() => {});
    context = null;
    until = 0;
  };
  function stop() {
    if (!context) return;
    turn++;
    quiet();
    sky.invoke("cloudVoice", turn).catch(() => {});
  }
  async function play(text, { voice, rate }) {
    stop();
    const mine = ++turn;
    context = new Context({ sampleRate: 24000 });
    await sky.invoke("cloudVoice", mine, text, voice, rate).catch(() => {});
    if (mine !== turn) return false;
    const any = until > 0;
    const left = Math.max(0, until - context.currentTime);
    await new Promise((resolve) => setTimeout(resolve, left * 1000));
    if (mine === turn) quiet();
    return any;
  }
  return { play, stop };
}
// `changed` hears when speaking starts and ends, so the microphone can stay
// deaf meanwhile and Stop can show.
function createSpeaker({
  synth,
  Utterance,
  cloud,
  changed = () => {},
  wait = 300,
}) {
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
    if (speaking) synth?.cancel();
    cloud?.stop();
    set(false);
  }
  // The last sound is still in the room when the voice says it's done.
  const ends = (mine) => () => {
    if (mine !== turn) return;
    clearTimeout(timer);
    timer = setTimeout(() => mine === turn && set(false), wait);
  };
  function say(text, { cloudVoice, more, ...options }) {
    stop();
    const words = speakable(text, more);
    if (!words) return false;
    if (!cloudVoice || !cloud) return sayHere(words, options);
    const mine = turn;
    const { rate = 1 } = options;
    set(true);
    timer = setTimeout(stop, 30000 + (words.length * 160) / rate);
    cloud.play(words, { voice: cloudVoice, rate }).then((heard) => {
      if (mine !== turn) return;
      // No key, no network or a refusal: a voice here says it instead.
      if (heard || !sayHere(words, options)) ends(mine)();
    });
    return true;
  }
  function sayHere(words, { voice, language, rate = 1 }) {
    if (!synth) return false;
    const spoken = spokenLanguage(words, language);
    const picked = pickVoice(synth.getVoices(), voice, spoken);
    if (!picked) return false;
    const mine = turn;
    const utterance = new Utterance(words);
    utterance.voice = picked;
    utterance.lang = picked.lang;
    utterance.rate = rate;
    utterance.onend = utterance.onerror = ends(mine);
    set(true);
    synth.speak(utterance);
    // A voice that never answers must not keep the microphone deaf.
    clearTimeout(timer);
    timer = setTimeout(stop, 8000 + (words.length * 160) / rate);
    return true;
  }
  return { say, stop, speaking: () => speaking };
}
if (typeof module !== "undefined")
  module.exports = {
    createCloudVoice,
    createSpeaker,
    localVoices,
    pickVoice,
    speakable,
    spokenLanguage,
  };
