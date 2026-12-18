/** Minimal event helper for the landing page: pushes to the GTM dataLayer and, if present, the Meta Pixel. */
declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: (...args: any[]) => void;
  }
}

export function track(event: string, params: Record<string, unknown> = {}) {
  if (typeof window === 'undefined') return;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event, ...params });
    // Contact intent / lead events also go to the Meta Pixel when it is installed.
    if (window.fbq) {
      if (event === 'whatsapp_click') window.fbq('trackCustom', 'WhatsAppClick', params);
      if (event === 'generate_lead') window.fbq('track', 'Lead', params);
    }
  } catch {
    /* analytics must never break the page */
  }
}

export function loadGtm(id: string) {
  if (!id || typeof document === 'undefined' || document.getElementById('gtm-script')) return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const s = document.createElement('script');
  s.id = 'gtm-script';
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}
