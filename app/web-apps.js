// Apps that also have a site. Jarvis opens the site only when the person names a
// browser or the site itself, never because the app is missing. These addresses
// are the only ones it uses for that, whatever a page or an AI says.
const sites = {
  whatsapp: ["WhatsApp", "https://web.whatsapp.com/"],
  telegram: ["Telegram", "https://web.telegram.org/"],
  teams: ["Teams", "https://teams.microsoft.com/"],
  slack: ["Slack", "https://app.slack.com/client"],
  discord: ["Discord", "https://discord.com/app"],
  spotify: ["Spotify", "https://open.spotify.com/"],
};
const webApps = Object.fromEntries(
  Object.entries(sites).map(([name, [label, address]]) => [
    name,
    { name, label, address, host: new URL(address).hostname },
  ]),
);
const browserName = String.raw`(?:(?:microsoft|ms) )?edge|(?:google )?chrome|(?:mozilla )?firefox|vivaldi|(?<!\b(?:an?|the) )(?:brave|opera)|(?:web )?browser`;
const labels = {
  edge: "Microsoft Edge",
  chrome: "Google Chrome",
  firefox: "Mozilla Firefox",
  brave: "Brave",
  opera: "Opera",
  vivaldi: "Vivaldi",
};
// Which browser a name, a button or a sentence is about.
const brandsIn = (said) =>
  Object.keys(labels).filter((brand) =>
    RegExp(`\\b(?:ms)?${brand}\\b`, "i").test(String(said ?? "")),
  );
const brandIn = (said) => brandsIn(said)[0];
const kind = (said) => brandIn(said) ?? "browser";

// The browser that somebody named for a request, or null. “WhatsApp Web” and the
// address of the site leave the choice to the system.
const inBrowser = RegExp(
  String.raw`\b(?:in|on|with|using|through|via|from|open|launch|start|use)(?: up)? (?:my |the |a )?(${browserName})\b(?! (?:cases?|of|extensions?)\b)`,
  "i",
);
// “Edge में”, as Hindi has it.
const inHindi = RegExp(
  String.raw`(?<!\p{L})(${browserName}) (?:में|पर|से|mein|par|se)(?![\p{L}\p{M}])`,
  "iu",
);
function browserIn(text) {
  const said = String(text ?? "").replace(/\s+/g, " ");
  const named = (inBrowser.exec(said) ?? inHindi.exec(said))?.[1];
  if (named) return kind(named);
  const web = Object.values(webApps).some(
    ({ label, host }) =>
      RegExp(`\\b${label} web\\b`, "i").test(said) ||
      said.toLowerCase().includes(host),
  );
  return web ? "browser" : null;
}
const siteOf = (href) => {
  const host = URL.parse(String(href))?.hostname.replace(/^www\./, "");
  return Object.values(webApps).find(
    (app) => app.host === host || app.host.replace(/^[a-z]+\./, "") === host,
  );
};
// “Then open it in Edge”, right after Jarvis said that an app isn't there. The
// whole sentence, so that a new request about a browser stays one.
const goesOn = RegExp(
  String.raw`^(?:(?:yes|yeah|yep|ok(?:ay)?|sure|then|so|please|just|no)[, ]+)*(?:(?:open|use|do|try|start|run|continue|go ahead)\b ?)?(?:(?:it|that|this|with it|{app})\b ?)?(?:web\b ?)?(?:(?:in|on|with|using|from) )?(?:my |the |a )?(${browserName}|(?:the )?web(?: ?site)?)(?: (?:then|please|instead|now|for it))*$`.replace(
    "{app}",
    Object.values(webApps)
      .map(({ label }) => label)
      .join("|"),
  ),
  "i",
);
function followUp(text) {
  const said = String(text)
    .replace(/[\s,]+/g, (gap) => (gap.includes(",") ? ", " : " "))
    .replace(/[.!?\s]+$/, "")
    .trim();
  const named = goesOn.exec(said)?.[1];
  return named ? kind(named) : null;
}

// Whether somebody asked for a browser or something on the web. Without that,
// Jarvis opens neither, whatever the AI or a page says. These names are sites
// first, so naming one names the web.
const sitesFirst =
  /\b(?:youtube|gmail|google|wikipedia|amazon|flipkart|myntra|ajio|github|gitlab|stack ?overflow|linkedin|facebook|instagram|twitter|reddit|chatgpt|netflix|hotstar|irctc|make ?my ?trip|goibibo|book ?my ?show|swiggy|zomato|ebay|booking\.com)\b/i;
// Where such a site is, for an AI that opens it by its name.
const elsewhereAt = {
  gmail: "https://mail.google.com/",
  irctc: "https://www.irctc.co.in/",
  wikipedia: "https://www.wikipedia.org/",
};
function siteCalled(name) {
  const called = String(name)
    .trim()
    .toLowerCase()
    .replace(/\.com$/, "");
  if (called.includes(".") || sitesFirst.exec(called)?.[0] !== called)
    return undefined;
  const host = called.replaceAll(" ", "");
  return elsewhereAt[host] ?? `https://www.${host}.com/`;
}
const onTheWeb =
  /\b(?:edge(?! (?:cases?|of)\b)|chrome|chromium|firefox|brave|opera|vivaldi|safari|browsers?|web ?sites?|web ?pages?|web|internet|online|links?|urls?|(?:google|search) (?:for|it)|look(?:ing)? up)\b|https?:\/\/|\bwww\.|(?:^|[^@\w.-])[a-z\d-]+(?:\.[a-z\d-]+)*\.(?:com|org|net|edu|gov|io|ai|in|co|uk|de|fr|eu|jp|kr|cn|br|au|ca|app|dev|info|tv|me)\b(?!\.\w)/i;
const elsewhere =
  /브라우저|엣지|크롬|웹|인터넷|浏览器|瀏覽器|网页|網頁|网站|網站|网上|網上|ब्राउज़र|वेबसाइट|इंटरनेट|यूट्यूब|गूगल|क्रोम|ऑनलाइन|(?<![\p{L}\p{M}])एज(?![\p{L}\p{M}])|navegador|p[aá]gina web|navigateur|site web|internet/iu;
const asksWeb = (text) =>
  elsewhere.test(String(text)) ||
  onTheWeb.test(String(text)) ||
  sitesFirst.test(String(text)) ||
  !!browserIn(text);
// Names that belong to a program as much as to a site. “Message Priya on
// WhatsApp” doesn't ask for its site.
const programsFirst =
  /^(?:whatsapp|telegram|teams|microsoft|slack|discord|spotify|zoom|notion|figma|signal|skype|messenger|outlook|office|live|viber|obsidian|canva|trello|asana|evernote|todoist|postman|steam|epicgames|dropbox|onedrive|adobe|autodesk|vlc|videolan)$/;
const siteName = (href) => {
  const host = URL.parse(String(href))?.hostname.replace(/^www\./, "") ?? "";
  const parts = host.split(".");
  while (parts.length > 1 && /^(?:[a-z]{2,3}|info)$/.test(parts.at(-1)))
    parts.pop();
  return parts.at(-1)?.replace(/-/g, "") ?? "";
};
const wordsOf = (text) =>
  String(text)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
// The site of an app that they asked for. A missing app stays missing.
const appSite = (href, text) => {
  const name = siteName(href);
  return (
    !!siteOf(href) || (programsFirst.test(name) && wordsOf(text).includes(name))
  );
};
// “Book a room on Airbnb” names the site that https://www.airbnb.co.in/ is.
function namesSite(href, text) {
  const name = siteName(href);
  if (name.length < 3 || programsFirst.test(name)) return false;
  const words = wordsOf(text);
  // “What's the weather” doesn't name weather.com.
  return words.some(
    (word, i) =>
      /^(?:on|at|from|via|using|visit|to)$/.test(word) &&
      [1, 2, 3].some((n) => words.slice(i + 1, i + 1 + n).join("") === name),
  );
}
// A browser by its own name, as a button in the taskbar has it.
const browserButton =
  /^(?:microsoft edge|edge|google chrome|chrome|(?:mozilla )?firefox|brave(?: browser)?|opera(?: gx)?|vivaldi|safari|chromium|internet explorer|arc|duckduckgo|(?:web )?browser)(?: (?:browser|pinned|running|beta|dev|private browsing))*(?:\s*[-–—,(].*)?$/i;
const isBrowserName = (name) =>
  browserButton.test(
    String(name ?? "")
      .replace(/[\p{Cf}]/gu, "")
      .trim(),
  );
// A site that was installed as an app runs in a browser too, but its window
// has only its own name.
const ownWindow = (title) =>
  !!title &&
  !/(?:microsoft\s?edge|google chrome|firefox|brave|opera|vivaldi|chromium|arc|new tab)(?: (?:beta|dev|private browsing))?\s*$/i.test(
    title.replace(/[\p{Cf}]/gu, ""),
  );

// Whether a browser shows a chat, by the title of its window. Return sends there,
// as it does in the app. Titles stay on this computer and are never kept.
const chats =
  /^(?:whatsapp(?: web| business)?|telegram(?: web)?|messenger|microsoft teams|slack|discord|google chat|signal|instagram|line|viber|skype)$/i;
const parts = (title) =>
  String(title ?? "")
    .replace(/[\p{Cf}]/gu, "")
    .split(/\s+[-–—|•·]\s+|^\(\d+\+?\)\s*/u)
    .map((part) => part.trim());
const chatIn = (title) => parts(title).some((part) => chats.test(part));
const showsSite = (title, { label }) =>
  parts(title).some(
    (part) =>
      part.toLowerCase() === label.toLowerCase() ||
      part.toLowerCase().startsWith(label.toLowerCase() + " "),
  );
module.exports = {
  webApps,
  appSite,
  asksWeb,
  brandIn,
  brandsIn,
  isBrowserName,
  namesSite,
  ownWindow,
  browserIn,
  browserName,
  browserLabel: (browser) => labels[browser],
  chatIn,
  followUp,
  showsSite,
  siteCalled,
  siteOf,
};
