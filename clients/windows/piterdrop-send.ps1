<#
 Wysyla pliki do PiterDrop (menu "Wyslij do" w Eksploratorze). / Sends files to PiterDrop (Explorer "Send to").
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
$curl = (Get-Command curl.exe -ErrorAction Stop).Source
if (-not $Paths) { Write-Host "Uzycie / usage: piterdrop-send.ps1 plik [plik ...]"; exit 2 }

function Enc([string]$s) { [uri]::EscapeDataString($s) }
$failed = 0
foreach ($p in $Paths) {
  $item = Get-Item -LiteralPath $p -ErrorAction SilentlyContinue
  if (-not $item -or $item.PSIsContainer) { Write-Host "Pomijam (to nie plik) / skipping: $p" -ForegroundColor Yellow; $failed++; continue }
  $name = $item.Name
  # Nie nadpisuj: gdy nazwa zajeta, dopisz znacznik czasu.
  $code = & $curl -s -o NUL -w '%{http_code}' -I -H "PW: $pw" "$url/drop/$(Enc $name)"
  if ($code -eq '200') { $name = '{0}-{1}{2}' -f $item.BaseName, (Get-Date -Format 'HHmmss'), $item.Extension }
  Write-Host "Wysylam / sending: $name"
  & $curl -fS --progress-bar -H "PW: $pw" -T $item.FullName "$url/drop/$(Enc $name)" -o NUL
  if ($LASTEXITCODE -eq 0) { Write-Host "OK" -ForegroundColor Green }
  else { Write-Host "BLAD / FAILED: $p" -ForegroundColor Red; $failed++ }
}
Start-Sleep -Seconds $(if ($failed) { 6 } else { 2 })
exit $failed
