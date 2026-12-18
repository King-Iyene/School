/**
 * Settings for the /walkthrough landing page (the ad landing page).
 *
 * Anything left empty is simply not shown — the page never displays
 * invented contact details, a legal name, or a proof section.
 */
export const WALKTHROUGH = {
  /** WhatsApp number in international format, digits only, e.g. "2348012345678". Empty hides every WhatsApp link. */
  whatsappNumber: '',
  /** Shown in the footer when set. */
  phone: '',
  email: '',
  /** Registered company name. Leave empty until confirmed — the footer then shows "KD Squares" only. */
  legalName: '',
  /** URL the walkthrough form is embedded from (shown in an iframe). Empty shows a placeholder. */
  formEmbedUrl: 'https://api.leadconnectorhq.com/widget/form/iGxlDnxzpMrgVajc5xKL',
  /** Starting height (px) of the form iframe; LeadConnector's embed script resizes it to fit. */
  formEmbedHeight: 801,
  /** LeadConnector's embed helper (auto-resizes the iframe, handles consent). Empty to skip. */
  formEmbedScript: 'https://link.msgsndr.com/js/form_embed.js',
  /** Google Tag Manager container id, e.g. "GTM-XXXXXXX". GA4, Meta Pixel and Conversions API are configured inside GTM. */
  gtmId: '',
  /** Legal pages, linked from the form notice and footer when set. */
  privacyUrl: '',
  termsUrl: '',
  /** Only turn on once genuine, approved proof exists (screenshots, consenting testimonials, approved references). */
  showProof: false,
  website: 'https://loop.kdsquares.com/',
  address: 'KD Squares, Avhuah Estate, near Sars Road, Port Harcourt, Rivers State, Nigeria.',
  whatsappMessage: 'Hi, I have requested a Loop walkthrough for my school.',
};

/**
 * Optional images, served from /public/walkthrough/. A missing file is not an
 * error — that slot is simply not rendered. See public/walkthrough/README.md.
 */
export const WALKTHROUGH_IMAGES = {
  /** Genuine screenshot of the entrance-exam leaderboard dashboard (hero + feature 1). */
  leaderboard: { src: '/walkthrough/leaderboard.webp', alt: 'Loop entrance-exam leaderboard dashboard showing ranked candidates' },
  /** Genuine screenshot of the scholarship CBT dashboard (feature 2). */
  scholarshipCbt: { src: '/walkthrough/scholarship-cbt.webp', alt: 'Loop scholarship CBT examination dashboard' },
  /** Optional hero photo (portrait or square works best): a Black Nigerian school leader / students. Replaces the hero graphic. */
  peopleHero: { src: '/walkthrough/people-hero.webp', alt: 'Nigerian school leaders and students at a private secondary school' },
  /** Optional photo of Nigerian school leaders / students, wide format (problem section). */
  peopleWide: { src: '/walkthrough/people-wide.webp', alt: 'Nigerian school administrators reviewing examination information together' },
  /** Optional photo for the closing call to action. */
  peopleCta: { src: '/walkthrough/people-cta.webp', alt: 'A Nigerian school principal and examination officer at work' },
};
