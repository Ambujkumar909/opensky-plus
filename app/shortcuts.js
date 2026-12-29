// Each phrase maps to one action. Keep unrecognized clauses intact for the model.
const keys = {
  "new tab": "primary+t",
  "open a new tab": "primary+t",
  "open new tab": "primary+t",
  "next tab": "ctrl+tab",
  "previous tab": "ctrl+shift+tab",
  "last tab": "primary+9",
  "reopen closed tab": "primary+shift+t",
  "reopen the last tab": "primary+shift+t",
  "address bar": "primary+l",
  "select the address bar": "primary+l",
  "focus the address bar": "primary+l",
  "find on page": "primary+f",
  "find on this page": "primary+f",
  "zoom in": "primary+=",
  "zoom out": "primary+-",
  "reset zoom": "primary+0",
  "actual size": "primary+0",
  "page down": "pagedown",
  "page up": "pageup",
  "select all": "primary+a",
  "copy selection": "primary+c",
  "copy the selection": "primary+c",
  "copy selected text": "primary+c",
  "bold the selection": "primary+b",
  "bold selected text": "primary+b",
  "italicize the selection": "primary+i",
  "italicize selected text": "primary+i",
  "underline the selection": "primary+u",
  "underline selected text": "primary+u",
};
const navigation = {
  "go back": ["primary+[", "alt+left"],
  "go forward": ["primary+]", "alt+right"],
  "switch apps": ["primary+tab", "alt+tab"],
  "scroll to the top": ["primary+up", "ctrl+home"],
  "scroll to the bottom": ["primary+down", "ctrl+end"],
  "start of line": ["primary+left", "home"],
  "end of line": ["primary+right", "end"],
  "select to the start of the line": ["primary+shift+left", "shift+home"],
  "select to the end of the line": ["primary+shift+right", "shift+end"],
  "select previous word": ["alt+shift+left", "ctrl+shift+left"],
  "select next word": ["alt+shift+right", "ctrl+shift+right"],
};
const press = (text) => ({ action: "press", text });
// What follows is Freefall's list of instant commands (instant.py, MIT, see
// NOTICE.md), for the phrases that weren't here yet.
//
// These keys mean something else outside a browser: Ctrl+R aligns text in Word.
// So the caller has to know which app is in front.
const web = [
  [
    /^(?:find|find (?:on|in) (?:this |the )?page|(?:open|show) (?:the )?find(?: bar)?|search (?:on )?(?:this|the) page|abr[ea] (?:la )?barra de b[uú]squeda|buscar en (?:la|esta) p[aá]gina)$/,
    "primary+f",
  ],
  [
    /^(?:back|go back a page|(?:ir )?atr[aá]s|vuelve atr[aá]s|volver(?: atr[aá]s)?|regresar)$/,
    "go back",
  ],
  // “Forward” alone could mean a mail.
  [/^(?:(?:ir )?adelante|avanzar)$/, "go forward"],
  [
    /^(?:(?:reload|refresh)(?: (?:the|this) page)?|(?:recarga|recargar|actualiza|actualizar)(?: (?:la|esta) p[aá]gina)?)$/,
    "primary+r",
  ],
  [/^(?:abr[ea] )?(?:una )?nueva pesta[nñ]a$/, "primary+t"],
];
const browsers =
  /^(?:chrome|msedge|edge|arc|orion|zen(?: browser)?|duckduckgo|librewolf|tor browser|mullvad browser|waterfox|floorp|vivaldi|sigmaos|dia|comet|thorium|yandex|(?:naver )?whale|epiphany|gnome web|konqueror|(?:google chrome|chromium|microsoft edge|mozilla firefox|firefox|safari|brave(?: browser)?|opera)(?: .*)?)$/i;
const isBrowser = (app) =>
  typeof app === "string" && browsers.test(app.trim().replace(/\.exe$/i, ""));
function webCommand(text, platform) {
  const keys = web.find(([phrase]) => phrase.test(text))?.[1];
  return keys && (shortcut(keys, platform) ?? press(keys));
}
const counts = { half: 0.5, a: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
// About what a page moves on a screen of usual height.
const pageHeight = 700;
function pages(text) {
  const [, before, amount, after] =
    /^(?:scroll|go|move) (up|down) (?:by )?(half|a|one|two|three|four|five|\d{1,2}) (?:(?:of )?a )?(?:full |whole |entire )?(?:page|screen)s?$/.exec(
      text,
    ) ??
    /^()(half) (?:of )?a page (up|down)$/.exec(text) ??
    [];
  const count = counts[amount] ?? Number(amount);
  if (!count) return;
  const up = (before || after) === "up";
  if (count === 1) return press(up ? "pageup" : "pagedown");
  const dy = Math.min(3000, Math.round(count * pageHeight));
  return { action: "scroll", dy: up ? -dy : dy };
}
// A name that isn't an app stays with the AI.
const notApps =
  /^(?:tabs?|windows?|mode|theme|view|account|profile|desktop|space|screen|page|list|grid|columns?|one|other|next|previous|last|first|incognito|fullscreen|full|split|dark|light|english|language|keyboard|layout|drive|background|guide|private|dry-run|it|this|that|them|him|her)\b/;
function switchTo(text) {
  const name = /^switch to (?:the |my )?(.+?)(?: app(?:lication)?)?$/.exec(
    text,
  )?.[1];
  if (
    name &&
    name.length <= 60 &&
    name.split(" ").length <= 4 &&
    /^[\w .'&+~/-]+$/.test(name) &&
    !notApps.test(name) &&
    !/\b(?:and|then|in|into|on|onto|to|with|for|from|at|about|after|before|until|so|that|which|if|tab|window|mode)\b/.test(
      name,
    )
  )
    return { action: "open", text: name };
}
function shortcut(text, platform) {
  if (Object.hasOwn(navigation, text))
    return press(navigation[text][platform === "darwin" ? 0 : 1]);
  if (Object.hasOwn(keys, text)) return press(keys[text]);
  if (/^undo(?: (?:that|it|this))?$|^deshac(?:er|e)(?: eso)?$/.test(text))
    return press("primary+z");
  const page = pages(text) ?? switchTo(text);
  if (page) return page;
  const relative =
    /^(?:go|switch) to (?:the )?((?:next|previous|last) tab)$/.exec(text);
  if (relative) return press(keys[relative[1]]);
  const tab = /^(?:go to |switch to )?tab ([1-9])$/.exec(text);
  if (tab) return press("primary+" + tab[1]);
  const arrow = /^press (?:the )?(left|right|up|down) arrow(?: key)?$/.exec(
    text,
  );
  if (arrow) return press(arrow[1]);
  const scroll =
    /^scroll (up|down)(?: (a (?:little(?: bit)?|bit)(?: more)?|more|again|\d+))?$/.exec(
      text,
    );
  if (scroll) {
    const [, direction, amount] = scroll;
    const dy = amount?.startsWith("a ")
      ? 200
      : !amount || amount === "more" || amount === "again"
        ? 600
        : // Up to 30 is turns of the wheel. A larger number is a distance.
          amount * (amount <= 30 ? 120 : 1);
    return { action: "scroll", dy: direction === "up" ? -dy : dy };
  }
  if (/^(?:right|double)[ -]click$/.test(text))
    return {
      action: text.startsWith("right") ? "right_click" : "double_click",
    };
  if (/^(?:take a |copy a )?screenshot$/.test(text))
    return { action: "copy_region", x: 0, y: 0, w: 1000, h: 1000 };
}
module.exports = { isBrowser, shortcut, webCommand };
