// Gives the app another name: node scripts/rename.js Jarvis NewName
// To merge a newer Opensky, run it on a copy of theirs first, with
// “Opensky Jarvis”, so that only real changes show up as differences.
// Lowercase “opensky” is an internal name (settings, IPC, variables) and stays.
const { execFileSync } = require("node:child_process");
const { readFileSync, writeFileSync } = require("node:fs");

const [from, to] = process.argv.slice(2);
if (![from, to].every((name) => /^[A-Z][A-Za-z]{2,20}$/.test(name)))
  throw Error("Give the old and the new name, as in: Jarvis Tandem");
// These credit Opensky, so its name has to stay.
const credits = ["LICENSE", "NOTICE.md", "README.md", "scripts/rename.js"];
// As speech can write it, too: “Jar Vis”.
const cap = (word) => word[0].toUpperCase() + word.slice(1);
const ways = (name) => {
  const parts = [name.slice(0, 3), cap(name.slice(3))];
  const low = name.toLowerCase();
  return [
    name,
    parts.join(" "),
    parts.join(" ").toLowerCase(),
    parts.join(""),
    low,
  ];
};
const spellings = ways(from)
  .map((way, i) => [way, ways(to)[i]])
  .filter(([way]) => way !== "opensky");
const files = execFileSync(
  "git",
  ["grep", "-lIi", from, "--", ".", ...credits.map((f) => ":!" + f)],
  { encoding: "utf8" },
).trim();
for (const file of files.split("\n")) {
  const text = readFileSync(file, "utf8")
    .split("\n")
    .map((line) =>
      /saad kamal/i.test(line)
        ? line
        : spellings.reduce((t, [a, b]) => t.replaceAll(a, b), line),
    )
    .join("\n");
  writeFileSync(file, text);
}
