# Installs Paperview RS for the current user: no admin rights needed.
# Copies the app to %LOCALAPPDATA%\Programs\Paperview RS, adds it to "Open with" and
# the right-click menus of the files it opens and of folders, adds Start menu and
# Desktop shortcuts, and lists it under Settings > Apps so it can be uninstalled there.
param([Parameter(Mandatory = $true)][string]$Source)
$ErrorActionPreference = 'Stop'

$Name = 'Paperview RS'
# Its own keys and folder, so it installs beside the Electron Paperview without touching it.
$Id = 'PaperviewRS'
$ExeName = 'paperview-rs.exe'
$Dir = Join-Path $env:LOCALAPPDATA "Programs\$Name"
$Exe = Join-Path $Dir $ExeName
$Classes = 'HKCU:\Software\Classes'
# The file types it opens (keep in step with src/kinds.rs) and the name Windows shows for each
$Types = [ordered]@{
  '.docx' = 'Word Document'; '.pdf' = 'PDF Document'; '.pptx' = 'PowerPoint Presentation'
  '.xlsx' = 'Excel Workbook'; '.xlsm' = 'Excel Macro-Enabled Workbook'; '.xls' = 'Excel 97-2003 Workbook'
  '.ods' = 'OpenDocument Spreadsheet'; '.csv' = 'CSV File'; '.tsv' = 'TSV File'
  '.png' = 'PNG Image'; '.jpg' = 'JPEG Image'; '.jpeg' = 'JPEG Image'
  '.gif' = 'GIF Image'; '.webp' = 'WebP Image'; '.bmp' = 'Bitmap Image'
  '.avif' = 'AVIF Image'; '.svg' = 'SVG Drawing'; '.ico' = 'Icon'
  '.txt' = 'Text Document'; '.md' = 'Markdown File'; '.markdown' = 'Markdown File'
  '.html' = 'HTML Document'; '.htm' = 'HTML Document'
}
# Documents also get their own "Open with Paperview" entry; the rest only appear under "Open with".
$MenuTypes = @('.docx', '.pdf', '.pptx')
$Command = "`"$Exe`" `"%1`""

# A running copy locks its files. Ask it to close the normal way, so it saves its session
# and asks about unsaved signatures; it's started again at the end and reopens where it was.
$Proc = [IO.Path]::GetFileNameWithoutExtension($ExeName)
$Running = @(Get-Process $Proc -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe })
if ($Running) {
  $Running | ForEach-Object { $_.CloseMainWindow() | Out-Null }
  $Deadline = (Get-Date).AddSeconds(30)
  while ((Get-Process $Proc -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe }) -and (Get-Date) -lt $Deadline) {
    Start-Sleep -Milliseconds 200
  }
  if (Get-Process $Proc -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $Exe }) {
    throw "$Name is still open, perhaps with unsaved items. Close it and run this again."
  }
}

# Files
if (Test-Path $Dir) { Remove-Item $Dir -Recurse -Force }
New-Item -ItemType Directory -Path $Dir | Out-Null
Copy-Item -Path (Join-Path $Source '*') -Destination $Dir -Recurse -Force
$Version = (Get-Item $Exe).VersionInfo.ProductVersion

function Set-Key([string]$Path, [hashtable]$Values) {
  if (-not (Test-Path $Path)) { New-Item -Path $Path -Force | Out-Null }
  foreach ($k in $Values.Keys) {
    $n = if ($k -eq '(default)') { '(Default)' } else { $k }
    Set-ItemProperty -Path $Path -Name $n -Value $Values[$k]
  }
}

# The name and command Windows shows in "Open with"
Set-Key "$Classes\Applications\$ExeName" @{ FriendlyAppName = $Name }
Set-Key "$Classes\Applications\$ExeName\shell\open\command" @{ '(default)' = $Command }

foreach ($ext in $Types.Keys) {
  # ProgID, used by "Open with" and if the user makes it the default app
  $ProgId = "$Id$ext"
  Set-Key "$Classes\$ProgId" @{ '(default)' = $Types[$ext]; FriendlyTypeName = $Types[$ext] }
  Set-Key "$Classes\$ProgId\DefaultIcon" @{ '(default)' = "`"$Exe`",0" }
  Set-Key "$Classes\$ProgId\shell\open\command" @{ '(default)' = $Command }
  Set-Key "$Classes\$ext\OpenWithProgids" @{ $ProgId = '' }
  Set-Key "$Classes\Applications\$ExeName\SupportedTypes" @{ $ext = '' }
  Set-Key "HKCU:\Software\$Id\Capabilities\FileAssociations" @{ $ext = $ProgId }
}

# "Open with Paperview" entry (Windows 11: under "Show more options")
foreach ($ext in $MenuTypes) {
  Set-Key "$Classes\SystemFileAssociations\$ext\shell\$Id" @{ '(default)' = "Open with $Name"; Icon = "`"$Exe`",0" }
  Set-Key "$Classes\SystemFileAssociations\$ext\shell\$Id\command" @{ '(default)' = $Command }
}

# "Open folder in Paperview" on a folder, and on the empty space inside one
foreach ($k in @("Directory\shell\$Id", "Directory\Background\shell\$Id")) {
  Set-Key "$Classes\$k" @{ '(default)' = "Open folder in $Name"; Icon = "`"$Exe`",0" }
  Set-Key "$Classes\$k\command" @{ '(default)' = "`"$Exe`" `"%V`"" }
}

# Lets Settings > Default apps offer it for .docx
Set-Key "HKCU:\Software\$Id\Capabilities" @{ ApplicationName = $Name; ApplicationDescription = 'View documents, slides and images, and add a signature or text.' }
Set-Key 'HKCU:\Software\RegisteredApplications' @{ $Name = "Software\$Id\Capabilities" }

# Settings > Apps entry
$Size = [int]((Get-ChildItem $Dir -Recurse | Measure-Object Length -Sum).Sum / 1KB)
Set-Key "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$Id" @{
  DisplayName = $Name; DisplayIcon = "`"$Exe`",0"; DisplayVersion = $Version; Publisher = $Name
  InstallLocation = $Dir; EstimatedSize = $Size; NoModify = 1; NoRepair = 1
  UninstallString = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$Dir\uninstall.ps1`""
}

# Windows caches each exe's display name; drop stale ones from older copies.
$Mui = "$Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache"
if (Test-Path $Mui) {
  (Get-Item $Mui).Property | Where-Object { $_ -like "*\$ExeName.*" } |
    ForEach-Object { Remove-ItemProperty -Path $Mui -Name $_ }
}

# Shortcuts
$Shell = New-Object -ComObject WScript.Shell
$StartMenu = Join-Path ([Environment]::GetFolderPath('Programs')) "$Name.lnk"
$Desktop = [Environment]::GetFolderPath('Desktop')
foreach ($lnk in @($StartMenu, (Join-Path $Desktop "$Name.lnk"))) {
  $s = $Shell.CreateShortcut($lnk)
  $s.TargetPath = $Exe
  $s.WorkingDirectory = $Dir
  $s.IconLocation = "$Exe,0"
  $s.Save()
}

# Tell Explorer that associations and icons changed.
Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, IntPtr a, IntPtr b);'
[Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
& ie4uinit.exe -show

Write-Output "Installed $Name $Version to $Dir"
if ($Running) {
  # Through Explorer, as if clicked. Started from here it would belong to whatever runs this
  # script, and a Store app gives its programs a private copy of AppData: Paperview RS then
  # kept its settings where the Start menu's copy never looks.
  Start-Process -FilePath explorer.exe -ArgumentList "`"$Exe`""
  Write-Output "Started $Name again."
}
