$ErrorActionPreference = 'Stop'
$workspaceRoot = Split-Path -Parent $PSScriptRoot
$env:JAVA_HOME = Join-Path $workspaceRoot '.tools/jdk'
$env:ANDROID_HOME = Join-Path $workspaceRoot '.tools/android-sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = Join-Path $workspaceRoot '.gradle'
$env:PATH = "$env:JAVA_HOME/bin;$env:ANDROID_HOME/platform-tools;$env:PATH"
$env:CI = '1'
$env:NODE_ENV = 'production'
$env:EXPO_NO_TELEMETRY = '1'
& node (Join-Path $workspaceRoot 'scripts/prepare-apk-signing.mjs')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location -LiteralPath (Join-Path $workspaceRoot 'mobile/android')
& "$env:JAVA_HOME/bin/java.exe" '-Dorg.gradle.appname=gradlew' '-jar' './gradle/wrapper/gradle-wrapper.jar' :app:assembleRelease '--no-daemon' '--max-workers=2' '-PreactNativeArchitectures=armeabi-v7a,arm64-v8a' '-Pandroid.enableMinifyInReleaseBuilds=false' '--console=plain'
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$source = Join-Path (Get-Location) 'app/build/outputs/apk/release/app-release.apk'
$destination = Join-Path $workspaceRoot 'artifacts/apk/Matuto-Lanches-0.1.0.apk'
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
Copy-Item -LiteralPath $source -Destination $destination
Write-Output "APK gerado: $destination"
