// When a request can't go on the way it was asked: the app isn't there, or it
// needs a browser that nobody asked for. Jarvis says so and does nothing else.
// What people answer within a few minutes carries on the same request.
const { isAddress } = require("./address");
const {
  webApps,
  appSite,
  asksWeb,
  brandIn,
  browserLabel,
  followUp,
  isBrowserName,
  namesSite,
  siteOf,
} = require("./web-apps");
const { inEnglish } = require("./hinglish");
const { isBrowser } = require("./shortcuts");

class Halt extends Error {
  constructor(notice, offer) {
    super("Cancelled");
    Object.assign(this, { notice, offer });
  }
}
const named = (name) =>
  webApps[name]?.label ?? name.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
function missing(name, { like = [], complete = true }, tr) {
  if (like.length === 1)
    return new Halt(
      {
        why: "close",
        title: tr("Did you mean {app}?", { app: like[0].name }),
        text: tr("I found no app called “{name}”, so nothing was opened.", {
          name,
        }),
        left: { label: tr("No"), act: "dismiss" },
        right: { label: tr("Yes, open it"), act: "offer" },
      },
      { name, meant: like[0].name },
    );
  if (like.length)
    return new Halt(
      {
        why: "close",
        title: tr("Which app do you mean?"),
        text:
          like.map((app) => app.name).join("\n") +
          "\n" +
          tr("Say or type its full name. Nothing was opened."),
      },
      { name },
    );
  return new Halt(
    {
      why: "missing",
      title: complete
        ? tr("{app} isn’t installed", { app: named(name) })
        : tr("Couldn’t find {app}", { app: named(name) }),
      text:
        tr("Nothing was opened. If it’s on this PC, add it in Settings.") +
        (webApps[name]
          ? "\n" + tr("To use it in your browser, say “open it in Edge”.")
          : ""),
      left: { label: tr("Settings"), act: "settings", page: "apps" },
    },
    { name },
  );
}
// `own` is the name of the browser that they chose in Settings, if they did.
const needsBrowser = (tr, { opened = false, own } = {}) =>
  new Halt(
    {
      why: "browser",
      title: opened ? tr("Your browser opened") : tr("This needs your browser"),
      text: own
        ? tr(
            "On my own I open only {browser}, and never the website of an app. To go on, say “yes, open Edge”.",
            { browser: own },
          )
        : tr(
            "You didn’t ask for a browser, so I stopped. To go on, say “yes, open Edge”.",
          ),
      left: { label: tr("Stop"), act: "dismiss" },
      right: { label: tr("Use the browser"), act: "offer" },
    },
    { browser: "browser" },
  );
// The browser from Settings was removed, so that choice is over.
const browserGone = (tr, name) =>
  new Halt(
    {
      why: "browser",
      title: tr("{app} isn’t installed", { app: name }),
      text: tr(
        "It was your browser in Settings. Nothing was opened, and from now on I ask first again.",
      ),
      left: { label: tr("Settings"), act: "settings", page: "browser" },
      right: { label: tr("Use the browser"), act: "offer" },
    },
    { browser: "browser" },
  );

const isPage = (text) => /^\s*https?:/i.test(text);
const opensBrowser = (text) => isPage(text) || isBrowserName(text);
// Places that start whatever is typed into them.
const launchers =
  /^(?:searchhost|searchapp|searchui|startmenuexperiencehost|explorer)\.exe$/i;
// Whether this step of an AI would open a browser that nobody asked for.
// `request` has the person's own words, so nothing on the screen counts. `own` is
// the browser from Settings, where pages open without a question.
function unasked({ action, text = "" }, { request, front, button, own }) {
  const may = (href) =>
    !!request.browser ||
    asksWeb(request.text) ||
    (!!href && namesSite(href, request.text));
  if (action === "open") {
    if (!opensBrowser(text)) return false;
    if (own && !appSite(text, request.text)) return false;
    // A page in the browser that's in front already. A chat that has an app of
    // its own still waits for their word.
    const here = isPage(text) && isBrowser(front) && !siteOf(text);
    return !here && !may(isPage(text) && text);
  }
  if (may()) return false;
  // The site of an app that isn't here, typed into the browser that is.
  const typed = action === "type" && text.trim().replace(/^https?:\/\//i, "");
  if (typed && siteOf("https://" + typed)) return true;
  if (isBrowser(front)) return false;
  const theirs = (name) => !!own && brandIn(name) === brandIn(own);
  if (action.includes("click")) return isBrowserName(button) && !theirs(button);
  return (
    action === "type" &&
    launchers.test(front ?? "") &&
    !(isBrowserName(text) && theirs(text)) &&
    (isBrowserName(text) ||
      isAddress(text) ||
      /^\s*(?:www\.|(?:ms)?edge|chrome|firefox)/i.test(text))
  );
}

// What they say after Jarvis stopped. Anything that isn't an answer is a new
// request, and ends the offer.
const yes =
  /^(?:(?:yes|yeah|yep|ok(?:ay)?|sure|haan|हाँ|हां)(?:,? (?:open it|go ahead|do it))?|go ahead|do it|open it)(?:,? please)?[.!]*$/i;
const patience = 5 * 60000;
function answers(input, last, now) {
  if (!last?.text || now - last.at > patience) return null;
  const browser = followUp(inEnglish(input) ?? input);
  if (browser) return { ...last, browser, meant: undefined };
  return yes.test(input.trim()) && (last.meant || last.browser) ? last : null;
}
// For the AI that goes on with the request.
function meaning({ name, meant, browser }) {
  if (meant)
    return `By “${name}” they mean the installed app “${meant}”. Open that one.`;
  const site = webApps[name];
  return (
    `They have now said to use ${browserLabel(browser) ?? "the browser"} for it.` +
    (site ? ` ${site.label} is at ${site.address}` : "")
  );
}
module.exports = {
  Halt,
  answers,
  browserGone,
  isPage,
  meaning,
  missing,
  needsBrowser,
  opensBrowser,
  unasked,
};
