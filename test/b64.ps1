param($f)
Add-Type -AssemblyName System.Drawing
if(!(Test-Path $f)){"沒有 $f";exit}
$i=[Drawing.Image]::FromFile((Resolve-Path $f));$e=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()|?{$_.MimeType -eq 'image/jpeg'};$p=New-Object Drawing.Imaging.EncoderParameters 1;$p.Param[0]=New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality),([long]80)
$m=New-Object IO.MemoryStream;$i.Save($m,$e,$p);$b=[Convert]::ToBase64String($m.ToArray());$n=Split-Path $f -LeafBase
for($k=0;$k -lt $b.Length;$k+=4000){"IMG $n "+$b.Substring($k,[Math]::Min(4000,$b.Length-$k))}
