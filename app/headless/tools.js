// The words that aren't requests: opensky-cli doctor, replay, bench,
// speech-model and mcp.
const { readFileSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { Ears } = require("../ears");
const { folder, ask, serve, serveHttp } = require("./mcp");

const usageError = (message) => Object.assign(Error(message), { exit: 2 });
const percentile = (sorted, share) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
async function time(work) {
  const began = performance.now();
  await work();
  return performance.now() - began;
}

const tools = {
  // What works here. Nothing leaves this computer.
  async doctor(args, { print, env, screen, table, reach = ask }) {
    parseArgs({ args, options: {} });
    let bad = 0;
    const line = (ok, name, detail) => {
      if (ok === false) bad++;
      print((ok === false ? "✕ " : ok ? "✓ " : "· ") + name + ": " + detail);
    };
    line(
      true,
      "System",
      `${process.platform} ${process.arch}, ${os.release()}`,
    );
    try {
      let shot;
      const ms = await time(async () => (shot = await screen().frame()));
      line(
        !!shot,
        "Screen",
        shot ? `a picture in ${Math.round(ms)} ms` : "empty",
      );
    } catch (error) {
      line(false, "Screen", error.message);
    }
    const keys = Object.entries(table).filter(
      ([, entry]) => entry.env && env[entry.env],
    );
    line(
      keys.length > 0 || null,
      "AI from the environment",
      keys.map(([id]) => id).join(", ") || "none, so pass --provider",
    );
    try {
      const { length } = await reach("tasks", {});
      line(true, "The app", `open, other programs allowed, ${length} tasks`);
    } catch (error) {
      line(null, "The app", error.message);
    }
    return bad ? 1 : 0;
  },
  // A task from the history, step by step, with where its time went.
  replay(args, { print, env }) {
    const { positionals } = parseArgs({ args, allowPositionals: true });
    const file = positionals[0] || path.join(folder(env), "history.json");
    let list;
    try {
      list = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      throw usageError("No history in " + file + ".");
    }
    const [task] = list;
    if (!Array.isArray(task?.steps)) throw usageError("No tasks yet.");
    const cell = (ms) => String(ms ?? 0).padStart(7);
    print(new Date(task.at).toISOString() + "  " + task.text);
    print(`Mode ${task.mode}, ended ${task.how}, ${task.ms} ms`);
    print("       look  think     do   wait  step");
    task.steps.forEach((step, i) => {
      const { see = 0, think = 0, ms = 0, waited = 0 } = step;
      print(
        String(i + 1).padStart(3) +
          " " +
          cell(Math.min(see, think)) +
          cell(Math.max(0, think - see)) +
          cell(Math.max(0, ms - waited)) +
          cell(waited) +
          "  " +
          [step.action, step.what, step.failed && "(did not finish)"]
            .filter(Boolean)
            .join(" "),
      );
    });
    return 0;
  },
  // How fast this computer hands over a picture of the screen.
  async bench(args, { print, screen }) {
    const { values } = parseArgs({
      args,
      options: { n: { type: "string", short: "n", default: "10" } },
    });
    const n = Number(values.n);
    if (!Number.isInteger(n) || n < 1 || n > 500)
      throw usageError("Use -n with a number from 1 to 500.");
    const captured = screen();
    const times = [];
    for (let i = 0; i < n; i++) times.push(await time(() => captured.frame()));
    times.sort((a, b) => a - b);
    print(
      `${n} pictures: median ${percentile(times, 0.5).toFixed(1)} ms, ` +
        `p95 ${percentile(times, 0.95).toFixed(1)} ms, ` +
        `slowest ${times.at(-1).toFixed(1)} ms`,
    );
    return 0;
  },
  // The models that Settings adds under Speech recognition.
  async "speech-model"(args, { print, env, get }) {
    const { positionals } = parseArgs({ args, allowPositionals: true });
    const [action = "status", id] = positionals;
    let shown;
    const ears = new Ears({
      folder: path.join(folder(env), "speech"),
      // Whether they can run is the app's question.
      has: () => true,
      fork: () => {},
      whisper: {},
      get,
      changed: () => {
        if (!ears.job) return;
        const { done, total } = ears.state().find((one) => one.id === id);
        const share = Math.floor((100 * done) / total);
        if (share !== shown) print("progress " + (shown = share) + "%");
      },
    });
    const known = ears.state().map((one) => one.id);
    if (action === "status" && !id) {
      for (const one of ears.state())
        print(`${one.id} ${one.phase} ${Math.round(one.total / 1e6)} MB`);
      return 0;
    }
    if (!["install", "remove"].includes(action) || !known.includes(id))
      throw usageError(
        "Use speech-model status, or install or remove with one of: " +
          known.join(", ") +
          ".",
      );
    if (action === "remove") await ears.remove(id);
    else if (!ears.complete(id)) await ears.install(id);
    const { phase } = ears.state().find((one) => one.id === id);
    print(id + " " + phase);
    return phase === (action === "remove" ? "missing" : "ready") ? 0 : 1;
  },
  // For other programs. stdout belongs to the protocol.
  async mcp(args, { env, stdin, stdout, signals }) {
    const { values } = parseArgs({
      args,
      options: { http: { type: "string" } },
    });
    if (!values.http) return serve({ input: stdin, output: stdout });
    const server = await serveHttp(values.http, { env });
    await new Promise((resolve) => signals.once("SIGINT", resolve));
    server.close();
    return 0;
  },
};
module.exports = { tools };
