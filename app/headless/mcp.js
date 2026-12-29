// Jarvis for other programs, such as Claude Code, Codex and Cursor, over the
// Model Context Protocol. It passes each call on to the app that is running, and
// has no hands or eyes of its own.
const { createHash, timingSafeEqual } = require("node:crypto");
const { readFileSync } = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { createInterface } = require("node:readline");

const versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const text = (description) => ({ type: "string", description });
const mode = {
  type: "string",
  enum: ["dry-run", "background", "drive", "guide"],
  description:
    "Never one that does more than the person chose in Jarvis. Leave it out to keep theirs.",
};
// What the modes are called outside, and in the app.
const inside = { "dry-run": "rehearse", background: "act" };
const outside = { rehearse: "dry-run", act: "background" };
const object = (properties = {}, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const tools = {
  observe: [
    "The latest picture of the screen, with the mode, the state and the latest tasks. It can hold private things, so ask for it only when a task needs it.",
    object(),
  ],
  run_task: [
    "Start a task in plain words. Follow it with jarvis_task_status. A numbered or bulleted line for each task makes a list that runs one after another; one that fails ends the list unless a line says “keep going if one fails”. Jarvis asks the person before risky steps.",
    object({ text: text("What to do"), mode }, ["text"]),
  ],
  task_status: [
    "One task by the task_id that jarvis_run_task gave: its state, and its outcome once it is over (completed, needs_input or stopped). After a restart an older id is unknown, so check what really happened before you send the task again.",
    object({ id: { type: "integer" } }, ["id"]),
  ],
  tasks: ["The tasks since Jarvis started, newest first.", object()],
  act: [
    "Run steps for the picture that jarvis_observe returned last, at most 8. x and y go from 0 to 1000 across the whole picture. Call jarvis_observe again afterwards. Jarvis asks the person before risky steps.",
    object(
      {
        steps: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: require("../commands").tool.parameters.properties.steps.items,
        },
      },
      ["steps"],
    ),
  ],
  point: [
    "Point at a button or a text on the screen for the person. Nothing is clicked.",
    object({ instruction: text("For example: the Apply button") }, [
      "instruction",
    ]),
  ],
  decide: [
    "Ask the AI that Jarvis uses typed questions about the screen. Nothing is done.",
    object(
      {
        questions: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: object(
            {
              name: text("A short name for the answer"),
              kind: { type: "string", enum: ["predicate", "choice", "score"] },
              instructions: text("The question"),
              options: {
                type: "array",
                items: { type: "string" },
                description: "Only for a choice",
              },
              levels: {
                type: "integer",
                minimum: 2,
                maximum: 10,
                description: "Only for a score",
              },
            },
            ["name", "kind", "instructions"],
          ),
        },
      },
      ["questions"],
    ),
  ],
  stop: ["Stop the current task and everything that waits.", object()],
  set_mode: ["Change what Jarvis does with steps.", object({ mode }, ["mode"])],
};
const list = Object.entries(tools).map(
  ([name, [description, inputSchema]]) => ({
    name: "jarvis_" + name,
    description,
    inputSchema,
  }),
);

const folder = (env = process.env, platform = process.platform) =>
  env.JARVIS_DATA_DIR ||
  path.join(
    platform === "win32"
      ? env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")
      : platform === "darwin"
        ? path.join(os.homedir(), "Library", "Application Support")
        : env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"),
    "Jarvis",
  );
const away =
  "Jarvis isn’t reachable. Open it, and turn on “Let other programs use Jarvis” in Settings, under Privacy.";
function ask(op, args, file = path.join(folder(), "control.json")) {
  return new Promise((resolve, reject) => {
    let address, token;
    try {
      ({ address, token } = JSON.parse(readFileSync(file, "utf8")));
    } catch {
      return reject(Error(away));
    }
    let reply = "";
    const socket = net.connect(address, () =>
      socket.write(JSON.stringify({ token, op, args }) + "\n"),
    );
    socket.setEncoding("utf8");
    socket.on("data", (part) => (reply += part));
    socket.on("error", () => reject(Error(away)));
    socket.on("end", () => {
      try {
        const { value, error } = JSON.parse(reply);
        if (error) reject(Error(error));
        else resolve(value);
      } catch {
        reject(Error(away));
      }
    });
  });
}

async function call(name, args = {}, request = ask) {
  const op = name.replace(/^jarvis_/, "");
  if (!name.startsWith("jarvis_") || !Object.hasOwn(tools, op))
    throw Object.assign(Error("Unknown tool: " + name), { code: -32602 });
  const sent = { ...args };
  if (sent.mode) sent.mode = inside[sent.mode] ?? sent.mode;
  let value = await request(op, sent);
  const content = [];
  if (value?.mode)
    value = { ...value, mode: outside[value.mode] ?? value.mode };
  if (op === "observe") {
    const { image, ...rest } = value;
    value = rest;
    const [, mimeType, data] =
      /^data:(image\/[a-z]+);base64,(.+)$/s.exec(image ?? "") ?? [];
    if (data) content.push({ type: "image", data, mimeType });
  }
  content.unshift({
    type: "text",
    text: typeof value === "string" ? value : JSON.stringify(value),
  });
  return { content };
}
// One message in, one out. A notification gets nothing back.
async function handle(message, request) {
  const { id, method, params = {} } = message ?? {};
  if (id === undefined || id === null) return null;
  const answer = (result) => ({ jsonrpc: "2.0", id, result });
  const refuse = (code, text) => ({
    jsonrpc: "2.0",
    id,
    error: { code, message: text },
  });
  switch (method) {
    case "initialize":
      return answer({
        protocolVersion: versions.includes(params.protocolVersion)
          ? params.protocolVersion
          : versions[0],
        capabilities: { tools: {} },
        serverInfo: {
          name: "jarvis",
          version: require("../../package.json").version,
        },
      });
    case "ping":
      return answer({});
    case "tools/list":
      return answer({ tools: list });
    case "tools/call":
      try {
        return answer(
          await call(String(params.name), params.arguments, request),
        );
      } catch (error) {
        if (error.code) return refuse(error.code, error.message);
        return answer({
          content: [{ type: "text", text: error.message }],
          isError: true,
        });
      }
    default:
      return refuse(-32601, "Unknown method.");
  }
}
const invalid = {
  jsonrpc: "2.0",
  id: null,
  error: { code: -32700, message: "Not valid JSON." },
};
function serve({
  input = process.stdin,
  output = process.stdout,
  request,
} = {}) {
  const lines = createInterface({ input });
  const send = (message) => output.write(JSON.stringify(message) + "\n");
  const open = new Set();
  lines.on("line", (line) => {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return send(invalid);
    }
    const work = handle(message, request).then((reply) => reply && send(reply));
    open.add(work);
    work.finally(() => open.delete(work));
  });
  return new Promise((resolve) =>
    lines.once("close", () =>
      Promise.allSettled([...open]).then(() => resolve(0)),
    ),
  );
}

const digest = (value) => createHash("sha256").update(value).digest();
// Only on this computer, and only with the key from the environment.
function serveHttp(where, { env = process.env, request } = {}) {
  const [, port] = /^127\.0\.0\.1:(\d{1,5})$/.exec(where) ?? [];
  if (!port || +port > 65535)
    throw Object.assign(Error("Use --http 127.0.0.1:<port>."), { exit: 2 });
  const token = env.JARVIS_MCP_TOKEN ?? "";
  if (!/^[\x21-\x7e]{32,}$/.test(token))
    throw Object.assign(
      Error(
        "Set JARVIS_MCP_TOKEN to a random secret of 32 or more characters.",
      ),
      { exit: 2 },
    );
  const expected = digest("Bearer " + token);
  const server = http.createServer((req, res) => {
    const end = (status, body, headers) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(body && JSON.stringify(body));
    };
    if (!timingSafeEqual(digest(req.headers.authorization ?? ""), expected))
      return end(401, null, { "WWW-Authenticate": "Bearer" });
    if (req.url !== "/mcp") return end(404);
    if (req.method !== "POST") return end(405, null, { Allow: "POST" });
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (part) => {
      body += part;
      if (body.length > 1 << 20) req.destroy();
    });
    req.on("end", async () => {
      let message;
      try {
        message = JSON.parse(body);
      } catch {
        return end(400, invalid);
      }
      const reply = await handle(message, request);
      if (reply) end(200, reply);
      else end(202);
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(+port, "127.0.0.1", () => resolve(server));
  });
}
module.exports = { ask, folder, handle, serve, serveHttp, tools: list };
