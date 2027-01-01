# 常用功能的底層：音量、亮度、Wi-Fi、藍牙、已安裝的程式。一行一個指令，每個指令回一行 JSON；標準輸入關閉就結束
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int a(); int b(); int c(); int d();
  int SetMasterVolumeLevelScalar(float v, IntPtr ctx); int e(); int GetMasterVolumeLevelScalar(out float v);
  int f(); int g(); int h(); int i();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, IntPtr ctx); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int a(); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
public static class SurgeVol {
  static IAudioEndpointVolume V() {
    IMMDevice d; if (((IMMDeviceEnumerator)(new MMDeviceEnumerator())).GetDefaultAudioEndpoint(0, 1, out d) != 0 || d == null) return null;
    Guid g = typeof(IAudioEndpointVolume).GUID; object o; return d.Activate(ref g, 23, IntPtr.Zero, out o) == 0 ? (IAudioEndpointVolume)o : null;
  }
  public static int Get() { var v = V(); if (v == null) return -1; float f; v.GetMasterVolumeLevelScalar(out f); return (int)Math.Round(f * 100); }
  public static void Set(int n) { var v = V(); if (v != null) v.SetMasterVolumeLevelScalar(n / 100f, IntPtr.Zero); }
  public static bool Muted() { var v = V(); bool m = false; if (v != null) v.GetMute(out m); return m; }
  public static void Mute(bool m) { var v = V(); if (v != null) v.SetMute(m, IntPtr.Zero); }
}
'@
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime]
[void][Windows.Devices.Radios.RadioState, Windows.System.Devices, ContentType = WindowsRuntime]
$asTask = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-Op($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); [void]$t.Wait(5000); $t.Result }
function Radios { Wait-Op ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]) }
function State {
  $r = @{}
  foreach ($x in @(Radios)) { if ($x) { $k = "$($x.Kind)"; if ($r[$k] -ne 'On') { $r[$k] = "$($x.State)" } } }
  $b = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness | Select-Object -First 1
  @{ volume = [SurgeVol]::Get(); muted = [SurgeVol]::Muted(); brightness = $(if ($b) { [int]$b.CurrentBrightness } else { -1 }); wifi = "$($r['WiFi'])"; bluetooth = "$($r['Bluetooth'])" }
}
function Apps {
  $p = @{}
  foreach ($e in 'winword', 'excel', 'photoshop', 'illustrator', 'notepad++') {
    foreach ($root in 'HKCU:\Software', 'HKLM:\Software', 'HKLM:\Software\WOW6432Node') {
      $f = $null; $f = (Get-Item -LiteralPath "$root\Microsoft\Windows\CurrentVersion\App Paths\$e.exe").GetValue('')
      if ($f) { $f = [Environment]::ExpandEnvironmentVariables($f).Trim('"'); if (Test-Path -LiteralPath $f) { $p[$e] = $f; break } }
    }
  }
  $ids = @(Get-StartApps | ForEach-Object { $_.AppID })
  $cam = @(Get-CimInstance Win32_PnPEntity -Filter "PNPClass='Camera' OR PNPClass='Image'").Count
  @{ paths = $p; ids = $ids; camera = $cam }
}
function Out($o) { [Console]::Out.WriteLine((ConvertTo-Json $o -Compress -Depth 4)); [Console]::Out.Flush() }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $c, $v = $line.Trim() -split ' ', 2
  switch ($c) {
    'apps' { Out (Apps) }
    'get' { Out (State) }
    'volume' { [SurgeVol]::Set([int]$v); if ([int]$v -gt 0) { [SurgeVol]::Mute($false) }; Out @{ volume = [SurgeVol]::Get(); muted = [SurgeVol]::Muted() } }
    'mute' { [SurgeVol]::Mute(-not [SurgeVol]::Muted()); Out @{ muted = [SurgeVol]::Muted() } }
    'brightness' { $m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1; if ($m) { [void](Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = [byte][int]$v }) }; Out @{} }
    'radio' {
      [void](Wait-Op ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus]))
      $l = @(Radios | Where-Object { "$($_.Kind)" -eq $v }); $to = if (@($l | Where-Object { "$($_.State)" -eq 'On' }).Count) { 'Off' } else { 'On' }
      foreach ($x in $l) { [void](Wait-Op ($x.SetStateAsync([Windows.Devices.Radios.RadioState]$to)) ([Windows.Devices.Radios.RadioAccessStatus])) }
      Out (State)
    }
    default { Out @{} }
  }
}
