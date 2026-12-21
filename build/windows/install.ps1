# Installs or updates Paperview on this PC from a built installer, for building from source:
# closes a running copy the normal way, installs quietly, then starts it again.
param([Parameter(Mandatory = $true)][string]$Installer)
$ErrorActionPreference = 'Stop'

$Name = 'Paperview'
$Exe = Join-Path $env:LOCALAPPDATA "Programs\$Name\$Name.exe"

# Closing it the normal way lets it save its session and ask about unsaved signatures.
function Get-Running { @(Get-Process $Name -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe }) }
$Running = Get-Running
if ($Running) {
  $Running | ForEach-Object { $_.CloseMainWindow() | Out-Null }
  $Deadline = (Get-Date).AddSeconds(30)
  while ((Get-Running) -and (Get-Date) -lt $Deadline) { Start-Sleep -Milliseconds 200 }
  if (Get-Running) { throw "$Name is still open, perhaps with unsaved items. Close it and run this again." }
}

# From a copy on this PC: Windows counts \\wsl.localhost as a network, and asks before running
# anything from there. And through Explorer, as if clicked: a Store app such as Claude's
# gives what it starts a private copy of the registry too, so the menu entries would go
# where Windows never looks.
$Work = Join-Path $env:TEMP 'paperview-install'
Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $Work | Out-Null
try {
  Copy-Item -LiteralPath $Installer -Destination "$Work\setup.exe"
  Set-Content -LiteralPath "$Work\install.cmd" -Encoding ascii -Value '@echo Installing Paperview...', '@"%~dp0setup.exe" /S', '@(echo %errorlevel%)> "%~dp0done.txt"'
  Start-Process -FilePath explorer.exe -ArgumentList "`"$Work\install.cmd`""
  $Deadline = (Get-Date).AddSeconds(120)
  while (-not (Test-Path "$Work\done.txt") -and (Get-Date) -lt $Deadline) { Start-Sleep -Milliseconds 300 }
  if (-not (Test-Path "$Work\done.txt")) { throw 'The installer did not finish in two minutes.' }
  Start-Sleep -Milliseconds 300
  $Code = (Get-Content "$Work\done.txt").Trim()
  if ($Code -ne '0') { throw "The installer failed ($Code)." }
} finally {
  Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction SilentlyContinue
}
$Version = (Get-Item $Exe).VersionInfo.ProductVersion
Write-Output "Installed $Name $Version to $(Split-Path $Exe)"
if ($Running) {
  # Through Explorer, as if clicked. Started from here it would belong to whatever runs this
  # script, and a Store app such as Claude's gives its programs a private copy of AppData:
  # Paperview then kept its settings where the Start menu's Paperview never looks.
  Start-Process -FilePath explorer.exe -ArgumentList "`"$Exe`""
  Write-Output "Started $Name again."
}
