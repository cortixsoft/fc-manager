# Installer manual test (BL-30 / BL-33)

The NSIS pages can only be compile-checked in the test suite. Before a release, run this on a clean Windows PC (or VM)
with a **built** installer (the owner builds it; do not build without asking). Do each case in Armenian and in English.

Where the files go: `%APPDATA%\FC Manager` = `licence.pending`, `install-hint.json`.

| # | Case | Steps | Expected |
|---|------|-------|----------|
| 1 | Language | Start the installer | Language box offers English and Armenian; all later pages follow the choice |
| 2 | Main PC, good key | Role = Main PC, paste a key from the panel, press Check | "Licensed to: club, type, until, features"; Next enabled; after install `licence.pending` holds the key and `install-hint.json` says `main` |
| 3 | Key with spaces / line breaks | Paste the key wrapped over two lines with spaces | Accepted, same result as 2 |
| 4 | Bad key | Change one letter | Red message "not valid"; Next stays disabled |
| 5 | Empty / not a key | Press Check on empty, then type `hello` | "Paste the key first" / "not a licence key" |
| 6 | Expired key | Key with a past end date | "expired" message, Next disabled |
| 7 | Secondary, Main PC on | Main PC running FC Manager on the same network; Role = Secondary | Main PC found automatically; Next enabled; first app start shows Setup in client mode with that address and the "from installer" note |
| 8 | Secondary, Main PC off | Close the app on the Main PC; Retry | "Main PC not found: turn it on and check the network"; Next disabled; cannot install |
| 9 | Secondary, manual | Type the Main PC name or IP, Check | Found, Next enabled. A wrong IP or a PC without FC Manager gives an error and no Next |
| 10 | Two Main PCs | Two hosts on the network | List shown; Next only after choosing one |
| 11 | Update | Install a newer version over an existing install | No custom pages, nothing written, app opens with its old data |
| 12 | Silent | `FC-Manager-Setup.exe /S` | No pages, installs, writes nothing |
| 13 | Reinstall on a used PC | Install again where `config.json` exists | Custom pages skipped, data kept |
| 14 | Cancel in the middle | Cancel on the key page | Nothing written to `%APPDATA%\FC Manager` |
| 15 | Armenian text | Page titles and the club name in the key | No broken letters |
