// Every piece of English text the app can show, read from its source. Text is
// anything passed to tr(), and the words in data that is translated later.
const fs = require("node:fs");
const path = require("node:path");
const { parsers } = require("prettier/plugins/babel");

const app = path.join(__dirname, "../../app");
const files = (dir, type) =>
  fs
    .readdirSync(path.join(app, dir))
    .filter((name) => name.endsWith(type))
    .map((name) => path.join(dir, name));
// These files are read by people who change the app, not by its users.
const scripts = [...files("", ".js"), ...files("controls", ".js")].filter(
  (name) => name !== "i18n.js",
);

function walk(node, visit, parent) {
  if (!node || typeof node.type !== "string") return;
  visit(node, parent);
  for (const [key, value] of Object.entries(node))
    if (!["loc", "start", "end", "extra", "comments", "tokens"].includes(key))
      for (const child of [value].flat()) walk(child, visit, node);
}
const text = (node) =>
  node?.type === "StringLiteral" || node?.type === "DirectiveLiteral"
    ? [node.value]
    : node?.type === "ConditionalExpression"
      ? [...text(node.consequent), ...text(node.alternate)]
      : node?.type === "LogicalExpression"
        ? [...text(node.left), ...text(node.right)]
        : [];
const tree = (name) =>
  parsers.babel.parse(fs.readFileSync(path.join(app, name), "utf8"), {})
    .program;

// Small builders that translate what they get, and lists of words to translate.
const builders = { lab: [0], switches: [1, 2], keysRow: [1, 3] };
const lists = {
  "panes.js": ["panes"],
  "past.js": ["how", "clocks", "modeNames"],
  "box.js": ["modeWords"],
  "tracker.js": ["words"],
};
// Passed to tr() as it is written, or shown when a new connection is refused.
function translated() {
  const found = new Map();
  for (const name of scripts)
    walk(tree(name), (node) => {
      const callee = node.callee?.property?.name || node.callee?.name;
      if (
        (node.type === "CallExpression" && callee === "tr") ||
        (node.type === "NewExpression" && ["Refused", "Busy"].includes(callee))
      )
        for (const value of text(node.arguments[0])) found.set(value, name);
      if (node.type === "CallExpression" && name === "panes.js")
        for (const at of builders[callee] || [])
          for (const value of text(node.arguments[at])) found.set(value, name);
      if (
        node.type === "VariableDeclarator" &&
        lists[name]?.includes(node.id.name)
      )
        // Words start with a capital. The rest are names of states and colors.
        walk(node.init, (part) => {
          for (const value of text(part))
            if (/^\p{Lu}/u.test(value)) found.set(value, name);
        });
    });
  return found;
}
// Every string in the source, for finding translations nobody needs.
function written() {
  const found = new Set();
  for (const name of scripts)
    walk(tree(name), (node) => {
      if (node.type === "StringLiteral") found.add(node.value);
      if (node.type === "ObjectProperty" && node.key.type === "Identifier")
        found.add(node.key.name);
    });
  for (const name of [...files("", ".html"), ...files("controls", ".html")]) {
    const html = fs.readFileSync(path.join(app, name), "utf8");
    for (const [, value] of html.matchAll(/(?:>|=")([^<>"]+)(?=[<"])/g))
      found.add(value.trim().replace(/\s+/g, " "));
  }
  return found;
}
module.exports = { translated, written, tree, walk, text, scripts };
