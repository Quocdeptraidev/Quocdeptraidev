export const THEMES = {
  light: {
    mode: 'light',
    cardBg: '#fbf6e9',
    cardBgAlt: '#f5edd9',
    cardBorder: '#dfd2b8',
    innerBg: '#f2e8d2',
    innerBorder: '#e2d4b7',
    pinboardFrame: '#755336',
    pinboardFrameBorder: '#8f6848',
    pinboardSurface: '#e8d8bc',
    pinboardNote: '#fbf6e9',
    pinboardNoteBorder: '#d8c5a3',
    pinboardHeader: '#5e4129',
    pinboardHeaderText: '#fbf6e9',
    textPrimary: '#3f4b37',
    textSecondary: '#5c6852',
    textMuted: '#7e8972',
    onAccent: '#fbf6e9',
    accents: {
      pine: '#4f6642',
      sun: '#9c6d27',
      terracotta: '#a95a33',
      hydrangea: '#6f9bc4',
      lavender: '#9c82c7',
    },
    windowSkyTop: '#d7e6cf',
    windowSkyBottom: '#f7ead2',
    windowHillBack: '#8fa680',
    windowHillFront: '#536b4b',
    windowCelestial: '#e8b658',
    windowGlow: 'rgba(232, 182, 88, 0.35)',
    halftoneBg: '#f0e5cd',
    halftoneDot: '#3f4b37',
    halftoneAccent: '#4f6642',
    contrib: ['#e9dfc7', '#c5d6b6', '#92b27d', '#62864f', '#3c5931'],
    streakOutline: '#a95a33',
    barTrack: '#e7dcbf',
    shadow: 'rgba(83, 96, 70, 0.14)',
  },
  dark: {
    mode: 'dark',
    cardBg: '#1b242e',
    cardBgAlt: '#212c38',
    cardBorder: '#314050',
    innerBg: '#25313e',
    innerBorder: '#364758',
    pinboardFrame: '#3e2f23',
    pinboardFrameBorder: '#584333',
    pinboardSurface: '#242d37',
    pinboardNote: '#1c252f',
    pinboardNoteBorder: '#384655',
    pinboardHeader: '#2d2219',
    pinboardHeaderText: '#f4ecda',
    textPrimary: '#f4ecda',
    textSecondary: '#b6c4d1',
    textMuted: '#8899aa',
    onAccent: '#1b242e',
    accents: {
      pine: '#8ca87a',
      sun: '#ffcf86',
      terracotta: '#e69d73',
      hydrangea: '#8eb6d9',
      lavender: '#b49fd6',
    },
    windowSkyTop: '#131b26',
    windowSkyBottom: '#243546',
    windowHillBack: '#2d4136',
    windowHillFront: '#1d2d25',
    windowCelestial: '#ffdf9e',
    windowGlow: 'rgba(255, 207, 134, 0.28)',
    halftoneBg: '#141c24',
    halftoneDot: '#f4ecda',
    halftoneAccent: '#ffcf86',
    contrib: ['#24303d', '#354f3d', '#547a54', '#8fb170', '#ffcf86'],
    streakOutline: '#ffcf86',
    barTrack: '#2a3745',
    shadow: 'rgba(5, 10, 16, 0.38)',
  },
};

export const FONT_DISPLAY = `'Nunito', 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif`;
export const FONT_MONO = `'JetBrains Mono', 'Cascadia Code', 'Fira Code', ui-monospace, SFMono-Regular, monospace`;

export const LANG_COLORS = {
  TypeScript: '#3178c6',
  JavaScript: '#d9b53b',
  Python: '#4b8bbe',
  HTML: '#d96b43',
  CSS: '#6f9bc4',
  SCSS: '#c9769d',
  Vue: '#53a67c',
  Rust: '#c77a52',
  Go: '#55a9c9',
  Java: '#c4744b',
  Shell: '#8ca87a',
  Other: '#8f998a',
};

export function escXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function wrapLines(text, maxChars, maxLines = 2) {
  const words = String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }

  if (lines.length < maxLines && current) {
    const consumedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const remaining = words.slice(consumedWords).join(' ');
    if (remaining.length > maxChars) {
      lines.push(`${remaining.slice(0, maxChars - 1).trimEnd()}…`);
    } else if (remaining) {
      lines.push(remaining);
    }
  }

  return lines.slice(0, maxLines);
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!y || !m || !d) return isoDate;
  return `${months[m - 1]} ${d}, ${y}`;
}
