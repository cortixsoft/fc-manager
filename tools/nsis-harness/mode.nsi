; Runs the install-mode part of build/installer.nsh (customInit, customInstallMode) inside electron-builder's own
; templates (multiUser.nsh, assistedInstaller.nsh). Only Windows' answer about admin rights is faked, with environment
; variables: FCM_ADMIN=1 (already admin), FCM_UAC="$0 $1 $2" results as FCM_UAC0..2. Nothing is installed: the section
; writes what it would do to $EXEDIR\result.txt. Needs /DOUT /DPROJECT_DIR /DTEMPLATES /DPLUGINS /DAPP_GUID.
Unicode true
!addincludedir "${TEMPLATES}"
!addincludedir "${TEMPLATES}\include"
!addplugindir /x86-unicode "${PLUGINS}"
!define PRODUCT_NAME "FCM harness"
!define PRODUCT_FILENAME "FCM harness"
!define VERSION "0.0.0"
!define APP_FILENAME "FCM harness"
!define APP_64
!define UNINSTALL_APP_KEY "${APP_GUID}"
!define BUILD_RESOURCES_DIR "${PROJECT_DIR}\build"
!define MULTIUSER_INSTALLMODE_ALLOW_ELEVATION
!define INSTALL_MODE_PER_ALL_USERS_REQUIRED
!ifdef ALL_USERS_DEFAULT
  !define INSTALL_MODE_PER_ALL_USERS_DEFAULT
!endif
!define allowToChangeInstallationDirectory
OutFile "${OUT}"
RequestExecutionLevel user

!include "LogicLib.nsh"
!include "StdUtils.nsh"
!include "UAC.nsh"
!macroundef UAC_RunElevated
!macro UAC_RunElevated
  FileOpen $0 "$EXEDIR\elevate.txt" w
  FileWrite $0 "asked"
  FileClose $0
  ReadEnvStr $0 FCM_UAC0
  ReadEnvStr $1 FCM_UAC1
  ReadEnvStr $2 FCM_UAC2
!macroend
!macroundef _UAC_IsAdmin
!macro _UAC_IsAdmin _a _b _t _f
  ReadEnvStr $R9 FCM_ADMIN
  StrCmp $R9 "1" `${_t}` `${_f}`
!macroend

; the command line flags, as electron-builder generates them (nsisScriptGenerator.js, flags())
!macro _isUpdated _a _b _t _f
  ${StdUtils.TestParameter} $R9 "updated"
  StrCmp "$R9" "true" `${_t}` `${_f}`
!macroend
!define isUpdated `"" isUpdated ""`
!macro _isForceRun _a _b _t _f
  ${StdUtils.TestParameter} $R9 "force-run"
  StrCmp "$R9" "true" `${_t}` `${_f}`
!macroend
!define isForceRun `"" isForceRun ""`
!macro _isForAllUsers _a _b _t _f
  ${StdUtils.TestParameter} $R9 "allusers"
  StrCmp "$R9" "true" `${_t}` `${_f}`
!macroend
!define isForAllUsers `"" isForAllUsers ""`
!macro _isForCurrentUser _a _b _t _f
  ${StdUtils.TestParameter} $R9 "currentuser"
  StrCmp "$R9" "true" `${_t}` `${_f}`
!macroend
!define isForCurrentUser `"" isForCurrentUser ""`

!include "common.nsh"
!include "MUI2.nsh"
!include "${TEMPLATES}\multiUser.nsh"
!include "nsProcess.nsh" ; in the real build: from allowOnlyOneInstallerInstance.nsh
Var launchLink
!include "${PROJECT_DIR}\build\installer.nsh"
!include "assistedInstaller.nsh"
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Armenian"
!macro Str NAME
  LangString ${NAME} 1033 "${NAME}"
  LangString ${NAME} 1067 "${NAME}"
!macroend
!insertmacro Str chooseInstallationOptions
!insertmacro Str whoShouldThisApplicationBeInstalledFor
!insertmacro Str selectUserMode
!insertmacro Str forAll
!insertmacro Str onlyForMe
!insertmacro Str loginWithAdminAccount
!insertmacro Str perUserInstallExists
!insertmacro Str perMachineInstallExists
!insertmacro Str reinstallUpgrade
!insertmacro Str freshInstallForCurrent
!insertmacro Str freshInstallForAll

Function .onInit
  SetRegView 64
  !insertmacro initMultiUser
  !ifmacrodef customInit
    !insertmacro customInit
  !endif
FunctionEnd

Section "x"
  StrCpy $launchLink ""
  !insertmacro customInstall ; silent: no page was shown, so it writes nothing
  FileOpen $0 "$EXEDIR\result.txt" w
  FileWriteUTF16LE $0 "$installMode|$INSTDIR"
  FileClose $0
SectionEnd
