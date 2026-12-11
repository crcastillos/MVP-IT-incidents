param([switch]$RemoteDemo, [switch]$Verify)
$ErrorActionPreference = 'Stop'
$tech = Read-Host 'Contraseña para Técnico' -AsSecureString
$client = Read-Host 'Contraseña para Cliente' -AsSecureString
$techPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($tech)
$clientPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($client)
try {
  $env:INCIDENTS_DEMO_SUPPORT_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($techPtr)
  $env:INCIDENTS_DEMO_CUSTOMER_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($clientPtr)
  $envFile = Join-Path $PSScriptRoot '../.env.local'
  $arguments = @("--env-file-if-exists=$envFile", (Join-Path $PSScriptRoot 'demo.mjs'))
  if ($RemoteDemo) { $arguments += '--remote-demo' }
  if ($Verify) { $arguments += '--verify' }
  & node @arguments
  if ($LASTEXITCODE -ne 0) { throw 'No se completó la preparación o la verificación demo.' }
} finally {
  Remove-Item Env:INCIDENTS_DEMO_SUPPORT_PASSWORD,Env:INCIDENTS_DEMO_CUSTOMER_PASSWORD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($techPtr)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($clientPtr)
}
