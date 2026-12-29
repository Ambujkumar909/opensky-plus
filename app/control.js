// Lets other programs on this computer ask for the same as the person can, if
// they turned it on. It listens where only this account can connect, and every
// request needs a key that is new each time Jarvis starts.
const { createHash, randomBytes, timingSafeEqual } = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { saveFile } = require("./save-file");

const largest = 1 << 20;
const digest = (text) => createHash("sha256").update(String(text)).digest();
class Control {
  // `file` tells the other side where to connect. `ops` are the only requests.
  constructor({ file, ops, platform = process.platform }) {
    Object.assign(this, { file, ops, platform });
  }
  async start() {
    if (this.server) return;
    const token = randomBytes(32).toString("hex");
    this.token = digest(token);
    if (this.platform !== "win32")
      this.folder = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-"));
    const address = this.folder
      ? path.join(this.folder, "control")
      : "\\\\.\\pipe\\jarvis-" + randomBytes(16).toString("hex");
    const server = (this.server = net.createServer((socket) =>
      this.serve(socket),
    ));
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(address, resolve);
    });
    saveFile(this.file, JSON.stringify({ address, token }));
  }
  serve(socket) {
    let text = "";
    socket.setEncoding("utf8");
    socket.setTimeout(10000, () => socket.destroy());
    socket.on("error", () => {});
    socket.on("data", (part) => {
      text += part;
      if (text.length > largest) return socket.destroy();
      const end = text.indexOf("\n");
      if (end < 0) return;
      const line = text.slice(0, end);
      text = "";
      socket.removeAllListeners("data");
      socket.setTimeout(0);
      this.answer(line).then((reply) =>
        socket.end(JSON.stringify(reply) + "\n"),
      );
    });
  }
  async answer(line) {
    try {
      const { token, op, args = {} } = JSON.parse(line) ?? {};
      if (
        typeof token !== "string" ||
        !timingSafeEqual(digest(token), this.token)
      )
        return { error: "Not allowed." };
      if (typeof op !== "string" || !Object.hasOwn(this.ops, op))
        return { error: "Unknown request." };
      return { value: (await this.ops[op](Object(args))) ?? null };
    } catch (error) {
      return { error: error?.message || "That didn’t work" };
    }
  }
  stop() {
    this.server?.close();
    this.server = null;
    fs.rmSync(this.file, { force: true });
    if (this.folder) fs.rmSync(this.folder, { recursive: true, force: true });
    this.folder = null;
  }
}

// One request with a numbered or bulleted line for each task is a list. They
// run one after another, and one that fails ends the list.
const item = /^\s*(?:\d{1,2}[.)]|[-*•])\s+(.*\S)\s*$/;
const heading =
  /^\s*(?:please\s+)?(?:(?:do|run) (?:these|the following)(?: tasks| things)?|(?:my )?(?:tasks|to-?dos|to-?do list))(?: in order| one by one)?\s*:\s*$/i;
const goesOn =
  /[.,;:]?\s*\(?keep going (?:even )?if (?:one|it|this) fails\)?\.?$/i;
function tasksIn(text) {
  const lines = String(text)
    .split(/\r?\n/)
    .filter((line) => line.trim());
  if (heading.test(lines[0])) lines.shift();
  const list = lines.map((line) => item.exec(line)?.[1]);
  const keep = lines.some((line) => goesOn.test(line));
  const said = list.filter(Boolean).map((one) => one.replace(goesOn, ""));
  // Words above the list, or between its lines, belong to one task.
  const rest = lines.filter((line, i) => !list[i] && !goesOn.test(line.trim()));
  return said.length > 1 && !rest.length
    ? {
        // What a checklist has ticked off is done.
        tasks: said
          .filter((one) => one && !/^\[x\] /i.test(one))
          .map((one) => one.replace(/^\[ \] /, "")),
        keep,
      }
    : { tasks: [String(text).trim()], keep: false };
}
module.exports = { Control, tasksIn };
