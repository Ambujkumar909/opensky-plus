// Gives the app another name: node scripts/rename.js Deskling NewName
// To merge a newer Opensky, run it on a copy of theirs first, with
// “Opensky Deskling”, so that only real changes show up as differences.
// Lowercase “opensky” is an internal name (settings, IPC, variables) and stays.
const { execFileSync } = require("node:child_process");
const { readFileSync, writeFileSync } = require("node:fs");

const [from, to] = process.argv.slice(2);
if (![from, to].every((name) => /^[A-Z][A-Za-z]{2,20}$/.test(name)))
  throw Error("Give the old and the new name, as in: Deskling Tandem");
// These credit Opensky, so its name has to stay.
const credits = ["LICENSE", "NOTICE.md", "README.md", "scripts/rename.js"];
const files = execFileSync(
  "git",
  ["grep", "-lI", from, "--", ".", ...credits.map((f) => ":!" + f)],
  { encoding: "utf8" },
).trim();
for (const file of files.split("\n")) {
  const text = readFileSync(file, "utf8")
    .split("\n")
    .map((line) =>
      /saad kamal/i.test(line) ? line : line.replaceAll(from, to),
    )
    .join("\n")
    .replaceAll(
      `app.${from.toLowerCase()}.desktop`,
      `app.${to.toLowerCase()}.desktop`,
    );
  writeFileSync(file, text);
}
