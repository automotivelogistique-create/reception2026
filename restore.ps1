param(
    [string]$BackupFile = "",
    [string]$ImagesDir = "docker-images"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== RESTAURATION COMPLÈTE ===" -ForegroundColor Cyan

# 1. Charger les images Docker
Write-Host "`n[1/4] Chargement des images Docker..." -ForegroundColor Yellow
$nginxTar = Join-Path $ProjectRoot $ImagesDir "logistique-nginx.tar"
$backendTar = Join-Path $ProjectRoot $ImagesDir "logistique-backend.tar"

if (Test-Path $nginxTar) {
    docker load -i $nginxTar
    Write-Host "  ✅ Nginx image chargée" -ForegroundColor Green
} else { Write-Host "  ⚠️  $nginxTar introuvable" -ForegroundColor Red }

if (Test-Path $backendTar) {
    docker load -i $backendTar
    Write-Host "  ✅ Backend image chargée" -ForegroundColor Green
} else { Write-Host "  ⚠️  $backendTar introuvable" -ForegroundColor Red }

# 2. Démarrer les containers (sauf backup)
Write-Host "`n[2/4] Démarrage des containers..." -ForegroundColor Yellow
docker compose -f (Join-Path $ProjectRoot "docker-compose.yml") up -d postgres
Write-Host "  ⏳ Attente de PostgreSQL..." -ForegroundColor Yellow
Start-Sleep -Seconds 5
docker compose -f (Join-Path $ProjectRoot "docker-compose.yml") up -d backend nginx
Write-Host "  ✅ Containers démarrés" -ForegroundColor Green

# 3. Restaurer la base de données
Write-Host "`n[3/4] Restauration de la base de données..." -ForegroundColor Yellow
if ($BackupFile -eq "") {
    $backups = @(Get-ChildItem -Path (Join-Path $ProjectRoot "backups") -Filter "*.sql" | Sort-Object LastWriteTime -Descending)
    if ($backups.Length -eq 0) {
        $backups = @(Get-ChildItem -Path (Join-Path $ProjectRoot "backups") -Filter "*.sql.gz" | Sort-Object LastWriteTime -Descending)
    }
    if ($backups.Length -gt 0) {
        $BackupFile = $backups[0].FullName
        Write-Host "  📄 Dernier backup trouvé : $($backups[0].Name)" -ForegroundColor Gray
    }
}

if ($BackupFile -ne "" -and (Test-Path $BackupFile)) {
    $restoreFile = "/tmp/restore.sql"
    if ($BackupFile -like "*.gz") {
        # Décompresser dans le container
        $content = [System.IO.File]::ReadAllBytes($BackupFile)
        docker exec -i logistique-db sh -c "gunzip -c > $restoreFile" << $content
    } else {
        docker cp $BackupFile logistique-db:$restoreFile
    }
    docker exec logistique-db psql -U logistique -d logistique_db -f $restoreFile
    Write-Host "  ✅ Base restaurée depuis $BackupFile" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Aucun fichier de backup trouvé, base vierge" -ForegroundColor Yellow
}

# 4. Vérification finale
Write-Host "`n[4/4] Vérification..." -ForegroundColor Yellow
Start-Sleep -Seconds 3
$status = docker compose -f (Join-Path $ProjectRoot "docker-compose.yml") ps --format "table {{.Name}}\t{{.Status}}"
Write-Host $status -ForegroundColor Gray

Write-Host "`n=== RESTAURATION TERMINÉE ===" -ForegroundColor Cyan
Write-Host "🌐 Accès : http://localhost:8080" -ForegroundColor Green
Write-Host "📱 Accès mobile : http://<votre-ip>:8080" -ForegroundColor Green
