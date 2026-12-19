[CmdletBinding()]
param([switch]$CreateTestKey, [switch]$SignOnly, [switch]$CertificateOnly)
$ErrorActionPreference = 'Stop'
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$tools = Join-Path $env:ANDROID_HOME 'build-tools\36.1.0'
$signer = Join-Path $tools 'apksigner.bat'
$folder = Join-Path $env:LOCALAPPDATA 'EscoAPesca\signing'
$key = Join-Path $folder 'beta.p12'
$secret = Join-Path $folder 'beta.dpapi'
$certificate = Join-Path $folder 'beta.cer'
$aliasName = 'escoapesca-beta'
$unsigned = Join-Path $PSScriptRoot 'app\build\outputs\apk\release\app-release-unsigned.apk'
$outDir = Join-Path $PSScriptRoot 'build\apk'

if (!(Test-Path -LiteralPath $signer)) { throw "Android Build Tools 36.1.0 richiesti" }
if (!$SignOnly -and !$CertificateOnly) {
    Push-Location $PSScriptRoot
    try {
        & .\gradlew.bat --no-daemon :app:assembleRelease
        if ($LASTEXITCODE) { throw 'Build Android fallita' }
    } finally { Pop-Location }
}
if (!$CertificateOnly) {
    $metadataPath = Join-Path (Split-Path -Parent $unsigned) 'output-metadata.json'
    $metadata = Get-Content -Raw -LiteralPath $metadataPath | ConvertFrom-Json
    $version = $metadata.elements[0].versionName
    if ($metadata.applicationId -ne 'it.escoapesca.app.beta' -or $version -notmatch '^\d+\.\d+\.\d+-beta\.\d+$') {
        throw 'Pacchetto o versione Android inattesi'
    }
    $apk = Join-Path $outDir "EscoAPesca-$version.apk"
}
if ($CreateTestKey) {
    if ((Test-Path -LiteralPath $key) -or (Test-Path -LiteralPath $secret)) {
        throw 'Firma gia presente. Non sovrascrivere la chiave di prova.'
    }
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $protected = ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    ConvertFrom-SecureString $protected | Set-Content -LiteralPath $secret -Encoding ascii
}
if (!(Test-Path -LiteralPath $secret)) { throw 'Manca la firma di prova locale.' }
$protected = Get-Content -LiteralPath $secret | ConvertTo-SecureString
$previous = $env:ESCO_BETA_KEY_PASS
try {
    $env:ESCO_BETA_KEY_PASS = [Net.NetworkCredential]::new('', $protected).Password
    if ($CreateTestKey) {
        & keytool.exe -genkeypair -storetype PKCS12 -keystore $key -storepass:env ESCO_BETA_KEY_PASS -alias $aliasName -keyalg RSA -keysize 3072 -validity 3650 -dname 'CN=EscoAPesca Android Beta, C=IT' -noprompt
        if ($LASTEXITCODE) { throw 'Creazione chiave fallita' }
    }
    & keytool.exe -exportcert -keystore $key -storepass:env ESCO_BETA_KEY_PASS -alias $aliasName -file $certificate
    if ($LASTEXITCODE) { throw 'Certificato di prova non disponibile' }
    $digest = (Get-FileHash -LiteralPath $certificate -Algorithm SHA256).Hash
    $fingerprint = $digest -replace '(..)(?!$)', '$1:'
    Write-Output "SHA-256 certificato pubblico $fingerprint"
    if ($CertificateOnly) { return }
    $dal = Join-Path $PSScriptRoot '..\web-app\public\.well-known\assetlinks.json'
    if (Test-Path -LiteralPath $dal) {
        $targets = (Get-Content -Raw -LiteralPath $dal | ConvertFrom-Json).target
        if (!(($targets | Where-Object package_name -eq 'it.escoapesca.app.beta').sha256_cert_fingerprints -contains $fingerprint)) {
            throw 'La firma di prova non corrisponde al dominio.'
        }
    }
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    & $signer sign --ks $key --ks-key-alias $aliasName --ks-pass env:ESCO_BETA_KEY_PASS --v4-signing-enabled false --out $apk $unsigned
    if ($LASTEXITCODE) { throw 'Firma APK fallita' }
} finally { $env:ESCO_BETA_KEY_PASS = $previous }
& $signer verify --verbose --print-certs $apk
if ($LASTEXITCODE) { throw 'Firma non valida' }
Get-FileHash -LiteralPath $apk -Algorithm SHA256 | Format-List
