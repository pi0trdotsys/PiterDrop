<#
 Dodaje "PiterDrop" do menu Eksploratora: prawy klik na pliku -> Wyslij do -> PiterDrop.
 Adds "PiterDrop" to Explorer: right-click a file -> Send to -> PiterDrop.

   .\Install-PiterDrop.ps1                 # zapyta o adres i haslo / asks for address and password
   .\Install-PiterDrop.ps1 -Uninstall      # usuwa skrot i konfiguracje / removes shortcut and config
#>
param([string]$Url = 'http://pa', [switch]$Uninstall)

$dir = Join-Path $env:APPDATA 'PiterDrop'
$lnk = Join-Path ([Environment]::GetFolderPath('SendTo')) 'PiterDrop.lnk'
if ($Uninstall) {
  Remove-Item -LiteralPath $lnk -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $dir -Recurse -ErrorAction SilentlyContinue
  Write-Host 'Usunieto / removed.'; return
}

$Url = (Read-Host "Adres PiterDrop / address [$Url]").Trim() -replace '^$', $Url
$secure = Read-Host 'Haslo / password' -AsSecureString
$device = (Read-Host "Nazwa tego komputera widoczna przy plikach / device name [$env:COMPUTERNAME]").Trim() -replace '^$', $env:COMPUTERNAME
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'piterdrop-send.ps1') -Destination $dir -Force
@{ url = $Url; device = $device; password = ($secure | ConvertFrom-SecureString) } | ConvertTo-Json |
  Set-Content -LiteralPath (Join-Path $dir 'config.json') -Encoding UTF8   # haslo: DPAPI, tylko to konto Windows

$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = (Get-Command powershell.exe).Source
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $dir 'piterdrop-send.ps1')`""
$s.IconLocation = "$env:SystemRoot\System32\shell32.dll,238"
$s.Description = 'Wyslij do PiterDrop'
$s.Save()
Write-Host "Gotowe / done. Prawy klik na pliku -> Wyslij do -> PiterDrop."
