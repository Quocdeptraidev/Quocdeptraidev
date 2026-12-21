import * as simpleIcons from 'simple-icons';

const SLUG_TO_EXPORT = new Map();
for (const value of Object.values(simpleIcons)) {
  if (value && typeof value === 'object' && 'slug' in value && 'path' in value) {
    SLUG_TO_EXPORT.set(value.slug.toLowerCase(), value);
  }
}

const CUSTOM_ICONS = {
  zustand: {
    type: 'stroke',
    content: `
      <circle cx="8" cy="7" r="2.2" />
      <circle cx="16" cy="7" r="2.2" />
      <circle cx="12" cy="13" r="6.2" />
      <circle cx="9.8" cy="11.8" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="14.2" cy="11.8" r="0.8" fill="currentColor" stroke="none" />
      <path d="M10.4 15.2c.9.9 2.3.9 3.2 0" />
    `,
  },
  linkedin: {
    type: 'fill',
    path: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  },
  globe: {
    type: 'stroke',
    content: `
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" />
    `,
  },
  code: {
    type: 'stroke',
    content: `
      <path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 5l-3 14" />
    `,
  },
};

export function renderIconSvg(slug, x, y, size, color) {
  const key = String(slug ?? '').toLowerCase();
  const custom = CUSTOM_ICONS[key];
  const scale = size / 24;

  if (custom) {
    if (custom.type === 'fill') {
      return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${custom.path}" fill="${color}"/></g>`;
    }
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" color="${color}">${custom.content}</g>`;
  }

  const icon = SLUG_TO_EXPORT.get(key);
  if (icon) {
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${color}"/></g>`;
  }

  const fallback = CUSTOM_ICONS.code;
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${fallback.content}</g>`;
}
