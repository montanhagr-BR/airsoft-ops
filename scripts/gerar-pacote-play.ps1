# Gera o pacote para enviar à Google Play (Android App Bundle, .aab), assinado com a chave de envio.
#   powershell -ExecutionPolicy Bypass -File scripts/gerar-pacote-play.ps1
# Antes, uma vez: scripts/criar-chave-play.ps1
# Use o mesmo versionCode do último lançamento ou um maior (a Play recusa número repetido já enviado).
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot -Parent
$node = 'C:\Users\greis\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Users\greis\.gradle\jdks\eclipse_adoptium-25-amd64-windows.2' }
if (-not (Test-Path (Join-Path $raiz 'android-app/keystore.properties')) -and -not $env:ANDROID_UPLOAD_KEYSTORE) {
  throw 'Falta a chave de envio. Rode antes: scripts/criar-chave-play.ps1'
}
& $node (Join-Path $raiz 'scripts/sync-android-assets.cjs') | Out-Null
Push-Location (Join-Path $raiz 'android-app')
try {
  & .\gradlew.bat bundleRelease --console=plain -q
  if ($LASTEXITCODE -ne 0) { throw 'A compilação falhou.' }
} finally { Pop-Location }
$aab = Join-Path $raiz 'android-app/app/build/outputs/bundle/release/app-release.aab'
$nome = [regex]::Match([IO.File]::ReadAllText((Join-Path $raiz 'android-app/app/build.gradle.kts')), 'versionName = "([^"]+)"').Groups[1].Value
$destino = Join-Path $raiz "tmp/Montanha-Bomb-System-$nome-play.aab"
New-Item -ItemType Directory -Force (Split-Path $destino) | Out-Null
Copy-Item $aab $destino -Force
& (Join-Path $env:JAVA_HOME 'bin\jarsigner.exe') -verify $destino | Select-Object -Last 1
Write-Host "Pacote da Play Store: $destino"
