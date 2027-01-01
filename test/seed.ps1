$d=[Environment]::GetFolderPath('Desktop'); $s=New-Object -ComObject WScript.Shell
# 一般使用者桌面會顯示「本機」
$k='HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\HideDesktopIcons\NewStartPanel'; New-Item $k -Force|Out-Null; Set-ItemProperty $k '{20D04FE0-3AEA-1069-A2D8-08002B30309D}' 0 -Type DWord
1..9|%{New-Item -ItemType Directory "$d\專案資料夾 $_" -Force|Out-Null}
1..12|%{$l=$s.CreateShortcut("$env:TEMP\s$_.lnk");$l.TargetPath=@("$env:SystemRoot\notepad.exe","$env:SystemRoot\System32\mspaint.exe","$env:SystemRoot\regedit.exe")[$_%3];$l.Save();Move-Item "$env:TEMP\s$_.lnk" "$d\應用程式 $_.lnk"}
[IO.File]::WriteAllText("$d\網站.url","[InternetShortcut]`r`nURL=https://example.com/")
1..6|%{[IO.File]::WriteAllText("$d\報告 $_.pdf",'x');[IO.File]::WriteAllText("$d\帳目 $_.xlsx",'x');[IO.File]::WriteAllText("$d\照片 $_.png",'x')}
'影片.mp4','歌.mp3','壓縮.zip','備註.xyz','名稱很長很長的文件檔案要能正常換行顯示.docx'|%{[IO.File]::WriteAllText("$d\$_",'x')}
Start-Sleep 2
