Add-Type @"
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public class W{ public delegate bool F(IntPtr h,IntPtr l);[DllImport("user32.dll")]public static extern bool EnumWindows(F f,IntPtr l);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
public static List<string> L(){var o=new List<string>();EnumWindows((h,l)=>{if(IsWindowVisible(h)){var a=new StringBuilder(200);var b=new StringBuilder(200);uint p;GetWindowText(h,a,200);GetClassName(h,b,200);GetWindowThreadProcessId(h,out p);if(a.Length>0)o.Add(p+" ["+b+"] "+a);}return true;},IntPtr.Zero);return o;}}
"@
$d=[Environment]::GetFolderPath('Desktop')
'--- 登記'; Get-ItemProperty 'Registry::HKEY_CLASSES_ROOT\.lnk\ShellNew' | Format-List *
foreach($a in "appwiz.cpl,NewLinkHere $d\","appwiz.cpl,NewLinkHere $d\x.lnk"){ "=== $a"; $b=@([W]::L()); if($a -like '*x.lnk'){ Set-Content "$d\x.lnk" '' -NoNewline }
 $p=Start-Process rundll32.exe $a -PassThru; Start-Sleep 6; "結束 $($p.HasExited)"; Get-Process rundll32 -ErrorAction SilentlyContinue | % { "rundll32 $($_.Id) 父 $($p.Id) $($_.Path) 標題=$($_.MainWindowTitle)" }; [W]::L() | ? { $b -notcontains $_ }; Get-CimInstance Win32_Process -Filter "Name='rundll32.exe'" | % { $_.CommandLine }
 Get-ChildItem $d -Filter *.lnk | % Name; taskkill /f /im rundll32.exe; Start-Sleep 1; Remove-Item "$d\x.lnk" -ErrorAction SilentlyContinue }
