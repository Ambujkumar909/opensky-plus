// Pauses what plays on this PC, through the same controls as the media keys on
// a keyboard. A media key would start it again if it was paused already, so this
// asks Windows first, pauses only what plays and looks whether it stopped. A
// script, because these controls aren't in the parts of Windows that koffi calls.
const script = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1' })[0]
function Get-Answer($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(3000)) { throw 'No answer' }
  $task.Result
}
$type = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$manager = Get-Answer ($type::RequestAsync()) $type
$playing = @($manager.GetSessions() | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' })
if ($playing.Count -ne 1) { 'playing ' + $playing.Count; exit }
[void](Get-Answer ($playing[0].TryPauseAsync()) ([bool]))
foreach ($i in 1..30) {
  if ($playing[0].GetPlaybackInfo().PlaybackStatus -ne 'Playing') { 'paused'; exit }
  Start-Sleep -Milliseconds 50
}
'still playing'`;

// True once it has stopped. Otherwise nothing plays, or several things do, or
// Windows can't tell, and somebody has to look at the screen.
async function pauseMedia(powershell) {
  try {
    const { stdout } = await powershell(script);
    return stdout.trim() === "paused";
  } catch {
    return false;
  }
}
module.exports = { pauseMedia };
