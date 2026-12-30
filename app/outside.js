// Another program on this computer in the place of an AI. It looks and answers
// with steps, and everything else stays as for any AI: the same checks, the same
// questions, the same limits.
const ChatCompletions = require("./chat-completions");

// Nothing keeps the screen for a program that is gone.
const longest = 85000;
class Outside extends ChatCompletions {
  static label = "The other program";
  proves = false;
  constructor(key, callbacks, patience = longest) {
    super(key, callbacks);
    this.patience = patience;
    const { done } = this;
    this.done = (message) => {
      this.leave(message);
      done(message);
    };
  }
  payload(messages) {
    const before = messages.at(-2);
    return {
      ...(before?.role === "tool" && { result: before.content }),
      content: messages.at(-1).content,
    };
  }
  // The loop waits here for its next answer.
  send(_, { body, signal }) {
    const { content, result } = JSON.parse(body);
    const { promise, resolve, reject } = Promise.withResolvers();
    const texts = content.filter(({ type }) => type === "text").slice(1);
    const settle = (finish, value) => {
      clearTimeout(timer);
      this.turnNow = null;
      finish(value);
    };
    const timer = setTimeout(
      () => settle(resolve, { ok: true, message: { content: "Done" } }),
      this.patience,
    );
    signal.addEventListener("abort", () => settle(reject, Error("Cancelled")), {
      once: true,
    });
    this.show({
      image: content.findLast(({ type }) => type === "image_url")?.image_url
        .url,
      note: texts.map(({ text }) => text).join("\n"),
      result,
      reply: (message) => settle(resolve, { ok: true, message }),
    });
    return promise;
  }
  read({ message }) {
    return message;
  }
  show(turn) {
    this.turnNow = turn;
    this.watcher?.resolve(turn);
    this.watcher = null;
  }
  leave(message = "") {
    if (this.over !== undefined) return;
    this.over = message;
    this.show(null);
  }
  fail(message) {
    this.leave(message);
    super.fail(message);
  }
  close() {
    super.close();
    this.leave();
  }
  // The latest picture, as soon as it's there. Null once the session is over.
  look() {
    if (this.over !== undefined) return Promise.resolve(null);
    if (this.turnNow) return Promise.resolve(this.turnNow);
    this.watcher ??= Promise.withResolvers();
    return this.watcher.promise;
  }
  // The steps for the picture it saw last, and then what became of them.
  async give(steps) {
    const turn = this.turnNow;
    if (!turn) throw Error("Look at the screen first.");
    this.calls = (this.calls || 0) + 1;
    turn.reply({
      role: "assistant",
      content: null,
      tool_calls: [
        {
          id: "outside-" + this.calls,
          type: "function",
          function: {
            name: "desktop",
            arguments: JSON.stringify({ steps }),
          },
        },
      ],
    });
    const next = await this.look();
    return next ? next.result || next.note || "" : this.over;
  }
  end() {
    this.turnNow?.reply({ content: "Done" });
  }
}
module.exports = { Outside };
