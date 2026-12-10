/**
 * Builds a 50–900 colour scale from one brand colour.
 *
 * The portal's pages were written with Tailwind's `emerald-*` / `teal-*` classes as their accent
 * colour. tailwind.config.js points those two palettes at the CSS variables set here
 * (--ac-* from the primary colour, --tc-* from the secondary colour), so every page follows the
 * app theme (or the school's custom brand colour) instead of staying green.
 */

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

// How much of the brand colour is kept when mixed with white (<=500) or black (>500).
const WEIGHTS: Record<number, { toward: 'white' | 'black'; keep: number }> = {
  50: { toward: 'white', keep: 0.06 },
  100: { toward: 'white', keep: 0.12 },
  200: { toward: 'white', keep: 0.24 },
  300: { toward: 'white', keep: 0.42 },
  400: { toward: 'white', keep: 0.72 },
  500: { toward: 'white', keep: 1 },
  600: { toward: 'black', keep: 0.9 },
  700: { toward: 'black', keep: 0.78 },
  800: { toward: 'black', keep: 0.64 },
  900: { toward: 'black', keep: 0.5 },
};

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Returns { 50: '42 10 92', ... } as space-separated RGB channels, or null for an invalid colour. */
export function accentScale(hex: string): Record<number, string> | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const out: Record<number, string> = {};
  for (const step of SCALE_STEPS) {
    const { toward, keep } = WEIGHTS[step];
    const base = toward === 'white' ? 255 : 0;
    out[step] = rgb.map(c => Math.round(c * keep + base * (1 - keep))).join(' ');
  }
  return out;
}
