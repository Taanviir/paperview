# Installs or updates Paperview on this PC from a built installer, for building from source:
# closes a running copy the normal way, installs quietly, then starts it again.
param([Parameter(Mandatory = $true)][string]$Installer)
$ErrorActionPreference = 'Stop'

$Name = 'Paperview'
$Exe = Join-Path $env:LOCALAPPDATA "Programs\$Name\$Name.exe"

# Closing it the normal way lets it save its session and ask about unsaved signatures.
# What agents start is the same exe with no window, and stays as long as they do. The installer ends that.
function Get-Running {
  $Ids = @(Get-CimInstance Win32_Process -Filter "Name='$Name.exe'" | Where-Object { $_.CommandLine -notmatch '\\agents\\\w+\.js' } | ForEach-Object ProcessId)
  @(Get-Process $Name -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe -and $Ids -contains $_.Id })
}
# After a quick look, Paperview stays a while with no window. The installer ends that too.
function Test-Open { [bool](Get-Running | Where-Object MainWindowHandle -ne 0) }
$Running = Get-Running
if ($Running) {
  $Running | ForEach-Object { $_.CloseMainWindow() | Out-Null }
  $Deadline = (Get-Date).AddSeconds(30)
  while ((Test-Open) -and (Get-Date) -lt $Deadline) { Start-Sleep -Milliseconds 200 }
  if (Test-Open) { throw "$Name is still open, perhaps with unsaved items. Close it and run this again." }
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
  # A shortcut, since Explorer passes no arguments and a .cmd file would open a console.
  $Link = (New-Object -ComObject WScript.Shell).CreateShortcut("$Work\install.lnk")
  $Link.TargetPath = "$Work\setup.exe"
  $Link.Arguments = '/S'
  $Link.Save()
  Start-Process -FilePath explorer.exe -ArgumentList "`"$Work\install.lnk`""
  $Deadline = (Get-Date).AddSeconds(120)  # Windows may scan a new installer first
  do {
    Start-Sleep -Milliseconds 50
    $Setup = Get-Process setup -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$Work\setup.exe" } | Select-Object -First 1
  } while (-not $Setup -and (Get-Date) -lt $Deadline)
  if (-not $Setup) { throw 'The installer did not start.' }
  $null = $Setup.Handle  # held, so its exit code can be read once it's done
  if (-not $Setup.WaitForExit(120000)) { throw 'The installer did not finish in two minutes.' }
  $Code = $Setup.ExitCode
  if ($Code -ne 0) { throw "The installer failed ($Code)." }
} finally {
  Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction SilentlyContinue
}
$Version = (Get-Item $Exe).VersionInfo.ProductVersion
Write-Output "Installed $Name $Version to $(Split-Path $Exe)"
if ($Running) {
  # Through Explorer, as if clicked. Started from here it would belong to whatever runs this
  # script, and a Store app such as Claude's gives its programs a private copy of AppData:
  # Paperview then kept its settings where the Start menu's Paperview never looks.
  # Now and then it doesn't come up the first time. Asked again, an open one only comes to the front.
  for ($Try = 0; $Try -lt 3 -and -not (Test-Open); $Try++) {
    Start-Process -FilePath explorer.exe -ArgumentList "`"$Exe`""
    $Deadline = (Get-Date).AddSeconds(10)
    while (-not (Test-Open) -and (Get-Date) -lt $Deadline) { Start-Sleep -Milliseconds 200 }
  }
  if (-not (Test-Open)) { throw "$Name is installed, but didn't open again. Start it from the Start menu." }
  Write-Output "Started $Name again."
}
