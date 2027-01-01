// What Jarvis does with a step. Outside “act”, nothing reaches the mouse, the
// keyboard, an app, the clipboard or a file. A step only becomes a note on screen.
const { keyNames, visible } = require("./controls/question");
const { cost } = require("./controls/cost");
const { marks } = require("./commands");

// “drive” does the same as “act”, but with the person's own pointer in the open.
// Their hand on the mouse then takes over.
const modes = ["act", "drive", "rehearse", "guide"];
const works = (mode) => mode === "act" || mode === "drive";
const workMode = (value) => (modes.includes(value) ? value : "act");

// How long things take. Only the show, never a safety check.
const paces = {
  careful: { glide: 720, rest: 600, frames: 16, show: 2600 },
  normal: { glide: 220, rest: 55, frames: 1, show: 1600 },
  fast: { glide: 90, rest: 25, frames: 1, show: 900 },
};
// Before there were three, there was a switch for a slower mouse.
const paceName = ({ pace, slow } = {}) =>
  Object.hasOwn(paces, pace) ? pace : slow ? "careful" : "normal";
const paceOf = (config) => paces[paceName(config)];

// What a note says about one step, with the button's own name if it's known.
// The same for a list of steps. Typed text can be a password, so it's only
// counted, as the history does.
function outline({ action, text, what }, tr) {
  if (action !== "type")
    return describe({ action, text: text ?? what }, null, tr);
  const count = text == null ? parseInt(what) || 0 : [...text].length;
  return tr("Type {count} characters", { count });
}
function describe({ action, text, dy, seconds }, item, tr, { secret } = {}) {
  const name = item?.name && visible(item.name);
  const short = (value) => {
    const letters = [...visible(value)];
    return letters.length > 60 ? letters.slice(0, 60).join("") + "…" : value;
  };
  switch (action) {
    case "click":
      return name ? tr("Click “{name}”", { name }) : tr("Click here");
    case "double_click":
      return name
        ? tr("Double-click “{name}”", { name })
        : tr("Double-click here");
    case "right_click":
      return name
        ? tr("Right-click “{name}”", { name })
        : tr("Right-click here");
    case "move":
      return tr("Move the mouse here");
    case "drag":
      return tr("Drag this");
    case "scroll":
      return tr(dy < 0 ? "Scroll up" : "Scroll down");
    case "press":
      return tr("Press {keys}", { keys: keyNames(text) });
    case "type":
      return secret
        ? tr("Type the password")
        : tr("Type “{text}”", { text: visible(short(text)) });
    case "open":
      return tr("Open {name}", { name: short(text) });
    case "minimize":
      return tr("Minimize the window");
    case "pause":
      return tr("Pause what’s playing");
    case "copy_region":
      return tr("Copy a picture of this");
    case "record":
      return tr("Record {seconds} seconds", { seconds });
    default:
      return tr("Working");
  }
}

// Shows the steps in order and says what became of them. `show` draws a note,
// `find` names the control at a place and `pause` ends early on Stop.
async function rehearse(
  steps,
  mode,
  { show, find, pause, tr, front, field, log },
) {
  let shown = 0;
  for (const step of steps) {
    if (/^(?:wait|expect)/.test(step.action)) continue;
    if (marks.includes(step.action)) {
      await show(step);
      continue;
    }
    // A saved workflow knows a button by its name alone.
    const item =
      step.x != null
        ? await find?.(step)
        : step.action.includes("click") && step.text
          ? { name: step.text }
          : null;
    const at = field?.();
    const secret = step.action === "type" && !!at?.secret;
    const words = describe(step, item, tr, { secret });
    const asks = cost(step, { item, app: front?.(), secret });
    const place =
      step.x != null
        ? step
        : ["type", "press"].includes(step.action) && at?.w > 0
          ? { x: at.x + at.w / 2, y: at.y + at.h / 2 }
          : { x: 500, y: 400 };
    shown++;
    log?.(step);
    const note = {
      action: "label",
      x: Math.max(0, Math.min(1000, place.x)),
      y: Math.max(0, Math.min(1000, place.y)),
      text:
        (mode === "rehearse" ? shown + " · " : "") +
        words +
        (asks && mode === "rehearse" ? " · " + tr("asks you first") : ""),
    };
    // Each note takes the place of the one before.
    await show(note, true);
    // A person does one thing at a time.
    if (mode === "guide") break;
    await pause();
  }
  if (!shown) return "";
  return mode === "guide"
    ? "Guide mode: nothing was sent. The first step was pointed out on screen. Tell the person in one or two sentences to do it themselves and to say when it’s done. Do not call for more actions now."
    : "Practice mode: these steps were only shown on screen. Nothing was sent and nothing changed, so do not repeat them. If more steps would follow, list them in your answer. Say that nothing was really done.";
}
// The AI hears this before its first step.
const rules = {
  act: "",
  drive: "",
  rehearse:
    "Practice mode is on. Every step you ask for is shown to the person and never sent. The screen will not change. Plan the whole request in one batch as far as you can see it, then finish with a short list of the steps. Never claim that something was done.",
  guide:
    "Guide mode is on. You can’t click, type, open or press anything. Point things out with label, box and line, and tell the person what to do, one step at a time.",
};
const notes = {
  rehearse: "Practice mode: nothing was really done.",
  guide: "Guide mode: Jarvis only points. The rest is yours.",
};
module.exports = {
  describe,
  modes,
  notes,
  outline,
  paceName,
  paceOf,
  paces,
  rehearse,
  rules,
  workMode,
  works,
};
