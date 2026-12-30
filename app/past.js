// The History window: what was asked, day by day, and where the time went.
let tasks = [],
  chosen,
  query = "";
const how = {
  done: ["done", "Done"],
  reply: ["done", "Done"],
  note: ["done", "Done"],
  unconfirmed: ["waiting", "Not confirmed"],
  asked: ["waiting", "Asked you"],
  stopped: ["failed", "Stopped"],
  paused: ["waiting", "Paused"],
  notice: ["failed", "That didn’t work"],
  missed: ["failed", "That didn’t work"],
};
const modeNames = {
  act: "Background",
  drive: "Drive",
  rehearse: "Dry run",
  guide: "Guide",
};
const stateOf = (task) => how[task.how] || how.stopped;
const seconds = (ms) =>
  tr("{seconds} s", { seconds: (ms / 1000).toFixed(ms < 9950 ? 1 : 0) });
const time = (at) =>
  new Date(at).toLocaleTimeString(prefs.locale, {
    hour: "numeric",
    minute: "2-digit",
  });
function dayOf(at) {
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (at >= midnight) return tr("Today");
  // Noon the day before is right also when the clocks change.
  const before = new Date(midnight - 12 * 3600000).setHours(0, 0, 0, 0);
  return at >= before ? tr("Yesterday") : tr("Earlier");
}
const number = (value) => value.toLocaleString(prefs.locale);
// Only what the service itself reported. A missing number is said, not guessed.
function aiUse({ ai, by }) {
  if (by === "here") return tr("AI on this computer, which costs nothing");
  if (by === "uncounted") return tr("This connection doesn’t say what it used");
  if (!ai) return null;
  const { requests, reported = 0, cost } = ai;
  if (!requests) return tr("No AI used");
  return [
    tr("{count} AI requests", { count: number(requests) }),
    reported > 0 &&
      tr(
        ai.cached > 0
          ? "{in} tokens sent ({cached} from the cache), {out} back"
          : "{in} tokens sent, {out} back",
        {
          in: number(ai.in ?? 0),
          cached: number(ai.cached ?? 0),
          out: number(ai.out ?? 0),
        },
      ),
    cost !== undefined &&
      tr("${cost} charged", { cost: cost.toFixed(cost < 0.01 ? 5 : 3) }),
    reported < requests &&
      tr("The service sent no token numbers for {count} of the requests", {
        count: number(requests - reported),
      }),
  ]
    .filter(Boolean)
    .join(" · ");
}
const usedOn = (day) =>
  tasks
    .filter((task) => dayOf(task.at) === day)
    .reduce((sum, { ai }) => sum + (ai?.requests ?? 0), 0);
const glyph = (task) =>
  h(
    "i.gl." + stateOf(task)[0],
    { title: tr(stateOf(task)[1]) },
    { done: "✓", failed: "✕" }[stateOf(task)[0]],
  );
const list = h("div.list");
const find = h("input.find", {
  placeholder: tr("Search what you asked"),
  type: "search",
  dir: "auto",
});
find.oninput = () => {
  query = find.value;
  load();
};
function drawList() {
  let day;
  list.replaceChildren(
    ...tasks.flatMap((task) => {
      const next = dayOf(task.at);
      // With a search, or a cut list, the sum would be too small.
      const whole = !query && tasks.length < 50 && next !== tr("Earlier");
      const requests = whole && next !== day && usedOn(next);
      const count = requests
        ? " · " + tr("{count} AI requests", { count: number(requests) })
        : "";
      const title = next !== day && h("h2", null, next + count);
      day = next;
      return [
        title,
        h(
          "button.task",
          {
            "aria-current": String(task === chosen),
            onclick: () => {
              chosen = task;
              drawList();
              drawTask();
            },
          },
          glyph(task),
          h(
            "span",
            null,
            h("b", { dir: "auto" }, task.text),
            h("small", null, time(task.at)),
          ),
          h("small.mono", null, seconds(task.ms)),
        ),
      ].filter(Boolean);
    }),
  );
}
// Where the time of one step went. Seeing the screen is part of the wait for
// the AI, so what is left of that wait is its thinking.
const clocks = [
  ["see", "Look"],
  ["think", "Think"],
  ["act", "Do"],
  ["waited", "Wait for you"],
];
function times({ think = 0, see = 0, waited = 0, ms = 0 }) {
  return {
    see: Math.min(see, think),
    think: Math.max(0, think - see),
    act: Math.max(0, ms - waited),
    waited: Math.min(waited, ms),
  };
}
const total = (step) => (step.think || 0) + (step.ms || 0);
function drawTask() {
  const detail = $("detail");
  if (!chosen)
    return detail.replaceChildren(
      h(
        "h1",
        null,
        tr(query ? "Nothing matches your search." : "No tasks yet"),
      ),
      !query &&
        h(
          "p.note",
          null,
          tr("Ask Jarvis for something, and each step shows up here."),
        ),
    );
  const task = chosen;
  const longest = Math.max(1, ...task.steps.map(total));
  const waited = task.steps.reduce((sum, step) => sum + (step.waited || 0), 0);
  detail.replaceChildren(
    ...[
      h("h1", { dir: "auto" }, task.text),
      h(
        "p.note",
        null,
        [
          dayOf(task.at) + " " + time(task.at),
          tr(modeNames[task.mode] || "Background"),
          tr("{count} steps", { count: task.steps.length }),
          seconds(task.ms),
          waited > 0 &&
            tr("{seconds} s of it waiting for you", {
              seconds: (waited / 1000).toFixed(1),
            }),
        ]
          .filter(Boolean)
          .join(" · "),
      ),
      aiUse(task) && h("p.note", null, aiUse(task)),
      task.steps.length > 0 &&
        h(
          "p.legend",
          { "aria-hidden": "true" },
          ...clocks.map(([name, title]) =>
            h("span", null, h("i." + name), tr(title)),
          ),
        ),
      ...task.steps.map((step, i) => {
        const parts = times(step);
        const spoken = clocks
          .map(([name, title]) => tr(title) + " " + seconds(parts[name]))
          .join(", ");
        return h(
          ".line",
          { "aria-label": step.words + ", " + spoken, title: spoken },
          h("small.mono", null, i + 1),
          h("span", { dir: "auto" }, step.words),
          h(
            "i.gl." + (step.failed ? "failed" : "done"),
            null,
            step.failed ? "✕" : "✓",
          ),
          h(
            "span.bar",
            null,
            ...clocks
              .filter(([name]) => parts[name] > 0)
              .map(([name]) =>
                h("i." + name, {
                  style: "width:" + (parts[name] / longest) * 100 + "%",
                }),
              ),
          ),
          h("b.mono", null, (total(step) / 1000).toFixed(2) + " s"),
        );
      }),
      h(
        ".keys",
        null,
        btn("sec", tr("Replay as a dry run"), () =>
          sky.invoke("history", "practice", task.at).catch(fail),
        ),
        btn("sec", tr("Copy log"), () =>
          sky.invoke("history", "copy", task.at).catch(fail),
        ),
      ),
    ].filter(Boolean),
  );
}
async function load() {
  const at = chosen?.at;
  const asked = query;
  const found = await sky.invoke("history", "find", asked);
  if (asked !== query) return;
  tasks = found;
  chosen = tasks.find((task) => task.at === at) ?? tasks[0];
  drawList();
  drawTask();
}
sky.on("ui", (name) => {
  if (name === "history") load().catch(fail);
});
sky
  .invoke("settings")
  .then((saved) => {
    prefs = saved;
    setPlatform(saved.platform);
    setUiLanguage(saved.locale);
    document.title = tr("Jarvis History");
    find.placeholder = tr("Search what you asked");
    find.setAttribute("aria-label", find.placeholder);
    $("side").append(find, list);
    return load();
  })
  .catch(fail);
