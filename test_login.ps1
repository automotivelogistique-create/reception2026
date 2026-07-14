$body = "{`"username`":`"Admin`",`"password`":`"admin`"}"
Write-Host "Testing login..."
$result = curl.exe -s -X POST http://localhost:8080/api/auth/login -H "Content-Type: application/json" -d $body
Write-Host $result
