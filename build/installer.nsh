; CortixSoft installer pages (BL-30, BL-33): Welcome -> What is this PC? -> (Main PC: licence key | Secondary PC: find the Main PC).
; Design: docs/superpowers/specs/2026-12-09-licensing-and-installer-design.md, plan: docs/superpowers/plans/2026-12-09-licensing-plan3-installer.md
;
; Everything lives inside macros that electron-builder expands at the right moment (after LogicLib / MUI and its own
; ${isUpdated}); nothing is defined at the top level, so the uninstaller build is untouched and "unused" warnings cannot
; appear (electron-builder treats NSIS warnings as errors). LangStrings use the numeric language ids (1033 English,
; 1067 Armenian) because the language tables are loaded after this file is read.
;
; The pages only collect input. The work is done by installer\fcm-installer.ps1 (tested from Node): it checks the key,
; finds the Main PC, and writes licence.pending and install-hint.json into the app's userData. NSIS and PowerShell talk
; through files (a UTF-16 key file in, a UTF-16 answer file out), never the console: pasted keys and Armenian names
; would not survive it. Updates (${isUpdated}), silent installs and PCs that already have config.json or
; licence.activation.json show none of these pages and write nothing.
;
; Save this file as UTF-8 WITH a byte order mark (Armenian text). Edit it with the editor tools only.

!macro FcmStrings
  LangString FCM_WELCOME_TITLE 1033 "Welcome to FC Manager"
  LangString FCM_WELCOME_TITLE 1067 "Բարի գալուստ FC Manager"
  LangString FCM_WELCOME_TEXT 1033 "FC Manager by CortixSoft: football club management.$\r$\n$\r$\nSupport: https://cortixsoft.com"
  LangString FCM_WELCOME_TEXT 1067 "FC Manager՝ CortixSoft-ից. ֆուտբոլային ակումբի կառավարում։$\r$\n$\r$\nԱջակցություն՝ https://cortixsoft.com"

  LangString FCM_ROLE_TITLE 1033 "What kind of computer is this?"
  LangString FCM_ROLE_TITLE 1067 "Ինչպիսի՞ համակարգիչ է սա"
  LangString FCM_ROLE_SUB 1033 "Choose the role of this computer in the club."
  LangString FCM_ROLE_SUB 1067 "Ընտրեք այս համակարգչի դերը ակումբում։"
  LangString FCM_ROLE_MAIN 1033 "Main PC (the computer that keeps the club's data)"
  LangString FCM_ROLE_MAIN 1067 "Գլխավոր համակարգիչ (այստեղ պահվում են ակումբի տվյալները)"
  LangString FCM_ROLE_SECOND 1033 "Secondary PC (a Main PC already exists on this network)"
  LangString FCM_ROLE_SECOND 1067 "Երկրորդական համակարգիչ (այս ցանցում արդեն կա գլխավոր համակարգիչ)"

  LangString FCM_KEY_TITLE 1033 "Licence key"
  LangString FCM_KEY_TITLE 1067 "Արտոնագրի բանալի"
  LangString FCM_KEY_SUB 1033 "Paste the licence key you received from CortixSoft."
  LangString FCM_KEY_SUB 1067 "Տեղադրեք CortixSoft-ից ստացած արտոնագրի բանալին։"
  LangString FCM_KEY_CHECK 1033 "Check the key"
  LangString FCM_KEY_CHECK 1067 "Ստուգել բանալին"
  LangString FCM_KEY_OK 1033 "Licensed to: "
  LangString FCM_KEY_OK 1067 "Արտոնագրված է՝ "
  LangString FCM_T_LIFETIME 1033 "Lifetime licence"
  LangString FCM_T_LIFETIME 1067 "Անժամկետ արտոնագիր"
  LangString FCM_T_TERM 1033 "Valid until "
  LangString FCM_T_TERM 1067 "Գործում է մինչև "
  LangString FCM_T_DEMO 1033 "Demo until "
  LangString FCM_T_DEMO 1067 "Դեմո մինչև "
  LangString FCM_FEAT_ALL 1033 "All features"
  LangString FCM_FEAT_ALL 1067 "Բոլոր հնարավորությունները"
  LangString FCM_FEAT_SOME 1033 "Selected features"
  LangString FCM_FEAT_SOME 1067 "Ընտրված հնարավորություններ"
  LangString FCM_E_EMPTY 1033 "Paste the key first."
  LangString FCM_E_EMPTY 1067 "Նախ տեղադրեք բանալին։"
  LangString FCM_E_BAD_FORMAT 1033 "This is not a licence key. Check that you copied all of it."
  LangString FCM_E_BAD_FORMAT 1067 "Սա արտոնագրի բանալի չէ։ Ստուգեք՝ արդյոք ամբողջությամբ եք պատճենել։"
  LangString FCM_E_BAD_SIGNATURE 1033 "This key is not valid. Check that you copied all of it, or ask CortixSoft."
  LangString FCM_E_BAD_SIGNATURE 1067 "Այս բանալին վավեր չէ։ Ստուգեք՝ արդյոք ամբողջությամբ եք պատճենել, կամ դիմեք CortixSoft։"
  LangString FCM_E_EXPIRED 1033 "This key has expired. Contact CortixSoft."
  LangString FCM_E_EXPIRED 1067 "Այս բանալու ժամկետը լրացել է։ Դիմեք CortixSoft։"
  LangString FCM_E_SCRIPT 1033 "The key could not be checked. Try again."
  LangString FCM_E_SCRIPT 1067 "Բանալին չհաջողվեց ստուգել։ Փորձեք կրկին։"
  LangString FCM_KEY_CHECKING 1033 "Checking the key"
  LangString FCM_KEY_CHECKING 1067 "Բանալին ստուգվում է"
  LangString FCM_E_REVOKED 1033 "This key has been revoked. Contact CortixSoft."
  LangString FCM_E_REVOKED 1067 "Այս բանալին չեղարկվել է։ Դիմեք CortixSoft։"
  LangString FCM_E_UNKNOWN_KEY 1033 "This key is no longer valid. Contact CortixSoft."
  LangString FCM_E_UNKNOWN_KEY 1067 "Այս բանալին այլևս վավեր չէ։ Դիմեք CortixSoft։"
  LangString FCM_KEY_ONLINE 1033 "The key is activated when FC Manager starts and this computer is online."
  LangString FCM_KEY_ONLINE 1067 "Բանալին ակտիվանում է FC Manager-ի գործարկման ժամանակ, երբ համակարգիչը կապի մեջ է ինտերնետին։"
  LangString FCM_KEY_HELP 1033 "No key? Contact CortixSoft: https://cortixsoft.com"
  LangString FCM_KEY_HELP 1067 "Բանալի չունե՞ք։ Դիմեք CortixSoft՝ https://cortixsoft.com"

  LangString FCM_FIND_TITLE 1033 "Find the Main PC"
  LangString FCM_FIND_TITLE 1067 "Գլխավոր համակարգչի որոնում"
  LangString FCM_FIND_SUB 1033 "A Secondary PC can be installed only when the Main PC is found on the network."
  LangString FCM_FIND_SUB 1067 "Երկրորդական համակարգիչը կարելի է տեղադրել միայն այն դեպքում, երբ գլխավոր համակարգիչը գտնվել է ցանցում։"
  LangString FCM_FIND_SEARCHING 1033 "Looking for the Main PC"
  LangString FCM_FIND_SEARCHING 1067 "Որոնում ենք գլխավոր համակարգիչը"
  LangString FCM_FIND_RETRY 1033 "Search again"
  LangString FCM_FIND_RETRY 1067 "Փնտրել կրկին"
  LangString FCM_FIND_NONE 1033 "Main PC not found: turn it on and check the network."
  LangString FCM_FIND_NONE 1067 "Գլխավոր համակարգիչը չի գտնվել։ Միացրեք այն և ստուգեք ցանցը։"
  LangString FCM_FIND_MANUAL 1033 "Or type the name or IP address of the Main PC:"
  LangString FCM_FIND_MANUAL 1067 "Կամ մուտքագրեք գլխավոր համակարգչի անունը կամ IP հասցեն՝"
  LangString FCM_FIND_CHECK 1033 "Check"
  LangString FCM_FIND_CHECK 1067 "Ստուգել"
  LangString FCM_FIND_FOUND 1033 "Main PC found: "
  LangString FCM_FIND_FOUND 1067 "Գլխավոր համակարգիչը գտնվել է՝ "
  LangString FCM_FIND_NOTFC 1033 "That is not an FC Manager Main PC."
  LangString FCM_FIND_NOTFC 1067 "Սա FC Manager-ի գլխավոր համակարգիչ չէ։"
!macroend

!macro customWelcomePage
  !insertmacro FcmStrings

  Var /GLOBAL FcmSkip
  Var /GLOBAL FcmReady
  Var /GLOBAL FcmRole
  Var /GLOBAL FcmKeyOk
  Var /GLOBAL FcmHostOk
  Var /GLOBAL FcmHostAddr
  Var /GLOBAL FcmHostPort
  Var /GLOBAL FcmDlg
  Var /GLOBAL FcmRadioMain
  Var /GLOBAL FcmRadioSecond
  Var /GLOBAL FcmKeyBox
  Var /GLOBAL FcmKeyBtn
  Var /GLOBAL FcmKeyResult
  Var /GLOBAL FcmLink
  Var /GLOBAL FcmFindStatus
  Var /GLOBAL FcmList
  Var /GLOBAL FcmHostBox
  Var /GLOBAL FcmCheckBtn
  Var /GLOBAL FcmRetryBtn
  Var /GLOBAL FcmLine
  Var /GLOBAL FcmIdx
  Var /GLOBAL FcmF
  Var /GLOBAL FcmA
  Var /GLOBAL FcmB
  Var /GLOBAL FcmC
  Var /GLOBAL FcmText
  Var /GLOBAL FcmFile
  Var /GLOBAL FcmEnv
  Var /GLOBAL FcmFH
  Var /GLOBAL FcmCount
  Var /GLOBAL FcmType
  Var /GLOBAL FcmWhat
  Var /GLOBAL FcmWait
  Var /GLOBAL FcmSeq
  Var /GLOBAL FcmBusy
  Var /GLOBAL FcmBar
  Var /GLOBAL FcmDots

  ; ---- small helpers -------------------------------------------------------------------------------------------

  ; $FcmSkip = 1 when no page may be shown and nothing may be written (update, silent, existing install)
  Function FcmCheckSkip
    StrCpy $FcmSkip 0
    ${If} ${Silent}
      StrCpy $FcmSkip 1
    ${EndIf}
    ${If} ${isUpdated}
      StrCpy $FcmSkip 1
    ${EndIf}
    ReadEnvStr $FcmEnv APPDATA
    ${If} ${FileExists} "$FcmEnv\${PRODUCT_FILENAME}\config.json"
      StrCpy $FcmSkip 1
    ${EndIf}
    ${If} ${FileExists} "$FcmEnv\${PRODUCT_FILENAME}\licence.activation.json"
      StrCpy $FcmSkip 1
    ${EndIf}
  FunctionEnd

  ; extracts the PowerShell helper and the public key once
  Function FcmExtract
    ${If} $FcmReady != "1"
      InitPluginsDir
      SetOutPath "$PLUGINSDIR"
      File "${PROJECT_DIR}\installer\fcm-installer.ps1"
      File "${PROJECT_DIR}\installer\publicKey.pem"
      StrCpy $FcmReady "1"
    ${EndIf}
  FunctionEnd

  ; $FcmLine = "a|b|c", $FcmIdx = 1  ->  $FcmF = "b"
  Function FcmField
    StrCpy $FcmF ""
    StrCpy $FcmC 0
    StrCpy $FcmA 0
    ${Do}
      StrCpy $FcmB $FcmLine 1 $FcmA
      ${If} $FcmB == ""
        ${Break}
      ${EndIf}
      ${If} $FcmB == "|"
        IntOp $FcmC $FcmC + 1
        ${If} $FcmC > $FcmIdx
          ${Break}
        ${EndIf}
      ${ElseIf} $FcmC == $FcmIdx
        StrCpy $FcmF "$FcmF$FcmB"
      ${EndIf}
      IntOp $FcmA $FcmA + 1
    ${Loop}
  FunctionEnd

  ; reads the first line of the UTF-16 answer file $FcmFile into $FcmLine (without line end); "" when missing
  Function FcmReadAnswer
    StrCpy $FcmLine ""
    ClearErrors
    FileOpen $FcmA "$FcmFile" r
    ${If} ${Errors}
      Return
    ${EndIf}
    FileSeek $FcmA 2 SET
    FileReadUTF16LE $FcmA $FcmLine
    FileClose $FcmA
    ${Do}
      StrCpy $FcmB $FcmLine 1 -1
      ${If} $FcmB == "$\r"
      ${OrIf} $FcmB == "$\n"
        StrCpy $FcmLine $FcmLine -1
      ${Else}
        ${Break}
      ${EndIf}
    ${Loop}
  FunctionEnd

  ; runs the helper: $FcmText = the arguments after -Action ... ; the answer file is $PLUGINSDIR\out.txt
  Function FcmRun
    Call FcmExtract
    Delete "$PLUGINSDIR\out.txt"
    nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$PLUGINSDIR\fcm-installer.ps1" $FcmText -Lines -OutFile "$PLUGINSDIR\out.txt"'
    Pop $FcmA
    Pop $FcmB
    StrCpy $FcmFile "$PLUGINSDIR\out.txt"
    Call FcmReadAnswer
  FunctionEnd

  ; ---- background runs: the helper runs hidden while a timer waits for its answer file, so the window never freezes and
  ; shows a moving bar and animated dots. $FcmWhat = key | find | manual says what the answer is for.

  Function FcmBusyUi
    StrCpy $FcmB 0
    Call FcmNextEnable
    ${If} $FcmWhat == "key"
      EnableWindow $FcmKeyBtn 0
    ${Else}
      EnableWindow $FcmRetryBtn 0
      EnableWindow $FcmCheckBtn 0
    ${EndIf}
    ShowWindow $FcmBar ${SW_SHOW}
    SendMessage $FcmBar 0x40A 1 30 ; PBM_SETMARQUEE
  FunctionEnd

  Function FcmIdleUi
    ${If} $FcmWhat == "key"
      EnableWindow $FcmKeyBtn 1
    ${Else}
      EnableWindow $FcmRetryBtn 1
      EnableWindow $FcmCheckBtn 1
    ${EndIf}
    SendMessage $FcmBar 0x40A 0 0
    ShowWindow $FcmBar ${SW_HIDE}
  FunctionEnd

  Function FcmTick
    IntOp $FcmA $FcmWait % 4
    StrCpy $FcmDots ""
    ${If} $FcmA > 0
      StrCpy $FcmDots "."
    ${EndIf}
    ${If} $FcmA > 1
      StrCpy $FcmDots ".."
    ${EndIf}
    ${If} $FcmA > 2
      StrCpy $FcmDots "..."
    ${EndIf}
    ${If} $FcmWhat == "key"
      ${NSD_SetText} $FcmKeyResult "$(FCM_KEY_CHECKING)$FcmDots"
    ${Else}
      ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_SEARCHING)$FcmDots"
    ${EndIf}
  FunctionEnd

  ; arguments in $FcmText, purpose in $FcmWhat
  Function FcmStart
    ${If} $FcmBusy == "1"
      Return
    ${EndIf}
    Call FcmExtract
    IntOp $FcmSeq $FcmSeq + 1
    StrCpy $FcmFile "$PLUGINSDIR\out$FcmSeq.txt"
    StrCpy $FcmBusy 1
    StrCpy $FcmWait 0
    Call FcmBusyUi
    Call FcmTick
    ExecShell "open" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -File "$PLUGINSDIR\fcm-installer.ps1" $FcmText -Lines -OutFile "$FcmFile"' SW_HIDE
    ${NSD_CreateTimer} FcmPoll 250
  FunctionEnd

  Function FcmPoll
    IntOp $FcmWait $FcmWait + 1
    IfFileExists "$FcmFile" fin
    ${If} $FcmWait > 80
      StrCpy $FcmFile ""
      Goto fin
    ${EndIf}
    Call FcmTick
    Return
    fin:
    ${NSD_KillTimer} FcmPoll
    StrCpy $FcmBusy 0
    Call FcmIdleUi
    Call FcmReadAnswer
    ${If} $FcmWhat == "key"
      Call FcmKeyDone
    ${ElseIf} $FcmWhat == "find"
      Call FcmFindDone
    ${Else}
      Call FcmManualDone
    ${EndIf}
  FunctionEnd

  Function FcmNextEnable
    GetDlgItem $FcmA $HWNDPARENT 1
    EnableWindow $FcmA $FcmB
  FunctionEnd

  Function FcmOpenSite
    ExecShell "open" "https://cortixsoft.com"
  FunctionEnd

  ; ---- page: what is this PC? ----------------------------------------------------------------------------------

  Function FcmRolePage
    Call FcmCheckSkip
    ${If} $FcmSkip == "1"
      Abort
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "$(FCM_ROLE_TITLE)" "$(FCM_ROLE_SUB)"
    nsDialogs::Create 1018
    Pop $FcmDlg
    ${If} $FcmDlg == error
      Abort
    ${EndIf}
    ${NSD_CreateRadioButton} 0 16u 100% 24u "$(FCM_ROLE_MAIN)"
    Pop $FcmRadioMain
    ${NSD_AddStyle} $FcmRadioMain ${WS_GROUP}
    ${NSD_CreateRadioButton} 0 48u 100% 24u "$(FCM_ROLE_SECOND)"
    Pop $FcmRadioSecond
    ${If} $FcmRole == "secondary"
      ${NSD_Check} $FcmRadioSecond
    ${Else}
      ${NSD_Check} $FcmRadioMain
    ${EndIf}
    nsDialogs::Show
  FunctionEnd

  Function FcmRoleLeave
    ${NSD_GetState} $FcmRadioMain $FcmA
    ${If} $FcmA == ${BST_CHECKED}
      StrCpy $FcmRole "main"
    ${Else}
      StrCpy $FcmRole "secondary"
    ${EndIf}
  FunctionEnd

  ; ---- page: licence key (Main PC) -----------------------------------------------------------------------------

  Function FcmKeyChanged
    StrCpy $FcmKeyOk 0
    StrCpy $FcmB 0
    Call FcmNextEnable
    ${NSD_SetText} $FcmKeyResult ""
  FunctionEnd

  Function FcmKeyCheck
    ${NSD_GetText} $FcmKeyBox $FcmText
    FileOpen $FcmA "$PLUGINSDIR\key.txt" w
    FileWriteUTF16LE /BOM $FcmA "$FcmText"
    FileClose $FcmA
    StrCpy $FcmText '-Action CheckKey -KeyFile "$PLUGINSDIR\key.txt" -PublicKeyFile "$PLUGINSDIR\publicKey.pem" -ServerUrl "https://api.cortixsoft.com"'
    StrCpy $FcmWhat "key"
    Call FcmStart
  FunctionEnd

  Function FcmKeyDone
    StrCpy $FcmIdx 0
    Call FcmField
    ${If} $FcmF == "OK"
      StrCpy $FcmIdx 1
      Call FcmField
      StrCpy $FcmText "$(FCM_KEY_OK)$FcmF"
      StrCpy $FcmIdx 2
      Call FcmField
      ${If} $FcmF == "lifetime"
        StrCpy $FcmText "$FcmText$\r$\n$(FCM_T_LIFETIME)"
      ${Else}
        StrCpy $FcmType $FcmF
        StrCpy $FcmIdx 3
        Call FcmField
        ${If} $FcmType == "demo"
          StrCpy $FcmText "$FcmText$\r$\n$(FCM_T_DEMO)$FcmF"
        ${Else}
          StrCpy $FcmText "$FcmText$\r$\n$(FCM_T_TERM)$FcmF"
        ${EndIf}
      ${EndIf}
      StrCpy $FcmIdx 4
      Call FcmField
      ${If} $FcmF == "*"
        StrCpy $FcmText "$FcmText$\r$\n$(FCM_FEAT_ALL)"
      ${Else}
        StrCpy $FcmText "$FcmText$\r$\n$(FCM_FEAT_SOME)"
      ${EndIf}
      StrCpy $FcmText "$FcmText$\r$\n$\r$\n$(FCM_KEY_ONLINE)"
      ${NSD_SetText} $FcmKeyResult "$FcmText"
      StrCpy $FcmKeyOk 1
      StrCpy $FcmB 1
      Call FcmNextEnable
    ${Else}
      StrCpy $FcmKeyOk 0
      StrCpy $FcmB 0
      Call FcmNextEnable
      StrCpy $FcmIdx 1
      Call FcmField
      ${If} $FcmF == "EMPTY"
        ${NSD_SetText} $FcmKeyResult "$(FCM_E_EMPTY)"
      ${ElseIf} $FcmF == "BAD_FORMAT"
        ${NSD_SetText} $FcmKeyResult "$(FCM_E_BAD_FORMAT)"
      ${ElseIf} $FcmF == "BAD_SIGNATURE"
        ${NSD_SetText} $FcmKeyResult "$(FCM_E_BAD_SIGNATURE)"
      ${ElseIf} $FcmF == "EXPIRED"
        ${NSD_SetText} $FcmKeyResult "$(FCM_E_EXPIRED)"
      ${ElseIf} $FcmF == "REVOKED"
        ${NSD_SetText} $FcmKeyResult "$(FCM_E_REVOKED)"
      ${ElseIf} $FcmF == "UNKNOWN_KEY"
        ${NSD_SetText} $FcmKeyResult "$(FCM_E_UNKNOWN_KEY)"
      ${Else}
        ${NSD_SetText} $FcmKeyResult "$(FCM_E_SCRIPT)"
      ${EndIf}
    ${EndIf}
  FunctionEnd

  Function FcmKeyPage
    Call FcmCheckSkip
    ${If} $FcmSkip == "1"
      Abort
    ${EndIf}
    ${If} $FcmRole != "main"
      Abort
    ${EndIf}
    Call FcmExtract
    StrCpy $FcmBusy 0
    !insertmacro MUI_HEADER_TEXT "$(FCM_KEY_TITLE)" "$(FCM_KEY_SUB)"
    nsDialogs::Create 1018
    Pop $FcmDlg
    ${If} $FcmDlg == error
      Abort
    ${EndIf}
    nsDialogs::CreateControl EDIT ${DEFAULT_STYLES}|${WS_TABSTOP}|${WS_VSCROLL}|${ES_MULTILINE}|${ES_WANTRETURN}|${ES_AUTOVSCROLL} ${__NSD_Text_EXSTYLE} 0 0u 100% 38u ""
    Pop $FcmKeyBox
    ${NSD_OnChange} $FcmKeyBox FcmKeyChanged
    ${NSD_CreateButton} 0 42u 90u 14u "$(FCM_KEY_CHECK)"
    Pop $FcmKeyBtn
    ${NSD_OnClick} $FcmKeyBtn FcmKeyCheck
    nsDialogs::CreateControl msctls_progress32 ${WS_CHILD}|0x08 0 100u 46u 55% 7u ""
    Pop $FcmBar
    ShowWindow $FcmBar ${SW_HIDE}
    ${NSD_CreateLabel} 0 61u 100% 48u ""
    Pop $FcmKeyResult
    ${NSD_CreateLink} 0 112u 100% 10u "$(FCM_KEY_HELP)"
    Pop $FcmLink
    ${NSD_OnClick} $FcmLink FcmOpenSite
    StrCpy $FcmB 0
    ${If} $FcmKeyOk == "1"
      StrCpy $FcmB 1
    ${EndIf}
    Call FcmNextEnable
    nsDialogs::Show
  FunctionEnd

  Function FcmKeyLeave
    ${If} $FcmKeyOk != "1"
      Abort
    ${EndIf}
  FunctionEnd

  ; ---- page: find the Main PC (Secondary PC) -------------------------------------------------------------------

  ; a host chosen: remember it and let Next through
  Function FcmHostChosen
    StrCpy $FcmHostOk 1
    StrCpy $FcmB 1
    Call FcmNextEnable
    ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_FOUND)$FcmHostAddr:$FcmHostPort"
  FunctionEnd

  Function FcmHostPicked
    ${NSD_LB_GetSelection} $FcmList $FcmText
    ; the entry is "address:port  name": take address and port
    StrCpy $FcmA 0
    StrCpy $FcmHostAddr ""
    StrCpy $FcmHostPort ""
    StrCpy $FcmC 0
    ${Do}
      StrCpy $FcmB $FcmText 1 $FcmA
      ${If} $FcmB == ""
      ${OrIf} $FcmB == " "
        ${Break}
      ${EndIf}
      ${If} $FcmB == ":"
        StrCpy $FcmC 1
      ${ElseIf} $FcmC == 0
        StrCpy $FcmHostAddr "$FcmHostAddr$FcmB"
      ${Else}
        StrCpy $FcmHostPort "$FcmHostPort$FcmB"
      ${EndIf}
      IntOp $FcmA $FcmA + 1
    ${Loop}
    ${If} $FcmHostAddr != ""
      Call FcmHostChosen
    ${EndIf}
  FunctionEnd

  Function FcmDoFind
    StrCpy $FcmWhat "find"
    StrCpy $FcmHostOk 0
    StrCpy $FcmB 0
    Call FcmNextEnable
    ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_SEARCHING)"
    SendMessage $FcmList ${LB_RESETCONTENT} 0 0
    StrCpy $FcmText "-Action FindMain"
    Call FcmStart
  FunctionEnd

  Function FcmFindDone
    StrCpy $FcmIdx 0
    Call FcmField
    ${If} $FcmF != "HOST"
      ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_NONE)"
      Return
    ${EndIf}
    ; every HOST line goes into the list (the first line is already in $FcmLine)
    FileOpen $FcmFH "$FcmFile" r
    FileSeek $FcmFH 2 SET
    StrCpy $FcmCount 0
    ${Do}
      FileReadUTF16LE $FcmFH $FcmLine
      ${If} $FcmLine == ""
        ${Break}
      ${EndIf}
      StrCpy $FcmIdx 1
      Call FcmField
      StrCpy $FcmText "$FcmF"
      StrCpy $FcmIdx 2
      Call FcmField
      StrCpy $FcmText "$FcmText:$FcmF"
      StrCpy $FcmIdx 3
      Call FcmField
      ; strip the line end from the name
      ${Do}
        StrCpy $FcmB $FcmF 1 -1
        ${If} $FcmB == "$\r"
        ${OrIf} $FcmB == "$\n"
          StrCpy $FcmF $FcmF -1
        ${Else}
          ${Break}
        ${EndIf}
      ${Loop}
      StrCpy $FcmText "$FcmText  $FcmF"
      ${NSD_LB_AddString} $FcmList "$FcmText"
      IntOp $FcmCount $FcmCount + 1
    ${Loop}
    FileClose $FcmFH
    ${If} $FcmCount == 1
      SendMessage $FcmList ${LB_SETCURSEL} 0 0
      Call FcmHostPicked
    ${Else}
      ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_FOUND)$FcmCount"
    ${EndIf}
  FunctionEnd

  Function FcmFindAuto
    ${NSD_KillTimer} FcmFindAuto
    Call FcmDoFind
  FunctionEnd

  Function FcmRetry
    Call FcmDoFind
  FunctionEnd

  Function FcmManualCheck
    ${NSD_GetText} $FcmHostBox $FcmType
    ; a new check starts: no host is chosen until it succeeds
    StrCpy $FcmHostOk 0
    StrCpy $FcmB 0
    Call FcmNextEnable
    ; a quote or a trailing backslash would break the command line: such a text is no computer name
    StrCpy $FcmA 0
    ${Do}
      StrCpy $FcmB $FcmType 1 $FcmA
      ${If} $FcmB == ""
        ${Break}
      ${EndIf}
      ${If} $FcmB == '"'
        ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_NONE)"
        Return
      ${EndIf}
      IntOp $FcmA $FcmA + 1
    ${Loop}
    StrCpy $FcmB $FcmType 1 -1
    ${If} $FcmB == "\"
      ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_NONE)"
      Return
    ${EndIf}
    StrCpy $FcmText '-Action CheckMain -HostName "$FcmType"'
    StrCpy $FcmWhat "manual"
    Call FcmStart
  FunctionEnd

  Function FcmManualDone
    StrCpy $FcmIdx 0
    Call FcmField
    ${If} $FcmF == "HOST"
      StrCpy $FcmIdx 1
      Call FcmField
      StrCpy $FcmHostAddr $FcmF
      StrCpy $FcmIdx 2
      Call FcmField
      StrCpy $FcmHostPort $FcmF
      Call FcmHostChosen
    ${Else}
      StrCpy $FcmHostOk 0
      StrCpy $FcmB 0
      Call FcmNextEnable
      StrCpy $FcmIdx 1
      Call FcmField
      ${If} $FcmF == "NOT_FCMANAGER"
        ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_NOTFC)"
      ${Else}
        ${NSD_SetText} $FcmFindStatus "$(FCM_FIND_NONE)"
      ${EndIf}
    ${EndIf}
  FunctionEnd

  Function FcmFindPage
    Call FcmCheckSkip
    ${If} $FcmSkip == "1"
      Abort
    ${EndIf}
    ${If} $FcmRole != "secondary"
      Abort
    ${EndIf}
    Call FcmExtract
    StrCpy $FcmBusy 0
    !insertmacro MUI_HEADER_TEXT "$(FCM_FIND_TITLE)" "$(FCM_FIND_SUB)"
    nsDialogs::Create 1018
    Pop $FcmDlg
    ${If} $FcmDlg == error
      Abort
    ${EndIf}
    ${NSD_CreateLabel} 0 2u 100% 12u "$(FCM_FIND_SEARCHING)"
    Pop $FcmFindStatus
    ${NSD_CreateListBox} 0 18u 100% 44u ""
    Pop $FcmList
    ${NSD_OnChange} $FcmList FcmHostPicked
    ${NSD_CreateButton} 0 66u 90u 14u "$(FCM_FIND_RETRY)"
    Pop $FcmRetryBtn
    ${NSD_OnClick} $FcmRetryBtn FcmRetry
    nsDialogs::CreateControl msctls_progress32 ${WS_CHILD}|0x08 0 100u 70u 55% 7u ""
    Pop $FcmBar
    ShowWindow $FcmBar ${SW_HIDE}
    ${NSD_CreateLabel} 0 90u 100% 12u "$(FCM_FIND_MANUAL)"
    Pop $FcmA
    ${NSD_CreateText} 0 104u 70% 12u ""
    Pop $FcmHostBox
    ${NSD_CreateButton} 74% 103u 26% 14u "$(FCM_FIND_CHECK)"
    Pop $FcmCheckBtn
    ${NSD_OnClick} $FcmCheckBtn FcmManualCheck
    StrCpy $FcmB 0
    ${If} $FcmHostOk == "1"
      StrCpy $FcmB 1
    ${EndIf}
    Call FcmNextEnable
    ${NSD_CreateTimer} FcmFindAuto 150
    nsDialogs::Show
  FunctionEnd

  Function FcmFindLeave
    ${If} $FcmHostOk != "1"
      Abort
    ${EndIf}
  FunctionEnd

  ; ---- after the files are installed: hand the answers to the app ----------------------------------------------

  Function FcmWriteHandoff
    ReadEnvStr $FcmEnv APPDATA
    ${If} $FcmRole == "main"
      StrCpy $FcmText '-Action WriteHandoff -UserData "$FcmEnv\${PRODUCT_FILENAME}" -Role main -KeyFile "$PLUGINSDIR\key.txt"'
    ${Else}
      StrCpy $FcmText '-Action WriteHandoff -UserData "$FcmEnv\${PRODUCT_FILENAME}" -Role secondary -HostAddress "$FcmHostAddr" -HostPort $FcmHostPort'
    ${EndIf}
    Call FcmRun
    DetailPrint "FC Manager setup hints: $FcmLine"
  FunctionEnd

  ; ---- the pages, in order -------------------------------------------------------------------------------------

  !insertmacro skipPageIfUpdated
  !define MUI_WELCOMEPAGE_TITLE "$(FCM_WELCOME_TITLE)"
  !define MUI_WELCOMEPAGE_TEXT "$(FCM_WELCOME_TEXT)"
  !insertmacro MUI_PAGE_WELCOME
  Page custom FcmRolePage FcmRoleLeave
  Page custom FcmKeyPage FcmKeyLeave
  Page custom FcmFindPage FcmFindLeave
!macroend

!macro customInstall
  ${If} $FcmRole != ""
    Call FcmCheckSkip
    ${If} $FcmSkip != "1"
      Call FcmWriteHandoff
    ${EndIf}
  ${EndIf}
!macroend

; ---- for all users or for one user, and the admin question ------------------------------------------------------------
; initMultiUser has just chosen $installMode: where FC Manager already is, or all users (Program Files) on a new PC.
; An install for one user stays where it is: moving it to Program Files would leave its firewall rules behind (they name
; the program's full path) and the other computers could not connect.
; All users needs admin rights. They are asked for here, before the first page, so the pages are shown once (in the
; elevated copy). UAC_RunElevated waits for that copy: $0 = error (1223 = declined or timed out), $1 = 1 when it ran,
; $2 = its exit code.
; An automatic update has already closed the app. When nobody approves, or the update fails, the installed version is
; started again, so the Main PC does not stay closed. (Done here and not in the app: the version that starts the update is the old one.)
!macro customInit
  ${If} $installMode == "all"
  ${AndIfNot} ${UAC_IsAdmin}
    !insertmacro UAC_RunElevated
    ${If} $0 == 0
    ${AndIf} $1 == 1
    ${AndIf} $2 == 0
      Quit
    ${EndIf}
    ${If} ${Silent}
      ${If} ${isUpdated}
      ${AndIf} ${isForceRun}
      ${AndIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        ; the old app may still be closing: a second copy started now would only hand over to it and quit
        StrCpy $R1 0
        ${Do}
          ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
          ${If} $R0 != 0
            Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
            ${Break}
          ${EndIf}
          Sleep 1000
          IntOp $R1 $R1 + 1
        ${LoopUntil} $R1 >= 60
      ${EndIf}
    ${ElseIf} $1 == 3
    ${OrIf} $2 = 0x666666
      MessageBox MB_OK|MB_ICONSTOP "$(loginWithAdminAccount)"
    ${EndIf}
    Quit
  ${EndIf}
!macroend

; The "for all users / only for me" page is never shown: the choice was made above.
!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    ${If} $installMode == "all"
      StrCpy $isForceMachineInstall "1"
    ${Else}
      StrCpy $isForceCurrentInstall "1"
    ${EndIf}
  !endif
!macroend
