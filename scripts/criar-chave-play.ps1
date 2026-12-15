# Cria a chave de envio (upload key) do app para a Google Play — uma vez só.
# Rode no SEU terminal (ele pede a senha; ninguém mais precisa saber):
#   powershell -ExecutionPolicy Bypass -File scripts/criar-chave-play.ps1
#
# Gera:
#   android-app/upload-key.jks        (a chave — guarde uma cópia fora do PC, ex.: pendrive ou Google Drive)
#   android-app/keystore.properties   (caminho e senha, para o build — também fica fora do Git)
# Com o "Assinatura de apps do Google Play" ativado, se a chave de envio se perder,
# dá para pedir ao Google para trocar por outra; mesmo assim, guarde a cópia.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot -Parent
$pasta = Join-Path $raiz 'android-app'
$chave = Join-Path $pasta 'upload-key.jks'
$props = Join-Path $pasta 'keystore.properties'
if (Test-Path $chave) { throw "Já existe $chave. Não sobrescrevo uma chave existente." }
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Users\greis\.gradle\jdks\eclipse_adoptium-25-amd64-windows.2' }
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'

$s1 = Read-Host 'Crie uma senha para a chave (mínimo 8 caracteres)' -AsSecureString
$s2 = Read-Host 'Repita a senha' -AsSecureString
$p1 = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s1))
$p2 = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s2))
if ($p1 -ne $p2) { throw 'As senhas não conferem.' }
if ($p1.Length -lt 8) { throw 'Use pelo menos 8 caracteres.' }
$nome = Read-Host 'Seu nome (aparece só dentro do certificado)'
if (-not $nome) { $nome = 'Montanha Bomb System' }

& $keytool -genkeypair -v -keystore $chave -alias upload -keyalg RSA -keysize 4096 -validity 10000 `
  -storepass $p1 -keypass $p1 -dname "CN=$nome, O=Montanha Bomb System, C=BR"
if ($LASTEXITCODE -ne 0) { throw 'O keytool falhou.' }

$texto = "storeFile=upload-key.jks`nstorePassword=$p1`nkeyAlias=upload`nkeyPassword=$p1`n"
[IO.File]::WriteAllText($props, $texto, (New-Object Text.UTF8Encoding $false))
Write-Host ''
Write-Host 'Pronto. Chave criada em android-app/upload-key.jks'
Write-Host 'IMPORTANTE: copie upload-key.jks e a senha para um lugar seguro fora deste PC.'
Write-Host 'Para gerar o pacote da loja: powershell -File scripts/gerar-pacote-play.ps1'
