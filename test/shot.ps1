param($out)
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type 'using System.Runtime.InteropServices;public class D{[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern System.IntPtr FindWindowW(string a,System.IntPtr b);[DllImport("user32.dll")]public static extern bool ShowWindow(System.IntPtr h,int n);}';[D]::SetProcessDPIAware()|Out-Null
foreach($c in 'CASCADIA_HOSTING_WINDOW_CLASS','ConsoleWindowClass'){$h=[D]::FindWindowW($c,[IntPtr]::Zero);if($h -ne 0){[D]::ShowWindow($h,6)|Out-Null}};Start-Sleep 1
$b=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$i=New-Object Drawing.Bitmap $b.Width,$b.Height;[Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size);$i.Save($out)
