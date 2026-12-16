/**
 * Online copies of each gateway's logo, used until a file is saved locally in
 * public/gateways/<provider>.png (run scripts/download-gateway-logos.ps1 to
 * save these there so the app no longer depends on third-party hosts).
 */
export const REMOTE_GATEWAY_LOGOS: Record<string, string> = {
  paystack: 'https://cdn.jsdelivr.net/gh/PaystackHQ/nigerialogos@master/public/logos/paystack/paystack.png',
  flutterwave: 'https://cdn.jsdelivr.net/gh/PaystackHQ/nigerialogos@master/public/logos/flutterwave/flutterwave.png',
  monnify: 'https://cdn.jsdelivr.net/gh/PaystackHQ/nigerialogos@master/public/logos/monnify/monnify.png',
  squad: 'https://infinitylive.com.ng/wp-content/uploads/2026/06/squad-logo-wide-scaled.png',
  remita: 'https://blog.remita.net/wp-content/uploads/2026/03/ROUNDLOGO-800x800.png',
  opay: 'https://assets.strapi.lendsqr.com/opay_short_logo_e7b801214d.png',
};
