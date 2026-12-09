# FC Manager installer helper (Windows PowerShell 5.1). The NSIS pages (build/installer.nsh) call it with -Action:
#   CheckKey     -Key <text> -PublicKeyFile <pem> [-Today yyyy-MM-dd]
#   FindMain     [-DiscoveryPort 47801] [-TimeoutMs 1500] [-BroadcastTo <ip>]
#   CheckMain    -HostName <name or ip> [-Port 47800]
#   WriteHandoff -UserData <dir> -Role main|secondary [-Key <text>] [-HostAddress <ip>] [-HostPort <n>]
# Every action prints exactly ONE line of JSON (UTF-8) and exits 0; a problem is a value in the JSON, never a crash.
# Keep this file ASCII only (no BOM trouble): text for people lives in the .nsh strings.
param(
    [Parameter(Mandatory = $true)][ValidateSet('CheckKey', 'FindMain', 'CheckMain', 'WriteHandoff')][string]$Action,
    [string]$Key = '',
    [string]$PublicKeyFile = '',
    [string]$Today = '',
    [int]$DiscoveryPort = 47801,
    [int]$TimeoutMs = 1500,
    [string]$BroadcastTo = '',
    [string]$HostName = '',
    [int]$Port = 47800,
    [string]$UserData = '',
    [string]$Role = '',
    [string]$HostAddress = '',
    [int]$HostPort = 47800
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Write-Result($obj) {
    Write-Output (ConvertTo-Json -InputObject $obj -Compress -Depth 5)
}

# ---------------------------------------------------------------- key check (same rules as electron/licence/format.js)

# Keys travel by email: all whitespace and zero-width characters are noise.
function Clean-Text([string]$text) {
    $zw = '[\s' + [char]0x200B + '-' + [char]0x200D + [char]0xFEFF + ']'
    return [regex]::Replace($text, $zw, '')
}

function From-Base64Url([string]$s) {
    $t = $s.Replace('-', '+').Replace('_', '/')
    switch ($t.Length % 4) { 2 { $t += '==' } 3 { $t += '=' } 1 { throw 'bad base64' } }
    return [Convert]::FromBase64String($t)
}

# The ECDSA P-256 public key out of a PEM "SPKI": its last 64 bytes are X then Y (uncompressed point).
function Read-PublicKey([string]$file) {
    $pem = Get-Content -LiteralPath $file -Raw
    $b64 = ($pem -split "`r?`n" | Where-Object { $_ -and $_ -notmatch '^-----' }) -join ''
    $der = [Convert]::FromBase64String($b64)
    if ($der.Length -ne 91 -or $der[26] -ne 4) { throw 'not a P-256 public key' }
    $blob = New-Object System.Collections.Generic.List[byte]
    $blob.AddRange([byte[]](0x45, 0x43, 0x53, 0x31)) # 'ECS1': ECDSA_P256 public key
    $blob.AddRange([byte[]](32, 0, 0, 0))
    $blob.AddRange([byte[]]($der[27..90]))
    return [System.Security.Cryptography.CngKey]::Import($blob.ToArray(), [System.Security.Cryptography.CngKeyBlobFormat]::EccPublicBlob)
}

function Test-KeyPayload($p) {
    return ($null -ne $p) -and ($p.v -eq 1) -and ($p.id -is [string]) -and ($p.clubId -is [string]) -and ($p.type -is [string])
}

function Invoke-CheckKey {
    $text = Clean-Text $Key
    if ($text -eq '') { return @{ ok = $false; error = 'EMPTY' } }
    $parts = $text.Split('.')
    if ($parts.Count -ne 3 -or $parts[0] -ne 'FCL1' -or $parts[1] -eq '' -or $parts[2] -eq '') { return @{ ok = $false; error = 'BAD_FORMAT' } }
    try {
        $payload = [System.Text.Encoding]::UTF8.GetString((From-Base64Url $parts[1])) | ConvertFrom-Json
    } catch { return @{ ok = $false; error = 'BAD_FORMAT' } }
    if (-not (Test-KeyPayload $payload)) { return @{ ok = $false; error = 'BAD_FORMAT' } }
    $verified = $false
    try {
        $sig = From-Base64Url $parts[2]
        $cng = Read-PublicKey $PublicKeyFile
        $ec = New-Object System.Security.Cryptography.ECDsaCng($cng)
        $ec.HashAlgorithm = [System.Security.Cryptography.CngAlgorithm]::Sha256
        $verified = $ec.VerifyData([System.Text.Encoding]::UTF8.GetBytes($parts[0] + '.' + $parts[1]), $sig)
    } catch { $verified = $false }
    if (-not $verified) { return @{ ok = $false; error = 'BAD_SIGNATURE' } }
    $day = $Today
    if ($day -eq '') { $day = (Get-Date).ToUniversalTime().AddHours(4).ToString('yyyy-MM-dd') } # Armenia
    if ($payload.type -ne 'lifetime' -and $payload.validUntil -is [string] -and $payload.validUntil -lt $day) { return @{ ok = $false; error = 'EXPIRED' } }
    $features = $payload.features
    if ($features -isnot [string]) { $features = @($features) }
    return [ordered]@{
        ok = $true; id = $payload.id; club = $payload.club; type = $payload.type; validUntil = $payload.validUntil
        maxPcs = $payload.maxPcs; maxStudents = $payload.maxStudents; features = $features
    }
}

# ---------------------------------------------------------------- dispatch

try {
    switch ($Action) {
        'CheckKey' { Write-Result (Invoke-CheckKey) }
        default { Write-Result @{ ok = $false; error = 'NOT_IMPLEMENTED' } }
    }
} catch {
    Write-Result @{ ok = $false; error = 'SCRIPT_ERROR'; message = $_.Exception.Message }
}
exit 0
