; Compile-only harness: expands build/installer.nsh the way electron-builder's installer.nsi does, with stand-ins
; for the defines electron-builder provides. Output goes to the path given with /DOUT=...
Unicode true
XPStyle on
!define PRODUCT_FILENAME "FC Manager"
!define BUILD_RESOURCES_DIR "${PROJECT_DIR}\build"
Name "harness"
OutFile "${OUT}"
RequestExecutionLevel user
!include "LogicLib.nsh"
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "FileFunc.nsh"
Var isUpd
!macro _isUpdated _a _b _t _f
  StrCmp $isUpd "1" `${_t}` `${_f}`
!macroend
!define isUpdated `"" isUpdated ""`
!macro skipPageIfUpdated
  Function skipPageIfUpdated_h
    ${if} ${isUpdated}
      Abort
    ${endif}
  FunctionEnd
  !define MUI_PAGE_CUSTOMFUNCTION_PRE skipPageIfUpdated_h
!macroend
!include "${PROJECT_DIR}\build\installer.nsh"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro customWelcomePage
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Armenian"
Section "x"
  StrCpy $isUpd "0"
  !insertmacro customInstall
SectionEnd
