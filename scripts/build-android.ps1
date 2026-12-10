$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$toolsRoot = Join-Path $projectRoot '.local/android-tools'
$javaDirectory = Get-ChildItem (Join-Path $toolsRoot 'jdk') -Directory | Select-Object -First 1
$gradleDirectory = Get-ChildItem (Join-Path $toolsRoot 'gradle') -Directory | Select-Object -First 1
if (!$javaDirectory -or !$gradleDirectory) { throw 'Configure JDK 17 e Gradle 8.11.1 em .local/android-tools conforme docs/ANDROID.md.' }
$env:JAVA_HOME = $javaDirectory.FullName
$env:ANDROID_HOME = Join-Path $toolsRoot 'sdk'
$env:GRADLE_USER_HOME = Join-Path $toolsRoot 'gradle-cache'
$env:PATH = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:PATH
$signingDirectory = Join-Path $projectRoot '.local/android-signing'
New-Item -ItemType Directory -Force $signingDirectory | Out-Null
$env:CLUBE_ANDROID_KEYSTORE = Join-Path $signingDirectory 'clube-dos-gamers.jks'
$passwordFile = Join-Path $signingDirectory 'password.txt'
if (!(Test-Path -LiteralPath $env:CLUBE_ANDROID_KEYSTORE)) {
    if (Test-Path -LiteralPath $passwordFile) { throw 'Senha existente sem keystore. Restaure a chave original antes de compilar.' }
    $password = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    [IO.File]::WriteAllText($passwordFile, $password)
    $env:CLUBE_ANDROID_STORE_PASSWORD = $password
    & keytool -genkeypair -keystore $env:CLUBE_ANDROID_KEYSTORE -storepass:env CLUBE_ANDROID_STORE_PASSWORD -keypass:env CLUBE_ANDROID_STORE_PASSWORD -alias clube-dos-gamers -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Clube dos Gamers'
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar chave de assinatura.' }
}
try {
    $env:CLUBE_ANDROID_STORE_PASSWORD = [IO.File]::ReadAllText($passwordFile).Trim()
    & (Join-Path $gradleDirectory.FullName 'bin/gradle.bat') -p (Join-Path $projectRoot 'android') --no-daemon assembleRelease lintRelease
    if ($LASTEXITCODE -ne 0) { throw 'Falha no build Android.' }
    $outputDirectory = Join-Path $projectRoot '.local/android-release'
    New-Item -ItemType Directory -Force $outputDirectory | Out-Null
    $outputApk = Join-Path $outputDirectory 'clube-dos-gamers.apk'
    Copy-Item -LiteralPath (Join-Path $projectRoot 'android/app/build/outputs/apk/release/app-release.apk') -Destination $outputApk
    & (Join-Path $env:ANDROID_HOME 'build-tools/35.0.0/apksigner.bat') verify --verbose --print-certs $outputApk
    if ($LASTEXITCODE -ne 0) { throw 'Assinatura do APK inválida.' }
    $certificate = Join-Path $outputDirectory 'signing-certificate.der'
    & keytool -exportcert -keystore $env:CLUBE_ANDROID_KEYSTORE -storepass:env CLUBE_ANDROID_STORE_PASSWORD -alias clube-dos-gamers -file $certificate
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao exportar certificado público.' }
    $certificateHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $certificate).Hash
    $fingerprint = ($certificateHash -split '(.{2})' | Where-Object { $_ }) -join ':'
    $association = @(@{
        relation = @('delegate_permission/common.handle_all_urls')
        target = @{
            namespace = 'android_app'
            package_name = 'br.com.marioserafim.clubedosgamers'
            sha256_cert_fingerprints = @($fingerprint)
        }
    })
    $associationFile = Join-Path $outputDirectory 'assetlinks.json'
    ConvertTo-Json -InputObject $association -Depth 5 | Set-Content -LiteralPath $associationFile -Encoding utf8
    Get-FileHash -Algorithm SHA256 -LiteralPath $outputApk
} finally {
    Remove-Item Env:CLUBE_ANDROID_STORE_PASSWORD -ErrorAction SilentlyContinue
}
