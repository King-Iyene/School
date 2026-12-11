/**
 * Generates src/darkTheme.css — dark-mode versions of the hard-coded light Tailwind colour classes
 * (bg-white, bg-slate-100, text-slate-700, bg-blue-50, border-red-200 ...) that pages use directly.
 * Those classes don't react to the `.dark` class on their own, which is what left white panels,
 * invisible buttons and dark-on-dark text in dark mode.
 *
 * Run:  node scripts/gen-dark-theme.cjs
 * Notes: screen only (printing keeps the light classes); skips elements that opt out with
 * `.force-light` (public pages) or that already carry their own `dark:` classes.
 */
const fs = require('fs');
const path = require('path');
const colors = require('tailwindcss/colors');

const EXCL = ':not(.force-light *):not([class*="dark:"])';
const out = [];
const add = (sel, decl) => out.push(`.dark ${sel}${EXCL}{${decl}}`);
const esc = (cls) => cls.replace(/[:/]/g, '\\$&');
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ');

// ---- neutrals ------------------------------------------------------------------------------
const NEUTRALS = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
add('.bg-white:not(.rounded-full)', 'background-color:var(--app-surface)');
for (const n of NEUTRALS) {
  add(`.bg-${n}-50`, 'background-color:var(--app-surface-alt)');
  add(`.bg-${n}-100`, 'background-color:var(--app-surface-alt)');
  add(`.bg-${n}-200`, 'background-color:var(--app-border)');
  add(`.bg-${n}-300`, 'background-color:#3d444d');
  add(`.bg-${n}-800`, 'background-color:#30363d');
  add(`.bg-${n}-900`, 'background-color:#30363d');
  for (const s of [900, 800, 700]) add(`.text-${n}-${s}`, 'color:var(--app-text)');
  for (const s of [600, 500]) add(`.text-${n}-${s}`, 'color:var(--app-text-muted)');
  for (const s of [100, 200, 300]) {
    add(`.border-${n}-${s}`, 'border-color:var(--app-border)');
    add(`.divide-${n}-${s} > :not([hidden]) ~ :not([hidden])`, 'border-color:var(--app-border)');
  }
  // hover / focus states
  for (const s of [50, 100]) add(`.${esc(`hover:bg-${n}-${s}`)}:hover`, 'background-color:var(--app-border)');
  add(`.${esc(`hover:bg-${n}-200`)}:hover`, 'background-color:#3d444d');
  for (const s of [700, 800]) add(`.${esc(`hover:bg-${n}-${s}`)}:hover`, 'background-color:#3d444d');
  for (const s of [900, 800, 700]) add(`.${esc(`hover:text-${n}-${s}`)}:hover`, 'color:var(--app-text)');
}
add('.hover\\:bg-white:hover', 'background-color:var(--app-surface-alt)');

// ---- coloured families ---------------------------------------------------------------------
const FAMILIES = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];
for (const f of FAMILIES) {
  const rgb = hexRgb(colors[f][500]);
  const c400 = colors[f][400], c300 = colors[f][300];
  add(`.bg-${f}-50`, `background-color:rgb(${rgb} / .10)`);
  add(`.bg-${f}-100`, `background-color:rgb(${rgb} / .16)`);
  add(`.bg-${f}-200`, `background-color:rgb(${rgb} / .24)`);
  for (const s of [500, 600, 700]) add(`.text-${f}-${s}`, `color:${c400}`);
  for (const s of [800, 900]) add(`.text-${f}-${s}`, `color:${c300}`);
  for (const s of [100, 200, 300]) add(`.border-${f}-${s}`, `border-color:rgb(${rgb} / .32)`);
  add(`.${esc(`hover:bg-${f}-50`)}:hover`, `background-color:rgb(${rgb} / .16)`);
  add(`.${esc(`hover:bg-${f}-100`)}:hover`, `background-color:rgb(${rgb} / .24)`);
  for (const s of [600, 700]) add(`.${esc(`hover:text-${f}-${s}`)}:hover`, `color:${c300}`);
}
// emerald follows the app theme (see src/lib/accentScale.ts), so use its CSS variables
add('.bg-emerald-50', 'background-color:rgb(var(--ac-500) / .12)');
add('.bg-emerald-100', 'background-color:rgb(var(--ac-500) / .18)');
add('.bg-emerald-200', 'background-color:rgb(var(--ac-500) / .26)');
for (const s of [500, 600, 700]) add(`.text-emerald-${s}`, 'color:rgb(var(--ac-400))');
for (const s of [800, 900]) add(`.text-emerald-${s}`, 'color:rgb(var(--ac-300))');
for (const s of [100, 200, 300]) add(`.border-emerald-${s}`, 'border-color:rgb(var(--ac-500) / .35)');
add(`.${esc('hover:bg-emerald-50')}:hover`, 'background-color:rgb(var(--ac-500) / .2)');
add(`.${esc('hover:bg-emerald-100')}:hover`, 'background-color:rgb(var(--ac-500) / .28)');
for (const s of [600, 700]) add(`.${esc(`hover:text-emerald-${s}`)}:hover`, 'color:rgb(var(--ac-300))');

// ---- translucent whites, disabled states, gradients ----------------------------------------
for (const a of [50, 60, 70, 80, 90, 95]) {
  add(`.${esc(`bg-white/${a}`)}`, `background-color:color-mix(in srgb, var(--app-surface) ${a}%, transparent)`);
}
for (const n of NEUTRALS) {
  add(`.${esc(`disabled:bg-${n}-100`)}:disabled`, 'background-color:var(--app-surface-alt)');
  add(`.${esc(`disabled:bg-${n}-50`)}:disabled`, 'background-color:var(--app-surface-alt)');
  add(`.${esc(`hover:bg-${n}-300`)}:hover`, 'background-color:#4a525c');
}
for (const f of FAMILIES) {
  const rgb = hexRgb(colors[f][500]);
  add(`.${esc(`hover:bg-${f}-200`)}:hover`, `background-color:rgb(${rgb} / .3)`);
  add(`.${esc(`bg-${f}-50/30`)}`, `background-color:rgb(${rgb} / .06)`);
  add(`.${esc(`bg-${f}-50/50`)}`, `background-color:rgb(${rgb} / .08)`);
}
add('.bg-emerald-200', 'background-color:rgb(var(--ac-500) / .26)');
add(`.${esc('hover:bg-emerald-200')}:hover`, 'background-color:rgb(var(--ac-500) / .34)');

const gradVal = (name) => {
  if (name === 'white') return 'var(--app-surface)';
  const [fam, shade] = name.split('-');
  if (NEUTRALS.includes(fam)) return +shade >= 200 ? 'var(--app-border)' : 'var(--app-surface-alt)';
  if (fam === 'emerald') return 'rgb(var(--ac-500) / .14)';
  if (fam === 'teal') return 'rgb(var(--tc-500) / .14)';
  return `rgb(${hexRgb(colors[fam][500])} / .14)`;
};
const gradNames = ['white'];
for (const fam of [...NEUTRALS, 'emerald', ...FAMILIES]) for (const sh of [50, 100, 200]) gradNames.push(`${fam}-${sh}`);
for (const nm of gradNames) add(`.from-${nm}`, `--tw-gradient-from:${gradVal(nm)};--tw-gradient-to:transparent;--tw-gradient-stops:var(--tw-gradient-from),var(--tw-gradient-to)`);
for (const nm of gradNames) add(`.via-${nm}`, `--tw-gradient-stops:var(--tw-gradient-from),${gradVal(nm)},var(--tw-gradient-to)`);
for (const nm of gradNames) add(`.to-${nm}`, `--tw-gradient-to:${gradVal(nm)}`);

const css = `/* GENERATED by scripts/gen-dark-theme.cjs — do not edit by hand. */
@media screen {
${out.map((r) => '  ' + r).join('\n')}

  /* White text on the (light-violet) primary colour is hard to read in dark mode */
  .dark .bg-app-primary.text-white,
  .dark .bg-app-primary .text-white,
  .dark .bg-emerald-500.text-white,
  .dark .bg-emerald-600.text-white,
  .dark .bg-emerald-500 .text-white,
  .dark .bg-emerald-600 .text-white { color: var(--app-on-primary); }
}
`;
fs.writeFileSync(path.join(__dirname, '../src/darkTheme.css'), css);
console.log('rules:', out.length);
