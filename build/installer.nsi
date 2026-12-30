; Paperview's installer. build/installer.sh makes it.
; It installs for the person who runs it, without asking for admin rights.
Unicode true
ManifestDPIAware true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
; Another name is for the update test, which installs beside the real one.
!ifndef APP
  !define APP "Paperview"
  !define ID "paperview"
!endif
!define EXE "$INSTDIR\${APP}.exe"
!define C "Software\Classes"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP}"

Name "${APP}"
BrandingText "${APP} ${VERSION}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${ID}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails nevershow
AutoCloseWindow true
ShowUninstDetails nevershow
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2026 Taanviir"
!define MUI_ICON "../app/icon.ico"
!define MUI_UNICON "../app/icon.ico"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Var Updating
Var Closed
Var Took

; A running copy holds its own file, so it can't be opened for writing. An update waits for it to
; close. Else the user is asked to close it, as it may have a question about unsaved changes.
!macro WaitClosed QUIT
  StrCpy $R1 0
  ${Do}
    ${IfNot} ${FileExists} "${EXE}"
      ${ExitDo}
    ${EndIf}
    ClearErrors
    FileOpen $R0 "${EXE}" a
    ${IfNot} ${Errors}
      FileClose $R0
      ${ExitDo}
    ${EndIf}
    IntOp $R1 $R1 + 1
    ${If} $R1 > 80
      ${If} ${Silent}
        ${QUIT}
      ${EndIf}
      MessageBox MB_RETRYCANCEL "${APP} is still open, perhaps with a question about unsaved changes. Close it, then press Retry." IDRETRY +2
      ${QUIT}
      StrCpy $R1 60
    ${EndIf}
    Sleep 250
  ${Loop}
!macroend

; Quick look stays running and would hold the file too. The app itself knows how to end it.
!macro EndLook
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP} Quick Look"
  ${If} $R0 != ""
  ${AndIf} ${FileExists} "${EXE}"
    nsExec::Exec '"${EXE}" --end-look'
    Pop $0
  ${EndIf}
!macroend

; So would what agents started, which stays as long as they do. Only a version that knows how to end that writes this file.
!macro EndAgents
  ${If} ${FileExists} "$LOCALAPPDATA\${APP}\agents\settings.json"
  ${AndIf} ${FileExists} "${EXE}"
    nsExec::Exec '"${EXE}" --mcp --end'
    Pop $0
  ${EndIf}
!macroend

; Whether a version before 0.11 has its window open. What agents started from it has none.
Function OldWindow
  StrCpy $R2 0
  StrCpy $R3 0
  ${Do}
    FindWindow $R3 "Chrome_WidgetWin_1" "" 0 $R3
    ${If} $R3 == 0
      ${ExitDo}
    ${EndIf}
    System::Call 'user32::IsWindowVisible(p R3)i.r0'
    ${If} $0 != 0
      System::Call 'user32::GetWindowThreadProcessId(p R3, *i .r1)'
      System::Call 'kernel32::OpenProcess(i 0x1000, i 0, i r1)p.r2'
      StrCpy $3 ""
      System::Call 'kernel32::QueryFullProcessImageNameW(p r2, i 0, w .r3, *i ${NSIS_MAX_STRLEN})'
      System::Call 'kernel32::CloseHandle(p r2)'
      ${If} $3 == "${EXE}"
        StrCpy $R2 1
        ${ExitDo}
      ${EndIf}
    ${EndIf}
  ${Loop}
  Push $R2
FunctionEnd

; Up to 0.10, Paperview was another program, with an uninstaller of its own. That takes its files away, waits for what
; agents started from it to end, and leaves what the user made and pinned. The app brings that over when it starts.
!macro TakeOver
  ${If} ${FileExists} "$INSTDIR\Uninstall ${APP}.exe"
  ${AndIf} ${FileExists} "$INSTDIR\resources\app.asar"
    ; An update waits for it to close. Else it's asked to, and may have a question about unsaved changes.
    ${If} $Updating == 0
      nsExec::Exec 'taskkill /im "${APP}.exe"'
      Pop $0
    ${EndIf}
    StrCpy $R1 0
    ${Do}
      Call OldWindow
      Pop $0
      ${If} $0 == 0
        ${ExitDo}
      ${EndIf}
      IntOp $R1 $R1 + 1
      ${If} $R1 > 40
        ${If} ${Silent}
          Quit
        ${EndIf}
        MessageBox MB_RETRYCANCEL "${APP} is still open, perhaps with a question about unsaved changes. Close it, then press Retry." IDRETRY +2
        Quit
        StrCpy $R1 20
      ${EndIf}
      Sleep 250
    ${Loop}
    ; Its quick look runs from its data. The app starts its own if that was on.
    nsExec::Exec 'taskkill /f /im "${APP} Quick Look.exe"'
    Pop $0
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP} Quick Look"
    ; From another place, as it gives up when one of the files is in use, itself too.
    InitPluginsDir
    CopyFiles /SILENT "$INSTDIR\Uninstall ${APP}.exe" "$PLUGINSDIR\old.exe"
    ExecWait '"$PLUGINSDIR\old.exe" /currentuser /S --updated --keep-shortcuts _?=$INSTDIR' $0
    ${If} ${FileExists} "$INSTDIR\resources\app.asar"
      ${IfNot} ${Silent}
        MessageBox MB_OK "The version of ${APP} that's here couldn't be taken away, so nothing was changed. Restart Windows and try again."
      ${EndIf}
      Quit
    ${EndIf}
    SetOutPath "$TEMP"
    RMDir /r "$INSTDIR"
    StrCpy $Took 1
  ${EndIf}
  ; Links to the paperview command for WSL lead there.
  ${If} ${FileExists} "$INSTDIR\resources\wsl\paperview"
    StrCpy $Took 1
  ${EndIf}
!macroend

Function .onInit
  StrCpy $Updating 0
  ${GetParameters} $R8
  ClearErrors
  ${GetOptions} $R8 "--update" $R9
  ${IfNot} ${Errors}
    StrCpy $Updating 1
  ${EndIf}
  ; An update put in on closing.
  StrCpy $Closed 0
  StrCpy $Took 0
  ClearErrors
  ${GetOptions} $R8 "--stay-closed" $R9
  ${IfNot} ${Errors}
    StrCpy $Closed 1
  ${EndIf}
  ; How versions before 0.11 say it: silent on closing, and with a window when it's to open again.
  ClearErrors
  ${GetOptions} $R8 "--updated" $R9
  ${IfNot} ${Errors}
  ${AndIf} ${Silent}
    ClearErrors
    ${GetOptions} $R8 "--force-run" $R9
    ${If} ${Errors}
      StrCpy $Closed 1
    ${EndIf}
  ${EndIf}
FunctionEnd

Section
  !insertmacro TakeOver
  !insertmacro EndLook
  !insertmacro EndAgents
  !insertmacro WaitClosed Quit
  SetOutPath "$INSTDIR"
  File "/oname=${APP}.exe" "${DIST}\Paperview.exe"
  File "../app/icon.ico"
  File "${DIST}\LICENSES.txt"
  SetOutPath "$INSTDIR\wsl"
  File "wsl\paperview"
  ${If} $Took == 1
    SetOutPath "$INSTDIR\resources\wsl"
    File "wsl\paperview"
  ${EndIf}
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  nsExec::Exec '"${EXE}" --write-icons "$INSTDIR\icons"'
  Pop $0

  WriteRegStr HKCU "${C}\Applications\${APP}.exe" "FriendlyAppName" "${APP}"
  WriteRegStr HKCU "${C}\Applications\${APP}.exe\DefaultIcon" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${C}\Applications\${APP}.exe\shell\open\command" "" '"${EXE}" "%1"'
  !include "${DIST}\types-install.nsh"
  !macro FOLDER KEY
    WriteRegStr HKCU "${C}\${KEY}\shell\${APP}" "" "Open folder in ${APP}"
    WriteRegStr HKCU "${C}\${KEY}\shell\${APP}" "Icon" "$INSTDIR\icon.ico"
    WriteRegStr HKCU "${C}\${KEY}\shell\${APP}\command" "" '"${EXE}" "%V"'
  !macroend
  !insertmacro FOLDER "Directory"
  !insertmacro FOLDER "Directory\Background"
  WriteRegStr HKCU "Software\${APP}\Capabilities" "ApplicationName" "${APP}"
  WriteRegStr HKCU "Software\${APP}\Capabilities" "ApplicationDescription" "Read documents, PDFs, slides and pictures, sign them, and play videos."
  WriteRegStr HKCU "Software\RegisteredApplications" "${APP}" "Software\${APP}\Capabilities"

  WriteRegStr HKCU "${UN}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UN}" "Publisher" "Taanviir"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UN}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UN}" "EstimatedSize" $0

  CreateShortCut "$SMPROGRAMS\${APP}.lnk" "${EXE}" "" "$INSTDIR\icon.ico"
  ; An update leaves the desktop as the user has it.
  ${If} $Updating == 0
    CreateShortCut "$DESKTOP\${APP}.lnk" "${EXE}" "" "$INSTDIR\icon.ico"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Function .onInstSuccess
  ; A plain silent install starts nothing.
  ${If} ${Silent}
  ${AndIf} $Updating == 0
    Return
  ${EndIf}
  ; Quick look was ended to get at the file. Opening Paperview starts it again, so without that it's done here.
  ${If} $Closed == 1
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP} Quick Look"
    ${If} $R0 != ""
      Exec '$R0'
    ${EndIf}
    Return
  ${EndIf}
  Exec '"${EXE}"'
FunctionEnd

Section "un.Paperview"
  SectionIn RO
  !insertmacro EndLook
  !insertmacro EndAgents
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP} Quick Look"
  !insertmacro WaitClosed Quit
  !include "${DIST}\types-remove.nsh"
  DeleteRegKey HKCU "${C}\Applications\${APP}.exe"
  DeleteRegKey HKCU "${C}\Directory\shell\${APP}"
  DeleteRegKey HKCU "${C}\Directory\Background\shell\${APP}"
  DeleteRegKey HKCU "Software\${APP}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "${APP}"
  DeleteRegKey HKCU "${UN}"
  Delete "$SMPROGRAMS\${APP}.lnk"
  Delete "$DESKTOP\${APP}.lnk"
  Delete "${EXE}"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\LICENSES.txt"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\icons\*.ico"
  RMDir "$INSTDIR\icons"
  Delete "$INSTDIR\wsl\paperview"
  RMDir "$INSTDIR\wsl"
  Delete "$INSTDIR\resources\wsl\paperview"
  RMDir "$INSTDIR\resources\wsl"
  RMDir "$INSTDIR\resources"
  RMDir "$INSTDIR"
  RMDir /r "$LOCALAPPDATA\${APP}\update"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

; Not ticked, so signatures and settings stay unless they're to go.
Section /o "un.My signatures, earlier versions and settings"
  RMDir /r "$LOCALAPPDATA\${APP}"
  ; Those of the versions before 0.11.
  RMDir /r "$APPDATA\${APP}"
SectionEnd
