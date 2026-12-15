# Lança uma versão nova do app Android:
#   1. aumenta versionCode e versionName em android-app/app/build.gradle.kts
#   2. sincroniza as telas e compila o APK
#   3. publica o APK numa Release do GitHub (montanhagr-BR/airsoft-ops)
#   4. atualiza outputs/app-update.json — quando esse arquivo chega ao site (merge na main),
#      os celulares com o app oferecem a atualização sozinhos.
#
# Uso:  powershell -File scripts/lancar-versao.ps1 -Nome "1.0.0-beta.9" -Novidades "Recuperar senha e atualização automática"
#       (sem -Nome, só soma 1 no número da beta)
param(
  [string]$Nome,
  [Parameter(Mandatory = $true)][string]$Novidades,
  [switch]$SemRelease
)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot -Parent
$gradle = Join-Path $raiz 'android-app/app/build.gradle.kts'
$manifesto = Join-Path $raiz 'outputs/app-update.json'
$node = 'C:\Users\greis\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Users\greis\.gradle\jdks\eclipse_adoptium-25-amd64-windows.2' }
$utf8 = New-Object Text.UTF8Encoding $false

$texto = [IO.File]::ReadAllText($gradle)
$codigo = [int]([regex]::Match($texto, 'versionCode = (\d+)').Groups[1].Value) + 1
if (-not $Nome) {
  $atual = [regex]::Match($texto, 'versionName = "([^"]+)"').Groups[1].Value
  $m = [regex]::Match($atual, '^(.*\.)(\d+)$')
  if (-not $m.Success) { throw "Não sei somar 1 em '$atual'; passe -Nome." }
  $Nome = $m.Groups[1].Value + ([int]$m.Groups[2].Value + 1)
}
if ($Nome -notmatch '^[0-9A-Za-z.\-]{1,40}$') { throw "Nome de versão inválido: $Nome" }
$texto = [regex]::Replace($texto, 'versionCode = \d+', "versionCode = $codigo")
$texto = [regex]::Replace($texto, 'versionName = "[^"]+"', "versionName = ""$Nome""")
[IO.File]::WriteAllText($gradle, $texto, $utf8)
Write-Host "Versão $Nome (código $codigo)"

& $node (Join-Path $raiz 'scripts/sync-android-assets.cjs') | Out-Null
Push-Location (Join-Path $raiz 'android-app')
try {
  & .\gradlew.bat assembleDebug --console=plain -q
  if ($LASTEXITCODE -ne 0) { throw 'A compilação falhou.' }
} finally { Pop-Location }

$apkOrigem = Join-Path $raiz 'android-app/app/build/outputs/apk/debug/app-debug.apk'
$arquivo = "Montanha-Bomb-System-$Nome.apk"
$apk = Join-Path $raiz "tmp/$arquivo"
New-Item -ItemType Directory -Force (Split-Path $apk) | Out-Null
Copy-Item $apkOrigem $apk -Force
$tag = "v$Nome"
$url = "https://github.com/montanhagr-BR/airsoft-ops/releases/download/$tag/$arquivo"

if (-not $SemRelease) {
  gh release create $tag $apk --repo montanhagr-BR/airsoft-ops --prerelease --title "Montanha Bomb System $Nome" --notes $Novidades
  if ($LASTEXITCODE -ne 0) { throw 'Não consegui criar a Release no GitHub.' }
}

$json = [ordered]@{ applicationId = 'br.com.airsoftops'; versionCode = $codigo; versionName = $Nome; apkUrl = $url; notes = $Novidades } | ConvertTo-Json
[IO.File]::WriteAllText($manifesto, $json + "`n", $utf8)
Write-Host "APK: $apk"
Write-Host "Atualizado outputs/app-update.json. Faça commit, sincronize e junte na main para os celulares receberem."
