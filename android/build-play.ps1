[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
Push-Location $PSScriptRoot
try {
    & .\gradlew.bat --no-daemon -PescoPlay=true :app:bundleRelease
    if ($LASTEXITCODE) { throw 'Build Android App Bundle fallita' }
    $bundle = Get-Item -LiteralPath 'build\play\outputs\bundle\release\app-release.aab'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($bundle.FullName)
    try {
        foreach ($entry in @('BundleConfig.pb', 'base/manifest/AndroidManifest.xml', 'base/dex/classes.dex')) {
            if (!$zip.GetEntry($entry)) { throw "File assente nel bundle $entry" }
        }
        if ($zip.Entries.FullName -match '^META-INF/[^/]+\.(RSA|DSA|EC)$') {
            throw 'Firma inattesa. Controllare la configurazione prima di continuare.'
        }
    } finally { $zip.Dispose() }
    Write-Output "Candidato locale non firmato. Richiede la firma di caricamento prima di Play Console."
    Get-FileHash -LiteralPath $bundle.FullName -Algorithm SHA256 | Format-List
} finally { Pop-Location }
