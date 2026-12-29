// The command box: everything around the field while the bar is open. It takes
// Freefall's layout (MIT, see NOTICE.md). Only the main process knows the facts.
let boxed = false;
let box = { state: "idle", word: "", recent: [] };
function wantsBox() {
  return (
    boxed &&
    mode === "idle" &&
    !lesson &&
    !prefs?.wayland &&
    $("settings").hidden &&
    $("sheet").hidden
  );
}
function openBox(on) {
  if (boxed === on) return;
  boxed = on;
  refresh();
}
const act = (action, value) => sky.invoke("box", action, value).catch(fail);
const linkTo = (label, onclick, props) =>
  h("button.quiet", { onclick, ...props }, label);
const heading = (text, link) => h(".hd", null, h("span", null, text), link);
const glyph = (status) =>
  h(
    "i.gl." + status,
    null,
    status === "done" && "✓",
    status === "failed" && "✕",
  );
function lasted(ms) {
  const s = ms / 1000;
  if (s < 10) return tr("{seconds} s", { seconds: s.toFixed(1) });
  if (s < 60) return tr("{seconds} s", { seconds: Math.round(s) });
  return tr("{minutes} min", { minutes: Math.round(s / 60) });
}
function ago(at) {
  const minutes = Math.max(1, Math.round((Date.now() - at) / 60000));
  if (minutes < 60) return tr("{minutes} min", { minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return tr("{hours} h", { hours });
  return new Date(at).toLocaleDateString(prefs.locale, { weekday: "short" });
}
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
const modeWords = {
  rehearse: ["Dry run", "Shows what it would do. Nothing is clicked."],
  act: [
    "Background",
    "Acts in your apps while you keep working. Your pointer stays put.",
  ],
  drive: ["Drive", "Uses your real mouse and keyboard. Move to take over."],
  guide: [
    "Guide",
    "Explains, points and draws. You do the clicking; it never acts.",
  ],
};
// Turns this service's live model on or off, when it has one.
function liveRow() {
  const pair = livePair(prefs.provider);
  if (!pair || prefs.voice === false) return null;
  const live = isLive(prefs.provider);
  return toggles(
    tr("Live"),
    live ? tr("Listening and watching") : tr("Talk while it watches and acts"),
    live,
    async (on) => {
      const { connection, id } = on ? pair.live : pair.quiet;
      await connect(connection, prefs.models[connection] || id).catch(fail);
    },
  );
}
// The keys stand where each language puts them.
function holdHint() {
  const [before, after] = tr("Hold {keys} to talk from any app", {
    keys: "\n",
  }).split("\n");
  return [before, h("kbd", null, box.talk.join(" ")), after];
}
// Right after setup, until the first request. It needs no AI and no key.
function firstCard() {
  const sample = "open Calculator";
  return h(
    ".card",
    { role: "region", "aria-label": tr("First task") },
    h(
      "p.said",
      null,
      prefs.boxKeys.length
        ? tr(
            "Start a task: type it above and press Enter, or press {keys} in any app to open this box.",
            { keys: prefs.boxKeys.join(" ") },
          )
        : tr("Start a task: type it above and press Enter."),
    ),
    /^(?:auto|en)/.test(prefs.language) &&
      h(
        ".keys",
        null,
        btn("sec", tr("Try {phrase}", { phrase: "“" + sample + "”" }), () =>
          sky.send("command", sample),
        ),
      ),
  );
}
function answerCard({ text, title, problem }) {
  return h(
    ".card",
    { role: "region", "aria-label": tr("Answer") },
    heading(
      title || tr("Answer"),
      linkTo(tr("Dismiss"), () => act("dismiss")),
    ),
    h("p.said", { dir: "auto" }, text),
    h(
      ".keys",
      null,
      btn("sec", tr("Copy"), () => act("copy")),
      !problem &&
        btn("sec", tr("Insert"), () => act("insert", withoutMarks(text)), {
          title: tr("Types the answer into the field you were in."),
        }),
      problem &&
        btn("sec", tr("Copy a report"), () => act("report"), {
          title: tr("Versions, settings and the problem. No keys and no text."),
        }),
    ),
  );
}
function nowCard({ text, began, steps }) {
  return h(
    ".card",
    { role: "region", "aria-label": tr("Now") },
    h(
      ".top",
      null,
      h("b", { dir: "auto" }, text),
      h("span#elapsed.mono", null, clock(Date.now() - began)),
      h("button.pill", { onclick: () => sky.send("stop") }, h("i"), tr("Stop")),
    ),
    ...steps.map((step) =>
      h(
        ".step." + step.status,
        null,
        glyph(step.status),
        h("span", { dir: "auto" }, step.text),
        step.ms != null && h("small.mono", null, lasted(step.ms)),
      ),
    ),
  );
}
function drawBox() {
  const open = wantsBox();
  if (!open && $("box").hidden) return;
  panel.classList.toggle("boxed", open);
  $("top").hidden = $("box").hidden = !open;
  clearInterval(drawBox.timer);
  if (!open) return;
  $("state").textContent = box.word;
  $("state").className = box.state;
  const modes = Object.entries(modeWords).filter(
    ([name]) => name !== "drive" || prefs.platform !== "linux",
  );
  $("box").replaceChildren(
    ...[
      box.sending &&
        h("p.sending." + (box.leaves ? "out" : "in"), null, box.sending),
      prefs.voice !== false &&
        box.talk?.length > 0 &&
        h(
          "p.hint",
          null,
          ...holdHint(),
          h("small", null, tr("Instant: “scroll down”")),
        ),
      liveRow(),
      segments(
        tr("What it does"),
        modes.map(([name, [title]]) => [name, tr(title)]),
        prefs.mode,
        attempt((value) => set("mode", value)),
      ),
      h("p.note", null, tr(modeWords[prefs.mode][1])),
      box.answer && answerCard(box.answer),
      box.task && heading(tr("Now")),
      box.task && nowCard(box.task),
      heading(
        tr("Recent"),
        linkTo(tr("See all"), () => act("history")),
      ),
      ...(box.recent.length
        ? box.recent.map(({ text, how, ms, at }) =>
            h(
              ".step",
              null,
              glyph(
                ["done", "reply", "note"].includes(how) ? "done" : "failed",
              ),
              h("span", { dir: "auto" }, text),
              h("small.mono", null, lasted(ms)),
              h("small", null, ago(at)),
            ),
          )
        : [
            box.first
              ? firstCard()
              : h("p.note", null, tr("Nothing yet. Ask for something above.")),
          ]),
      h(
        "footer",
        null,
        linkTo(tr("History"), () => act("history")),
        linkTo(tr("Settings"), () => act("settings")),
        linkTo(tr("Quit"), () => sky.send("quit")),
      ),
    ].filter(Boolean),
  );
  if (box.task)
    drawBox.timer = setInterval(() => {
      const node = $("elapsed");
      if (node) node.textContent = clock(Date.now() - box.task.began);
    }, 1000);
}
$("open-settings").append(draw("gear"));
$("open-settings").onclick = () => act("settings");
