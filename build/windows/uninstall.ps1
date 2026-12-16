# Removes everything install.ps1 added.
$ErrorActionPreference = 'Continue'

$Name = 'Paperview'
$Dir = Join-Path $env:LOCALAPPDATA "Programs\$Name"
$Classes = 'HKCU:\Software\Classes'

Get-Process | Where-Object { $_.Path -like "*\$Name.exe" } | Stop-Process -Force
Set-Location $env:TEMP

# Keep in step with renderer/file-types.js
$Exts = @('.docx', '.pptx', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp')

$Keys = @(
  "$Classes\Applications\$Name.exe",
  "$Classes\Directory\shell\Paperview",
  "$Classes\Directory\Background\shell\Paperview",
  "HKCU:\Software\$Name",
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Paperview'
)
foreach ($k in $Keys) { if (Test-Path $k) { Remove-Item $k -Recurse -Force } }
foreach ($ext in $Exts) {
  foreach ($k in @("$Classes\Paperview$ext", "$Classes\SystemFileAssociations\$ext\shell\Paperview")) {
    if (Test-Path $k) { Remove-Item $k -Recurse -Force }
  }
  Remove-ItemProperty -Path "$Classes\$ext\OpenWithProgids" -Name "Paperview$ext" -ErrorAction SilentlyContinue
}
Remove-ItemProperty -Path 'HKCU:\Software\RegisteredApplications' -Name $Name -ErrorAction SilentlyContinue
# Start-with-Windows entry the app adds for itself
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name $Name -ErrorAction SilentlyContinue
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run' -Name $Name -ErrorAction SilentlyContinue
if (Test-Path "$env:APPDATA\$Name") { Remove-Item "$env:APPDATA\$Name" -Recurse -Force }

foreach ($lnk in @(
  (Join-Path ([Environment]::GetFolderPath('Programs')) "$Name.lnk"),
  (Join-Path ([Environment]::GetFolderPath('Desktop')) "$Name.lnk")
)) { if (Test-Path $lnk) { Remove-Item $lnk -Force } }

if (Test-Path $Dir) { Remove-Item $Dir -Recurse -Force }

Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);'
[Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)

Write-Output "$Name has been removed."
