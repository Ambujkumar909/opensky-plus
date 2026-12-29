// Jarvis shows its own pointer and leaves the person's mouse alone. macOS and
// Windows have one real pointer and send a click to whatever is under it. So
// Jarvis borrows it for a few hundredths of a second and puts it back where
// the hand would have left it.
const { setTimeout: wait } = require("node:timers/promises");

// On Windows, Chrome and apps built like it can count a scroll twice when the
// pointer got there less than about 45 milliseconds before.
const wheelRest = 100;

class Pointer {
  // `drives` says whether Jarvis uses the person's own pointer in the open: it
  // glides there and stays. `moved` hears about each of these moves.
  constructor({
    driver,
    cursor,
    toScreen = (p) => p,
    delay = wait,
    drives = () => 0,
    moved = () => {},
  }) {
    Object.assign(this, { driver, cursor, toScreen, delay, drives, moved });
  }
  async glide(target, check, steps) {
    const { x, y } = this.cursor();
    for (let i = 1; i <= steps; i++) {
      await check();
      await this.driver.move(
        this.toScreen({
          x: Math.round(x + ((target.x - x) * i) / steps),
          y: Math.round(y + ((target.y - y) * i) / steps),
        }),
      );
      this.moved();
      await this.delay(12);
    }
  }
  // Never click in the middle of somebody's drag.
  async free(check) {
    for (let i = 0; i < 100; i++) {
      await check();
      if (!this.driver.pressing?.()) return;
      await this.delay(50);
    }
    throw Error("Paused · You took control");
  }
  // Holds the button from one place to another. If anything stops it on the way,
  // it goes back to where it started before it lets go, so nothing is dropped
  // somewhere in between.
  async drag(from, to, check) {
    const { driver } = this;
    if (!driver.hold) throw Error("Dragging isn’t available on this desktop.");
    await this.free(check);
    const steps = this.drives();
    const home = this.toScreen(steps ? to : this.cursor());
    if (steps) await this.glide(from, check, steps);
    const [start, end] = [this.toScreen(from), this.toScreen(to)];
    let held = false;
    await driver.move(start);
    try {
      await this.delay(40);
      await check();
      if (driver.pressing?.()) throw Error("Paused · You took control");
      held = true;
      await driver.hold(start);
      // Apps start a drag only after a few small moves.
      const count = 16;
      for (let i = 1; i <= count; i++) {
        await driver.haul({
          x: Math.round(start.x + ((end.x - start.x) * i) / count),
          y: Math.round(start.y + ((end.y - start.y) * i) / count),
        });
        this.moved();
        await this.delay(18);
        await check();
      }
      // The place under it needs a moment to light up.
      await this.delay(120);
      await check();
      await driver.drop(end);
      held = false;
      await this.delay(60);
    } finally {
      try {
        if (held) await driver.haul(start);
      } finally {
        if (held) await driver.drop(start);
        await driver.move(steps && held ? start : home);
        this.moved();
      }
    }
  }
  // `act` sends the input. It runs at most once, right after the last check.
  // `rest` is how long the pointer stays there first.
  async borrow(target, check, act, rest = 15) {
    await this.free(check);
    const steps = this.drives();
    if (steps) await this.glide(target, check, steps);
    const home = this.cursor();
    const place = this.toScreen(target);
    // If a drag starts during the loan, let go immediately. Waiting for a
    // release here would keep the person's pointer pinned on Windows.
    const ready = async () => {
      await check();
      if (this.driver.pressing?.()) throw Error("Paused · You took control");
    };
    await this.driver.move(place);
    try {
      // Windows can keep it there, whatever the hand does.
      this.driver.pin?.(place);
      // Apps need a moment to notice what is under the pointer.
      await this.delay(rest);
      await ready();
      // A hand on the mouse may have moved it meanwhile. Moving again is safe.
      // The click itself says where it belongs.
      const now = this.cursor();
      if (now.x !== target.x || now.y !== target.y) {
        await this.driver.move(place);
        await ready();
      }
      this.moved();
      await act(place);
      await this.delay(30);
    } finally {
      this.driver.unpin?.();
      const now = this.cursor();
      const hand = { x: now.x - target.x, y: now.y - target.y };
      // No hand gets that far in this time, or exactly back to where it
      // started. The position wasn't up to date.
      if (
        Math.hypot(hand.x, hand.y) > 200 ||
        (now.x === home.x && now.y === home.y)
      )
        hand.x = hand.y = 0;
      try {
        if (!steps)
          await this.driver.move(
            this.toScreen({
              x: Math.round(home.x + hand.x),
              y: Math.round(home.y + hand.y),
            }),
          );
      } catch {
        // Windows moves it for nobody while an app that runs as administrator
        // is in front, and the click can have opened one. The step still worked.
      }
    }
  }
}

// How late the shared screen can be on Windows. It sends up to 24 pictures a
// second, and what changed was in them 25 to 113 milliseconds later when
// measured.
const pictureLag = 120;

// Jarvis checks that nothing changed at a target before it clicks, and its own
// pointer is right there. macOS and Windows 11 leave it out of pictures of the
// screen. Windows 10 can't do that for a see-through window, so it fades there
// until the picture is taken.
class Unseen {
  // Windows refuses while the window is hidden, even if it agrees as soon as it
  // shows. So `leftOut` asks for every picture, which takes no time.
  constructor({ win, leftOut, showing, delay = wait }) {
    Object.assign(this, { win, leftOut, showing, delay, reading: 0 });
  }
  async read(picture) {
    if (this.win.isDestroyed() || !this.showing()) return picture();
    if (this.leftOut()) {
      await this.settled;
      return picture();
    }
    this.reading++;
    clearTimeout(this.timer);
    if (!this.gone) {
      this.win.setOpacity(0);
      this.gone = this.delay(pictureLag);
    }
    try {
      await this.gone;
      return await picture();
    } finally {
      // The next picture often follows soon. It stays away until then, or each
      // of them would wait again.
      if (!--this.reading) this.timer = setTimeout(() => this.show(), 300);
    }
  }
  // From now on, Windows leaves out what was in its pictures before, such as a
  // label. The latest one can still have it.
  leave() {
    this.settled = this.delay(pictureLag);
  }
  // Right away, such as when it starts to move. Never in a picture.
  show() {
    if (this.reading || !this.gone) return;
    clearTimeout(this.timer);
    this.gone = null;
    if (!this.win.isDestroyed()) this.win.setOpacity(1);
  }
}

// Use the driver's coordinate space. Grid 1000 is the last pixel of this
// display, even when a different display starts immediately beside it.
function gridPoint(bounds, { x, y }) {
  const offset = (value, extent) =>
    Math.min(extent - 1, Math.round((value * extent) / 1000));
  return {
    x: bounds.x + offset(x, bounds.width),
    y: bounds.y + offset(y, bounds.height),
  };
}

module.exports = { Pointer, Unseen, gridPoint, pictureLag, wheelRest };
