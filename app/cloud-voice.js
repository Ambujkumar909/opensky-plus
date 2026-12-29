// OpenAI's voices for spoken replies, with the person's own key and only once
// they chose them. The model, the voices and the way it falls back to a voice
// on this computer are Freefall's (Speech.swift, MIT, see NOTICE.md).
const cloudVoices = [
  "alloy",
  "ash",
  "coral",
  "echo",
  "fable",
  "nova",
  "onyx",
  "sage",
  "shimmer",
];
const endpoint = "https://api.openai.com/v1/audio/speech";
// Mono PCM16 at 24 kHz, in parts of a tenth of a second or more.
async function* cloudSpeech(
  text,
  { key, voice, speed = 1, signal, request = fetch },
) {
  const response = await request(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      input: text.slice(0, 4000),
      voice: cloudVoices.includes(voice) ? voice : cloudVoices[0],
      response_format: "pcm",
      speed,
    }),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Error("OpenAI’s voice returned " + response.status + ".");
  }
  let rest = Buffer.alloc(0);
  for await (const bytes of response.body) {
    rest = Buffer.concat([rest, bytes]);
    if (rest.length < 4800) continue;
    // A sample is two bytes, and a part can end in the middle of one.
    const whole = rest.length & ~1;
    yield rest.subarray(0, whole);
    rest = rest.subarray(whole);
  }
  if (rest.length > 1) yield rest.subarray(0, rest.length & ~1);
}
module.exports = { cloudVoices, cloudSpeech };
