<#
.SYNOPSIS
  Arma CuentaClara (front + API en un solo sitio) y la publica en Azure App Service (SPEC 08).

.DESCRIPTION
  1. ng build de es/en/pt con SITE_URL (packages/angular, npm run build).
  2. dotnet publish de la API autocontenida para win-x86 (F1 en Windows corre en 32 bits y .NET 9 ya no tiene soporte).
  3. Copia el build de Angular al wwwroot de la salida (nunca al wwwroot del código).
  4. Arma un zip con rutas "/" (Compress-Archive de PowerShell 5.1 usa "\").
  5. Salvo con -SoloArmar, lo publica con az webapp deploy.

.EXAMPLE
  .\tools\despliegue\publicar-azure.ps1 -SitioUrl https://cuentaclara-xyz.azurewebsites.net -SoloArmar

.EXAMPLE
  .\tools\despliegue\publicar-azure.ps1 -SitioUrl https://cuentaclara-xyz.azurewebsites.net -Grupo cuentaclara-pruebas -App cuentaclara-xyz
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)] [string] $SitioUrl,
    [string] $Grupo,
    [string] $App,
    [switch] $SoloArmar,
    # Ruta de Azure CLI si no está en el PATH (por ejemplo la versión portable: D:\Tools\azure-cli\bin\az.cmd).
    [string] $AzCli = 'az'
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Stop-Publicacion([string] $mensaje) {
    Write-Host "ERROR: $mensaje" -ForegroundColor Red
    exit 1
}

function Write-Paso([string] $mensaje) {
    Write-Host ""
    Write-Host "==> $mensaje" -ForegroundColor Cyan
}

function Test-Comando([string] $nombre) {
    return [bool](Get-Command $nombre -ErrorAction SilentlyContinue)
}

# Corre un comando externo y devuelve su código de salida. En PowerShell 5.1, con 'Stop', lo que un comando
# externo escribe en stderr (avisos de ng build, progreso de npm) corta el script aunque termine bien.
function Invoke-Nativo([string] $exe, [string[]] $argumentos) {
    $anterior = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $exe @argumentos | Out-Host
    }
    finally {
        $ErrorActionPreference = $anterior
    }
    return $LASTEXITCODE
}

# --- Validaciones -------------------------------------------------------------
$SitioUrl = $SitioUrl.Trim().TrimEnd('/')
if (-not $SitioUrl.StartsWith('https://')) {
    Stop-Publicacion "-SitioUrl tiene que empezar con https:// (la cookie de sesión es Secure). Recibido: $SitioUrl"
}
if (-not $SoloArmar -and ([string]::IsNullOrWhiteSpace($Grupo) -or [string]::IsNullOrWhiteSpace($App))) {
    Stop-Publicacion 'Faltan -Grupo y -App (o usá -SoloArmar para armar el zip sin publicar).'
}
foreach ($comando in @('npm', 'dotnet')) {
    if (-not (Test-Comando $comando)) { Stop-Publicacion "No se encontró '$comando' en el PATH." }
}
if (-not $SoloArmar -and -not (Test-Comando $AzCli)) {
    Stop-Publicacion "No se encontró Azure CLI ('$AzCli'). Instalalo con: winget install -e --id Microsoft.AzureCLI, o pasá la ruta con -AzCli."
}

# El disco C: se llena: los temporales del build van a D:\Temp si existe.
if (Test-Path 'D:\Temp') {
    $env:TEMP = 'D:\Temp'
    $env:TMP = 'D:\Temp'
}

$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$angular = Join-Path $raiz 'packages\angular'
$proyectoApi = Join-Path $raiz 'api\CuentaClaraAPI\CuentaClaraAPI\CuentaClara.API.csproj'
$salida = Join-Path $env:TEMP 'cuentaclara-publicar'
$sitio = Join-Path $salida 'app'
$zip = Join-Path $salida 'cuentaclara.zip'

if (Test-Path $salida) { Remove-Item $salida -Recurse -Force }
New-Item -ItemType Directory -Force $sitio | Out-Null

# --- 1. Front -----------------------------------------------------------------
Write-Paso "Build de Angular (es, en, pt) con SITE_URL=$SitioUrl"
Push-Location $angular
try {
    $env:SITE_URL = $SitioUrl
    # npm.cmd y no npm: el npm.ps1 de nvm envuelve stderr como errores de PowerShell.
    $codigo = Invoke-Nativo 'npm.cmd' @('run', 'build')
    if ($codigo -ne 0) { Stop-Publicacion "npm run build terminó con código $codigo." }
}
finally {
    Pop-Location
}

# --- 2. API -------------------------------------------------------------------
Write-Paso 'dotnet publish de la API (Release, win-x86, autocontenida)'
$codigo = Invoke-Nativo 'dotnet' @('publish', $proyectoApi, '-c', 'Release', '-r', 'win-x86', '--self-contained', 'true', '-o', $sitio)
if ($codigo -ne 0) { Stop-Publicacion "dotnet publish terminó con código $codigo." }

# Las fotos de desarrollo (wwwroot/uploads) no se publican: en Azure viven en Uploads:Ruta.
$uploadsLocales = Join-Path $sitio 'wwwroot\uploads'
if (Test-Path $uploadsLocales) { Remove-Item $uploadsLocales -Recurse -Force }

# --- 3. Front dentro del wwwroot publicado ------------------------------------
Write-Paso 'Copia del build de Angular al wwwroot publicado'
$wwwroot = Join-Path $sitio 'wwwroot'
New-Item -ItemType Directory -Force $wwwroot | Out-Null
Copy-Item (Join-Path $angular 'build\*') -Destination $wwwroot -Recurse -Force

$requeridos = @('CuentaClara.API.exe', 'web.config', 'wwwroot\index.html',
    'wwwroot\es\index.html', 'wwwroot\en\index.html', 'wwwroot\pt\index.html')
foreach ($archivo in $requeridos) {
    if (-not (Test-Path (Join-Path $sitio $archivo))) { Stop-Publicacion "Falta $archivo en la salida." }
}

# --- 4. Zip con rutas "/" -----------------------------------------------------
Write-Paso 'Armado del zip'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archivoZip = [System.IO.Compression.ZipFile]::Open($zip, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Get-ChildItem $sitio -Recurse -File | ForEach-Object {
        $entrada = $_.FullName.Substring($sitio.Length + 1).Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $archivoZip, $_.FullName, $entrada, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
}
finally {
    $archivoZip.Dispose()
}
$megas = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host "Zip: $zip ($megas MB)"

if ($SoloArmar) {
    Write-Host ''
    Write-Host "Listo (sin publicar). Para probarlo en local: descomprimí el zip y corré CuentaClara.API.exe --urls https://localhost:7443" -ForegroundColor Green
    exit 0
}

# --- 5. Publicación -----------------------------------------------------------
Write-Paso "Publicación en Azure: $App ($Grupo)"
$codigo = Invoke-Nativo $AzCli @('webapp', 'deploy', '--resource-group', $Grupo, '--name', $App, '--src-path', $zip,
    '--type', 'zip', '--timeout', '900000', '--only-show-errors', '-o', 'none')
if ($codigo -ne 0) { Stop-Publicacion "az webapp deploy terminó con código $codigo." }

Write-Host ''
Write-Host "Publicado: $SitioUrl/" -ForegroundColor Green
