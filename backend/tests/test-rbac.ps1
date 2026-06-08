<#
.SYNOPSIS
    Test d'intégration RBAC — pipeline complet des droits
.DESCRIPTION
    Vérifie que la matrice des droits (role_rights) est bien appliquée dynamiquement :
    - Admin peut tout faire (bypass)
    - Magasinier reçoit 403 sur actions interdites
    - Modification des droits par Admin → effet immédiat sans reconnexion
    - Restauration des droits → retour au 403
.PARAMETER BaseUrl
    URL de base de l'application (defaut: http://localhost:8080)
.EXAMPLE
    .\backend\tests\test-rbac.ps1
    .\backend\tests\test-rbac.ps1 -BaseUrl http://localhost:8080
#>

param(
    [string]$BaseUrl = "http://localhost:8080"
)

$test_count = 0
$pass_count = 0

function Test-Expect {
    param($Name, $Method, $Url, $Body, $Token, $ExpectedStatus)
    $script:test_count++
    $headers = @{ "Content-Type" = "application/json" }
    if ($Token) { $headers.Authorization = "Bearer $Token" }
    $bodyText = ""
    
    try {
        $resp = Invoke-WebRequest -Uri "$BaseUrl$Url" -Method $Method -Headers $headers -Body $Body -UseBasicParsing -ErrorAction Stop
        $actual = [int]$resp.StatusCode
    } catch {
        $actual = try { [int]$_.Exception.Response.StatusCode.value__ } catch { 0 }
        try {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $bodyText = $reader.ReadToEnd()
            $reader.Close()
        } catch { $bodyText = "" }
    }
    
    if ($actual -eq $ExpectedStatus) {
        Write-Host "  PASS: $Name" -ForegroundColor Green
        $script:pass_count++
    } else {
        Write-Host "  FAIL: $Name (expected $ExpectedStatus, got $actual)" -ForegroundColor Red
        if ($bodyText) { Write-Host "    Body: $bodyText" -ForegroundColor DarkRed }
    }
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  TEST RBAC - Pipeline complet des droits" -ForegroundColor Cyan
Write-Host "  Base URL: $BaseUrl" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# ---- Étape 0 : Login ----
Write-Host "`n=== Login Admin ===" -ForegroundColor Cyan
try {
    $admin = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" -Method POST -Body '{"username":"Admin","password":"admin"}' -ContentType "application/json" -ErrorAction Stop
    $adminToken = $admin.token
    Write-Host "  Admin: $($admin.user.username) / role=$($admin.user.role)" -ForegroundColor Green
} catch {
    Write-Host "  FATAL: Cannot login Admin - $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

Write-Host "`n=== Login Magasinier ===" -ForegroundColor Cyan
try {
    $magasinier = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" -Method POST -Body '{"username":"Magasinier","password":"1234"}' -ContentType "application/json" -ErrorAction Stop
    $magasinierToken = $magasinier.token
    Write-Host "  Magasinier: $($magasinier.user.username) / role=$($magasinier.user.role)" -ForegroundColor Green
} catch {
    Write-Host "  WARN: Cannot login as Magasinier - $($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host "  Mot de passe: 1234 (seed DB)" -ForegroundColor Yellow
    try {
        $magasinier = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" -Method POST -Body '{"username":"Magasinier","password":"1234"}' -ContentType "application/json" -ErrorAction Stop
        $magasinierToken = $magasinier.token
        Write-Host "  Magasinier logged in (retry)" -ForegroundColor Green
    } catch {
        Write-Host "  FATAL: Cannot create/login Magasinier - $($_.Exception.Message)" -ForegroundColor Red
        exit 1
    }
}

# ---- Étape 1 : Vérifications des droits statiques ----
Write-Host "`n=== Test 1: Vérifications statiques des droits ===" -ForegroundColor Cyan

# 1.1 Admin peut tout faire (bypass)
Test-Expect -Name "Admin: delete inexistante session → 404 (pas 403)" -Method DELETE -Url "/api/sessions/00000000-0000-0000-0000-000000000000" -Token $adminToken -ExpectedStatus 404

# 1.2 Magasinier bloqué
Test-Expect -Name "Magasinier: delete session → 403" -Method DELETE -Url "/api/sessions/00000000-0000-0000-0000-000000000000" -Token $magasinierToken -ExpectedStatus 403

# 1.3 Admin peut gérer articles
$articleBody = '{"code":"TEST-RBAC-ADMIN","designation":"Test Admin","unit":"unite"}'
Test-Expect -Name "Admin: create article → 201" -Method POST -Url "/api/articles/" -Body $articleBody -Token $adminToken -ExpectedStatus 201

# Nettoyer l'article admin
try {
    $articles = Invoke-RestMethod -Uri "$BaseUrl/api/articles/" -Headers @{Authorization="Bearer $adminToken"} -ErrorAction Stop
    $testArticle = $articles | Where-Object { $_.code -eq "TEST-RBAC-ADMIN" }
    if ($testArticle) {
        Invoke-RestMethod -Uri "$BaseUrl/api/articles/$($testArticle.id)" -Method DELETE -Headers @{Authorization="Bearer $adminToken"}
        Write-Host "  Cleanup: article TEST-RBAC-ADMIN supprimé" -ForegroundColor Gray
    }
} catch { }

# 1.4 Magasinier ne peut PAS gérer articles
Test-Expect -Name "Magasinier: create article → 403" -Method POST -Url "/api/articles/" -Body '{"code":"TEST-RBAC-FAIL","designation":"Should fail","unit":"unite"}' -Token $magasinierToken -ExpectedStatus 403

# 1.5 Admin peut config système
Test-Expect -Name "Admin: save config → 200" -Method PUT -Url "/api/config/" -Body '{"config":{"test_rbac":"ok"}}' -Token $adminToken -ExpectedStatus 200

# 1.6 Magasinier ne peut PAS config système
Test-Expect -Name "Magasinier: save config → 403" -Method PUT -Url "/api/config/" -Body '{"config":{"test_rbac":"ok"}}' -Token $magasinierToken -ExpectedStatus 403

# 1.7 Admin peut voir dashboard
Test-Expect -Name "Admin: dashboard stats → 200" -Method GET -Url "/api/dashboard/stats" -Token $adminToken -ExpectedStatus 200

# 1.8 Magasinier peut voir dashboard (view_dashboard = true par défaut pour Magasinier)
Test-Expect -Name "Magasinier: dashboard stats → 200" -Method GET -Url "/api/dashboard/stats" -Token $magasinierToken -ExpectedStatus 200

Write-Host "`n=== Test 2: Modification dynamique des droits ===" -ForegroundColor Cyan

# ---- Étape 2 : Admin modifie la matrice ----
Write-Host "  Étape 2: Admin accorde manage_articles à Magasinier..." -ForegroundColor Yellow

function Put-Rights {
    param($Token, $RightsList)
    # Reconstruire manuellement le JSON pour éviter les problèmes ConvertTo-Json
    $items = @()
    foreach ($r in $RightsList) {
        $items += @{
            id = [string]$r.id
            name = [string]$r.name
            roles = @{
                Administrateur = [bool]$r.roles.Administrateur
                Superviseur = [bool]$r.roles.Superviseur
                Magasinier = [bool]$r.roles.Magasinier
                Portail = [bool]$r.roles.Portail
            }
        }
    }
    $body = ConvertTo-Json @{ rights = @($items) } -Depth 10 -Compress
    $headers = @{ Authorization = "Bearer $Token"; "Content-Type" = "application/json" }
    return Invoke-WebRequest -Uri "$BaseUrl/api/config/rights" -Method PUT -Headers $headers -Body $body -UseBasicParsing
}

try {
    $rightsRaw = Invoke-WebRequest -Uri "$BaseUrl/api/config/rights" -Headers @{Authorization="Bearer $adminToken"} -UseBasicParsing -ErrorAction Stop
    $rights = ($rightsRaw.Content | ConvertFrom-Json)
    Write-Host "  Droits chargés: $($rights.Count) features" -ForegroundColor Gray
    
    $targetRight = $rights | Where-Object { $_.id -eq "manage_articles" }
    if (-not $targetRight) { throw "Feature manage_articles not found" }
    
    $before = $targetRight.roles.Magasinier
    Write-Host "  manage_articles/Magasinier avant: $before" -ForegroundColor Gray
    
    # Accorder le droit
    $targetRight.roles.Magasinier = $true
    $updateResp = Put-Rights -Token $adminToken -RightsList $rights
    
    if ($updateResp.StatusCode -eq 200) {
        $updated = ($updateResp.Content | ConvertFrom-Json)
        $afterUpdate = ($updated | Where-Object { $_.id -eq "manage_articles" }).roles.Magasinier
        Write-Host "  manage_articles/Magasinier après: $afterUpdate" -ForegroundColor Green
    } else {
        throw "PUT rights returned $($updateResp.StatusCode)"
    }
    
    Start-Sleep -Milliseconds 500
} catch {
    Write-Host "  FATAL: Cannot modify rights - $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ---- Étape 3 : Magasinier refait l'action (maintenant autorisé) ----
Write-Host "  Étape 3: Magasinier tente create article (maintenant autorisé)..." -ForegroundColor Yellow
Test-Expect -Name "Magasinier: create article après modification → 201" -Method POST -Url "/api/articles/" -Body '{"code":"TEST-RBAC-DYNAMIC","designation":"Test dynamique","unit":"unite"}' -Token $magasinierToken -ExpectedStatus 201

# Nettoyer
try {
    $articles = Invoke-RestMethod -Uri "$BaseUrl/api/articles/" -Headers @{Authorization="Bearer $adminToken"} -ErrorAction Stop
    $testArticle = $articles | Where-Object { $_.code -eq "TEST-RBAC-DYNAMIC" }
    if ($testArticle) {
        Invoke-RestMethod -Uri "$BaseUrl/api/articles/$($testArticle.id)" -Method DELETE -Headers @{Authorization="Bearer $adminToken"}
        Write-Host "  Cleanup: article TEST-RBAC-DYNAMIC supprimé" -ForegroundColor Gray
    }
} catch { }

# ---- Étape 4 : Admin réinitialise les droits ----
Write-Host "`n=== Test 3: Réinitialisation des droits ===" -ForegroundColor Cyan
Write-Host "  Étape 4: Admin retire manage_articles à Magasinier..." -ForegroundColor Yellow

try {
    $rightsRaw = Invoke-WebRequest -Uri "$BaseUrl/api/config/rights" -Headers @{Authorization="Bearer $adminToken"} -UseBasicParsing -ErrorAction Stop
    $rights = ($rightsRaw.Content | ConvertFrom-Json)
    $targetRight = $rights | Where-Object { $_.id -eq "manage_articles" }
    $targetRight.roles.Magasinier = $false
    $restoreResp = Put-Rights -Token $adminToken -RightsList $rights
    
    if ($restoreResp.StatusCode -eq 200) {
        $restored = ($restoreResp.Content | ConvertFrom-Json)
        $afterRestore = ($restored | Where-Object { $_.id -eq "manage_articles" }).roles.Magasinier
        Write-Host "  manage_articles/Magasinier après restauration: $afterRestore" -ForegroundColor Green
    }
    
    Start-Sleep -Milliseconds 500
} catch {
    Write-Host "  WARN: Cannot restore rights - $($_.Exception.Message)" -ForegroundColor Yellow
}

# ---- Étape 5 : Magasinier reçoit 403 à nouveau ----
Write-Host "  Étape 5: Magasinier tente create article (droit retiré)..." -ForegroundColor Yellow
Test-Expect -Name "Magasinier: create article après restauration → 403" -Method POST -Url "/api/articles/" -Body '{"code":"TEST-RBAC-ROLLBACK","designation":"Should fail","unit":"unite"}' -Token $magasinierToken -ExpectedStatus 403

# Nettoyage final: supprimer le test_rbac de la config
try {
    $configResp = Invoke-RestMethod -Uri "$BaseUrl/api/config/" -Body '{"config":{"test_rbac":null}}' -Method PUT -Headers @{Authorization="Bearer $adminToken"} -ContentType "application/json" -ErrorAction SilentlyContinue
} catch { }

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  RÉSULTATS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Tests:    $test_count" -ForegroundColor Gray
Write-Host "  Passés:   $pass_count" -ForegroundColor Green
Write-Host "  Échecs:   $($test_count - $pass_count)" -ForegroundColor $(if ($pass_count -eq $test_count) { "Green" } else { "Red" })
Write-Host ""

if ($pass_count -eq $test_count) {
    Write-Host "  ✅ SUCCÈS — Pipeline RBAC complet validé" -ForegroundColor Green
    Write-Host "  Le backend valide dynamiquement chaque requête." -ForegroundColor Green
    Write-Host "  Aucun cache, aucune reconnexion nécessaire." -ForegroundColor Green
    exit 0
} else {
    Write-Host "  ❌ ÉCHEC — Certains tests RBAC ont échoué" -ForegroundColor Red
    exit 1
}
