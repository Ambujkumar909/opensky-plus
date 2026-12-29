const { translate } = require("./i18n");
// This app only says that a new version exists. It never downloads or installs
// one, so no other project can replace it.
const repository = "Ambujkumar909/opensky-plus";
const github = "https://github.com/" + repository + "/releases";
const catalog =
  "https://api.github.com/repos/" + repository + "/releases?per_page=30";
const day = 24 * 60 * 60 * 1000;
const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
function newer(a, b) {
  const before = b.split(".").map(Number);
  const after = a.split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if (after[i] !== before[i]) return after[i] > before[i];
  return false;
}

// The newest release can target just one OS. Never offer a prerelease,
// downgrade, differently named asset, or a URL supplied by the renderer.
function findUpdate(releases, current, platform, arch) {
  if (!Array.isArray(releases) || !versionPattern.test(current))
    throw Error("Unexpected release data.");
  let best;
  for (const release of releases) {
    if (
      !release ||
      typeof release !== "object" ||
      release.draft ||
      release.prerelease ||
      typeof release.tag_name !== "string" ||
      !release.tag_name.startsWith("v") ||
      !Array.isArray(release.assets)
    )
      continue;
    const version = release.tag_name.slice(1);
    if (
      !versionPattern.test(version) ||
      !newer(version, best?.version ?? current)
    )
      continue;
    const file = {
      darwin: "mac-" + arch + ".dmg",
      win32: "win-" + arch + "-Setup.exe",
      linux: "linux-" + arch + ".AppImage",
    }[platform];
    if (
      file &&
      release.assets.some(
        (a) =>
          a?.state === "uploaded" &&
          a.name === "Deskling-" + version + "-" + file,
      )
    )
      best = { version };
  }
  return best;
}

class Updates {
  constructor({
    tr = (text, values) => translate("en", text, values),
    app,
    ask,
    shell,
    request = fetch,
    platform = process.platform,
    arch = process.arch,
    progress = () => {},
    offered = () => {},
  }) {
    Object.assign(this, {
      tr,
      app,
      ask,
      shell,
      request,
      platform,
      arch,
      progress,
      offered,
    });
    this.offer = null;
    this.current = app.getVersion();
  }
  // Only a saved “on” starts the daily check. Until then, nothing is sent.
  schedule(choice) {
    this.close();
    this.enabled = choice === true && this.app.isPackaged;
    if (!this.enabled) return;
    this.launchTimer = setTimeout(() => this.check(false), 30000);
    this.timer = setInterval(() => this.check(false), day);
    this.launchTimer.unref();
    this.timer.unref();
  }
  close() {
    clearTimeout(this.launchTimer);
    clearInterval(this.timer);
  }
  // What the bar can mention when it has nothing else to say.
  propose(update) {
    this.offer = update;
    this.offered();
  }
  later() {
    this.offer = null;
  }
  page(update = this.offer) {
    return this.shell.openExternal(
      github + (update ? "/tag/v" + update.version : ""),
    );
  }
  async latest() {
    const response = await this.request(catalog, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Deskling-update-check",
      },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error("Cannot reach GitHub Releases.");
    return findUpdate(
      await response.json(),
      this.current,
      this.platform,
      this.arch,
    );
  }
  async confirm(title, text, action) {
    const accepted = await this.ask({
      title,
      text,
      action: action && this.tr(action),
    });
    return !!action && accepted === true;
  }
  // A daily check is quiet and leaves an offer. Someone who asks while that
  // runs joins it instead of starting another.
  async check(manual = true) {
    if (manual) {
      this.manual = true;
      this.progress(this.tr("Checking for updates…"));
    }
    if (this.checking) return;
    this.checking = true;
    try {
      const update = await this.latest();
      if (!this.manual) {
        if (update && this.enabled) this.propose(update);
        return;
      }
      // This answer replaces an offer that’s still waiting.
      this.offer = null;
      if (!update)
        await this.confirm(
          this.tr("Deskling is up to date"),
          this.tr(
            "You’re running {version}. No newer compatible download is available.",
            { version: this.current },
          ),
        );
      else if (
        await this.confirm(
          this.tr("Deskling {version} is available", {
            version: update.version,
          }),
          this.tr(
            "Current version {version}. Open the release page to update this installation manually.",
            { version: this.current },
          ),
          "View release",
        )
      )
        await this.page(update);
    } catch {
      if (
        this.manual &&
        (await this.confirm(
          this.tr("Couldn’t complete the update"),
          this.tr("Check your connection or download a release from GitHub."),
          "View releases",
        ))
      )
        await this.page(null);
    } finally {
      this.checking = this.manual = false;
      this.progress("");
    }
  }
}
module.exports = { findUpdate, Updates };
