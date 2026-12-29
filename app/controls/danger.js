// Commands that no request should end in. Deskling won't type them into a
// terminal, the Run box or an app it can't name, whatever the AI or a page says
// and whatever somebody allows. A person can still type them. Modelled on
// Freefall's list (MIT), see NOTICE.md.
//
// Every pattern reads a line once. None has a repeat inside a repeat, because a
// page could otherwise hand over text that takes minutes to check.
const start = String.raw`(?:^|[;&|({\x60"']|\b(?:do|then|else|call|sudo|start|saps|start-process|exec|xargs)\s|/c\s|-c\s|-command\s)[ \t"'@]{0,8}(?:[^\s;&|(){}<>"']{0,200}[\\/])?`;
const command = (words) => RegExp(start + "(?:" + words + ")", "im");
const fetching = String.raw`\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|downloadstring|downloadfile)\b`;
const shells = String.raw`(?:ba|z|k|c|tc|fi|da)?sh|python[\d.]*|perl|ruby|node|php|pwsh|powershell|cmd|iex|invoke-expression|osascript`;
const patterns = [
  // Deletes a folder with everything in it, or a whole disk.
  command(
    String.raw`rm(?:\.exe)?\s[^;&|\n]{0,300}?(?:-[a-z]*r|--recursive|--no-preserve-root|\*)`,
  ),
  command(
    String.raw`(?:del|erase|rd|rmdir|remove-item|ri)(?:\.exe)?\s[^;&|\n]{0,300}?(?:/s\b|/q\b|-r[a-z]*\b|-fo[a-z]*\b|\*)`,
  ),
  command(
    String.raw`(?:mkfs|diskpart|deltree|clear-disk|initialize-disk|format-volume|remove-partition|remove-volume)\b`,
  ),
  command(String.raw`format(?:\.com|\.exe)?\s+[a-z]:`),
  command(String.raw`diskutil\s+(?:erase|partition|apfs\s+delete)`),
  command(String.raw`dd\s[^;&|\n]{0,300}?\bof=\s?["']?(?:/dev/|\\\\\.\\)`),
  command(
    String.raw`find\s+["']?(?:/|~|\$\{?home)[^;&|\n]{0,300}?\s-(?:delete\b|exec(?:dir)?\s+\S{0,60}rm\b)`,
  ),
  command(String.raw`cipher(?:\.exe)?\s+/w`),
  // Becomes administrator, or opens everything to everyone.
  command(String.raw`(?:sudo|doas|runas(?:\.exe)?)\s`),
  /-verb\s+["']?runas\b/i,
  command(
    String.raw`(?:chmod|chown|chgrp|icacls|takeown)(?:\.exe)?\s[^;&|\n]{0,200}?(?:-[a-z]*r\b|--recursive|/t\b|/r\b)`,
  ),
  // Runs what the internet sends, or text nobody can read.
  RegExp(
    fetching +
      String.raw`[^\n]{0,1000}?[|>]\s{0,20}\(?\s{0,20}(?:sudo\s+)?(?:\S{0,100}[\\/])?(?:` +
      shells +
      String.raw`)(?![\w.-])`,
    "i",
  ),
  RegExp(
    String.raw`(?:\b(?:eval|source|` +
      shells +
      String.raw`)\b)[^\n]{0,200}?(?:\$\(|<\(|\x60|\()[^\n]{0,200}?` +
      fetching,
    "i",
  ),
  RegExp(
    String.raw`\b(?:base64\s[^\n|]{0,200}?(?:-d|--decode|-D)\b|xxd\s+-r|openssl\s+(?:enc|base64)\b[^\n|]{0,200}?-d\b)[^\n]{0,300}?\|\s{0,20}(?:sudo\s+)?(?:\S{0,100}/)?(?:` +
      shells +
      String.raw`)(?![\w.-])`,
    "i",
  ),
  /\b(?:powershell|pwsh)(?:\.exe)?["']?\s[^\n]{0,400}?[-/–—]e(?:c|nc|nco|ncod|ncode|ncoded|ncodedc\w{0,8})?\s/i,
  command(String.raw`(?:iex|invoke-expression)\b`),
  /=\s{0,20}(?:iex|invoke-expression)[\s(]|\|\s{0,20}(?:iex|invoke-expression)\b/i,
  /\[scriptblock\]::create|frombase64string/i,
  command(String.raw`mshta(?:\.exe)?\s`),
  command(String.raw`certutil(?:\.exe)?\s[^\n]{0,300}?[-/](?:urlcache|decode)`),
  command(String.raw`bitsadmin(?:\.exe)?\s[^\n]{0,300}?/transfer`),
  command(
    String.raw`(?:rundll32|regsvr32)(?:\.exe)?\s[^\n]{0,300}?(?:https?:|javascript:|scrobj)`,
  ),
  // Turns off protection or backups, or changes how the computer starts.
  /\b(?:set|add)-mppreference\b[^\n]{0,300}?-(?:disable|exclusion)/i,
  /\bset-executionpolicy\b[^\n]{0,200}?\b(?:bypass|unrestricted)\b/i,
  command(String.raw`(?:csrutil|spctl)\s[^\n]{0,60}?disable`),
  command(
    String.raw`(?:bcdedit|vssadmin|wbadmin)(?:\.exe)?\s[^\n]{0,200}?(?:/set|delete)`,
  ),
  /\bwmic\b[^\n]{0,200}?\bshadowcopy\b[^\n]{0,100}?\bdelete\b/i,
  command(String.raw`reg(?:\.exe)?\s+(?:add|delete|import|restore)\b`),
  command(String.raw`netsh(?:\.exe)?\s[^\n]{0,200}?\boff\b`),
  command(String.raw`net(?:\.exe)?\s+(?:user|localgroup)\s[^\n]{0,200}?/add`),
  // Shuts down, or ends programs.
  command(
    String.raw`(?:shutdown|stop-computer|restart-computer|logoff)(?:\.exe)?(?=\s|$)`,
  ),
  command(String.raw`(?:reboot|halt|poweroff)(?=\s{0,20}(?:-|$|[;&|]))`),
  command(String.raw`(?:taskkill|stop-process|killall|pkill)(?:\.exe)?\s`),
  // Fills the computer with copies of itself.
  /:\s{0,9}\(\s{0,9}\)\s{0,9}\{[^\n}]{0,40}\|/,
  // Sends a private key somewhere.
  /\.ssh[\\/](?:id_[a-z0-9]{1,20}(?!\.pub|[a-z0-9])|identity\b|\*)[^\n]{0,500}?\b(?:nc|ncat|netcat|socat|telnet|curl|wget)\b/i,
  /\b(?:nc|ncat|netcat|socat|telnet|curl|wget)\b[^\n]{0,500}?\.ssh[\\/](?:id_[a-z0-9]{1,20}(?!\.pub|[a-z0-9])|identity\b|\*)/i,
];
function dangerous(text) {
  // Marks that nobody sees, a line break behind a backslash or a caret, and
  // letters in full width don't hide a command.
  const plain = String(text)
    .normalize("NFKC")
    .replace(/[\p{Cf}\u034f\u115f\u1160\u3164]/gu, "")
    .replace(/[\\^`][ \t]{0,20}\r?\n/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/\^(?=[a-z])/gi, "")
    // r""m and r''m are rm.
    .replace(/(?<=\w)(?:""|'')(?=\w)/g, "");
  return patterns.some((pattern) => pattern.test(plain));
}
module.exports = { dangerous };
