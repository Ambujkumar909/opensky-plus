const test = require("node:test");
const assert = require("node:assert/strict");
const { inEnglish } = require("../app/hinglish");
const { local } = require("../app/commands");
const { browserIn, asksWeb } = require("../app/web-apps");
const { answers } = require("../app/halt");

test("short Hindi and Hinglish commands need no AI", () => {
  for (const [said, english] of [
    ["Notepad खोलो।", "open notepad"],
    ["क्रोम खोल दो", "open chrome"],
    ["chrome ko kholo", "open chrome"],
    ["Calculator open करो", "open calculator"],
    ["डाउनलोड फोल्डर खोलो", "open downloads folder"],
    ["नया tab खोलो", "open a new tab"],
    ["niche scroll karo", "scroll down"],
    ["ऊपर स्क्रॉल करो", "scroll up"],
    ["वापस जाओ", "go back"],
    ["screenshot लो", "take a screenshot"],
    ["WhatsApp Edge में खोलो", "open whatsapp in edge"],
    ["Edge mein WhatsApp kholo", "open whatsapp in edge"],
    ["हाँ, Edge खोलो", "yes, open edge"],
  ]) {
    assert.equal(inEnglish(said), english, said);
    if (!/^yes/.test(english)) assert.ok(local(said, "auto", "win32"), said);
  }
});
test("a search keeps its own words, in any letters", () => {
  for (const [said, english] of [
    ["Google पर मुंबई का मौसम सर्च करो", "search the web for मुंबई का मौसम"],
    ["web par sasta laptop dhoondo", "search the web for sasta laptop"],
    ["YouTube पर lofi music search करो", "search youtube for lofi music"],
    [
      "youtube kholo aur lofi music search karo",
      "search youtube for lofi music",
    ],
    ["Edge mein example.com kholo", "open example.com in edge"],
    ["Settings में Bluetooth खोलो", "open the bluetooth page in settings"],
    ["सारा टेक्स्ट सेलेक्ट करके कॉपी करो", "select all the text and copy it"],
    ["इस विंडो को मिनिमाइज़ करो", "minimize this window"],
    ["वीडियो पॉज़ करो", "pause the video"],
    ["gaana roko", "pause the song"],
  ])
    assert.equal(inEnglish(said), english, said);
});
test("more than a short command goes to the AI as it was said", () => {
  for (const said of [
    "Chrome मत खोलो",
    "chrome mat kholo",
    "Chrome nahi kholo",
    "Chrome और Notepad खोलो",
    "यह खोलो",
    "वो file खोलो",
    "Priya को message भेजो",
    "kholo",
    "constructor",
    "Open Chrome",
    "window बंद करो",
    "video mat roko",
    "google par yeh search karo",
    "google par mat search karo",
    "YouTube पर lofi search करो और पहला video चलाओ",
  ]) {
    assert.equal(inEnglish(said), undefined, said);
  }
});
test("a browser counts as named in Hindi too, and only then", () => {
  assert.equal(browserIn("Edge में Priya को message भेजो"), "edge");
  assert.equal(browserIn("chrome mein gmail kholo"), "chrome");
  assert.ok(asksWeb("एज में व्हाट्सएप खोलो"));
  for (const said of ["WhatsApp पर Priya को message भेजो", "इमेज में देखो"]) {
    assert.equal(browserIn(said), null);
    assert.ok(!asksWeb(said), said);
  }
  const last = { text: "Open WhatsApp", name: "whatsapp", at: 0 };
  assert.equal(answers("Edge में खोलो", last, 1).browser, "edge");
  assert.equal(answers("हाँ, Edge खोलो", last, 1).browser, "edge");
  assert.equal(answers("Edge मत खोलो", last, 1), null);
});
