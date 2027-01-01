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
  करके: "karke",
  गूगल: "google",
  वेब: "web",
  इंटरनेट: "internet",
  सर्च: "search",
  ढूंढो: "dhoondo",
  ढूँढो: "dhoondo",
  सेलेक्ट: "select",
  सिलेक्ट: "select",
  कॉपी: "copy",
  टेक्स्ट: "text",
  सारा: "sara",
  पूरा: "poora",
  सब: "sab",
  का: "ka",
  की: "ki",
  पेज: "page",
  विंडो: "window",
  मिनिमाइज़: "minimize",
  वीडियो: "video",
  गाना: "gaana",
  म्यूज़िक: "music",
  पॉज़: "pause",
  रोको: "roko",
  रोक: "rok",
  ब्लूटूथ: "bluetooth",
  वाईफ़ाई: "wifi",
  साउंड: "sound",
  डिस्प्ले: "display",
  और: "aur",
  फिर: "phir",
  मत: "mat",
  नहीं: "nahi",
  यह: "yeh",
  ये: "ye",
  वो: "wo",
  इस: "is",
  उस: "us",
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
  pura: "poora",
  saara: "sara",
  gana: "gaana",
  pe: "par",
  dhundo: "dhoondo",
  dhundho: "dhoondo",
  dhoondho: "dhoondo",
  minimise: "minimize",
};
const sentences = [
  [/^naya tab (?:kholo|khol do|open karo)$/, "open a new tab"],
  [/^neeche (?:scroll )?(?:karo|kar do|jao)$/, "scroll down"],
  [/^upar (?:scroll )?(?:karo|kar do|jao)$/, "scroll up"],
  [/^(?:wapas|peeche) jao$/, "go back"],
  [/^screenshot (?:lo|le lo)$/, "take a screenshot"],
  [
    /^(?:sab(?: kuch)?|(?:sara|poora) text|sab text)(?: ko)? select (?:karke|karo aur|kar ke) copy (?:karo|kar do|kar lo)$/,
    "select all the text and copy it",
  ],
  [/^(?:is )?window(?: ko)? minimize (?:karo|kar do)$/, "minimize this window"],
  [
    /^(?:is )?(video|gaana|music)(?: ko)? (?:pause (?:karo|kar do)|roko|rok do)$/,
    (kind) => `pause the ${kind === "gaana" ? "song" : kind}`,
  ],
];
const kholo = "(?: ko)? (?:kholo|khol do|open karo|open kar do)$";
const open = RegExp("^(.{2,60}?)" + kholo);
const setting = RegExp(`^settings (?:mein|me) (\\w+)(?: page)?${kholo}`);
const browser =
  "((?:microsoft )?edge|(?:google )?chrome|firefox|brave|browser)";
// “WhatsApp Edge में खोलो” and “Edge में WhatsApp खोलो”.
const inside = RegExp(`^([\\w.-]+) ${browser} (?:mein|me|par)${kholo}`);
const within = RegExp(`^${browser} (?:mein|me|par)(?: ([\\w.-]+))?${kholo}`);
// “Don't open Chrome”, “this” and “both”.
const more =
  /(?:^| )(?:mat|nahi|nahin|na|aur|phir|yeh|ye|wo|woh|yah|is|us|dono|sab|mein|me|par|naya|nayi)(?: |$)/;
// “YouTube पर lofi music search करो” and “YouTube खोलो और lofi music search करो”.
// What to look for can be any words, in any letters.
const place = "(google|web|internet|youtube)";
const look = "(?:search (?:karo|kar do)|dhoondo)$";
const searches = [
  RegExp(`^${place} par (?<words>.+?)(?: ko)? ${look}`, "d"),
  RegExp(`^(?<words>.+?)(?: ko)? ${place} par ${look}`, "d"),
  RegExp(
    `^(youtube) (?:kholo|khol do|open karo) (?:aur )?(?<words>.+?) ${look}`,
    "d",
  ),
];
const another =
  /(?:^| )(?:mat|nahi|nahin|aur|phir|yeh|ye|wo|woh|yah|is|us|dono|sab)(?: |$)/;
function search(said, words) {
  for (const phrase of searches) {
    const hit = phrase.exec(said);
    if (!hit) continue;
    if (another.test(hit.groups.words)) return;
    const [from, to] = hit.indices.groups.words;
    const before = said.slice(0, from).split(" ").length - 1;
    const count = said.slice(from, to).split(" ").length;
    const where = hit.slice(1).find((word) => word !== hit.groups.words);
    return `search ${where === "youtube" ? "youtube" : "the web"} for ${words.slice(before, before + count).join(" ")}`;
  }
}
function inEnglish(input) {
  const words = input
    .normalize("NFC")
    .toLowerCase()
    // The dot in “example.com” stays.
    .replace(/[।!?,]+|\.+(?=\s|$)/g, " ")
    .trim()
    .split(/\s+/);
  const said = words
    .map(plain)
    .map(
      (word) =>
        latin.get(word) ??
        (Object.hasOwn(spelled, word) ? spelled[word] : word),
    )
    .join(" ");
  const found = search(said, words);
  if (found) return found;
  // A word that isn't in the list.
  if (/[^\x20-\x7e]/.test(said)) return;
  const text = said.replace(/^haan /, "");
  const english = command(text);
  return english && (text === said ? "" : "yes, ") + english;
}
function command(text) {
  for (const [phrase, english] of sentences) {
    const hit = phrase.exec(text);
    if (hit) return typeof english === "string" ? english : english(hit[1]);
  }
  const page = setting.exec(text)?.[1];
  if (page && !more.test(page)) return `open the ${page} page in settings`;
  const [, app, named] = inside.exec(text) ?? [];
  const [, where, what] = within.exec(text) ?? [];
  if (app && !more.test(app)) return `open ${app} in ${named}`;
  if (where && !more.test(what ?? ""))
    return `open ${what ?? "it"} in ${where}`;
  const name = open.exec(text)?.[1];
  if (name && !more.test(name)) return "open " + name;
}
module.exports = { inEnglish };
