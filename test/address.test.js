const test = require("node:test");
const assert = require("node:assert/strict");
const {
  address,
  askedFor,
  isAddress,
  shown,
  typedAddress,
} = require("../app/address");
const { question } = require("../app/controls/question");
const { translate } = require("../app/i18n");
const tr = (text, values) => translate("en", text, values);

test("only public secure sites and plain mail drafts can open", () => {
  for (const [text, href] of [
    ["https://example.com", "https://example.com/"],
    [" HTTPS://Example.com/a?b=1#c ", "https://example.com/a?b=1#c"],
    ["https://sub.example.co.uk/x", "https://sub.example.co.uk/x"],
    ["https://bücher.example.de", "https://xn--bcher-kva.example.de/"],
    ["mailto:", "mailto:"],
    ["mailto:sam@example.com?subject=Hi%20there&body=x", undefined],
  ])
    assert.equal(address(text), href ?? text, text);
  for (const text of [
    "http://example.com",
    "https://example.com:8080",
    "https://me@example.com",
    "https://10.0.0.1",
    "https://2130706433/",
    "https://0x7f.1/",
    "https://[::1]/",
    "https://localhost",
    "https://printer.local/",
    "https://nas.lan",
    "https://intranet",
    "https://exa mple.com",
    "https://example.com/\nx",
    "https://example.com/\u202ex",
    "https://example.com/" + "a".repeat(2000),
    "mailto:a@example.com,b@example.com",
    "mailto:a@example.com?bcc=b@example.com",
    "mailto:a@example.com?to=b@example.com",
    "mailto:a@example.com?subject=1&subject=2",
    "mailto:%zz",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "",
  ])
    assert.equal(address(text), null, JSON.stringify(text));
  for (const text of ["ms-settings:", "calculator", "example.com"])
    assert.equal(isAddress(text), false);
});

test("a typed site opens by itself, and a file name doesn't", () => {
  assert.equal(typedAddress("open example.com"), "https://example.com/");
  assert.equal(
    typedAddress("Go to www.example.org/a."),
    "https://www.example.org/a",
  );
  assert.equal(
    typedAddress("visit http://example.com"),
    "https://example.com/",
  );
  for (const text of [
    "open notes.md",
    "open report.pdf",
    "open 192.168.1.1",
    "open https://localhost",
    "open example.com and buy it",
    "don't open example.com",
    "open calculator",
  ])
    assert.equal(typedAddress(text), null, text);
});

test("the person asked for a site only if they named it and nothing is added", () => {
  const site = "https://www.example.com/";
  for (const request of [
    "Open example.com",
    "what’s on www.example.com?",
    "EXAMPLE.COM now",
  ])
    assert.ok(askedFor(site, request), request);
  for (const [href, request] of [
    [site, "open my mail"],
    [site, "mail bob@example.com"],
    [site, "open notexample.com"],
    [site, "open my-example.com"],
    [site, "open example.com.evil.net"],
    [site + "?q=1", "open example.com"],
    [site + "#q", "open example.com"],
    [site + "a".repeat(80), "open example.com"],
    ["https://evil.example.com/", "open example.com"],
    ["mailto:bob@example.com", "mail bob@example.com"],
  ])
    assert.equal(askedFor(href, request), false, href + " " + request);
});

test("the question shows the whole address or the words of the draft", () => {
  const ask = (text) =>
    question({ step: { action: "open", text }, kind: "visit" }, tr);
  const site = ask("https://example.com/a?data=1");
  assert.equal(site.title, "Open example.com?");
  assert.equal(site.details, "https://example.com/a?data=1");
  const mail = ask("mailto:sam@example.com?subject=Hi&body=See%20you%0Asoon");
  assert.equal(mail.title, "Start a mail to sam@example.com?");
  assert.match(mail.details, /^Hi↵\nSee you↵\nsoon$/);
  assert.equal(ask("mailto:").title, "Start a new mail?");
  assert.deepEqual(shown("https://www.example.com/x"), {
    mail: false,
    name: "example.com",
  });
});
