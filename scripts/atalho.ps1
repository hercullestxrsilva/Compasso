param([string]$Destination = [Environment]::GetFolderPath('DesktopDirectory'))
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot
$script = Join-Path $project 'Compasso.ps1'
$link = Join-Path $Destination 'Compasso.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
if ((Test-Path -LiteralPath $link) -and !$shortcut.Arguments.Contains($script)) {
    throw "Ja existe outro atalho em $link"
}
$shortcut.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$shortcut.Arguments = "-NoProfile -ExecutionPolicy RemoteSigned -WindowStyle Hidden -File `"$script`""
$shortcut.WorkingDirectory = $project
$shortcut.IconLocation = Join-Path $project 'brand\compasso.ico'
$shortcut.Save()
Write-Output $link

