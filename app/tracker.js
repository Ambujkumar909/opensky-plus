// What Jarvis is doing right now, for the box, the buddy and the menu: one
// state, the steps of this request and its last answer. Kept in memory only.
const { outline } = require("./rehearse");

const words = {
  idle: "Ready",
  listening: "Listening",
  thinking: "Thinking",
  working: "Working",
  waiting: "Waiting for you",
  paused: "Paused",
  error: "That didn’t work",
  done: "Done",
};
class Tracker {
  constructor({ tr, changed, now = Date.now, later = setTimeout }) {
    Object.assign(this, { tr, changed, now, later });
    this.state = "idle";
    this.voice = false;
    this.task = this.answer = null;
  }
  set(state) {
    clearTimeout(this.timer);
    this.state = state;
    // It says so for a moment, and is then ready again.
    if (state === "done" || state === "error")
      this.timer = this.later(
        () => this.rest(),
        state === "done" ? 2000 : 6000,
      );
    this.timer?.unref?.();
    this.changed();
  }
  rest() {
    this.set(this.voice ? "listening" : "idle");
  }
  begin(text) {
    this.task = { text, began: this.now(), steps: [] };
    this.answer = null;
    this.set("thinking");
  }
  // Call the answer when the step is over, with false if it failed.
  step(step) {
    const steps = this.task?.steps;
    const began = this.now();
    this.set("working");
    if (!steps || steps.length >= 200) return () => {};
    const entry = { text: outline(step, this.tr), status: "active" };
    steps.push(entry);
    return (worked = true) => {
      if (entry.status !== "active" && entry.status !== "waiting") return;
      entry.status = worked ? "done" : "failed";
      entry.ms = this.now() - began;
      if (this.state === "working") this.set("thinking");
    };
  }
  // What the bar is told says it all.
  event(name, data) {
    if (
      name === "busy" &&
      !data &&
      ["thinking", "working"].includes(this.state)
    )
      return this.rest();
    if (name === "listening") return this.set("listening");
    if (name === "status" || name === "answering")
      return this.state === "working" || this.set("thinking");
    if (name === "review") {
      const last = this.task?.steps.at(-1);
      if (last && last.status === (data ? "active" : "waiting"))
        last.status = data ? "waiting" : "active";
      return this.set(data ? "waiting" : "working");
    }
    if (name === "cancel" || name === "reset") {
      if (name === "reset") this.voice = false;
      this.close(false);
      return this.rest();
    }
    if (name !== "end") return;
    const { kind, text, notice } = data;
    this.close(["done", "reply", "note"].includes(kind));
    if (kind === "reply") this.answer = { text };
    if (kind === "notice")
      this.answer = { text: notice.text, title: notice.title, problem: true };
    if (kind === "paused") return this.set("paused");
    if (kind === "notice") return this.set("error");
    if (kind === "missed" || kind === "note") return this.rest();
    this.set("done");
  }
  close(worked) {
    for (const step of this.task?.steps ?? [])
      if (["active", "waiting"].includes(step.status))
        step.status = worked ? "done" : "failed";
    this.task = null;
  }
  dismiss() {
    this.answer = null;
    this.changed();
  }
  view() {
    const { state, task, answer } = this;
    return {
      state,
      word: this.tr(words[state]),
      answer,
      task: task && { ...task, steps: task.steps.slice(-8) },
    };
  }
}
module.exports = { Tracker };
