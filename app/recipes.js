// A few more requests that need no AI, because one sentence says everything:
// a site in a browser they name, a search, a page of Windows Settings, copying
// all the text, minimizing a window and pausing a video. Only the whole sentence
// counts. With anything more or anything unclear in it, it goes to the AI.
const { address, typedAddress } = require("./address");
const { inEnglish } = require("./hinglish");
const { spoken } = require("./languages");
const { browserIn, browserName, siteCalled } = require("./web-apps");

const polite = / for me$/;
const article = "(?:my |the |a )?";
// “… in Edge” at the end, or “in Edge, …” and “open Edge and …” at the start.
const inside = RegExp(
  `^(.+?) (?:in|on|with|using) ${article}(?:${browserName})$`,
);
const first = RegExp(
  `^(?:(?:in|on|using) ${article}(?:${browserName})|(?:open|launch|start) ${article}(?:${browserName}) and),? (.+)$`,
);
// These can need the screen, name a second wish or ask for another place.
const unclear =
  /(?:^|[\s'])(?:and|then|but|also|after|before|aur|phir|और|फिर|this|that|these|those|it|its|them|him|her|his|their|my|our|yeh|ye|यह|ये|इस|मेरा|मेरी|मेरे|here|there|mat|nahi|nahin|karo|kholo|dhoondo|मत|नहीं|above|below|same|selected|selection|highlighted|clipboard|copied|screen|incognito|private|tab|window)(?=$|[\s'])|[,;:|<>\n"“”„«»]/u;
const searches = [
  [
    "youtube",
    /^(?:open |go to |launch )youtube and (?:search|look)(?: for)? (.+)$/,
  ],
  ["youtube", /^search (?:on )?youtube for (.+)$/],
  ["youtube", /^(?:search|look)(?: for| up)? (.+) on youtube$/],
  [
    "web",
    /^(?:search|look) (?:(?:on |in )?(?:the )?(?:web|internet|google)|online) for (.+)$/,
  ],
  // Only after “open Edge and”.
  ["browser", /^search for (.+)$/],
  [
    "web",
    /^(?:search|look)(?: for| up)? (.+) (?:on (?:the )?(?:web|internet|google)|online)$/,
  ],
  ["web", /^(?:do |run )?a (?:web|google) search for (.+)$/],
];
const pages = {
  youtube: "https://www.youtube.com/results?search_query=",
  web: "https://www.google.com/search?q=",
};
function search(text, browser) {
  for (const [where, phrase] of searches) {
    if (where === "browser" && !browser) continue;
    const words = phrase.exec(text)?.[1].replace(polite, "").trim();
    if (!words) continue;
    if (
      words.length > 120 ||
      unclear.test(words) ||
      // “Shoes on Amazon” wants that shop, not a list of links.
      /\b(?:on|from|at) \S+$/.test(words) ||
      // “How to take a screenshot in Chrome” may be all one question.
      (!browser && inside.test(words)) ||
      (where === "web" && / (?:youtube|online)$/.test(words))
    )
      return;
    const href = address(
      (pages[where] ?? pages.web) + encodeURIComponent(words),
    );
    // `query` is for whoever listens: these words can go on after a pause, and
    // a second reading must not make them up.
    return href && { action: "open", text: href, browser, query: true };
  }
}

// Pages of Windows Settings that people call by these names. Other names, such
// as “privacy settings”, can belong to the app in front.
const settings = {
  bluetooth: "bluetooth",
  "wi-fi": "network-wifi",
  "wi fi": "network-wifi",
  wifi: "network-wifi",
  display: "display",
  sound: "sound",
  battery: "batterysaver",
  vpn: "network-vpn",
  "night light": "nightlight",
  mouse: "mousetouchpad",
  touchpad: "devices-touchpad",
  printer: "printers",
  printers: "printers",
  taskbar: "taskbar",
  "windows update": "windowsupdate",
};
const page = Object.keys(settings).join("|");
const settingsPages = [
  RegExp(
    `^(?:open|show|go to) (?:the )?(${page})(?: (?:page|section))?(?: (?:in|of) (?:the )?(?:windows )?)? ?settings(?: page)?$`,
  ),
  RegExp(
    `^(?:open|go to) (?:the )?(?:windows )?settings and (?:open|go to|show) (?:the )?(${page})(?: (?:page|section|settings))?$`,
  ),
];

const copyAll =
  /^(?:(?:select|highlight) (?:all|everything|(?:all(?: of)? )?(?:the )?(?:whole |entire )?text) and copy(?: (?:it|that|them|everything|all))?|copy all(?: of)?(?: the)? text)$/;
const minimize =
  /^minimi[sz]e (?:this|(?:(?:the|this|my) )?(?:(?:current|active) )?window)$/;
const pause =
  /^pause (?:(?:the|this|my) )?(?:video|movie|film|music|song|audio|playback|podcast)$/;

// The step, or undefined. `whole` says that it came from one whole sentence, so
// nobody has to ask about it again. `then` follows right after it.
function recipe(input, platform = process.platform) {
  const text = spoken(inEnglish(input) ?? input).replace(polite, "");
  const step = plain(text, platform);
  return step && { ...step, whole: true };
}
function plain(text, platform) {
  if (copyAll.test(text))
    return {
      action: "press",
      text: "primary+a",
      then: { action: "press", text: "primary+c", whole: true },
    };
  const windows = platform === "win32";
  const led = windows && first.exec(text)?.[1];
  // The browser is in the words before the wish, so nothing in the wish counts.
  const browser = led ? browserIn(text.slice(0, -led.length)) : undefined;
  const found = search(led || text, browser);
  if (found) return found;
  if (!windows) return;
  if (minimize.test(text)) return { action: "minimize" };
  if (pause.test(text)) return { action: "pause" };
  for (const phrase of settingsPages) {
    const name = phrase.exec(text)?.[1];
    if (name) return { action: "open", text: "settings", page: settings[name] };
  }
  const wish = inside.exec(text)?.[1];
  const name = /^(?:open|go to|visit) (\S+)$/.exec(led || wish || "")?.[1];
  const href = name && (typedAddress("open " + name) ?? siteCalled(name));
  if (href)
    return { action: "open", text: href, browser: browser ?? browserIn(text) };
}
module.exports = { recipe };
