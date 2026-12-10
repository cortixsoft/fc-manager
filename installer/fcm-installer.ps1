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
    [string]$KeyFile = '',
    [string]$ServerUrl = '',
    [string]$OutFile = '',
    [switch]$Lines,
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

# The installer pages read the answer from a UTF-16 file (-OutFile; console text would lose Armenian letters) and, with
# -Lines, as one line per result with fields split by "|" (easy to read from NSIS):
#   CheckKey OK|club|type|validUntil|features   ERROR|code        FindMain HOST|address|port|host (none = no lines)
#   CheckMain HOST|address|port|host or ERROR|code               WriteHandoff OK | SKIPPED | ERROR|code
function Convert-ToLines($obj) {
    $r = New-Object System.Collections.Generic.List[string]
    $clean = { param($s) ([string]$s).Replace('|', ' ').Replace("`r", ' ').Replace("`n", ' ') }
    switch ($Action) {
        'CheckKey' {
            if ($obj.ok) { $f = if ($obj.features -is [string]) { $obj.features } else { @($obj.features) -join ',' }; $r.Add(('OK|{0}|{1}|{2}|{3}' -f (& $clean $obj.club), $obj.type, $obj.validUntil, $f)) }
            else { $r.Add('ERROR|' + $obj.error) }
        }
        'FindMain' { foreach ($h in @($obj.hosts)) { $r.Add(('HOST|{0}|{1}|{2}' -f $h.address, $h.port, (& $clean $h.host))) } }
        'CheckMain' { if ($obj.ok) { $r.Add(('HOST|{0}|{1}|{2}' -f $obj.address, $obj.port, (& $clean $obj.host))) } else { $r.Add('ERROR|' + $obj.error) } }
        default { if ($obj.ok) { $r.Add($(if ($obj.skipped) { 'SKIPPED' } else { 'OK' })) } else { $r.Add('ERROR|' + $obj.error) } }
    }
    return ($r -join "`r`n")
}

function Write-Result($obj) {
    $text = if ($Lines) { Convert-ToLines $obj } else { ConvertTo-Json -InputObject $obj -Compress -Depth 5 }
    if ($OutFile -ne '') {
        $tmp = $OutFile + '.tmp'
        [System.IO.File]::WriteAllText($tmp, $text, [System.Text.Encoding]::Unicode) # UTF-16LE with a byte order mark
        Move-Item -LiteralPath $tmp -Destination $OutFile -Force
    } else { Write-Output $text }
}

# The key may come from a UTF-16 file written by the installer page (a pasted key can hold anything).
if ($KeyFile -ne '') {
    try { $Key = [System.IO.File]::ReadAllText($KeyFile, [System.Text.Encoding]::Unicode) } catch { $Key = '' }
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

# Asks the licence server whether the key is still good: 'ok', 'REVOKED' or 'UNKNOWN_KEY'. Anything else (no internet,
# server down, odd answer) is 'ok': the signature already passed, and the app asks the server again when it activates.
function Get-ServerVerdict($keyText) {
    try {
        $req = [System.Net.HttpWebRequest]::Create($ServerUrl.TrimEnd('/') + '/v1/licence/status')
        $req.Method = 'POST'
        $req.ContentType = 'application/json'
        $req.Timeout = 5000
        $req.ReadWriteTimeout = 5000
        $bytes = [System.Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject @{ key = $keyText } -Compress))
        $req.ContentLength = $bytes.Length
        $s = $req.GetRequestStream(); $s.Write($bytes, 0, $bytes.Length); $s.Close()
        $resp = $req.GetResponse(); $resp.Close()
        return 'ok'
    } catch [System.Net.WebException] {
        $resp = $_.Exception.Response
        if ($null -eq $resp) { return 'ok' }
        # Only the licence server's own answer refuses a key (as electron/licence/client.js): a proxy, a captive portal or
        # a wrong route also says 403 / 404.
        $said = ''
        try {
            $code = [int]$resp.StatusCode
            $resp.GetResponseStream().ReadTimeout = 5000
            $reader = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8)
            $buf = New-Object char[] 4096
            $n = $reader.ReadBlock($buf, 0, $buf.Length)
            $said = (New-Object string($buf, 0, $n) | ConvertFrom-Json).error
        } catch { $said = '' } finally { $resp.Close() }
        if ($code -eq 403 -and $said -ceq 'REVOKED') { return 'REVOKED' }
        if ($code -eq 404 -and $said -ceq 'UNKNOWN_KEY') { return 'UNKNOWN_KEY' }
        return 'ok'
    } catch { return 'ok' }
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
    if ($ServerUrl -ne '') {
        $verdict = Get-ServerVerdict $text
        if ($verdict -ne 'ok') { return @{ ok = $false; error = $verdict } }
    }
    $features = $payload.features
    if ($features -isnot [string]) { $features = @($features) }
    return [ordered]@{
        ok = $true; id = $payload.id; club = $payload.club; type = $payload.type; validUntil = $payload.validUntil
        maxPcs = $payload.maxPcs; maxStudents = $payload.maxStudents; features = $features
    }
}

# ---------------------------------------------------------------- finding the Main PC (same ping as electron/network.js)

# Where to send the ping: the given addresses (tests), or the limited broadcast plus each network's directed broadcast.
function Get-BroadcastTargets {
    if ($BroadcastTo -ne '') { return @($BroadcastTo.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
    $set = New-Object System.Collections.Generic.List[string]
    $set.Add('255.255.255.255')
    foreach ($nic in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($nic.OperationalStatus -ne 'Up') { continue }
        foreach ($ua in $nic.GetIPProperties().UnicastAddresses) {
            if ($ua.Address.AddressFamily -ne 'InterNetwork' -or $null -eq $ua.IPv4Mask) { continue }
            $ip = $ua.Address.GetAddressBytes(); $mask = $ua.IPv4Mask.GetAddressBytes()
            $b = for ($i = 0; $i -lt 4; $i++) { ($ip[$i] -band $mask[$i]) -bor ((-bnot $mask[$i]) -band 255) }
            $text = $b -join '.'
            if (-not $set.Contains($text)) { $set.Add($text) }
        }
    }
    return $set.ToArray()
}

function Invoke-FindMain {
    $udp = New-Object System.Net.Sockets.UdpClient
    $udp.EnableBroadcast = $true
    $found = [ordered]@{}
    try {
        $ping = [System.Text.Encoding]::ASCII.GetBytes('FCMANAGER_DISCOVER')
        foreach ($target in (Get-BroadcastTargets)) {
            try { [void]$udp.Send($ping, $ping.Length, $target, $DiscoveryPort) } catch { }
        }
        $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
        while ((Get-Date) -lt $deadline) {
            $left = [int](($deadline - (Get-Date)).TotalMilliseconds * 1000)
            if ($left -lt 1) { break }
            if (-not $udp.Client.Poll($left, [System.Net.Sockets.SelectMode]::SelectRead)) { break }
            $ep = New-Object System.Net.IPEndPoint([System.Net.IPAddress]::Any, 0)
            try { $buf = $udp.Receive([ref]$ep) } catch { continue }
            try {
                $info = [System.Text.Encoding]::UTF8.GetString($buf) | ConvertFrom-Json
                if ($info.app -ne 'FCManager' -or -not ($info.port -is [int] -or $info.port -is [long])) { continue }
                $key = "$($ep.Address):$($info.port)"
                if (-not $found.Contains($key)) {
                    $found[$key] = [ordered]@{ address = $ep.Address.ToString(); port = [int]$info.port; host = [string]$info.host; hostId = [string]$info.hostId }
                }
            } catch { }
        }
    } finally { $udp.Close() }
    return @{ hosts = @($found.Values) }
}

# One computer by name or IP: GET /ping must answer JSON with app = FCManager.
function Invoke-CheckMain {
    $h = $HostName.Trim()
    if ($h -eq '' -or $h -match '[\s/\\@?#]' -or $Port -lt 1 -or $Port -gt 65535) { return @{ ok = $false; error = 'UNREACHABLE' } }
    # A name becomes its IPv4 addresses (the app talks IPv4; trying ::1 first can hang); the address that answered is returned.
    $ips = @()
    $parsed = $null
    if ([System.Net.IPAddress]::TryParse($h, [ref]$parsed)) { $ips = @($parsed.ToString()) }
    else {
        try { $ips = @([System.Net.Dns]::GetHostAddresses($h) | Where-Object { $_.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.ToString() }) } catch { }
    }
    $notFc = $false
    foreach ($ip in $ips) {
        try {
            # Read the body as UTF-8 ourselves: Invoke-RestMethod decodes a reply without a charset as Latin-1 and garbles Armenian text.
            $req = [System.Net.HttpWebRequest]::Create(('http://{0}:{1}/ping' -f $ip, $Port))
            $req.Timeout = 4000
            $req.ReadWriteTimeout = 4000
            $resp = $req.GetResponse()
            try {
                $reader = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8)
                $body = $reader.ReadToEnd()
            } finally { $resp.Close() }
            $r = $null
            try { $r = $body | ConvertFrom-Json } catch { $r = $body }
        } catch { continue }
        if ($null -eq $r -or $r -is [string] -or $r.app -ne 'FCManager') { $notFc = $true; continue }
        return [ordered]@{ ok = $true; address = $ip; port = $Port; host = [string]$r.host; hostId = [string]$r.hostId }
    }
    if ($notFc) { return @{ ok = $false; error = 'NOT_FCMANAGER' } }
    return @{ ok = $false; error = 'UNREACHABLE' }
}

# ---------------------------------------------------------------- hand-off to the app (power-cut safe: tmp + flush + rename)

function Write-FileSafe([string]$path, [string]$text) {
    $tmp = $path + '.tmp'
    $bytes = (New-Object System.Text.UTF8Encoding($false)).GetBytes($text) # UTF-8, no byte order mark
    $fs = New-Object System.IO.FileStream($tmp, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
    try { $fs.Write($bytes, 0, $bytes.Length); $fs.Flush($true) } finally { $fs.Close() }
    Move-Item -LiteralPath $tmp -Destination $path -Force
}

# licence.pending = the key the owner pasted (electron/licence/store.js reads and later deletes it);
# install-hint.json = what the first-run screen pre-fills (electron/installHint.js). Nothing is touched over an existing install.
function Invoke-WriteHandoff {
    if ($UserData -eq '') { return @{ ok = $false; error = 'NO_FOLDER' } }
    if ($Role -ne 'main' -and $Role -ne 'secondary') { return @{ ok = $false; error = 'BAD_ROLE' } }
    if ($HostPort -lt 1 -or $HostPort -gt 65535) { return @{ ok = $false; error = 'BAD_PORT' } }
    $addr = $HostAddress.Trim()
    if ($Role -eq 'secondary' -and ($addr -eq '' -or $addr -notmatch '^[A-Za-z0-9._-]+$')) { return @{ ok = $false; error = 'BAD_ADDRESS' } }
    if ($Role -eq 'main') { $addr = '' }
    if ((Test-Path -LiteralPath (Join-Path $UserData 'config.json')) -or (Test-Path -LiteralPath (Join-Path $UserData 'licence.activation.json'))) {
        return @{ ok = $true; skipped = 'EXISTING_INSTALL' }
    }
    [void](New-Item -ItemType Directory -Force -Path $UserData)
    $key = Clean-Text $Key
    if ($key -ne '') { Write-FileSafe (Join-Path $UserData 'licence.pending') $key }
    $hint = [ordered]@{ v = 1; role = $Role; hostAddress = $addr; hostPort = $HostPort }
    Write-FileSafe (Join-Path $UserData 'install-hint.json') (ConvertTo-Json -InputObject $hint -Compress)
    return @{ ok = $true }
}

# ---------------------------------------------------------------- dispatch

try {
    switch ($Action) {
        'WriteHandoff' { Write-Result (Invoke-WriteHandoff) }
        'CheckKey' { Write-Result (Invoke-CheckKey) }
        'FindMain' { Write-Result (Invoke-FindMain) }
        'CheckMain' { Write-Result (Invoke-CheckMain) }
        default { Write-Result @{ ok = $false; error = 'NOT_IMPLEMENTED' } }
    }
} catch {
    Write-Result @{ ok = $false; error = 'SCRIPT_ERROR'; message = $_.Exception.Message }
}
exit 0
