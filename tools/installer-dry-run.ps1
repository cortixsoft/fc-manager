# Dry run of the installer helper without the installer: checks a key and looks for a Main PC on this network.
# Usage: powershell -ExecutionPolicy Bypass -File tools\installer-dry-run.ps1 -Key "FCL1...."
param([string]$Key = '')
$root = Split-Path -Parent $PSScriptRoot
$script = Join-Path $root 'installer\fcm-installer.ps1'
$pem = Join-Path $root 'installer\publicKey.pem'
if ($Key -ne '') {
    $kf = Join-Path $env:TEMP 'fcm-dry-key.txt'
    [System.IO.File]::WriteAllText($kf, $Key, [System.Text.Encoding]::Unicode)
    Write-Host 'CheckKey:'
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script -Action CheckKey -KeyFile $kf -PublicKeyFile $pem
    Remove-Item $kf -ErrorAction SilentlyContinue
}
Write-Host 'FindMain:'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script -Action FindMain
