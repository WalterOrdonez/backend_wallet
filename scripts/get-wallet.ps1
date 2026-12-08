<#
.SYNOPSIS
  Hace un GET a la API de Wallet Transfers con el ID token de un usuario de Firebase.

.DESCRIPTION
  1. Inicia sesión con email y contraseña en Firebase Auth (REST) para obtener el ID token.
  2. Llama al endpoint indicado del backend con Authorization: Bearer <token>.
  La apiKey es la misma del frontend (firebase_options.dart o env_dev.json).
  No guarda ni imprime la contraseña ni el token, salvo que uses -ShowToken.

.EXAMPLE
  .\scripts\get-wallet.ps1 -ApiKey "AIza..." -Email "walter@correo.com"
  .\scripts\get-wallet.ps1 -ApiKey "AIza..." -Email "walter@correo.com" -Path "/directory/9999"
  .\scripts\get-wallet.ps1 -Path "/accounts/A/transactions?limit=5"   # usando variables de entorno

  Variables de entorno opcionales: FIREBASE_API_KEY, WALLET_EMAIL, WALLET_API_URL.
#>
param(
  [string]$ApiKey = $env:FIREBASE_API_KEY,
  [string]$Email = $env:WALLET_EMAIL,
  [SecureString]$Password,
  [string]$BaseUrl = $(if ($env:WALLET_API_URL) { $env:WALLET_API_URL } else { 'http://localhost:3000' }),
  [string]$Path = '/accounts',
  [switch]$ShowToken
)

$ErrorActionPreference = 'Stop'

if (-not $ApiKey) { throw 'Falta -ApiKey (o la variable FIREBASE_API_KEY).' }
if (-not $Email) { throw 'Falta -Email (o la variable WALLET_EMAIL).' }
if (-not $Password) { $Password = Read-Host -AsSecureString 'Contraseña de Firebase' }
if (-not $Path.StartsWith('/')) { $Path = "/$Path" }

# Convierte la contraseña segura a texto solo para enviarla a Firebase Auth.
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($Password))

# 1. ID token de Firebase Auth
try {
  $login = Invoke-RestMethod -Method Post `
    -Uri "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=$ApiKey" `
    -ContentType 'application/json' `
    -Body (@{ email = $Email; password = $plain; returnSecureToken = $true } | ConvertTo-Json)
} catch {
  throw 'No se pudo iniciar sesión en Firebase. Revisá apiKey, email y contraseña.'
} finally {
  $plain = $null
}
$token = $login.idToken
if ($ShowToken) { Write-Host "Token: $token" }

# 2. GET al backend
try {
  $response = Invoke-RestMethod -Method Get -Uri "$BaseUrl$Path" -Headers @{ Authorization = "Bearer $token" }
  $response | ConvertTo-Json -Depth 10
} catch {
  # El backend responde { "code": "..." } en los errores.
  $status = $_.Exception.Response.StatusCode.value__
  Write-Host "Error HTTP $status" -ForegroundColor Red
  if ($_.ErrorDetails.Message) { Write-Host $_.ErrorDetails.Message -ForegroundColor Red }
  exit 1
}
