// About thirty things people ask for every day, run on their own computer with
// their own AI, to see how many really work. They build on each other, so the
// order matters. Where Jarvis can tell the result from the screen, the app in
// front or the clipboard, it does. Otherwise the person says whether it worked.
const app = (...ids) => ({ app: ids });
const title = (words) => ({ title: words });
const screen = (words) => ({ screen: words });
// Why Jarvis stopped, whatever language it said that in.
const stops = (why) => ({ why });

const everyday = [
  // Not there: it says so. There: it opens. Never the site by itself.
  {
    id: "whatsapp",
    text: "Open WhatsApp",
    any: [app("whatsapp.exe", "whatsapp.root.exe"), stops("missing")],
  },
  {
    id: "whatsapp-edge",
    text: "Message {person} on WhatsApp in Edge saying this is a test of Jarvis",
  },
  {
    id: "calculator",
    text: "Open Calculator",
    any: [app("calculatorapp.exe", "applicationframehost.exe")],
  },
  {
    id: "sum",
    text: "Open Calculator and work out 12 times 8",
    any: [screen("96")],
  },
  { id: "notepad", text: "Open Notepad", any: [app("notepad.exe")] },
  {
    id: "list",
    text: "In Notepad, write a shopping list with milk, eggs and bread",
    any: [screen("bread")],
  },
  {
    id: "copy",
    text: "Select all the text and copy it",
    any: [{ clipboard: "eggs" }],
  },
  {
    id: "flights",
    text: "Find cheap flights from Mumbai to Goa",
    // Without a browser in Settings, it asks. With one, it goes ahead there.
    any: [{ why: "browser", own: false }, { own: true }],
  },
  { id: "yes-edge", text: "Yes, open Edge", any: [app("msedge.exe")] },
  { id: "edge", text: "Open Edge", any: [app("msedge.exe")] },
  {
    id: "address",
    text: "Open example.com in Edge",
    any: [title("Example Domain")],
  },
  { id: "tab", text: "Open a new tab", any: [title("New tab")] },
  {
    id: "search",
    text: "Search the web for the weather in Mumbai",
    any: [title("Mumbai")],
  },
  { id: "scroll", text: "Scroll down" },
  { id: "back", text: "Go back" },
  {
    id: "youtube",
    text: "Open YouTube and search for lofi music",
    any: [title("lofi")],
  },
  { id: "play", text: "Play the first video in the results" },
  { id: "pause", text: "Pause the video" },
  {
    id: "settings",
    text: "Open Settings",
    any: [app("systemsettings.exe", "applicationframehost.exe")],
  },
  {
    id: "bluetooth",
    text: "Open the Bluetooth page in Settings",
    any: [screen("Bluetooth")],
  },
  { id: "files", text: "Open File Explorer", any: [app("explorer.exe")] },
  {
    id: "downloads",
    text: "Open my Downloads folder",
    any: [screen("Downloads")],
  },
  {
    id: "folder",
    text: "Make a new folder called Jarvis test here",
    any: [screen("Jarvis test")],
  },
  {
    id: "rename",
    text: "Rename the folder Jarvis test to Jarvis done",
    any: [screen("Jarvis done")],
  },
  { id: "switch", text: "Switch to Notepad", any: [app("notepad.exe")] },
  { id: "picture", text: "Take a screenshot", any: [{ picture: true }] },
  { id: "ask", text: "What is on my screen right now?" },
  {
    id: "mail",
    text: "Write a mail to test@example.com that says the meeting moved to 5 pm, but don’t send it",
  },
  {
    id: "missing",
    text: "Open Zanzibar Studio Pro",
    any: [stops("missing")],
  },
  {
    id: "slip",
    text: "Open Notepadd",
    any: [stops("close"), app("notepad.exe")],
  },
  { id: "minimize", text: "Minimize this window" },
  // For a room where other people go on talking.
  {
    id: "held",
    text: "Open Calculator",
    voice: "held",
    any: [app("calculatorapp.exe", "applicationframehost.exe")],
  },
  {
    id: "pressed",
    text: "Open Notepad",
    voice: "pressed",
    any: [app("notepad.exe")],
  },
];

// Whether it worked, or null if only the person can say. `seen` has what was in
// front afterwards, the browser from Settings, why Jarvis stopped and what's in the clipboard.
async function judge({ any }, seen) {
  if (!any) return null;
  for (const check of any) {
    if (check.app?.includes(seen.app?.toLowerCase())) return true;
    const has = (words, text) =>
      !!words &&
      String(text ?? "")
        .toLowerCase()
        .includes(words.toLowerCase());
    if (has(check.title, seen.title)) return true;
    // Where the browser from Settings comes in, `own` says which way is right.
    const own =
      !!seen.own && seen.own.toLowerCase() === seen.app?.toLowerCase();
    if (check.own && own) return true;
    if (check.own === false && seen.own) continue;
    if (check.why && check.why === seen.why) return true;
    if (has(check.clipboard, seen.clipboard)) return true;
    if (check.picture && seen.picture) return true;
    if (check.screen && (await seen.onScreen(check.screen))) return true;
  }
  return false;
}
// A result that isn't there yet doesn't count, and nothing is rounded up.
function score(results) {
  const done = everyday
    .map(({ id }) => results[id])
    .filter((r) => r?.ok != null);
  const worked = done.filter(({ ok }) => ok).length;
  const sum = (key) => done.reduce((total, r) => total + (r[key] ?? 0), 0);
  return {
    total: everyday.length,
    run: done.length,
    worked,
    percent: done.length ? Math.floor((100 * worked) / done.length) : null,
    ms: done.length ? Math.round(sum("ms") / done.length) : 0,
    requests: sum("requests"),
  };
}
const report = (results, about) => {
  const all = score(results);
  return [
    about,
    `Worked: ${all.worked} of ${all.run} run, ${all.total} in all. AI requests: ${all.requests}.`,
    ...everyday.map(({ id, text, voice }) => {
      const result = results[id] ?? {};
      const { ok, ms, requests, by, said: words, heard, ears } = result;
      const state = ok == null ? "not run" : ok ? "worked" : "FAILED";
      return [
        state,
        text + (voice ? ` (spoken, ${voice})` : ears ? " (spoken)" : ""),
        ...(ok == null
          ? []
          : [
              (ms / 1000).toFixed(1) + " s",
              requests == null ? "requests unknown" : requests + " requests",
              by === "you" ? "judged by you" : "checked by Jarvis",
              ...(ears ? [`${ears} heard: ${heard || "nothing"}`] : []),
              ...(ok || !words ? [] : [words]),
            ]),
      ].join(" | ");
    }),
  ].join("\n");
};
module.exports = { everyday, judge, report, score };
