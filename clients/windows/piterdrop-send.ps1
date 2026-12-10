<#
 Wysyla pliki do PiterDrop (menu "Wyslij do" w Eksploratorze), z wznawianiem.
 Sends files to PiterDrop (Explorer "Send to"), resumable: after a dropped connection run it again.
 Uzycie / usage:  piterdrop-send.ps1 plik [plik ...]
 Konfiguracja tworzy Install-PiterDrop.ps1 (%APPDATA%\PiterDrop\config.json, haslo chronione DPAPI).
#>
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Paths)

$conf = if ($env:PITERDROP_CONFIG) { $env:PITERDROP_CONFIG } else { Join-Path $env:APPDATA 'PiterDrop\config.json' }
if (-not (Test-Path -LiteralPath $conf)) { Write-Host "Brak konfiguracji / missing config. Uruchom / run Install-PiterDrop.ps1" -ForegroundColor Red; Start-Sleep 4; exit 2 }
$cfg = Get-Content -LiteralPath $conf -Raw | ConvertFrom-Json
$url = $cfg.url.TrimEnd('/')
$pw = if ($cfg.password -like 'plain:*') { $cfg.password.Substring(6) } else {
  [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR(($cfg.password | ConvertTo-SecureString))) }
$device = if ($cfg.device) { [string]$cfg.device } else { $env:COMPUTERNAME }
$curl = (Get-Command curl.exe -ErrorAction Stop).Source
$chunk = if ($env:PD_CHUNK) { [int]$env:PD_CHUNK } else { 4MB }      # zmiana tylko do testow / tests only
if (-not $Paths) { Write-Host "Uzycie / usage: piterdrop-send.ps1 plik [plik ...]"; exit 2 }

function Enc([string]$s) { [uri]::EscapeDataString($s) }
function Cu { & $curl -sS -H "PW: $pw" @args }
function Status([string]$u) { [string](& $curl -s -o NUL -w '%{http_code}' -I -H "PW: $pw" $u) }
function Clen([string]$u) {            # content-length z HEAD, 0 gdy brak pliku
  $h = & $curl -sI -H "PW: $pw" $u
  foreach ($l in $h) { if ($l -match '^content-length:\s*(\d+)') { return [int64]$Matches[1] } }
  return 0
}
function Put-Bytes([byte[]]$bytes, [string]$u) {
  $tmp = [IO.Path]::GetTempFileName()
  try { [IO.File]::WriteAllBytes($tmp, $bytes); Cu -f -o NUL -T $tmp $u; return $LASTEXITCODE }
  finally { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue }
}

function Send-One($item) {
  $name = $item.Name; $size = [int64]$item.Length
  $sha = [Security.Cryptography.SHA1]::Create()
  $hex = ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes("$name|$size|$($item.LastWriteTimeUtc.Ticks)"))) -replace '-', '').Substring(0, 12).ToLower()
  $part = "$url/drop/pd-ps-$hex-$size.pdpart"
  $off = if ((Status $part) -eq '200') { Clen $part } else { 0 }
  if ($off -gt $size) { Cu -X POST -o NUL "${part}?delete"; $off = 0 }
  if ($off -gt 0) { Write-Host "Wznawiam od / resuming at $off z / of $size B: $name" }

  $fs = [IO.File]::OpenRead($item.FullName)
  try {
    $fails = 0
    if ($size -eq 0) { [void](Put-Bytes ([byte[]]@()) "${part}?apnd&ck") }
    while ($off -lt $size) {
      $n = [int][Math]::Min($chunk, $size - $off)
      $buf = New-Object byte[] $n
      [void]$fs.Seek($off, 'Begin'); [void]$fs.Read($buf, 0, $n)
      $rc = Put-Bytes $buf "${part}?apnd&ck"
      if ($rc -eq 0) {
        $off += $n; $fails = 0
        Write-Host -NoNewline ("`r{0}: {1}%" -f $name, [int]($off * 100 / $size))
      } elseif ($rc -eq 22) {                                   # serwer odrzucil (zle haslo, brak miejsca): bez ponawiania
        Write-Host; Write-Host "BLAD / FAILED (serwer odrzucil / server refused): $name" -ForegroundColor Red
        Cu -X POST -o NUL "${part}?delete" | Out-Null; return $false
      } else {
        $fails++
        if ($fails -gt 8) { Write-Host; Write-Host "BLAD / FAILED (brak sieci / no network): $name - uruchom ponownie, aby wznowic / run again to resume" -ForegroundColor Red; return $false }
        Start-Sleep -Seconds ([Math]::Min(15, $fails * 2))
        $off = Clen $part                                       # serwer wie najlepiej, ile ma
      }
    }
    if ($size -gt 0) { Write-Host }
  } finally { $fs.Dispose() }

  # Nie nadpisuj: gdy nazwa zajeta, dopisz znacznik czasu.
  $final = $name
  if ((Status "$url/drop/$(Enc $final)") -eq '200') { $final = '{0}-{1}{2}' -f $item.BaseName, (Get-Date -Format 'HHmmss'), $item.Extension }
  # Opis "kto wyslal" przed zmiana nazwy (hook powiadomien tez z niego korzysta).
  $info = "$url/drop/$(Enc ($final + '.pdinfo'))"
  Cu -X POST -o NUL "${info}?delete" 2>$null | Out-Null
  $json = @{ d = $device.Substring(0, [Math]::Min(40, $device.Length)); t = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() } | ConvertTo-Json -Compress
  $tmp = [IO.Path]::GetTempFileName(); [IO.File]::WriteAllText($tmp, $json, (New-Object Text.UTF8Encoding $false))
  Cu -o NUL -T $tmp $info 2>$null | Out-Null; Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue

  $reply = (Cu -X POST "${part}?move=$(Enc "/drop/$final")") -join ' ' -replace '<[^>]*>', ' '
  if ($reply.Trim() -match '^k($|\s)') { Write-Host "OK: $final" -ForegroundColor Green; return $true }
  Cu -X POST -o NUL "${part}?delete" | Out-Null; Cu -X POST -o NUL "${info}?delete" | Out-Null
  Write-Host "BLAD / FAILED: $name ($reply)" -ForegroundColor Red; return $false
}

$failed = 0
foreach ($p in $Paths) {
  $item = Get-Item -LiteralPath $p -ErrorAction SilentlyContinue
  if (-not $item -or $item.PSIsContainer) { Write-Host "Pomijam (to nie plik) / skipping: $p" -ForegroundColor Yellow; $failed++; continue }
  if (-not (Send-One $item)) { $failed++ }
}
Start-Sleep -Seconds $(if ($failed) { 6 } else { 2 })
exit $failed
