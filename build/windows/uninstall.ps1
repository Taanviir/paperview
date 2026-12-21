# Removes everything install.ps1 added.
$ErrorActionPreference = 'Continue'

$Name = 'Paperview RS'
$Id = 'PaperviewRS'
$ExeName = 'paperview-rs.exe'
$Dir = Join-Path $env:LOCALAPPDATA "Programs\$Name"
$Classes = 'HKCU:\Software\Classes'

# It runs in a window that closes when it ends, so anything to read goes in a message box.
$Shell = New-Object -ComObject WScript.Shell

# Ask a running copy to close the normal way, so it asks about unsaved signatures. Other
# copies of the exe, such as one being built, are left alone.
$Exe = Join-Path $Dir $ExeName
$Proc = [IO.Path]::GetFileNameWithoutExtension($ExeName)
function Get-Running { Get-Process $Proc -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe } }
Get-Running | ForEach-Object { $_.CloseMainWindow() | Out-Null }
$Deadline = (Get-Date).AddSeconds(30)
while ((Get-Running) -and (Get-Date) -lt $Deadline) { Start-Sleep -Milliseconds 200 }
if (Get-Running) {
  $Shell.Popup("$Name is still open, perhaps with unsaved items. Close it and uninstall again.", 0, $Name, 48) | Out-Null
  exit 1
}
Set-Location $env:TEMP

# Keep in step with src/kinds.rs
$Exts = @('.docx', '.pdf', '.pptx', '.xlsx', '.xlsm', '.xls', '.ods', '.csv', '.tsv',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.avif', '.svg', '.ico', '.txt', '.md', '.markdown', '.html', '.htm')

$Keys = @(
  "$Classes\Applications\$ExeName",
  "$Classes\Directory\shell\$Id",
  "$Classes\Directory\Background\shell\$Id",
  "HKCU:\Software\$Id",
  "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$Id"
)
foreach ($k in $Keys) { if (Test-Path $k) { Remove-Item $k -Recurse -Force } }
foreach ($ext in $Exts) {
  foreach ($k in @("$Classes\$Id$ext", "$Classes\SystemFileAssociations\$ext\shell\$Id")) {
    if (Test-Path $k) { Remove-Item $k -Recurse -Force }
  }
  Remove-ItemProperty -Path "$Classes\$ext\OpenWithProgids" -Name "$Id$ext" -ErrorAction SilentlyContinue
}
Remove-ItemProperty -Path 'HKCU:\Software\RegisteredApplications' -Name $Name -ErrorAction SilentlyContinue

foreach ($lnk in @(
  (Join-Path ([Environment]::GetFolderPath('Programs')) "$Name.lnk"),
  (Join-Path ([Environment]::GetFolderPath('Desktop')) "$Name.lnk")
)) { if (Test-Path $lnk) { Remove-Item $lnk -Force } }

if (Test-Path $Dir) { Remove-Item $Dir -Recurse -Force }

$Data = Join-Path $env:APPDATA $Name
if ((Test-Path $Data) -and $Shell.Popup("Also delete your saved signatures and settings?", 0, $Name, 4 + 32) -eq 6) {
  Remove-Item $Data -Recurse -Force
}

Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);'
[Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)

Write-Output "$Name has been removed."
