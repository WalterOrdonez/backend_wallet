<#
.SYNOPSIS
  Chatea con el agente de la wallet desde PowerShell y confirma propuestas de transferencia.

.DESCRIPTION
  1. Inicia sesión en Firebase Auth (REST) para obtener el ID token.
  2. Envía tus mensajes a POST /agent/chat, guardando la conversación (últimos 20 mensajes).
  3. Si el agente responde con una propuesta, la muestra y te pregunta si confirmás
     (POST /agent/confirm). Nada se ejecuta sin tu "s".
  Escribí "salir" para terminar.

.EXAMPLE
  .\scripts\chat-wallet.ps1 -ApiKey "AIza..." -Email "walter@correo.com"
  Variables de entorno opcionales: FIREBASE_API_KEY, WALLET_EMAIL, WALLET_API_URL.
#>
param(
  [string]$ApiKey = $env:FIREBASE_API_KEY,
  [string]$Email = $env:WALLET_EMAIL,
  [SecureString]$Password,
  [string]$BaseUrl = $(if ($env:WALLET_API_URL) { $env:WALLET_API_URL } else { 'http://localhost:3000' })
)

$ErrorActionPreference = 'Stop'

if (-not $ApiKey) { throw 'Falta -ApiKey (o la variable FIREBASE_API_KEY).' }
if (-not $Email) { throw 'Falta -Email (o la variable WALLET_EMAIL).' }
if (-not $Password) { $Password = Read-Host -AsSecureString 'Contraseña de Firebase' }

$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($Password))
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
# El token dura 1 hora; si vence, volvé a ejecutar el script.
$headers = @{ Authorization = "Bearer $($login.idToken)" }

# Llama a la API y devuelve el cuerpo; en error imprime el código del backend.
function Invoke-Api([string]$path, $body) {
  try {
    return Invoke-RestMethod -Method Post -Uri "$BaseUrl$path" -Headers $headers `
      -ContentType 'application/json; charset=utf-8' `
      -Body ([Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 10)))
  } catch {
    $status = $_.Exception.Response.StatusCode.value__
    Write-Host "Error HTTP $status $($_.ErrorDetails.Message)" -ForegroundColor Red
    return $null
  }
}

$messages = @()
Write-Host 'Chat con el agente. Escribí "salir" para terminar.' -ForegroundColor Cyan
while ($true) {
  $text = Read-Host 'Vos'
  if ($text -eq 'salir') { break }
  if (-not $text.Trim()) { continue }

  $messages += @{ role = 'user'; content = $text }
  # El servidor acepta máximo 20 mensajes: se envían los últimos 20.
  $window = @($messages | Select-Object -Last 20)
  $res = Invoke-Api '/agent/chat' @{ messages = $window }
  if (-not $res) { $messages = @($messages | Select-Object -SkipLast 1); continue }

  $messages += @{ role = 'assistant'; content = $res.reply }
  Write-Host "Asistente: $($res.reply)" -ForegroundColor Green

  if ($res.proposal) {
    $p = $res.proposal
    $dest = if ($p.destinationHolderName) { "$($p.destinationAccountNumber) ($($p.destinationHolderName))" } else { $p.destinationProductId }
    Write-Host ("--- Propuesta ---`n  Origen:  {0}`n  Destino: {1}`n  Monto:   {2} centavos ({3})`n  Recibe:  {4} centavos ({5}), tasa {6}`n  Vence:   {7}" -f `
      $p.sourceProductId, $dest, $p.amountMinor, $p.sourceCurrency, $p.destinationAmountMinor, $p.destinationCurrency, $p.rate, $p.expiresAt) -ForegroundColor Yellow
    if ((Read-Host '¿Confirmás la transferencia? (s/n)') -eq 's') {
      $done = Invoke-Api '/agent/confirm' @{ proposalId = $p.proposalId }
      if ($done) { Write-Host "Transferencia $($done.status). Referencia: $($done.reference)" -ForegroundColor Green }
    } else {
      Write-Host 'Propuesta descartada.'
    }
  }
}
