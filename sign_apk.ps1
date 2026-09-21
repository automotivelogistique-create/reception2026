# Script de génération et signature d'APK release
param(
    [string]$KeystorePath = "C:/Users/soufien/keystore.jks",
    [string]$Alias = "optipick",
    [string]$KeystorePassword = "OptiPick2026!",
    [string]$KeyPassword = "OptiPick2026!",
    [string]$ApkPath = "C:/Users/soufien/Downloads/reception2026-main/reception2026-main/android/app/build/outputs/apk/release/app-release-unsigned.apk",
    [string]$OutputPath = "C:/Users/soufien/OptiPick-release.apk"
)

# 1. Créer keystore si inexistant
if (-not (Test-Path $KeystorePath)) {
    Write-Host "Création du keystore..." -ForegroundColor Yellow
    & keytool -genkeypair -v -keystore $KeystorePath -alias $Alias `
        -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass $KeystorePassword -keypass $KeyPassword `
        -dname "CN=OptiPick, OU=Logistique, O=AutomotiveLogistique, L=Paris, S=Ile-de-France, C=FR" `
        2>&1
    Write-Host "Keystore créé: $KeystorePath" -ForegroundColor Green
} else {
    Write-Host "Keystore existant trouvé: $KeystorePath" -ForegroundColor Green
}

# 2. Signer l'APK
if (Test-Path $ApkPath) {
    Write-Host "Signature de l'APK..." -ForegroundColor Yellow
    & $env:ANDROID_HOME/build-tools/36.0.0/apksigner sign `
        --ks $KeystorePath --ks-key-alias $Alias --ks-pass pass:$KeystorePassword `
        --key-pass pass:$KeyPassword --out $OutputPath $ApkPath 2>&1

    if (Test-Path $OutputPath) {
        Write-Host "APK signée et prête: $OutputPath" -ForegroundColor Green
        Get-Item $OutputPath | Select-Object FullName, Length
    } else {
        Write-Host "Échec de la signature" -ForegroundColor Red
    }
} else {
    Write-Host "APK unsigned introuvable: $ApkPath" -ForegroundColor Red
}

# 3. Vérifier
if (Test-Path $OutputPath) {
    Write-Host "Vérification de la signature..." -ForegroundColor Yellow
    & $env:ANDROID_HOME/build-tools/36.0.0/apksigner verify $OutputPath 2>&1
}
