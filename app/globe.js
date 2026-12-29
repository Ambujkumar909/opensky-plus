// Behind setup: the meridians of a globe. The orange one is where you are. The
// globe turns to the next step and then stands still, so it costs nothing.
class Globe {
  constructor(canvas) {
    this.canvas = canvas;
    this.at = 0;
    this.still = matchMedia("(prefers-reduced-motion: reduce)");
    matchMedia("(prefers-color-scheme: light)").addEventListener("change", () =>
      this.draw(),
    );
  }
  // From 0 on the first step to 1 on the last.
  turn(to) {
    cancelAnimationFrame(this.frame);
    const from = this.at;
    const began = performance.now();
    const step = (time) => {
      const t = this.still.matches ? 1 : Math.min(1, (time - began) / 900);
      this.at = from + (to - from) * (1 - (1 - t) ** 4);
      this.draw();
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
  draw() {
    const { canvas, at } = this;
    const ratio = devicePixelRatio || 1;
    const { clientWidth: width, clientHeight: height } = canvas;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const c = canvas.getContext("2d");
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = getComputedStyle(canvas);
    const [x, y, radius] = [width * 0.79, height * 0.44, height * 0.82];
    // Half an ellipse from pole to pole. Beyond a quarter turn it's behind.
    const meridian = (angle, color, thick) => {
      c.beginPath();
      const wide = radius * Math.sin(angle);
      c.ellipse(
        x,
        y,
        Math.abs(wide),
        radius,
        0.41,
        Math.PI / 2,
        -Math.PI / 2,
        wide > 0,
      );
      c.lineWidth = thick;
      c.strokeStyle = style.getPropertyValue(color);
      c.stroke();
    };
    const quarter = Math.PI / 2;
    const gap = Math.PI / 12;
    for (let i = -6; i < 6; i++)
      meridian(i * gap + ((at * 4) % 1) * gap, "--color-line", 1);
    meridian(-quarter * 0.96 + at * quarter * 1.06, "--color-primary", 1.75);
  }
}
