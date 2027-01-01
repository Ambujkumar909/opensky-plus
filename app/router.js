// Where a request goes, always in the same order, whether it was typed or
// spoken and whichever AI is connected: a saved workflow, a numbered button, a
// whole command that Jarvis knows, and otherwise the AI. Stop, the rule for
// browsers and apps that aren't installed come before this or hold on every way.
const { navigation, validate } = require("./commands");

// A command that couldn't be carried out here, such as “pause the video” when
// nothing tells what plays. The AI looks at the screen instead.
const handOver = Symbol("hand over");

// `workflow` and `numbers` say whether the words are theirs. What they return
// comes back as `result`. `allow` can leave a command to the AI.
function route(text, { workflow, numbers, shortcuts, language, allow }) {
  const saved = workflow?.(text);
  if (saved) return { to: "workflow", result: saved };
  const step = shortcuts.match(text, language);
  const numbered = numbers?.(text);
  if (numbered) return { to: "number", result: numbered };
  if (!step || (allow && !allow(step))) return { to: "ai" };
  const { then, ...first } = step;
  return { to: "command", steps: then ? [first, then] : [first] };
}
// ChatGPT decides about pressed keys and clicks by itself. What only moves
// around, and a whole sentence that Jarvis knows, never goes there.
const plainOnes = (step) =>
  step.whole || navigation(step) || step.action === "copy_region";

// Carries out spoken words without the AI, if they need none. `stale` tells
// whether something else came up meanwhile. True when this request is over.
async function withoutAI(client, text, stale, allow) {
  const { workflow, numbers, shortcuts, language, point } = client;
  const { to, result, steps } = route(text, {
    workflow,
    numbers,
    shortcuts,
    language,
    allow,
  });
  if (to === "workflow" || to === "number") {
    const said = await result;
    if (!stale()) client.done(said);
    return true;
  }
  if (to === "command") {
    const said = await client.act(validate(steps), true);
    if (stale()) return true;
    if (said !== handOver) {
      shortcuts.completed(steps[0]);
      client.done(said || "Done · " + text);
      return true;
    }
    client.arm();
  }
  if (point && (await point(text))) {
    if (!stale()) client.done("Marked");
    return true;
  }
  return stale();
}
module.exports = { handOver, plainOnes, route, withoutAI };
