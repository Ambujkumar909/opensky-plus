// Web addresses and mail drafts that a step can open. The browser and the mail
// program do the rest. Nothing is ever sent by opening one.
const addressHint =
  "Open only a public https:// address without a user name or a port, or a mailto: address with a subject and a body. If that can't work, explain the limitation.";
const isAddress = (text) => /^\s*(?:https?|mailto):/i.test(text);
// A numbered host, a router or this computer can do things when it's opened.
const local =
  /(?:^|\.)(?:localhost|local|localdomain|internal|intranet|lan|home|arpa|corp|test|invalid|onion)$/i;
// The address to open, or null.
function address(text) {
  const written = String(text).trim();
  const url = URL.parse(written);
  if (!url || written.length > 2000 || /[\s\p{Cc}\p{Cf}]/u.test(written))
    return null;
  if (url.protocol === "mailto:") {
    const { searchParams: more, pathname } = url;
    let to;
    try {
      to = decodeURIComponent(pathname);
    } catch {
      return null;
    }
    if (
      (to && !/^[^\s@,;:<>"'()&?]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(to)) ||
      // A copy to somebody, or a file from this computer.
      [...more.keys()].some((k) => !["subject", "body"].includes(k)) ||
      new Set(more.keys()).size !== [...more.keys()].length
    )
      return null;
    return url.href;
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+(?:[a-z]{2,63}|xn--[a-z\d-]{1,59})$/i.test(
      url.hostname,
    ) ||
    local.test(url.hostname)
  )
    return null;
  return url.href;
}
// “open example.com” is a command of its own. A name with an ending that is
// also a file, such as “notes.md”, stays with the AI.
function typedAddress(input) {
  const said = /^\s*(?:open|go to|visit)\s+(\S+?)[.!?]?\s*$/i.exec(input)?.[1];
  if (!said) return null;
  const named =
    /^(?:https?:\/\/|www\.)/i.test(said) ||
    /^[a-z\d-]+(?:\.[a-z\d-]+)*\.(?:com|org|net|edu|gov|io|ai|in|co|uk|de|fr|eu|jp|kr|cn|br|au|ca|app|dev|info|tv|me)(?:\/\S*)?$/i.test(
      said,
    );
  if (!named) return null;
  return address("https://" + said.replace(/^https?:\/\//i, ""));
}
// What a person sees before it opens. A made-up letter shows as what it is.
function shown(href) {
  const url = new URL(href);
  return url.protocol === "mailto:"
    ? { mail: true, name: decodeURIComponent(url.pathname) }
    : { mail: false, name: url.hostname.replace(/^www\./, "") };
}
// The site is in the person's own words, and the address carries nothing else.
// So a page can't make up an address that takes something with it.
function askedFor(href, request) {
  const url = new URL(href);
  if (url.protocol !== "https:" || url.search || url.hash) return false;
  const host = url.hostname.replace(/^www\./, "");
  const words = String(request).toLowerCase();
  const at = words.indexOf(host);
  return (
    url.pathname.length <= 60 &&
    at >= 0 &&
    !/[\w-]/.test(words[at - 1] ?? "") &&
    words[at - 1] !== "@" &&
    !/^(?:[\w-]|\.\w)/.test(words.slice(at + host.length))
  );
}
module.exports = {
  address,
  addressHint,
  askedFor,
  isAddress,
  shown,
  typedAddress,
};
