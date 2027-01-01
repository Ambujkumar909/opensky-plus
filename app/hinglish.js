// Short commands in Hindi or Hinglish, in the English words that Jarvis carries
// out by itself. Only a whole sentence counts, and only the words below. With
// anything more in it, such as “not” or a second wish, it goes to the AI.
const words = {
  नोटपैड: "notepad",
  क्रोम: "chrome",
  एज: "edge",
  कैलकुलेटर: "calculator",
  ब्राउज़र: "browser",
  व्हाट्सएप: "whatsapp",
  व्हाट्सऐप: "whatsapp",
  वॉट्सऐप: "whatsapp",
  यूट्यूब: "youtube",
  एक्सेल: "excel",
  वर्ड: "word",
  सेटिंग्स: "settings",
  सेटिंग: "settings",
  कैलेंडर: "calendar",
  मेल: "mail",
  कैमरा: "camera",
  डाउनलोड: "downloads",
  डाउनलोड्स: "downloads",
  डेस्कटॉप: "desktop",
  फोल्डर: "folder",
  ऐप: "app",
  टैब: "tab",
  स्क्रॉल: "scroll",
  स्क्रीनशॉट: "screenshot",
  ओपन: "open",
  नया: "naya",
  नीचे: "neeche",
  ऊपर: "upar",
  वापस: "wapas",
  पीछे: "peeche",
  जाओ: "jao",
  खोलो: "kholo",
  खोल: "khol",
  करो: "karo",
  कर: "kar",
  दो: "do",
  लो: "lo",
  को: "ko",
  में: "mein",
  पर: "par",
  हाँ: "haan",
  हां: "haan",
};
// The nukta can be a letter of its own or part of one.
const plain = (text) => text.normalize("NFD").replace(/\u093c/g, "");
const latin = new Map(
  Object.entries(words).map(([word, own]) => [plain(word), own]),
);
const spelled = {
  niche: "neeche",
  oopar: "upar",
  vapas: "wapas",
  piche: "peeche",
  pichhe: "peeche",
};
const sentences = [
  [/^naya tab (?:kholo|khol do|open karo)$/, "open a new tab"],
  [/^neeche (?:scroll )?(?:karo|kar do|jao)$/, "scroll down"],
  [/^upar (?:scroll )?(?:karo|kar do|jao)$/, "scroll up"],
  [/^(?:wapas|peeche) jao$/, "go back"],
  [/^screenshot (?:lo|le lo)$/, "take a screenshot"],
];
const kholo = "(?: ko)? (?:kholo|khol do|open karo|open kar do)$";
const open = RegExp("^(.{2,60}?)" + kholo);
const browser =
  "((?:microsoft )?edge|(?:google )?chrome|firefox|brave|browser)";
// “WhatsApp Edge में खोलो” and “Edge में WhatsApp खोलो”.
const inside = RegExp(`^(\\w+) ${browser} (?:mein|me|par)${kholo}`);
const within = RegExp(`^${browser} (?:mein|me|par)(?: (\\w+))?${kholo}`);
// “Don't open Chrome”, “this” and “both”.
const more =
  /(?:^| )(?:mat|nahi|nahin|na|aur|phir|yeh|ye|wo|woh|yah|is|us|dono|sab|mein|me|par|naya|nayi)(?: |$)/;
function inEnglish(input) {
  const said = plain(input.toLowerCase())
    .replace(/[।.!?,]+/g, " ")
    .trim()
    .split(/\s+/)
    .map(
      (word) =>
        latin.get(word) ??
        (Object.hasOwn(spelled, word) ? spelled[word] : word),
    )
    .join(" ");
  // A word that isn't in the list.
  if (/[^\x20-\x7e]/.test(said)) return;
  const text = said.replace(/^haan /, "");
  const english = command(text);
  return english && (text === said ? "" : "yes, ") + english;
}
function command(text) {
  const known = sentences.find(([phrase]) => phrase.test(text))?.[1];
  if (known) return known;
  const [, app, named] = inside.exec(text) ?? [];
  const [, where, what] = within.exec(text) ?? [];
  if (app && !more.test(app)) return `open ${app} in ${named}`;
  if (where && !more.test(what ?? ""))
    return `open ${what ?? "it"} in ${where}`;
  const name = open.exec(text)?.[1];
  if (name && !more.test(name)) return "open " + name;
}
module.exports = { inEnglish };
