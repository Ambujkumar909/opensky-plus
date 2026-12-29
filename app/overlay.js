// Corner shapes follow the system, as in Jarvis's other windows.
if (!/Mac/.test(navigator.platform))
  document.documentElement.classList.add("win");
if (navigator.platform.startsWith("Win"))
  document.documentElement.classList.add("windows");
// The full-screen window can be a fraction of a DIP wider than the monitor.
// Position its marks from the native pixel offset when supplied.
function overlayPoint({ x, y }, pixel) {
  if (pixel)
    return { x: pixel.x / devicePixelRatio, y: pixel.y / devicePixelRatio };
  return { x: (x * innerWidth) / 1000, y: (y * innerHeight) / 1000 };
}
const place = (el, left, top, width, height) =>
  Object.assign(el.style, {
    left: left + "px",
    top: top + "px",
    width: width + "px",
    height: height + "px",
  });
function add(action, { name, color, keep } = {}) {
  if (name) named(name)?.remove();
  const el = document.createElement("div");
  el.className = "mark " + action + (color ? " in-" + color : "");
  if (name) el.dataset.name = name;
  if (keep) el.dataset.keep = "";
  document.body.append(el);
  return el;
}
const named = (name) =>
  [...document.querySelectorAll(".mark")].find(
    (el) => el.dataset.name === name,
  );
// A smooth line through all of its points, drawn at the pace of a hand.
function drawInk(el, points) {
  const at = [];
  for (let i = 0; i < points.length; i += 2)
    at.push([
      (points[i] * innerWidth) / 1000,
      (points[i + 1] * innerHeight) / 1000,
    ]);
  const mid = ([a, b], [c, d]) => [(a + c) / 2, (b + d) / 2];
  let d = "M" + at[0].join(" ");
  for (let i = 1; i < at.length - 1; i++)
    d += "Q" + [...at[i], ...mid(at[i], at[i + 1])].join(" ");
  d += "L" + at.at(-1).join(" ");
  place(el, 0, 0, innerWidth, innerHeight);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  svg.append(path);
  el.append(svg);
  const length = path.getTotalLength();
  path.style.strokeDasharray = path.style.strokeDashoffset = length;
  path.style.animationDuration =
    Math.min(1500, Math.max(200, length / 1.4)) + "ms";
}
// Text at a place, moved in from the edges so all of it can be read.
function drawCard(el, text, x, y) {
  el.append(text);
  const fit = (value, room) => Math.max(8, Math.min(value, room - 8));
  el.style.left = fit(x, innerWidth - el.offsetWidth) + "px";
  el.style.top = fit(y, innerHeight - el.offsetHeight) + "px";
}
// A box stands a little outside its target, but never off the screen.
function drawBox(el, x, y, w, h) {
  const edge = 4;
  const left = Math.max(edge, x - 10);
  const top = Math.max(edge, y - 10);
  const right = Math.min(innerWidth - edge, x + w + 10);
  const bottom = Math.min(innerHeight - edge, y + h + 10);
  place(el, left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}
function drawLine(el, x, y, w, h) {
  place(el, x, y, w, h);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.innerHTML = '<line x2="100%" y2="100%"/>';
  el.append(svg);
}
// From one place to another, with its head at the second.
function drawArrow(el, x, y, x2, y2) {
  const left = Math.min(x, x2);
  const top = Math.min(y, y2);
  place(el, left, top, Math.abs(x2 - x), Math.abs(y2 - y));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  const angle = Math.atan2(y2 - y, x2 - x);
  const at = (turn) =>
    [
      x2 - left - 18 * Math.cos(angle + turn),
      y2 - top - 18 * Math.sin(angle + turn),
    ].join(" ");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute(
    "d",
    `M${x - left} ${y - top}L${x2 - left} ${y2 - top}M${at(0.5)}L${x2 - left} ${y2 - top}L${at(-0.5)}`,
  );
  svg.append(path);
  el.append(svg);
}
// Jarvis's own pointer, an arrow. The tip is the exact place. It
// glides there from where it last was, and dips as it presses.
let peak;
function movePointer(step, pixel) {
  const { x, y } = overlayPoint(step, pixel);
  const at = `translate(${x}px, ${y}px)`;
  if (!peak?.isConnected) {
    peak = document.createElement("div");
    peak.innerHTML =
      '<svg viewBox="12 20 102 80"><path d="M68.4 26.7 105 91 68.4 76 32 91z"/></svg>';
    peak.className = "pointer";
    document.body.append(peak);
    // The first time, it comes up from a little below.
    peak.style.transform = at + " translate(40px, 60px)";
    void peak.offsetWidth;
  }
  peak.className = "pointer " + (step.pace || "normal");
  peak.style.transform = at;
}
function tapPointer() {
  if (!peak) return;
  peak.classList.remove("tap");
  void peak.offsetWidth;
  peak.classList.add("tap");
}
sky.on("clear", () => document.body.replaceChildren());
sky.on("mark", (s, pixel) => {
  if (s.action === "pointer") return movePointer(s, pixel);
  if (s.action === "tap") return tapPointer();
  if (s.action === "numbers") {
    document.body.replaceChildren();
    for (const [i, { x, y }] of s.points.entries()) {
      const badge = add("number");
      badge.style.left = x + "px";
      badge.style.top = y + "px";
      badge.textContent = String(i + 1);
    }
    return;
  }
  if (s.action === "fade") {
    for (const el of document.querySelectorAll(".mark:not([data-keep])"))
      el.remove();
    return;
  }
  if (s.action === "erase") {
    if (s.name) return named(s.name)?.remove();
    for (const el of document.querySelectorAll(".mark")) el.remove();
    return;
  }
  const el = add(s.action, s);
  if (s.points) return drawInk(el, s.points);
  const { x, y } = overlayPoint(s, pixel);
  if (s.action === "label") {
    place(el, x, y, 0, 0);
    return placeLabel(el, s, x, y);
  }
  if (s.action === "card") return drawCard(el, s.text, x, y);
  if (s.action === "badge") {
    el.classList.add("number");
    Object.assign(el.style, { left: x + "px", top: y + "px" });
    el.textContent = s.text;
    return;
  }
  const w = ((s.w || 0) * innerWidth) / 1000;
  const h = ((s.h || 0) * innerHeight) / 1000;
  if (s.action === "arrow") {
    drawArrow(
      el,
      x,
      y,
      (s.x2 * innerWidth) / 1000,
      (s.y2 * innerHeight) / 1000,
    );
    if (s.text) placeCaption(el, s.text);
    return;
  }
  if (s.action === "line") drawLine(el, x, y, w, h);
  else drawBox(el, x, y, w, h);
  if (s.text) placeCaption(el, s.text);
});
