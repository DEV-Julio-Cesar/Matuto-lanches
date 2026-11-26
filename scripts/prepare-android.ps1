$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$workspaceRoot = Split-Path -Parent $PSScriptRoot
$toolRoot = Join-Path $workspaceRoot '.tools'
$downloads = Join-Path $toolRoot 'downloads'
New-Item -ItemType Directory -Force -Path $downloads | Out-Null

if (!(Test-Path -LiteralPath (Join-Path $toolRoot 'jdk'))) {
    Write-Output 'Consultando JDK 21 no Adoptium...'
    $assets = Invoke-RestMethod -Uri 'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse'
    $package = $assets[0].binary.package
    $archive = Join-Path $downloads 'jdk.zip'
    Invoke-WebRequest -Uri $package.link -OutFile $archive -UseBasicParsing
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $package.checksum.ToLowerInvariant()) { throw 'Checksum JDK inválido.' }
    $extract = Join-Path $toolRoot 'java'
    Expand-Archive -LiteralPath $archive -DestinationPath $extract -Force
    $jdkFolder = Get-ChildItem -LiteralPath $extract -Directory | Select-Object -First 1
    # A origem e o destino são diretórios fixos dentro do workspace, sem exclusão recursiva.
    $sourcePath = [System.IO.Path]::GetFullPath($jdkFolder.FullName)
    $destinationPath = [System.IO.Path]::GetFullPath((Join-Path $toolRoot 'jdk'))
    $allowedRoot = [System.IO.Path]::GetFullPath($toolRoot) + [System.IO.Path]::DirectorySeparatorChar
    if (!$sourcePath.StartsWith($allowedRoot) -or !$destinationPath.StartsWith($allowedRoot)) { throw 'Caminho fora do projeto.' }
    Move-Item -LiteralPath $sourcePath -Destination $destinationPath
    Write-Output 'JDK 21 preparado e checksum conferido.'
}

$sdkRoot = Join-Path $toolRoot 'android-sdk'
$sdkManager = Join-Path $sdkRoot 'cmdline-tools/latest/bin/sdkmanager.bat'
if (!(Test-Path -LiteralPath $sdkManager)) {
    Write-Output 'Baixando ferramentas oficiais do Android...'
    $archive = Join-Path $downloads 'android-tools.zip'
    Invoke-WebRequest -Uri 'https://dl.google.com/android/repository/commandlinetools-win-15859902_latest.zip' -OutFile $archive -UseBasicParsing
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne '90ae805d20434428bffcb699c290860f19bb5f66a67e6b330067e3de801fb04a') { throw 'Checksum SDK inválido.' }
    $extract = Join-Path $toolRoot 'sdk-extract'
    Expand-Archive -LiteralPath $archive -DestinationPath $extract -Force
    $sourcePath = [System.IO.Path]::GetFullPath((Join-Path $extract 'cmdline-tools'))
    $destinationPath = [System.IO.Path]::GetFullPath((Join-Path $sdkRoot 'cmdline-tools/latest'))
    $allowedRoot = [System.IO.Path]::GetFullPath($toolRoot) + [System.IO.Path]::DirectorySeparatorChar
    if (!$sourcePath.StartsWith($allowedRoot) -or !$destinationPath.StartsWith($allowedRoot)) { throw 'Caminho fora do projeto.' }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destinationPath) | Out-Null
    Move-Item -LiteralPath $sourcePath -Destination $destinationPath
    Write-Output 'Ferramentas Android preparadas e checksum conferido.'
}
Write-Output 'Ferramentas portáteis disponíveis em .tools.'
