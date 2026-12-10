; Stand-in for the installed app: writes "start" / "end" to app.log next to itself; /WAIT keeps it running for 4 seconds.
Unicode true
Name "harness app"
OutFile "${OUT}"
RequestExecutionLevel user
SilentInstall silent
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!macro Log TEXT
  FileOpen $1 "$EXEDIR\app.log" a
  FileSeek $1 0 END
  FileWrite $1 "${TEXT}$\n"
  FileClose $1
!macroend
Section
  !insertmacro Log "start"
  ${GetParameters} $0
  ${If} $0 == "/WAIT"
    Sleep 4000
  ${EndIf}
  !insertmacro Log "end"
SectionEnd
