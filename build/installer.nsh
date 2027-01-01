; 解除安裝：刪檔前先把桌面原本的圖示還回去（更新時不用，新版會接手）。其餘照 electron-builder 預設流程。
!macro customRemoveFiles
  ${ifNot} ${isUpdated}
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --restore-icons'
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
