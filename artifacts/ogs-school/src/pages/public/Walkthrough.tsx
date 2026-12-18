import { useEffect, useRef, useState } from 'react';
import { ClipboardList, MonitorCheck, Clock, MessageCircle, ArrowRight, ArrowUp, Trophy, Target, FlaskConical, CheckCircle2, Sparkles, FileText, PlayCircle, CalendarCheck, ShieldCheck } from 'lucide-react';
import { WALKTHROUGH as W, WALKTHROUGH_IMAGES as IMG } from '../../config/walkthrough';
import { track, loadGtm } from '../../lib/track';
import { useImageInfo } from '../../hooks/useImageInfo';
import { HeroArt, LeaderboardArt, CbtArt, PapersArt, DotGrid, MeshRing } from './walkthroughArt';

/* Brand: deep indigo #2A0A5C, violet #B679F5, soft violet tint for alternating sections. */
const FORM_ID = 'walkthrough-form';
const TINT = '#F7F2FD';

const FAQS: { q: string; a: string }[] = [
  { q: 'What is Loop?', a: 'Loop is an examination-focused digital solution currently being developed and tested for schools. Its current capabilities include an entrance-exam leaderboard dashboard and scholarship CBT examination logistics.' },
  { q: 'Who is Loop designed for?', a: 'Loop is designed for private secondary schools in Nigeria, particularly proprietors, principals, vice principals and examination officers. This version is not intended for students, learners or parents.' },
  { q: 'Is Loop currently available?', a: 'The current build is complete and undergoing testing. Schools interested in exploring it can request a walkthrough.' },
  { q: 'What features does Loop currently offer?', a: 'Loop currently focuses on an entrance-exam leaderboard dashboard and scholarship CBT examination logistics. Additional school management features should not be assumed to be available.' },
  { q: 'Is Loop a complete school management system?', a: 'No. Loop is not currently being presented as a full-suite school management system. Its current scope is focused on entrance-examination information and scholarship CBT logistics.' },
  { q: 'How much does Loop cost?', a: 'Loop’s pricing and commercial packages are still being finalised. Pricing information will be shared during the walkthrough when available.' },
  { q: 'How can my school see Loop?', a: 'Complete the Request a Walkthrough form. A member of our team will contact you through WhatsApp or email within one working day to arrange a demonstration.' },
  { q: 'How does Loop protect school information?', a: 'Loop’s data protection arrangements and applicable privacy practices will be explained before any school information is collected for product use. We do not ask schools to submit student records through this enquiry form.' },
];

/** Fades/slides content in as it scrolls into view. Shows immediately if the visitor prefers reduced motion or IntersectionObserver is missing. */
type RevealTag = 'div' | 'article' | 'li' | 'ul' | 'p' | 'h2' | 'section';
function Reveal({ as = 'div', delay = 0, className = '', children }: { as?: RevealTag; delay?: number; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  useEffect(() => {
    if (shown || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [shown]);
  const [done, setDone] = useState(false);
  const Tag = as as 'div';
  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement>}
      onTransitionEnd={(e: React.TransitionEvent) => { if (e.propertyName === 'opacity') setDone(true); }}
      style={{ transitionDelay: shown && !done ? `${delay}ms` : '0ms' }}
      className={`transition-all ease-out motion-reduce:transition-none ${done ? 'duration-200' : 'duration-700'} ${shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'} ${className}`}
    >
      {children}
    </Tag>
  );
}

const waLink = () =>
  W.whatsappNumber
    ? `https://wa.me/${W.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(W.whatsappMessage)}`
    : '';

function scrollToForm() {
  const el = document.getElementById(FORM_ID);
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

function Cta({ location, className = '', children = 'Request a Walkthrough', arrow = false }: { location: string; className?: string; children?: React.ReactNode; arrow?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => { track('cta_click', { location }); scrollToForm(); }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#B679F5] text-[#1d0642] font-semibold hover:bg-[#c690f7] hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2A0A5C] transition-all duration-200 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${className}`}
    >
      {children}
      {arrow && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
    </button>
  );
}

function WhatsAppLink({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const href = waLink();
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track('whatsapp_click', { location: 'page' })}
      className={`inline-flex items-center gap-1.5 underline underline-offset-4 decoration-1 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B679F5] rounded ${className}`}
    >
      <MessageCircle className="w-4 h-4" aria-hidden="true" />
      {children}
    </a>
  );
}

function Screenshot({ image, priority = false, className = '' }: { image: { src: string; alt: string }; priority?: boolean; className?: string }) {
  const info = useImageInfo(image.src);
  if (!info) return null;
  return (
    <figure className={className}>
      <div className="rounded-2xl overflow-hidden border border-black/10 shadow-xl bg-white">
        <img
          src={image.src}
          alt={image.alt}
          width={info.width}
          height={info.height}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="w-full h-auto block"
        />
      </div>
    </figure>
  );
}

function Photo({ image, className = '' }: { image: { src: string; alt: string }; className?: string }) {
  const info = useImageInfo(image.src);
  if (!info) return null;
  return (
    <img
      src={image.src}
      alt={image.alt}
      width={info.width}
      height={info.height}
      loading="lazy"
      decoding="async"
      className={`w-full h-auto rounded-2xl object-cover ${className}`}
    />
  );
}

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <p className={`inline-flex items-center gap-2 rounded-2xl sm:rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.14em] uppercase text-center ${light ? 'bg-white/10 text-[#E7D3FC] border border-white/15' : 'bg-[#EFE2FD] text-[#6d2fc0]'}`}>
      {children}
    </p>
  );
}

function SectionTitle({ eyebrow, id, title, children }: { eyebrow: string; id: string; title: string; children?: React.ReactNode }) {
  return (
    <Reveal className="text-center max-w-3xl mx-auto">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 id={id} className="mt-4 text-3xl sm:text-4xl lg:text-[2.7rem] font-extrabold text-[#17082f] tracking-tight leading-[1.15]">{title}</h2>
      {children && <div className="mt-4 text-slate-600 leading-relaxed">{children}</div>}
    </Reveal>
  );
}

function IconTile({ icon: Icon, dark = false }: { icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' }>; dark?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 w-11 h-11 items-center justify-center rounded-full ${dark ? 'bg-white/15 text-white ring-1 ring-white/25' : 'bg-gradient-to-br from-[#B679F5] to-[#8a46de] text-white shadow-md shadow-[#B679F5]/40'}`}>
      <Icon className="w-5 h-5" strokeWidth={1.9} aria-hidden="true" />
    </span>
  );
}

function GlassChip({ icon: Icon, title, sub, className = '' }: { icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' }>; title: string; sub: string; className?: string }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl bg-white/80 backdrop-blur-md border border-white shadow-lg shadow-[#2A0A5C]/10 px-4 py-3 ${className}`}>
      <IconTile icon={Icon} />
      <div className="leading-tight">
        <p className="text-sm font-semibold text-[#17082f]">{title}</p>
        <p className="text-xs text-slate-500 mt-0.5">{sub}</p>
      </div>
    </div>
  );
}

function FormEmbed() {
  const wrap = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const submitted = useRef(false);

  // The form is a third-party iframe, so "form_start" is detected when focus moves into it.
  useEffect(() => {
    if (!W.formEmbedUrl) return;
    const onBlur = () => {
      setTimeout(() => {
        const active = document.activeElement;
        if (!started.current && active && active.tagName === 'IFRAME' && wrap.current?.contains(active)) {
          started.current = true;
          track('form_start');
        }
      }, 0);
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, []);

  // LeadConnector's helper script auto-resizes the iframe to fit the form.
  useEffect(() => {
    if (!W.formEmbedUrl || !W.formEmbedScript) return;
    if (document.querySelector(`script[src="${W.formEmbedScript}"]`)) return;
    const sc = document.createElement('script');
    sc.src = W.formEmbedScript;
    sc.async = true;
    document.body.appendChild(sc);
  }, []);

  // Best-effort submit detection: the form posts messages to this window; report the first one that looks like a submission.
  useEffect(() => {
    if (!W.formEmbedUrl) return;
    let origin = '';
    try { origin = new URL(W.formEmbedUrl).origin; } catch { return; }
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== origin || submitted.current) return;
      let text = '';
      try { text = typeof e.data === 'string' ? e.data : JSON.stringify(e.data); } catch { return; }
      if (/form[-_ ]?submit|submitted|submission/i.test(text) && !/error|invalid/i.test(text)) {
        submitted.current = true;
        track('form_submit');
        track('generate_lead', { form: 'walkthrough' });
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  if (!W.formEmbedUrl) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-[#B679F5]/60 bg-white p-8 text-center text-slate-600">
        <p className="font-semibold text-[#2A0A5C]">Walkthrough form goes here</p>
        <p className="text-sm mt-1">Set <code className="bg-slate-100 px-1 rounded">formEmbedUrl</code> in <code className="bg-slate-100 px-1 rounded">src/config/walkthrough.ts</code>.</p>
      </div>
    );
  }
  const formId = W.formEmbedUrl.split('/').pop() || 'walkthrough';
  return (
    <div ref={wrap} className="rounded-3xl bg-white border border-[#2A0A5C]/10 shadow-xl shadow-[#2A0A5C]/10 overflow-hidden p-1 sm:p-2">
      <iframe
        id={`inline-${formId}`}
        title="Request a Loop walkthrough"
        src={W.formEmbedUrl}
        loading="lazy"
        className="w-full border-0 rounded-2xl block"
        style={{ minHeight: W.formEmbedHeight, height: W.formEmbedHeight }}
        data-layout="{'id':'INLINE'}"
        data-trigger-type="alwaysShow"
        data-activation-type="alwaysActivated"
        data-deactivation-type="neverDeactivate"
        data-form-name="Loop Landing Page form"
        data-height={W.formEmbedHeight}
        data-layout-iframe-id={`inline-${formId}`}
        data-form-id={formId}
        data-cookie-consent="true"
        data-cookie-consent-provider="auto"
      />
    </div>
  );
}

export default function Walkthrough() {
  const heroRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const [pastHero, setPastHero] = useState(false);
  const [formInView, setFormInView] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const leaderboard = useImageInfo(IMG.leaderboard.src);
  const heroPhoto = useImageInfo(IMG.peopleHero.src);
  const cbtShot = useImageInfo(IMG.scholarshipCbt.src);
  const wide = useImageInfo(IMG.peopleWide.src);
  const ctaPhoto = useImageInfo(IMG.peopleCta.src);

  // Page title / description, restored on leave.
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Loop for Entrance Exams and Scholarship CBTs';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const prevDesc = meta?.content ?? '';
    if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.appendChild(meta); }
    meta.content = 'Loop helps private secondary schools in Nigeria manage entrance-exam leaderboards and scholarship CBT logistics. Currently in testing — request a walkthrough.';
    loadGtm(W.gtmId);
    return () => { document.title = prevTitle; if (meta) meta.content = prevDesc; };
  }, []);

  // Sticky CTA visibility: show after the hero, hide while the form is on screen.
  useEffect(() => {
    const heroEl = heroRef.current;
    const formEl = formRef.current;
    if (!heroEl || !formEl) return;
    const heroObs = new IntersectionObserver(([e]) => setPastHero(!e.isIntersecting && e.boundingClientRect.top < 0));
    const formObs = new IntersectionObserver(([e]) => setFormInView(e.isIntersecting), { threshold: 0.08 });
    heroObs.observe(heroEl);
    formObs.observe(formEl);
    return () => { heroObs.disconnect(); formObs.disconnect(); };
  }, []);

  // Scroll depth: 25 / 50 / 75 / 90%, each reported once.
  useEffect(() => {
    const fired = new Set<number>();
    let raf = 0;
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      setShowTop(window.scrollY > 700);
      setScrolled(window.scrollY > 24);
      if (total <= 0) return;
      const pct = (window.scrollY / total) * 100;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(1, Math.max(0, pct / 100))})`;
        });
      }
      [25, 50, 75, 90].forEach((m) => {
        if (pct >= m && !fired.has(m)) { fired.add(m); track('scroll_depth', { percent: m }); }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);

  useEffect(() => { track('PageView', { page: 'walkthrough' }); }, []);

  const showSticky = pastHero && !formInView;
  const backToTop = () => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    track('back_to_top_click');
  };

  return (
    <div className="min-h-screen bg-white text-slate-800 antialiased font-[Inter,system-ui,sans-serif]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:text-[#2A0A5C] focus:px-3 focus:py-2 focus:rounded-lg focus:shadow">Skip to main content</a>
      <div className="fixed top-0 inset-x-0 z-50 h-[3px] pointer-events-none" aria-hidden="true">
        <div ref={barRef} className="h-full w-full origin-left bg-[#B679F5]" style={{ transform: 'scaleX(0)' }} />
      </div>

      {/* 0 — Header: floating pill */}
      <header className="fixed top-0 inset-x-0 z-40 px-3 sm:px-6 pt-2 sm:pt-3 pointer-events-none">
        <div className={`pointer-events-auto mx-auto h-14 rounded-full flex items-center justify-between pl-5 pr-2 transition-all duration-300 motion-reduce:transition-none ${scrolled ? 'max-w-4xl bg-white/85 backdrop-blur-xl border border-[#2A0A5C]/10 shadow-lg shadow-[#2A0A5C]/10' : 'max-w-6xl bg-white/40 backdrop-blur-md border border-white/60'}`}>
          <a href="#main" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} aria-label="Loop — back to top" className="flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B679F5]">
            <img src="/brand/loop-logo.png" alt="Loop" width={86} height={32} className="h-8 w-auto" />
          </a>
          <div className="flex items-center">
            <Cta location="header" arrow className="h-10 px-5 text-sm !rounded-full !bg-[#2A0A5C] !text-white hover:!bg-[#3a1478]">Request a Walkthrough</Cta>
          </div>
        </div>
      </header>

      <main id="main">
        {/* 1 — Hero */}
        <section ref={heroRef}>
          <div className="relative overflow-hidden min-h-[100svh] flex flex-col justify-center pt-28 sm:pt-32 pb-12 sm:pb-16 text-center" style={{ background: 'linear-gradient(180deg, #ffffff 0%, #F6EEFE 30%, #E4CFFB 72%, #CFA9F8 100%)' }}>
            <MeshRing className="absolute -left-16 lg:left-4 top-28 w-96 opacity-70 pointer-events-none hidden sm:block animate-brand-float-slow motion-reduce:animate-none" />
            <MeshRing className="absolute -right-16 lg:right-4 top-28 w-96 opacity-70 pointer-events-none hidden sm:block animate-brand-float-slow motion-reduce:animate-none" />
            <div className="absolute left-1/2 -translate-x-1/2 top-40 w-[34rem] h-[22rem] rounded-full bg-[#B679F5]/25 blur-3xl pointer-events-none" aria-hidden="true" />
            <div className="relative max-w-4xl mx-auto px-5">
              <Reveal as="div"><Eyebrow>Examination management for Nigerian schools</Eyebrow></Reveal>
              <Reveal as="div" delay={100}>
                <h1 className="mt-5 text-[2rem] sm:text-5xl lg:text-[3.6rem] font-extrabold leading-[1.1] tracking-tight text-[#17082f]">
                  Loop for <span className="bg-gradient-to-r from-[#6d2fc0] to-[#B679F5] bg-clip-text text-transparent">Entrance Exams</span> and Scholarship CBTs.
                </h1>
              </Reveal>
              <Reveal as="div" delay={200}>
                <p className="mt-5 text-base sm:text-lg text-slate-700 max-w-2xl mx-auto">
                  Manage your school’s entrance-examination leaderboard and scholarship CBT logistics with Loop. Built for school examination processes and currently in testing.
                </p>
                <p className="mt-4 text-sm sm:text-base text-slate-600 max-w-2xl mx-auto">
                  Designed for private secondary schools in Nigeria, including proprietors, principals, vice principals and examination officers.
                </p>
                <p className="mt-1 text-sm sm:text-base text-slate-600">Not for students, learners or parents in this version.</p>
              </Reveal>
              <Reveal as="div" delay={320} className="mt-8 flex flex-col items-center gap-4">
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <Cta location="hero" arrow className="h-12 px-7 text-base !rounded-full !bg-[#2A0A5C] !text-white hover:!bg-[#3a1478] shadow-lg shadow-[#2A0A5C]/25">Request a Walkthrough</Cta>
                  <a href="#how" className="inline-flex h-12 items-center px-6 rounded-full bg-white/80 border border-[#2A0A5C]/15 text-[#2A0A5C] font-semibold hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B679F5]">See how it works</a>
                </div>
                {waLink() && <WhatsAppLink className="text-sm text-[#2A0A5C]">Prefer to speak with us? Chat with us on WhatsApp.</WhatsAppLink>}
              </Reveal>
            </div>

            {/* visual */}
            <Reveal delay={350} className="relative mt-12 sm:mt-16 max-w-4xl mx-auto px-4 sm:px-8">
              <div className="relative rounded-[1.75rem] sm:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-[#2A0A5C] via-[#47199a] to-[#7a3fd0] shadow-2xl shadow-[#2A0A5C]/30 border border-white/30">
                <DotGrid id="dg-hero" color="#fff" className="absolute right-4 top-4 opacity-[0.12] hidden sm:block" />
                {heroPhoto ? (
                  <img src={IMG.peopleHero.src} alt={IMG.peopleHero.alt} width={heroPhoto.width} height={heroPhoto.height} decoding="async" className="w-full h-auto max-h-[520px] object-cover" />
                ) : leaderboard ? (
                  <div className="p-4 sm:p-8"><Screenshot image={IMG.leaderboard} priority /></div>
                ) : (
                  <div className="px-6 pt-8 pb-4 sm:px-10"><HeroArt className="w-full h-auto max-w-[460px] mx-auto" /></div>
                )}
              </div>
              <GlassChip icon={Trophy} title="Entrance-exam leaderboard" sub="Dashboard view" className="hidden lg:flex absolute -left-8 top-[22%] animate-wt-bob" />
              <GlassChip icon={MonitorCheck} title="Scholarship CBT" sub="Exam logistics" className="hidden lg:flex absolute -right-8 top-[40%] animate-wt-bob [animation-delay:1.2s]" />
              <GlassChip icon={FlaskConical} title="Currently in testing" sub="Request a walkthrough" className="hidden lg:flex absolute left-10 -bottom-6 animate-wt-bob [animation-delay:2.2s]" />
              <ul className="lg:hidden mt-4 flex flex-wrap justify-center gap-2">
                {[[Trophy, 'Entrance-exam leaderboard'], [MonitorCheck, 'Scholarship CBT logistics'], [FlaskConical, 'Currently in testing']].map(([Icon, label]) => {
                  const I = Icon as typeof Trophy;
                  return <li key={label as string} className="inline-flex items-center gap-1.5 rounded-full bg-white/85 border border-white px-3 py-1.5 text-xs text-[#2A0A5C] font-medium shadow-sm"><I className="w-3.5 h-3.5 text-[#7a3fd0]" aria-hidden="true" />{label as string}</li>;
                })}
              </ul>
            </Reveal>
          </div>
        </section>

        {/* 2 — The Problem */}
        <section className="relative py-16 sm:py-24" aria-labelledby="problem-h">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <SectionTitle eyebrow="The challenge" id="problem-h" title="Examination Season Shouldn’t Be a Management Struggle.">
              <p>Entrance examinations and scholarship CBT exercises require coordination, accurate information and timely visibility. Without a clear examination workflow, school administrators can find it difficult to keep track of the information they need.</p>
            </SectionTitle>
            <div className="mt-12 grid gap-5 md:grid-cols-3 md:items-stretch">
              <Reveal className="rounded-3xl bg-[#F6F5F8] p-7 hover:-translate-y-1 hover:shadow-lg">
                <IconTile icon={ClipboardList} />
                <h3 className="mt-5 font-bold text-[#17082f] text-xl">Keeping Track of Results</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">Keeping entrance-examination information organised and making leaderboard information accessible can become challenging when information is scattered.</p>
              </Reveal>
              <Reveal delay={120} className="rounded-3xl bg-gradient-to-b from-[#B679F5] via-[#9a55ea] to-[#6E2FC4] p-7 text-white overflow-hidden relative hover:-translate-y-1 hover:shadow-xl hover:shadow-[#6E2FC4]/30">
                <IconTile icon={MonitorCheck} dark />
                <h3 className="mt-5 font-bold text-xl">Coordinating Scholarship CBTs</h3>
                <p className="mt-2 text-sm text-white/90 leading-relaxed">Scholarship computer-based examinations require proper coordination and visibility throughout the examination process.</p>
                {wide ? <img src={IMG.peopleWide.src} alt={IMG.peopleWide.alt} className="mt-6 w-full h-44 object-cover rounded-2xl" loading="lazy" /> : <PapersArt className="mt-4 w-full h-auto max-h-56" />}
              </Reveal>
              <Reveal delay={240} className="rounded-3xl bg-[#F6F5F8] p-7 hover:-translate-y-1 hover:shadow-lg">
                <IconTile icon={Clock} />
                <h3 className="mt-5 font-bold text-[#17082f] text-xl">Getting Timely Information</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">School leaders need accessible examination information to make informed decisions and communicate effectively with relevant stakeholders.</p>
              </Reveal>
            </div>
            <Reveal as="p" className="mt-10 text-center text-lg font-semibold text-[#2A0A5C]">There should be a clearer way to manage examination information.</Reveal>
          </div>
        </section>

        {/* 3 — What Loop Does Today */}
        <section className="relative py-16 sm:py-24" aria-labelledby="today-h">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <SectionTitle eyebrow="What Loop does today" id="today-h" title="What You Can Do With Loop Today.">
              <p>Loop currently focuses on two examination-related capabilities. Here is what the product is being built to support.</p>
            </SectionTitle>
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <Reveal as="article" className="rounded-3xl bg-[#F6F5F8] p-5 sm:p-6 hover:-translate-y-1 hover:shadow-xl">
                <div className="overflow-hidden rounded-2xl">
                  {leaderboard ? <Screenshot image={IMG.leaderboard} /> : <LeaderboardArt className="w-full h-auto" />}
                </div>
                <div className="mt-5 flex items-start gap-4">
                  <IconTile icon={Trophy} />
                  <div>
                    <h3 className="font-bold text-[#17082f] text-lg">Entrance-Exam Leaderboard Dashboard</h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">Loop provides a dashboard for viewing entrance-examination leaderboard information.</p>
                  </div>
                </div>
              </Reveal>
              <Reveal as="article" delay={120} className="rounded-3xl bg-[#F6F5F8] p-5 sm:p-6 hover:-translate-y-1 hover:shadow-xl">
                <div className="overflow-hidden rounded-2xl">
                  {cbtShot ? <Screenshot image={IMG.scholarshipCbt} /> : <CbtArt className="w-full h-auto" />}
                </div>
                <div className="mt-5 flex items-start gap-4">
                  <IconTile icon={MonitorCheck} />
                  <div>
                    <h3 className="font-bold text-[#17082f] text-lg">Scholarship CBT Exam Logistics</h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">Loop supports the logistics of scholarship computer-based examinations.</p>
                  </div>
                </div>
              </Reveal>
              <Reveal as="article" className="rounded-3xl bg-[#F6F5F8] p-6 sm:p-7 flex items-start gap-4 hover:-translate-y-1 hover:shadow-md">
                <IconTile icon={Target} />
                <div>
                  <h3 className="font-bold text-[#17082f] text-lg">Built Around School Examination Needs</h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">Loop was developed around a real school examination use case, rather than being presented as an all-purpose school management platform.</p>
                </div>
              </Reveal>
              <Reveal as="article" delay={120} className="rounded-3xl bg-[#F6F5F8] p-6 sm:p-7 flex items-start gap-4 hover:-translate-y-1 hover:shadow-md">
                <IconTile icon={FlaskConical} />
                <div>
                  <h3 className="font-bold text-[#17082f] text-lg">Currently in Testing</h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">The current build is complete and undergoing testing. Schools can request a walkthrough to understand the product and its current capabilities.</p>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 4 — In Testing / Roadmap */}
        <section className="py-16 sm:py-24 bg-[#F6F5F8] rounded-[2rem] sm:rounded-[2.5rem] mx-3 sm:mx-6" aria-labelledby="roadmap-h">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <SectionTitle eyebrow="Product status" id="roadmap-h" title="Where Loop Is Today — And What’s Next." />
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <Reveal className="relative overflow-hidden rounded-3xl border border-[#B679F5]/30 bg-gradient-to-br from-[#F1E6FD] to-white p-6 sm:p-8 shadow-sm">
                <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-[#B679F5]/15" aria-hidden="true" />
                <div className="relative flex flex-wrap items-center gap-3">
                  <h3 className="font-bold text-[#17082f] text-xl">Currently in testing</h3>
                  <span className="text-[11px] font-bold tracking-wider rounded-full px-2.5 py-1 bg-[#2A0A5C] text-white">IN TESTING</span>
                </div>
                <p className="relative mt-3 text-sm text-slate-600">The Loop build is complete and currently undergoing testing.</p>
                <p className="relative mt-3 text-sm text-slate-600">The current product scope includes:</p>
                <ul className="relative mt-3 space-y-2.5 text-sm text-slate-800">
                  {['Entrance-exam leaderboard dashboard.', 'Scholarship CBT examination logistics.'].map((t) => (
                    <li key={t} className="flex items-start gap-2.5"><CheckCircle2 className="w-5 h-5 mt-px text-[#7a3fd0] shrink-0" aria-hidden="true" />{t}</li>
                  ))}
                </ul>
              </Reveal>
              <Reveal delay={140} className="rounded-3xl border-2 border-dashed border-slate-300 bg-white p-6 sm:p-8">
                <div className="flex items-center gap-3">
                  <Sparkles className="w-5 h-5 text-slate-500" aria-hidden="true" />
                  <h3 className="font-semibold text-slate-700 text-lg">Future development / roadmap</h3>
                </div>
                <p className="mt-3 text-sm text-slate-600">Loop’s future development may expand into additional school administration and examination workflows.</p>
                <p className="mt-3 text-sm text-slate-600">The following are <strong>not</strong> confirmed live features:</p>
                <ul className="mt-3 flex flex-wrap gap-2 text-[13px] text-slate-600">
                  {['Broader school administration', 'Fees and payment management', 'Attendance', 'Report cards', 'Admissions', 'Other academic and administrative modules'].map((t) => (
                    <li key={t} className="rounded-full border border-slate-300 bg-white px-3 py-1">{t}.</li>
                  ))}
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 5 — How It Works */}
        <section id="how" className="relative py-16 sm:py-24 overflow-hidden scroll-mt-20" aria-labelledby="how-h">
                    <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
            <SectionTitle eyebrow="How it works" id="how-h" title="See How Loop Works for Your School." />
            <ol className="relative mt-10 grid gap-6 md:grid-cols-3">
              <div className="hidden md:block absolute left-[16%] right-[16%] top-[34px] border-t-2 border-dashed border-[#B679F5]/60" aria-hidden="true" />
              {[
                { icon: FileText, t: 'Request a Walkthrough', d: 'Complete the short enquiry form with your school’s details and contact information.' },
                { icon: MessageCircle, t: 'Speak With Our Team', d: 'A KD Squares/Loop representative will contact you through WhatsApp or email within one working day.' },
                { icon: PlayCircle, t: 'Explore the Current Product', d: 'Our team will arrange a walkthrough to demonstrate Loop’s existing entrance-exam leaderboard and scholarship CBT capabilities.' },
              ].map((st, i) => (
                <Reveal as="li" key={st.t} delay={i * 140} className="relative rounded-3xl bg-[#F6F5F8] p-7 pt-10 hover:-translate-y-1 hover:shadow-lg text-center md:text-left">
                  <span className="absolute -top-4 left-1/2 md:left-6 -translate-x-1/2 md:translate-x-0 inline-flex w-9 h-9 items-center justify-center rounded-full bg-[#2A0A5C] text-white font-bold ring-4 ring-white" aria-hidden="true">{i + 1}</span>
                  <span className="inline-flex md:flex"><IconTile icon={st.icon} /></span>
                  <h3 className="mt-4 font-bold text-[#17082f] text-xl">{st.t}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{st.d}</p>
                </Reveal>
              ))}
            </ol>
            <Reveal className="mt-10 flex justify-center">
              <Cta location="how_it_works" arrow className="h-12 px-7 !rounded-full !bg-[#2A0A5C] !text-white hover:!bg-[#3a1478]">Request a Walkthrough</Cta>
            </Reveal>
          </div>
        </section>

        {/* 6 — Proof: hidden until genuine, approved proof exists (see config) */}
        {W.showProof && (
          <section className="py-14 sm:py-20" aria-labelledby="proof-h">
            <div className="max-w-6xl mx-auto px-4 sm:px-6">
              <h2 id="proof-h" className="text-2xl sm:text-3xl font-bold text-[#2A0A5C]">Built Around Real School Needs.</h2>
            </div>
          </section>
        )}

        {/* 7 — Request a Walkthrough */}
        <section id={FORM_ID} ref={formRef} className="relative py-16 sm:py-24 scroll-mt-20" aria-labelledby="form-h">
                    <div className="relative max-w-2xl mx-auto px-4 sm:px-6">
            <Reveal><Eyebrow>Request a walkthrough</Eyebrow><h2 id="form-h" className="mt-4 text-3xl sm:text-4xl font-extrabold text-[#17082f] tracking-tight leading-[1.15]">Let’s Show You What Loop Can Do for Your School.</h2>
            <p className="mt-4 text-slate-600">Interested in improving how your school handles entrance-examination information and scholarship CBT logistics?</p>
            <p className="mt-3 text-slate-600">Tell us a little about your school. Our team will contact you to arrange a walkthrough of the current Loop build.</p></Reveal>
            <Reveal delay={120} className="mt-6"><FormEmbed /></Reveal>
            <p className="mt-4 flex items-start gap-2 text-sm text-slate-600">
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-[#7a3fd0]" aria-hidden="true" /><span>
              We will use this to contact you about a Loop walkthrough only. We will not share it. We will reply on WhatsApp or email within one working day.
              {W.privacyUrl && <> <a href={W.privacyUrl} className="underline underline-offset-4 text-[#2A0A5C] font-medium">See our Privacy Policy.</a></>}
            </span></p>
          </div>
        </section>

        {/* 8 — FAQ */}
        <section className="py-16 sm:py-24 bg-[#F6F5F8] rounded-[2rem] sm:rounded-[2.5rem] mx-3 sm:mx-6" aria-labelledby="faq-h">
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            <Reveal className="text-center"><Eyebrow>FAQ</Eyebrow><h2 id="faq-h" className="mt-4 text-3xl sm:text-4xl font-extrabold text-[#17082f] tracking-tight leading-[1.15]">Frequently Asked Questions.</h2></Reveal>
            <div className="mt-8 space-y-3">
              {FAQS.map((f, i) => (
                <Reveal key={f.q} delay={Math.min(i, 4) * 60}>
                <details
                  className="group rounded-2xl bg-white border border-transparent open:border-[#B679F5]/40 open:shadow-md"
                  onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) track('faq_open', { question: f.q }); }}
                >
                  <summary className="cursor-pointer list-none flex items-center justify-between gap-4 px-5 py-4 font-semibold text-[#2A0A5C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B679F5] rounded-xl">
                    {f.q}
                    <span className="inline-flex w-8 h-8 shrink-0 items-center justify-center rounded-full bg-[#EFE2FD] text-[#6d2fc0] text-xl leading-none transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <p className="px-5 pb-5 text-slate-600 text-sm leading-relaxed">{f.a}</p>
                </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 9 — Final CTA */}
        <section className="px-3 sm:px-6 py-16 sm:py-24" aria-labelledby="final-h">
          <div className="relative overflow-hidden max-w-6xl mx-auto rounded-[2rem] sm:rounded-[2.5rem] bg-gradient-to-br from-[#2A0A5C] via-[#5b21b6] to-[#8a46de] text-white">
            <MeshRing className="absolute -right-20 -bottom-24 w-80 sm:w-[28rem] opacity-40 pointer-events-none" color="#fff" />
            <div className="absolute -left-20 -top-20 w-72 h-72 rounded-full bg-[#B679F5]/30 blur-3xl pointer-events-none" aria-hidden="true" />
            <div className={`relative grid gap-8 items-center px-6 sm:px-12 py-12 sm:py-16 ${ctaPhoto ? 'md:grid-cols-2' : 'md:grid-cols-[1.2fr_1fr]'}`}>
              <Reveal>
                <h2 id="final-h" className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15]">See What Loop Can Do for Your School.</h2>
                <p className="mt-4 text-white/85">Explore a focused approach to entrance-exam leaderboards and scholarship CBT logistics.</p>
                <p className="mt-2 text-white/85">Request a walkthrough to see the current Loop build.</p>
                <div className="mt-8 flex flex-col items-start gap-4">
                  <Cta location="final" arrow className="h-12 px-7 text-base !rounded-full">Request a Walkthrough</Cta>
                  {waLink() && <WhatsAppLink className="text-sm text-white/90">Have a question first? Chat with us on WhatsApp.</WhatsAppLink>}
                </div>
              </Reveal>
              <Reveal delay={150}>
                {ctaPhoto ? <Photo image={IMG.peopleCta} className="max-h-[360px] border border-white/20 shadow-2xl" /> : <HeroArt className="w-full h-auto max-w-[360px] mx-auto" />}
              </Reveal>
            </div>
          </div>
        </section>
      </main>

      {/* 10 — Footer */}
      <footer className="relative overflow-hidden bg-[#0f0524] text-white flex flex-col pb-20 md:pb-0">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(55% 45% at 50% 100%, rgba(182,121,245,0.28), transparent 70%)' }} />
        <div className="relative flex-1 flex flex-col w-full pt-14 sm:pt-20">
          <div className="max-w-6xl w-full mx-auto px-6 sm:px-10 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <span className="inline-flex items-center gap-2.5">
                <img src="/brand/loop-mark.png" alt="" width={36} height={36} className="w-9 h-9 rounded-lg" />
                <span className="text-xl font-bold">Loop</span>
              </span>
              <p className="mt-4 max-w-sm text-sm text-white/70 leading-relaxed">An examination-focused digital solution by KD Squares. Currently in testing.</p>
              {W.legalName && <p className="mt-2 text-sm text-white/55">{W.legalName}</p>}
            </div>
            <div className="text-sm space-y-2">
              <p className="font-semibold text-white">Product</p>
              <p><a href="#how" className="text-white/70 hover:text-white">How it works</a></p>
              <p><button type="button" onClick={() => { track('cta_click', { location: 'footer' }); scrollToForm(); }} className="text-white/70 hover:text-white">Request a walkthrough</button></p>
            </div>
            <div className="text-sm text-white/70 space-y-2">
              <p className="font-semibold text-white">Contact</p>
              <p>{W.address}</p>
              <p><a href={W.website} className="underline underline-offset-4 hover:text-white">{W.website}</a></p>
              {W.phone && <p>Phone: <a href={`tel:${W.phone.replace(/\s/g, '')}`} className="underline underline-offset-4">{W.phone}</a></p>}
              {W.whatsappNumber && <p>WhatsApp: <a href={waLink()} target="_blank" rel="noopener noreferrer" onClick={() => track('whatsapp_click', { location: 'footer' })} className="underline underline-offset-4">+{W.whatsappNumber.replace(/\D/g, '')}</a></p>}
              {W.email && <p>Email: <a href={`mailto:${W.email}`} className="underline underline-offset-4">{W.email}</a></p>}
            </div>
          </div>
          <div className="max-w-6xl w-full mx-auto px-6 sm:px-10 mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between text-xs text-white/55">
            <span>&copy; 2026 Loop. All rights reserved.</span>
            <span className="flex gap-5">
              {W.privacyUrl && <a href={W.privacyUrl} className="hover:text-white underline underline-offset-4">Privacy Policy</a>}
              {W.termsUrl && <a href={W.termsUrl} className="hover:text-white underline underline-offset-4">Terms of Service</a>}
            </span>
          </div>
          <p className="select-none text-center font-extrabold leading-none tracking-tight text-[30vw] sm:text-[17vw] mt-10 -mb-[0.2em] bg-gradient-to-b from-white/90 to-white/5 bg-clip-text text-transparent" aria-hidden="true">Loop</p>
        </div>
      </footer>

      {/* Back to top — sits above the sticky mobile CTA, hidden while the form is on screen on mobile */}
      <button
        type="button"
        onClick={backToTop}
        aria-label="Back to top"
        tabIndex={showTop ? 0 : -1}
        aria-hidden={!showTop}
        className={`fixed right-4 sm:right-6 z-40 w-11 h-11 rounded-full bg-[#2A0A5C] text-white shadow-lg shadow-[#2A0A5C]/30 flex items-center justify-center transition-all duration-300 hover:bg-[#3a1478] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B679F5] focus-visible:ring-offset-2 motion-reduce:transition-none ${showTop ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none invisible'} ${showSticky ? 'bottom-[84px]' : 'bottom-5'} md:bottom-6`}
      >
        <ArrowUp className="w-5 h-5" aria-hidden="true" />
      </button>

      {/* Sticky mobile CTA — after the hero, hidden while the form is in view */}
      <div
        className={`md:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-4 pt-2 transition-transform duration-200 ${showSticky ? 'translate-y-0' : 'translate-y-full invisible'}`}
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        aria-hidden={!showSticky}
      >
        <Cta location="sticky" className="w-full h-12 text-base" >Request a Walkthrough</Cta>
      </div>
    </div>
  );
}
