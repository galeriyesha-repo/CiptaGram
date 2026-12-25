import type { BrandProfile } from '../types';

export const CURATED_GOOGLE_FONTS: Array<{ name: string; category: string }> = [
  { name: 'Bricolage Grotesque', category: 'Display Sans' },
  { name: 'Plus Jakarta Sans', category: 'Neo-Grotesque Sans' },
  { name: 'Outfit', category: 'Geometric Sans' },
  { name: 'Manrope', category: 'Clean Sans' },
  { name: 'DM Sans', category: 'Geometric Sans' },
  { name: 'Urbanist', category: 'Modern Sans' },
  { name: 'Space Grotesk', category: 'Tech / SaaS Display' },
  { name: 'Syne', category: 'Creative / Web3 Display' },
  { name: 'Sora', category: 'AI / Fintech Display' },
  { name: 'Barlow Condensed', category: 'Condensed Display' },
  { name: 'Oswald', category: 'Bold Condensed' },
  { name: 'Archivo', category: 'Editorial Sans' },
  { name: 'Playfair Display', category: 'Luxury Serif' },
  { name: 'Fraunces', category: 'Warm Serif' },
  { name: 'Cormorant Garamond', category: 'Editorial Serif' },
  { name: 'Lora', category: 'Readable Serif' },
  { name: 'Source Serif 4', category: 'Classic Serif' },
  { name: 'Poppins', category: 'Friendly Geometric' },
  { name: 'Montserrat', category: 'Commercial Sans' },
  { name: 'JetBrains Mono', category: 'Monospace' },
  { name: 'IBM Plex Mono', category: 'Monospace' },
  { name: 'Space Mono', category: 'Monospace' },
];

const FALLBACK_DISPLAY = 'Bricolage Grotesque';
const FALLBACK_BODY = 'Plus Jakarta Sans';
const FALLBACK_MONO = 'JetBrains Mono';

function toGoogleFontFamilyParam(fontName: string): string {
  const safe = fontName.trim().replace(/[^a-zA-Z0-9\s-]/g, '');
  if (!safe) return '';
  return `family=${safe.replace(/\s+/g, '+')}:wght@400;500;600;700`;
}

/**
 * Dynamically loads the active brand's fonts from Google Fonts and updates
 * global CSS variables so headings, body text, live preview, and Remotion canvas
 * all update immediately when the user switches fonts.
 */
export function applyBrandFonts(brand: BrandProfile | null): Promise<void> {
  const primary = brand?.primaryFont?.trim() || FALLBACK_DISPLAY;
  const secondary = brand?.secondaryFont?.trim() || FALLBACK_BODY;
  const support = brand?.supportFont?.trim() || FALLBACK_MONO;

  const root = document.documentElement;
  root.style.setProperty('--font-display', `"${primary}", ui-sans-serif, system-ui, sans-serif`);
  root.style.setProperty('--font-sans', `"${secondary}", ui-sans-serif, system-ui, sans-serif`);
  root.style.setProperty('--font-mono', `"${support}", ui-monospace, SFMono-Regular, monospace`);

  const BUNDLED_LOCAL_FONTS = new Set([
    'bricolage grotesque',
    'plus jakarta sans',
    'jetbrains mono',
    'space grotesk',
    'sora',
    'syne',
    'playfair display',
  ]);

  const remoteFamilies = Array.from(new Set([primary, secondary, support]))
    .filter((f) => !BUNDLED_LOCAL_FONTS.has(f.toLowerCase()))
    .map(toGoogleFontFamilyParam)
    .filter(Boolean);

  if (remoteFamilies.length === 0) {
    if ('fonts' in document) {
      return Promise.allSettled([
        document.fonts.load(`700 28px "${primary}"`),
        document.fonts.load(`400 16px "${secondary}"`),
        document.fonts.load(`500 14px "${support}"`),
      ]).then(() => undefined);
    }
    return Promise.resolve();
  }

  const href = `https://fonts.googleapis.com/css2?${remoteFamilies.join('&')}&display=swap`;
  const linkId = 'ciptagram-dynamic-brand-fonts';
  let link = document.getElementById(linkId) as HTMLLinkElement | null;

  if (!link) {
    link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }

  if (link.href !== href) {
    link.href = href;
  }

  return new Promise((resolve) => {
    const finish = () => {
      if ('fonts' in document) {
        Promise.allSettled([
          document.fonts.load(`700 28px "${primary}"`),
          document.fonts.load(`400 16px "${secondary}"`),
          document.fonts.load(`500 14px "${support}"`),
        ]).finally(() => resolve());
      } else {
        resolve();
      }
    };
    if (link?.sheet) {
      finish();
    } else {
      link?.addEventListener('load', finish, { once: true });
      link?.addEventListener('error', () => resolve(), { once: true });
      setTimeout(finish, 900);
    }
  });
}
