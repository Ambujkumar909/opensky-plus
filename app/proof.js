// “Done” needs something to show for it. In its last answer, the AI quotes the
// words on the screen that show the result, and Jarvis looks for them itself.
// Nothing here asks the AI again, and nothing it reads is kept.
const rule =
  "After you have acted, end your final answer with one more line: “Seen: ” and the exact words or numbers on the last screen that show the result, at most 8 words. If nothing on the screen shows it, or you could not do it, write “Seen: nothing” and say plainly what is missing. Never claim more than the screen shows.";
const last =
  /(?:^|\n|(?<=[.!?]) )[ \t>*_-]*seen[*_]*\s*[:：][ \t*_]*([^\n]*?)[\s*_]*$/iu;

// The answer without that line, and the quote. `seen` is null without a line,
// and empty when the AI says itself that nothing shows it.
function split(answer) {
  const text = String(answer).trimEnd();
  const found = last.exec(text);
  if (!found) return { text: String(answer), seen: null };
  const seen = found[1].replace(/^[“”"'‘’«「]+|[“”"'‘’»」.]+$/gu, "").trim();
  return {
    text: text.slice(0, found.index).trimEnd() || "Done",
    seen: /^(?:nothing|none|n\/a|no|)$/i.test(seen) ? "" : seen.slice(0, 200),
  };
}

const words = (text) =>
  String(text)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d)[,\u00a0](?=\d{3})/g, "$1")
    .split(/[^\p{L}\p{M}\p{N}.]+/u)
    .map((word) => word.replace(/^\.+|\.+$/g, "").replace(/^(\d+)\.0+$/, "$1"))
    .filter(Boolean);
// Whether these words are in a text next to each other. Reading a picture gets
// a letter wrong here and there, so one word in four can be off in a longer
// quote, but never one with a number.
function quoted(seen, text) {
  const wanted = words(seen),
    there = words(text);
  if (!wanted.length) return false;
  const most = Math.floor(wanted.length / 4);
  return there.some((_, start) => {
    let wrong = 0;
    return wanted.every((word, i) => {
      const other = there[start + i];
      if (word === other) return true;
      return ++wrong <= most && other !== undefined && !/\d/.test(word);
    });
  });
}
// Whether a picture shows these words. `read` gives its texts, or null when
// nobody could read it. A short word or number that stands alone, such as the
// result in a calculator, gets lost in a whole screen. So look closer for that.
async function pictured(seen, read) {
  if (!words(seen).length) return false;
  for (const closer of words(seen).length > 2 ? [false] : [false, true])
    if ((await read(closer))?.some((text) => quoted(seen, text))) return true;
  return false;
}
// `names` has what the apps say about their buttons and boxes. Reading the
// picture takes longer, so it comes second.
async function onScreen(seen, { names, read }) {
  if (!seen) return false;
  if ((await names()).some((name) => quoted(seen, name))) return true;
  return pictured(seen, read);
}
module.exports = { rule, split, quoted, pictured, onScreen };
