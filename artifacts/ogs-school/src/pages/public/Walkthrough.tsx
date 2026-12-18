import { useEffect, useRef, useState } from 'react';
import { ClipboardList, MonitorCheck, Clock, MessageCircle, ArrowRight, ArrowUp } from 'lucide-react';
import { WALKTHROUGH as W, WALKTHROUGH_IMAGES as IMG } from '../../config/walkthrough';
import { track, loadGtm } from '../../lib/track';
import { useImageInfo } from '../../hooks/useImageInfo';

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
type RevealTag = 'div' | 'article' | 'li' | 'p' | 'h2' | 'section';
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

function FormEmbed() {
  const wrap = useRef<HTMLDivElement>(null);
  const started = useRef(false);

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

  if (!W.formEmbedUrl) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-[#B679F5]/60 bg-white p-8 text-center text-slate-600">
        <p className="font-semibold text-[#2A0A5C]">Walkthrough form goes here</p>
        <p className="text-sm mt-1">Set <code className="bg-slate-100 px-1 rounded">formEmbedUrl</code> in <code className="bg-slate-100 px-1 rounded">src/config/walkthrough.ts</code>.</p>
      </div>
    );
  }
  return (
    <div ref={wrap} className="rounded-2xl bg-white border border-[#2A0A5C]/10 shadow-lg overflow-hidden">
      <iframe
        title="Request a Loop walkthrough"
        src={W.formEmbedUrl}
        loading="lazy"
        className="w-full border-0"
        style={{ minHeight: 640 }}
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
  const barRef = useRef<HTMLDivElement>(null);
  const leaderboard = useImageInfo(IMG.leaderboard.src);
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
    <div className="min-h-screen bg-white text-slate-800 antialiased">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:text-[#2A0A5C] focus:px-3 focus:py-2 focus:rounded-lg focus:shadow">Skip to main content</a>
      <div className="fixed top-0 inset-x-0 z-50 h-[3px] pointer-events-none" aria-hidden="true">
        <div ref={barRef} className="h-full w-full origin-left bg-[#B679F5]" style={{ transform: 'scaleX(0)' }} />
      </div>

      {/* 0 — Header */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
          <img src="/brand/loop-logo.png" alt="Loop" width={86} height={32} className="h-8 w-auto" />
          <Cta location="header" className="h-9 px-4 text-sm">Request a Walkthrough</Cta>
        </div>
      </header>

      <main id="main">
        {/* 1 — Hero */}
        <section ref={heroRef} className="relative overflow-hidden bg-[#2A0A5C] text-white">
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(60% 60% at 85% 0%, rgba(182,121,245,0.35), transparent 70%)' }} />
          <div className="absolute -left-24 top-1/3 w-72 h-72 rounded-full bg-[#B679F5]/20 blur-3xl pointer-events-none animate-brand-float motion-reduce:animate-none" aria-hidden="true" />
          <div className={`relative max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid gap-10 items-center ${leaderboard ? 'lg:grid-cols-2' : ''}`}>
            <div className={leaderboard ? '' : 'max-w-3xl'}>
              <Reveal as="p" className="text-xs sm:text-sm font-semibold tracking-[0.14em] text-[#D8B6FA]">EXAMINATION MANAGEMENT FOR NIGERIAN SCHOOLS</Reveal>
              <Reveal as="div" delay={100}><h1 className="mt-3 text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight">Loop for Entrance Exams and Scholarship CBTs.</h1></Reveal>
              <Reveal as="div" delay={200}>
                <p className="mt-4 text-base sm:text-lg text-white/85">
                  Manage your school’s entrance-examination leaderboard and scholarship CBT logistics with Loop. Built for school examination processes and currently in testing.
                </p>
                <p className="mt-4 text-sm sm:text-base text-white/75">
                  Designed for private secondary schools in Nigeria, including proprietors, principals, vice principals and examination officers.
                </p>
                <p className="mt-1 text-sm sm:text-base text-white/75">Not for students, learners or parents in this version.</p>
              </Reveal>
              <Reveal as="div" delay={320} className="mt-7 flex flex-col items-start gap-4">
                <Cta location="hero" arrow className="h-12 px-6 text-base">Request a Walkthrough</Cta>
                {waLink() && <WhatsAppLink className="text-sm text-white/90">Prefer to speak with us? Chat with us on WhatsApp.</WhatsAppLink>}
              </Reveal>
            </div>
            <Reveal delay={250}><Screenshot image={IMG.leaderboard} priority /></Reveal>
          </div>
        </section>

        {/* 2 — The Problem */}
        <section className="py-14 sm:py-20" aria-labelledby="problem-h">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <Reveal as="div"><h2 id="problem-h" className="text-2xl sm:text-3xl font-bold text-[#2A0A5C] max-w-2xl">Examination Season Shouldn’t Be a Management Struggle.</h2>
            <p className="mt-4 max-w-2xl text-slate-600">
              Entrance examinations and scholarship CBT exercises require coordination, accurate information and timely visibility. Without a clear examination workflow, school administrators can find it difficult to keep track of the information they need.
            </p></Reveal>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {[
                { icon: ClipboardList, t: 'Keeping Track of Results', d: 'Keeping entrance-examination information organised and making leaderboard information accessible can become challenging when information is scattered.' },
                { icon: MonitorCheck, t: 'Coordinating Scholarship CBTs', d: 'Scholarship computer-based examinations require proper coordination and visibility throughout the examination process.' },
                { icon: Clock, t: 'Getting Timely Information', d: 'School leaders need accessible examination information to make informed decisions and communicate effectively with relevant stakeholders.' },
              ].map(({ icon: Icon, t, d }, i) => (
                <Reveal key={t} delay={i * 120} className="rounded-2xl border border-[#2A0A5C]/10 p-6 bg-[#F7F2FD] hover:-translate-y-1 hover:shadow-md">
                  <Icon className="w-7 h-7 text-[#2A0A5C]" strokeWidth={1.75} aria-hidden="true" />
                  <h3 className="mt-4 font-semibold text-[#2A0A5C]">{t}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{d}</p>
                </Reveal>
              ))}
            </div>
            <Reveal as="p" className="mt-8 font-medium text-[#2A0A5C]">There should be a clearer way to manage examination information.</Reveal>
            {wide && <Reveal className="mt-8"><Photo image={IMG.peopleWide} className="max-h-[420px]" /></Reveal>}
          </div>
        </section>

        {/* 3 — What Loop Does Today */}
        <section className="py-14 sm:py-20" style={{ background: TINT }} aria-labelledby="today-h">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <Reveal><h2 id="today-h" className="text-2xl sm:text-3xl font-bold text-[#2A0A5C]">What You Can Do With Loop Today.</h2>
            <p className="mt-4 max-w-2xl text-slate-600">Loop currently focuses on two examination-related capabilities. Here is what the product is being built to support.</p></Reveal>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              <Reveal as="article" delay={0} className="rounded-2xl bg-white border border-[#2A0A5C]/10 p-6 hover:-translate-y-1 hover:shadow-md">
                <h3 className="font-semibold text-[#2A0A5C]">Entrance-Exam Leaderboard Dashboard</h3>
                <p className="mt-2 text-sm text-slate-600">Loop provides a dashboard for viewing entrance-examination leaderboard information.</p>
                <Screenshot image={IMG.leaderboard} className="mt-4" />
              </Reveal>
              <Reveal as="article" delay={120} className="rounded-2xl bg-white border border-[#2A0A5C]/10 p-6 hover:-translate-y-1 hover:shadow-md">
                <h3 className="font-semibold text-[#2A0A5C]">Scholarship CBT Exam Logistics</h3>
                <p className="mt-2 text-sm text-slate-600">Loop supports the logistics of scholarship computer-based examinations.</p>
                <Screenshot image={IMG.scholarshipCbt} className="mt-4" />
              </Reveal>
              <Reveal as="article" delay={0} className="rounded-2xl bg-white border border-[#2A0A5C]/10 p-6 hover:-translate-y-1 hover:shadow-md">
                <h3 className="font-semibold text-[#2A0A5C]">Built Around School Examination Needs</h3>
                <p className="mt-2 text-sm text-slate-600">Loop was developed around a real school examination use case, rather than being presented as an all-purpose school management platform.</p>
              </Reveal>
              <Reveal as="article" delay={120} className="rounded-2xl bg-white border border-[#2A0A5C]/10 p-6 hover:-translate-y-1 hover:shadow-md">
                <h3 className="font-semibold text-[#2A0A5C]">Currently in Testing</h3>
                <p className="mt-2 text-sm text-slate-600">The current build is complete and undergoing testing. Schools can request a walkthrough to understand the product and its current capabilities.</p>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 4 — In Testing / Roadmap */}
        <section className="py-14 sm:py-20" aria-labelledby="roadmap-h">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <Reveal><h2 id="roadmap-h" className="text-2xl sm:text-3xl font-bold text-[#2A0A5C]">Where Loop Is Today — And What’s Next.</h2></Reveal>
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              <Reveal className="rounded-2xl border border-[#2A0A5C]/15 p-6">
                <div className="flex items-center gap-3">
                  <h3 className="font-semibold text-[#2A0A5C]">Currently in testing</h3>
                  <span className="text-[11px] font-bold tracking-wider rounded-full px-2.5 py-1 bg-[#2A0A5C] text-white">IN TESTING</span>
                </div>
                <p className="mt-3 text-sm text-slate-600">The Loop build is complete and currently undergoing testing.</p>
                <p className="mt-3 text-sm text-slate-600">The current product scope includes:</p>
                <ul className="mt-2 list-disc pl-5 text-sm text-slate-700 space-y-1">
                  <li>Entrance-exam leaderboard dashboard.</li>
                  <li>Scholarship CBT examination logistics.</li>
                </ul>
              </Reveal>
              <Reveal delay={140} className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6">
                <h3 className="font-semibold text-slate-700">Future development / roadmap</h3>
                <p className="mt-3 text-sm text-slate-600">Loop’s future development may expand into additional school administration and examination workflows.</p>
                <p className="mt-3 text-sm text-slate-600">The following are <strong>not</strong> confirmed live features:</p>
                <ul className="mt-2 list-disc pl-5 text-sm text-slate-600 space-y-1">
                  <li>Broader school administration.</li>
                  <li>Fees and payment management.</li>
                  <li>Attendance.</li>
                  <li>Report cards.</li>
                  <li>Admissions.</li>
                  <li>Other academic and administrative modules.</li>
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 5 — How It Works */}
        <section className="py-14 sm:py-20" style={{ background: TINT }} aria-labelledby="how-h">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <Reveal><h2 id="how-h" className="text-2xl sm:text-3xl font-bold text-[#2A0A5C]">See How Loop Works for Your School.</h2></Reveal>
            <ol className="mt-8 grid gap-5 md:grid-cols-3">
              {[
                { t: 'Request a Walkthrough', d: 'Complete the short enquiry form with your school’s details and contact information.' },
                { t: 'Speak With Our Team', d: 'A KD Squares/Loop representative will contact you through WhatsApp or email within one working day.' },
                { t: 'Explore the Current Product', d: 'Our team will arrange a walkthrough to demonstrate Loop’s existing entrance-exam leaderboard and scholarship CBT capabilities.' },
              ].map((s, i) => (
                <Reveal as="li" key={s.t} delay={i * 140} className="rounded-2xl bg-white border border-[#2A0A5C]/10 p-6 hover:-translate-y-1 hover:shadow-md">
                  <span className="inline-flex w-9 h-9 items-center justify-center rounded-full bg-[#2A0A5C] text-white font-bold" aria-hidden="true">{i + 1}</span>
                  <h3 className="mt-4 font-semibold text-[#2A0A5C]">{s.t}</h3>
                  <p className="mt-2 text-sm text-slate-600">{s.d}</p>
                </Reveal>
              ))}
            </ol>
            <Reveal className="mt-8">
              <Cta location="how_it_works" arrow className="h-12 px-6">Request a Walkthrough</Cta>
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
        <section id={FORM_ID} ref={formRef} className="py-14 sm:py-20 scroll-mt-16" aria-labelledby="form-h">
          <div className="max-w-2xl mx-auto px-4 sm:px-6">
            <Reveal><h2 id="form-h" className="text-2xl sm:text-3xl font-bold text-[#2A0A5C]">Let’s Show You What Loop Can Do for Your School.</h2>
            <p className="mt-4 text-slate-600">Interested in improving how your school handles entrance-examination information and scholarship CBT logistics?</p>
            <p className="mt-3 text-slate-600">Tell us a little about your school. Our team will contact you to arrange a walkthrough of the current Loop build.</p></Reveal>
            <Reveal delay={120} className="mt-6"><FormEmbed /></Reveal>
            <p className="mt-4 text-sm text-slate-600">
              We will use this to contact you about a Loop walkthrough only. We will not share it. We will reply on WhatsApp or email within one working day.
              {W.privacyUrl && <> <a href={W.privacyUrl} className="underline underline-offset-4 text-[#2A0A5C] font-medium">See our Privacy Policy.</a></>}
            </p>
          </div>
        </section>

        {/* 8 — FAQ */}
        <section className="py-14 sm:py-20" style={{ background: TINT }} aria-labelledby="faq-h">
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            <Reveal><h2 id="faq-h" className="text-2xl sm:text-3xl font-bold text-[#2A0A5C]">Frequently Asked Questions.</h2></Reveal>
            <div className="mt-8 space-y-3">
              {FAQS.map((f, i) => (
                <Reveal key={f.q} delay={Math.min(i, 4) * 60}>
                <details
                  className="group rounded-xl bg-white border border-[#2A0A5C]/10 open:shadow-sm"
                  onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) track('faq_open', { question: f.q }); }}
                >
                  <summary className="cursor-pointer list-none flex items-center justify-between gap-4 px-5 py-4 font-semibold text-[#2A0A5C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B679F5] rounded-xl">
                    {f.q}
                    <span className="text-xl leading-none transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <p className="px-5 pb-5 text-slate-600 text-sm leading-relaxed">{f.a}</p>
                </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 9 — Final CTA */}
        <section className="relative overflow-hidden bg-[#2A0A5C] text-white py-14 sm:py-20" aria-labelledby="final-h">
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(60% 80% at 15% 100%, rgba(182,121,245,0.3), transparent 70%)' }} />
          <div className={`relative max-w-6xl mx-auto px-4 sm:px-6 grid gap-8 items-center ${ctaPhoto ? 'md:grid-cols-2' : ''}`}>
            <Reveal className={ctaPhoto ? '' : 'max-w-2xl'}>
              <h2 id="final-h" className="text-2xl sm:text-3xl font-bold">See What Loop Can Do for Your School.</h2>
              <p className="mt-4 text-white/85">Explore a focused approach to entrance-exam leaderboards and scholarship CBT logistics.</p>
              <p className="mt-2 text-white/85">Request a walkthrough to see the current Loop build.</p>
              <div className="mt-7 flex flex-col items-start gap-4">
                <Cta location="final" arrow className="h-12 px-6 text-base">Request a Walkthrough</Cta>
                {waLink() && <WhatsAppLink className="text-sm text-white/90">Have a question first? Chat with us on WhatsApp.</WhatsAppLink>}
              </div>
            </Reveal>
            {ctaPhoto && <Reveal delay={150}><Photo image={IMG.peopleCta} className="max-h-[360px]" /></Reveal>}
          </div>
        </section>
      </main>

      {/* 10 — Footer */}
      <footer className="bg-white border-t border-slate-200 pt-10 pb-28 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid gap-8 md:grid-cols-2">
          <div>
            <img src="/brand/loop-logo.png" alt="Loop" width={86} height={32} loading="lazy" className="h-8 w-auto" />
            <p className="mt-3 text-sm text-slate-600">An examination-focused digital solution by KD Squares.</p>
            {W.legalName && <p className="mt-1 text-sm text-slate-500">{W.legalName}</p>}
          </div>
          <div className="text-sm text-slate-600 space-y-1.5">
            <p className="font-semibold text-[#2A0A5C]">Contact</p>
            <p>{W.address}</p>
            <p><a href={W.website} className="underline underline-offset-4 hover:no-underline">{W.website}</a></p>
            {W.phone && <p>Phone: <a href={`tel:${W.phone.replace(/\s/g, '')}`} className="underline underline-offset-4">{W.phone}</a></p>}
            {W.whatsappNumber && <p>WhatsApp: <a href={waLink()} target="_blank" rel="noopener noreferrer" onClick={() => track('whatsapp_click', { location: 'footer' })} className="underline underline-offset-4">+{W.whatsappNumber.replace(/\D/g, '')}</a></p>}
            {W.email && <p>Email: <a href={`mailto:${W.email}`} className="underline underline-offset-4">{W.email}</a></p>}
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between text-sm text-slate-500">
          <span>&copy; 2026 Loop. All rights reserved.</span>
          <span className="flex gap-5">
            {W.privacyUrl && <a href={W.privacyUrl} className="hover:text-[#2A0A5C] underline underline-offset-4">Privacy Policy</a>}
            {W.termsUrl && <a href={W.termsUrl} className="hover:text-[#2A0A5C] underline underline-offset-4">Terms of Service</a>}
          </span>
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
