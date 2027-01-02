; 解除安裝：刪檔前先把桌面原本的圖示還回去（更新時不用，新版會接手）。其餘照 electron-builder 預設流程。
!macro customRemoveFiles
  ${ifNot} ${isUpdated}
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --restore-icons'
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.mp3\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.m4a\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.aac\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.flac\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.wav\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.ogg\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.opus\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.wma\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.mp4\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.m4v\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.webm\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.mov\shell\SurgeDeskMusic"
    DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.mkv\shell\SurgeDeskMusic"
  ${else}
    CreateDirectory "$PLUGINSDIR\old-install"
    Push ""
    Call un.atomicRMDir
    Pop $R0
    ${if} $R0 != 0
      DetailPrint "File is busy, aborting: $R0"
      Push ""
      Call un.restoreFiles
      Pop $R0
      Abort `Can't rename "$INSTDIR" to "$PLUGINSDIR\old-install".`
    ${endif}
  ${endif}
  RMDir /r $INSTDIR
!macroend

; 安裝或更新完成：安裝程式結束後把下載的安裝檔刪掉（做法同 Surge）
!macro customInstall
  ExecShell "open" "$SYSDIR\cmd.exe" '/d /c for /l %i in (1,1,600) do @if exist "$EXEPATH" (del /f /q "$EXEPATH" 2>nul & ping -n 2 127.0.0.1 >nul) else exit' SW_HIDE
!macroend
