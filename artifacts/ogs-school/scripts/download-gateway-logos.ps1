# Saves the payment gateway logos into public\gateways so the app serves them itself.
# Run from the repo root or from artifacts\ogs-school:   .\scripts\download-gateway-logos.ps1
$ErrorActionPreference = 'Stop'
$dest = Join-Path (Split-Path -Parent $PSScriptRoot) 'public\gateways'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
$logos = [ordered]@{
  'paystack'    = 'https://cdn.jsdelivr.net/gh/PaystackHQ/nigerialogos@master/public/logos/paystack/paystack.png'
  'flutterwave' = 'https://cdn.jsdelivr.net/gh/PaystackHQ/nigerialogos@master/public/logos/flutterwave/flutterwave.png'
  'monnify'     = 'https://cdn.jsdelivr.net/gh/PaystackHQ/nigerialogos@master/public/logos/monnify/monnify.png'
  'squad'       = 'https://infinitylive.com.ng/wp-content/uploads/2026/06/squad-logo-wide-scaled.png'
  'remita'      = 'https://blog.remita.net/wp-content/uploads/2026/03/ROUNDLOGO-800x800.png'
  'opay'        = 'https://upload.wikimedia.org/wikipedia/commons/c/cb/Opay_Digital_Services_Limited.png'
}
foreach ($name in $logos.Keys) {
  $file = Join-Path $dest "$name.png"
  try {
    Invoke-WebRequest -Uri $logos[$name] -OutFile $file -UserAgent 'Mozilla/5.0 (Loop logo fetch)' -UseBasicParsing
    Write-Host ("OK   {0}  ({1:N0} bytes)" -f $name, (Get-Item $file).Length)
  } catch {
    Write-Host ("FAIL {0}: {1}" -f $name, $_.Exception.Message) -ForegroundColor Red
  }
}
Write-Host "`nLogos saved to $dest. Now run: git add . ; git commit -m 'Add payment gateway logos' ; git push"
