# Payment gateway logos

Put each gateway's official logo here, named after the gateway:

    paystack.png   flutterwave.png   monnify.png   squad.png   remita.png   opay.png

PNG, JPG, WEBP or SVG all work (e.g. `paystack.png` or `paystack.svg`). Use a transparent or white
background and a wide logo (roughly 3:1) for the best result. Until a file is added, the card shows
the gateway name instead.

Quick way: run `.\scripts\download-gateway-logos.ps1` (from `artifacts\ogs-school`) to download all six into this folder.
If a file is missing, the app falls back to the online copy listed in `src/lib/gatewayLogos.ts`.
