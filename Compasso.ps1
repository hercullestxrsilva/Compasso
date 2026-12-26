param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$base = 'http://127.0.0.1:4188'
function Test-Compasso {
    try {
        $status = Invoke-RestMethod "$base/api/status" -TimeoutSec 2
        if ($null -eq $status.maxAudioMB) { return $false }
        $manifest = Invoke-RestMethod "$base/manifest.webmanifest" -TimeoutSec 2
        if ($manifest -is [string]) { $manifest = ConvertFrom-Json $manifest }
        return $manifest.short_name -eq 'Compasso'
    } catch { return $false }
}
try {
    if (!(Test-Compasso)) {
        if (!(Test-Path 'dist/sw.js')) {
            npm.cmd run build
            if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar. Confira as dependencias com npm ci.' }
        }
        $process = Start-Process -FilePath 'node.exe' -ArgumentList '--env-file-if-exists=.env scripts/desktop.mjs' -WindowStyle Hidden -PassThru
        for ($i = 0; $i -lt 40; $i++) {
            Start-Sleep -Milliseconds 250
            if (Test-Compasso) { break }
            if ($process.HasExited) { throw 'Verifique a porta 4188 e a instalacao do Node.js 24.' }
        }
        if ($i -eq 40) { throw 'O servidor local demorou para responder.' }
    }
    $url = "$base/?desktop=1"
    if ($CheckOnly) { Write-Output $url; return }
    $choice = Get-ItemPropertyValue 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice' ProgId -ErrorAction SilentlyContinue
    $browser = switch -Wildcard ($choice) {
        'ChromeHTML*' { 'chrome.exe' }
        'MSEdgeHTM*' { 'msedge.exe' }
    }
    if ($browser) {
        $path = "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$browser"
        foreach ($root in 'HKCU:', 'HKLM:') {
            $exe = (Get-Item "$root\$path" -ErrorAction SilentlyContinue)
            if ($exe -and (Test-Path -LiteralPath $exe.GetValue(''))) {
                Start-Process -FilePath $exe.GetValue('') -ArgumentList "--app=$url" -WindowStyle Normal
                return
            }
        }
    }
    Start-Process $url -WindowStyle Normal
} catch {
    if ($CheckOnly) { throw }
    (New-Object -ComObject WScript.Shell).Popup($_.Exception.Message, 0, 'Compasso', 16)
}
