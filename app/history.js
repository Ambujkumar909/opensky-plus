// What was asked and which steps followed, on this computer only. Typed text
// is never kept, only how long it was.
const fs = require("node:fs");
const { saveFile } = require("./save-file");
const { isAddress, shown } = require("./address");
const { meter } = require("./usage");

const most = 200;
const keep = 30 * 24 * 60 * 60 * 1000;
const cut = (text, length) => [...String(text)].slice(0, length).join("");
function stepOf(step, sent) {
  const { action, text } = step;
  const what =
    action === "type"
      ? [...text].length + " characters"
      : action === "open" && isAddress(text)
        ? shown(text).name
        : ["press", "open"].includes(action)
          ? cut(text, 60)
          : "";
  return {
    action,
    ...(what && { what }),
    ...(step.x != null && { at: [Math.round(step.x), Math.round(step.y)] }),
    ms: 0,
    ...(!sent && { sent: false }),
  };
}
class History {
  constructor(file, { now = Date.now } = {}) {
    Object.assign(this, { file, now, list: [], current: null });
    try {
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      this.list = (Array.isArray(saved) ? saved : []).filter(
        (task) =>
          Number.isFinite(task?.at) &&
          typeof task.text === "string" &&
          Array.isArray(task.steps),
      );
    } catch {
      // There is none yet, or it is broken.
    }
    this.trim();
  }
  trim() {
    const oldest = this.now() - keep;
    this.list = this.list.filter(({ at }) => at > oldest).slice(0, most);
  }
  save() {
    try {
      saveFile(this.file, JSON.stringify(this.list));
    } catch {
      // A full disk must not stop a task.
    }
  }
  begin(text, mode) {
    this.end("stopped");
    this.last = performance.now();
    this.looked = 0;
    this.current = {
      at: this.now(),
      text: cut(text, 500),
      mode,
      steps: [],
      ai: { requests: 0 },
    };
  }
  // The same request goes on after a pause, so its steps stay together.
  resume(at) {
    const task = this.list.find((one) => one.at === at);
    if (!task || this.current) return;
    this.list.splice(this.list.indexOf(task), 1);
    this.last = task.from = performance.now();
    this.looked = 0;
    this.current = task;
  }
  // Counts a request to the AI. The numbers can arrive after the task's end.
  spends() {
    const task = this.current;
    if (!task) return () => {};
    return meter(
      (task.ai ??= { requests: 0 }),
      () => task !== this.current && this.save(),
    );
  }
  // Which kind of AI looked at the screen, if it can't be counted.
  uses(kind) {
    if (this.current && kind) this.current.by = kind;
  }
  // Call the answer when the step is over, with false if it failed.
  step(step, sent = true) {
    const steps = this.current?.steps;
    if (!steps || steps.length >= 200) return () => {};
    const entry = stepOf(step, sent);
    const began = performance.now();
    // Before a step comes the picture, and the AI that thinks about it.
    entry.think = Math.round(began - this.last);
    if (this.looked) entry.see = Math.round(this.looked);
    this.looked = 0;
    steps.push(entry);
    return (worked = true) => {
      if (!entry.ms) this.last = performance.now();
      entry.ms ||= Math.round(performance.now() - began);
      if (!worked) entry.failed = true;
    };
  }
  looking(ms) {
    this.looked += ms;
  }
  // A question is open, or it was answered.
  waits(on) {
    const now = performance.now();
    const step = this.current?.steps.at(-1);
    if (on) this.asked = now;
    else if (this.asked && step)
      step.waited = Math.round((step.waited || 0) + now - this.asked);
    if (!on) this.asked = 0;
  }
  end(how) {
    const { current } = this;
    if (!current) return;
    this.current = null;
    const { from, ...task } = current;
    const ms = from
      ? (task.ms ?? 0) + Math.round(performance.now() - from)
      : this.now() - task.at;
    // The same object, because a report about its AI can still come.
    delete current.from;
    this.list.unshift(Object.assign(current, { how, ms }));
    this.trim();
    this.save();
  }
  find(words = "") {
    const query = String(words).trim().toLowerCase();
    return this.list
      .filter(({ text }) => text.toLowerCase().includes(query))
      .slice(0, 50);
  }
  log(at) {
    const task = this.list.find((one) => one.at === at);
    if (!task) return "";
    return [
      new Date(task.at).toISOString() + "  " + task.text,
      "Mode: " + task.mode + ". Ended: " + task.how + ".",
      ...(task.ai ? ["AI: " + JSON.stringify(task.ai)] : []),
      ...task.steps.map(({ action, what, at, ms, sent, failed }, i) =>
        [
          i + 1 + ".",
          action,
          what,
          at && "at " + at.join(", "),
          ms + " ms",
          sent === false && "(not sent)",
          failed && "(did not finish)",
        ]
          .filter(Boolean)
          .join(" "),
      ),
    ].join("\n");
  }
  clear() {
    this.list = [];
    this.current = null;
    fs.rmSync(this.file, { force: true });
  }
}
module.exports = { History };
