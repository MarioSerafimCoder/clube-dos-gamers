param(
    [ValidateSet('BuildUpdate', 'InitializeSigning', 'VerifyPublished')]
    [string]$Mode = 'BuildUpdate',
    [string]$BackupDirectory
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$toolsRoot = Join-Path $projectRoot '.local/android-tools'
$java = Get-ChildItem (Join-Path $toolsRoot 'jdk') -Directory | Select-Object -First 1
$env:JAVA_HOME = $java.FullName
$env:ANDROID_HOME = Join-Path $toolsRoot 'sdk'
$env:GRADLE_USER_HOME = Join-Path $toolsRoot 'gradle-cache'
$env:PATH = (Join-Path $env:JAVA_HOME 'bin') + [IO.Path]::PathSeparator + $env:PATH
$buildTools = Join-Path $env:ANDROID_HOME 'build-tools/35.0.0'
$packageName = 'br.com.marioserafim.clubedosgamers'
$origin = 'https://clubedosgamers.marioserafim.com.br'
$trackedApk = Join-Path $projectRoot 'public/downloads/clube-dos-gamers.apk'
$associationFile = Join-Path $projectRoot 'public/.well-known/assetlinks.json'
$signingDirectory = Join-Path $projectRoot '.local/android-signing'
$env:CLUBE_ANDROID_KEYSTORE = Join-Path $signingDirectory 'clube-dos-gamers.jks'
$passwordFile = Join-Path $signingDirectory 'password.txt'

function Get-AssociationFingerprint($association) {
    $entries = @($association | Where-Object {
        $_.target.namespace -eq 'android_app' -and $_.target.package_name -eq $packageName -and
        $_.relation -contains 'delegate_permission/common.handle_all_urls'
    })
    $fingerprints = @($entries | ForEach-Object { $_.target.sha256_cert_fingerprints } |
        ForEach-Object { ($_ -replace ':', '').ToUpperInvariant() } | Sort-Object -Unique)
    if ($fingerprints.Count -ne 1 -or $fingerprints[0] -notmatch '^[0-9A-F]{64}$') {
        throw 'A associação precisa identificar um certificado vigente do Clube dos Gamers.'
    }
    return $fingerprints[0]
}

function Get-VerifiedApk($path, $expectedFingerprint) {
    $signature = & (Join-Path $buildTools 'apksigner.bat') verify --print-certs $path
    if ($LASTEXITCODE -ne 0) { throw 'Assinatura do APK inválida.' }
    $signers = @($signature | Select-String '^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$')
    if ($signers.Count -ne 1 -or $signers[0].Matches[0].Groups[1].Value -ine $expectedFingerprint) {
        throw 'O certificado do APK difere do certificado associado ao domínio.'
    }
    $badging = & (Join-Path $buildTools 'aapt.exe') dump badging $path
    if ($LASTEXITCODE -ne 0) { throw 'Manifesto do APK ilegível.' }
    $package = $badging | Select-String "^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'"
    if (!$package -or $package.Matches[0].Groups[1].Value -cne $packageName) { throw 'Identificador de pacote inválido.' }
    return [pscustomobject]@{
        VersionCode = [long]$package.Matches[0].Groups[2].Value
        VersionName = $package.Matches[0].Groups[3].Value
        SHA256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash
    }
}

if ($Mode -eq 'InitializeSigning') {
    if ((Test-Path -LiteralPath $trackedApk) -or (Test-Path -LiteralPath $associationFile)) {
        throw 'O Clube dos Gamers já tem assinatura de distribuição. Restaure a chave original.'
    }
    if ((Test-Path -LiteralPath $env:CLUBE_ANDROID_KEYSTORE) -or (Test-Path -LiteralPath $passwordFile)) {
        throw 'Já existe material de assinatura local. Preserve o par existente.'
    }
    New-Item -ItemType Directory -Force -Path $signingDirectory | Out-Null
    try {
        $env:CLUBE_ANDROID_STORE_PASSWORD = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
        & keytool -genkeypair -keystore $env:CLUBE_ANDROID_KEYSTORE -storepass:env CLUBE_ANDROID_STORE_PASSWORD -keypass:env CLUBE_ANDROID_STORE_PASSWORD -alias clube-dos-gamers -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Clube dos Gamers'
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar chave de assinatura.' }
        [IO.File]::WriteAllText($passwordFile, $env:CLUBE_ANDROID_STORE_PASSWORD)
    } finally {
        Remove-Item Env:CLUBE_ANDROID_STORE_PASSWORD -ErrorAction SilentlyContinue
    }
    return
}

if ($Mode -eq 'BuildUpdate') {
    if (!$BackupDirectory -or !(Test-Path -LiteralPath $env:CLUBE_ANDROID_KEYSTORE) -or !(Test-Path -LiteralPath $passwordFile)) {
        throw 'Restaure a chave original e indique o diretório da cópia protegida com -BackupDirectory.'
    }
    $backup = (Resolve-Path -LiteralPath $BackupDirectory).Path
    $root = (Resolve-Path -LiteralPath $projectRoot).Path + [IO.Path]::DirectorySeparatorChar
    if ($backup.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or $backup -ieq $projectRoot) {
        throw 'A cópia protegida precisa estar fora do repositório.'
    }
    foreach ($file in @('clube-dos-gamers.jks', 'password.txt')) {
        if ((Get-FileHash -LiteralPath (Join-Path $backup $file)).Hash -cne
            (Get-FileHash -LiteralPath (Join-Path $signingDirectory $file)).Hash) {
            throw 'A cópia protegida não corresponde ao par de assinatura usado no build.'
        }
    }
}
$publishedFingerprint = Get-AssociationFingerprint (Invoke-RestMethod -Uri "$origin/.well-known/assetlinks.json")
$trackedFingerprint = Get-AssociationFingerprint (Get-Content -LiteralPath $associationFile -Raw | ConvertFrom-Json)
if ($trackedFingerprint -cne $publishedFingerprint) { throw 'A associação no Git diverge da publicada.' }
$tracked = Get-VerifiedApk $trackedApk $publishedFingerprint
$publishedPath = Join-Path ([IO.Path]::GetTempPath()) ("clube-dos-gamers-" + [guid]::NewGuid() + '.apk')
try {
    Invoke-WebRequest -Uri "$origin/downloads/clube-dos-gamers.apk" -OutFile $publishedPath
    $published = Get-VerifiedApk $publishedPath $publishedFingerprint
    if ($Mode -eq 'VerifyPublished') {
        if ($tracked.SHA256 -cne $published.SHA256) { throw 'O APK no Git diverge do arquivo publicado.' }
        $published
        return
    }
} finally {
    Remove-Item -LiteralPath $publishedPath -ErrorAction SilentlyContinue
}

try {
    $env:CLUBE_ANDROID_STORE_PASSWORD = [IO.File]::ReadAllText($passwordFile).Trim()
    $gradle = Get-ChildItem (Join-Path $toolsRoot 'gradle') -Directory | Select-Object -First 1
    & (Join-Path $gradle.FullName 'bin/gradle.bat') -p (Join-Path $projectRoot 'android') --no-daemon assembleRelease lintRelease
    if ($LASTEXITCODE -ne 0) { throw 'Falha no build Android.' }
    $apk = Join-Path $projectRoot 'android/app/build/outputs/apk/release/app-release.apk'
    $release = Get-VerifiedApk $apk $publishedFingerprint
    if ($release.VersionCode -le [Math]::Max($tracked.VersionCode, $published.VersionCode) -or
        $release.VersionName -in @($tracked.VersionName, $published.VersionName)) {
        throw 'Incremente versionCode e versionName em android/app/build.gradle antes de distribuir.'
    }
    $outputDirectory = Join-Path $projectRoot '.local/android-release'
    New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null
    $outputApk = Join-Path $outputDirectory 'clube-dos-gamers.apk'
    Copy-Item -LiteralPath $apk -Destination $outputApk
    $release
} finally {
    Remove-Item Env:CLUBE_ANDROID_STORE_PASSWORD -ErrorAction SilentlyContinue
}
