$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env.local'
$endpoint = 'https://gbarojigdepcxamqadoi.supabase.co'

function Read-Hidden([string]$Label) {
  $value = Read-Host $Label -AsSecureString
  $buffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer).Trim() }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer); $value.Dispose() }
}

if (Test-Path -LiteralPath $envFile) {
  $urls = @(Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^\s*NEXT_PUBLIC_SUPABASE_URL\s*=' })
  if ($urls.Count -ne 1 -or ($urls[0] -split '=',2)[1].Trim().Trim('"').Trim("'") -cne $endpoint) {
    throw 'El archivo .env.local existente no identifica el proyecto Incidentes IT. Revísalo antes de continuar.'
  }
} else {
  Write-Host 'Supabase · MVP-IT-incidents (gbarojigdepcxamqadoi)'
  Write-Host 'Usa las claves de este proyecto en Settings → API Keys. Los valores ingresados se mantienen ocultos.'
  $publishable = Read-Hidden 'Clave publishable'
  $secret = Read-Hidden 'Clave secret'
  try {
    if ($publishable -cnotmatch '^sb_publishable_[A-Za-z0-9_-]+$' -or $secret -cnotmatch '^sb_secret_[A-Za-z0-9_-]+$') {
      throw 'Se esperan las claves publishable y secret del panel API Keys.'
    }
    $client = [Net.Http.HttpClient]::new()
    try {
      $uri = "$endpoint/auth/v1/settings"
      $client.DefaultRequestHeaders.Add('apikey', $publishable)
      $response = $client.GetAsync($uri).GetAwaiter().GetResult()
      if (-not $response.IsSuccessStatusCode) { throw 'La clave publicable no fue aceptada por Incidentes IT.' }
      $settings = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
      if ($settings.disable_signup -ne $true) { throw 'Verifica que el registro público esté desactivado antes de crear las cuentas.' }
    } finally { $client.Dispose() }
    $stream = [IO.File]::Open($envFile,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try {
      $writer = [IO.StreamWriter]::new($stream,[Text.UTF8Encoding]::new($false))
      try {
        $writer.WriteLine("NEXT_PUBLIC_SUPABASE_URL=$endpoint")
        $writer.WriteLine("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$publishable")
        $writer.WriteLine("SUPABASE_SECRET_KEY=$secret")
      } finally { $writer.Dispose() }
    } finally { $stream.Dispose() }
  } finally { Clear-Variable -Name publishable,secret -ErrorAction SilentlyContinue }
}
& (Join-Path $PSScriptRoot 'demo.ps1') -RemoteDemo
Write-Host 'Configuración y cuentas listas. Puedes iniciar la aplicación con npm run dev.'
