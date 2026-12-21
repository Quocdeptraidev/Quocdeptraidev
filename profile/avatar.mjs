import fs from 'node:fs/promises';
import sharp from 'sharp';
import { FONT_MONO } from './themes.mjs';

/**
 * Converts a portrait image into a cozy artistic Halftone Dot matrix (circular dots sized by luminance).
 * Automatically adapts dark-on-cream (light mode) vs warm-glow-on-night (dark mode) so facial features stay crisp.
 */
export async function buildAvatarPanel(avatarConfig, repoRoot, theme, box) {
  const { x, y, width, height } = box;
  const fullPath = `${repoRoot}/${avatarConfig.path}`;

  let exists = false;
  try {
    await fs.access(fullPath);
    exists = true;
  } catch {
    exists = false;
  }

  if (!exists) {
    return buildDaLatWindowFallback(theme, box);
  }

  const grid = Math.max(24, Math.min(44, avatarConfig.gridSize ?? 36));
  const contrast = avatarConfig.contrast ?? 1.22;
  const cropTopBias = avatarConfig.cropTopBias ?? 0.25;

  const meta = await sharp(fullPath).metadata();
  const srcW = meta.width ?? 512;
  const srcH = meta.height ?? 512;
  const side = Math.min(srcW, srcH);
  const left = Math.max(0, Math.round((srcW - side) / 2));
  const top = Math.max(0, Math.min(srcH - side, Math.round((srcH - side) * cropTopBias)));

  const { data } = await sharp(fullPath)
    .extract({ left, top, width: side, height: side })
    .resize(grid, grid, { fit: 'cover', kernel: 'lanczos3' })
    .grayscale()
    .normalize()
    .linear(contrast, -(128 * (contrast - 1)))
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Detect background brightness from image border pixels to keep plain backgrounds clean
  let borderSum = 0;
  let borderCount = 0;
  for (let r = 0; r < grid; r += 1) {
    for (let c = 0; c < grid; c += 1) {
      if (r === 0 || r === grid - 1 || c === 0 || c === grid - 1) {
        borderSum += data[r * grid + c];
        borderCount += 1;
      }
    }
  }
  const avgBorder = borderSum / Math.max(1, borderCount);
  const hasLightBackdrop = avgBorder > 185;

  const pad = 16;
  const innerX = x + pad;
  const innerY = y + pad;
  const innerSize = Math.min(width, height) - pad * 2;
  const cell = innerSize / grid;
  const maxR = cell * 0.48;
  const center = (grid - 1) / 2;

  const dots = [];
  for (let r = 0; r < grid; r += 1) {
    for (let c = 0; c < grid; c += 1) {
      const lum = data[r * grid + c] / 255; // 0 = dark, 1 = bright

      // Drop near-white plain background cleanly when photo has a light background
      if (hasLightBackdrop && lum > 0.91) continue;

      // Light mode: darker pixels = bigger ink dots on cream paper (risograph woodcut look)
      // Dark mode: brighter face highlights = bigger warm lantern dots on night sky
      const intensity = theme.mode === 'light' ? 1 - lum : hasLightBackdrop ? 1 - lum * 0.88 : lum;
      if (intensity < 0.09) continue;

      const radius = Math.max(0.75, Math.min(maxR, Math.pow(intensity, 0.92) * maxR));
      const cx = (innerX + (c + 0.5) * cell).toFixed(1);
      const cy = (innerY + (r + 0.5) * cell).toFixed(1);

      const dist = Math.hypot(c - center, r - center) / (grid * 0.72);
      const delay = (dist * 1.45).toFixed(2);
      const color =
        intensity > 0.72
          ? theme.halftoneDot
          : intensity > 0.42
            ? theme.halftoneAccent
            : theme.accents.pine;
      const opacity = Math.min(0.98, 0.35 + intensity * 0.65).toFixed(2);

      dots.push(
        `<circle class="ht-dot" cx="${cx}" cy="${cy}" r="${radius.toFixed(2)}" fill="${color}" fill-opacity="${opacity}" style="animation-delay:${delay}s"/>`,
      );
    }
  }

  return `
    <g>
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="22" fill="${theme.pinboardFrame}" stroke="${theme.pinboardFrameBorder}" stroke-width="2.5"/>
      <rect x="${x + 10}" y="${y + 10}" width="${width - 20}" height="${height - 20}" rx="15" fill="${theme.halftoneBg}"/>
      ${dots.join('')}
      <rect x="${x + 10}" y="${y + 10}" width="${width - 20}" height="${height - 20}" rx="15" fill="none" stroke="${theme.cardBorder}" stroke-opacity="0.45" stroke-width="1"/>
    </g>
  `;
}

/**
 * Fallback cozy Da Lat wooden window diorama when profile/avatar.jpg has not been added yet.
 */
function buildDaLatWindowFallback(theme, box) {
  const { x, y, width, height } = box;
  const ix = x + 12;
  const iy = y + 12;
  const iw = width - 24;
  const ih = height - 24;
  const clipId = `win-clip-${theme.mode}`;
  const skyId = `win-sky-${theme.mode}`;

  const fireflies =
    theme.mode === 'dark'
      ? `
        <circle class="ff ff1" cx="${ix + 58}" cy="${iy + 175}" r="2.6" fill="${theme.accents.sun}"/>
        <circle class="ff ff2" cx="${ix + 165}" cy="${iy + 148}" r="2.2" fill="${theme.accents.sun}"/>
        <circle class="ff ff3" cx="${ix + 215}" cy="${iy + 198}" r="2.8" fill="${theme.accents.terracotta}"/>
        <circle class="ff ff2" cx="${ix + 112}" cy="${iy + 218}" r="2.0" fill="${theme.accents.sun}"/>
      `
      : `
        <ellipse class="cloud-drift" cx="${ix + 82}" cy="${iy + 64}" rx="34" ry="12" fill="#ffffff" fill-opacity="0.72"/>
        <ellipse class="cloud-drift" cx="${ix + 106}" cy="${iy + 60}" rx="24" ry="11" fill="#ffffff" fill-opacity="0.82"/>
        <ellipse class="cloud-drift2" cx="${ix + 205}" cy="${iy + 94}" rx="28" ry="9" fill="#ffffff" fill-opacity="0.62"/>
      `;

  return `
    <defs>
      <clipPath id="${clipId}">
        <rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="14"/>
      </clipPath>
      <linearGradient id="${skyId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${theme.windowSkyTop}"/>
        <stop offset="100%" stop-color="${theme.windowSkyBottom}"/>
      </linearGradient>
    </defs>
    <g>
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="22" fill="${theme.pinboardFrame}" stroke="${theme.pinboardFrameBorder}" stroke-width="2.5"/>
      <g clip-path="url(#${clipId})">
        <rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="url(#${skyId})"/>
        <circle cx="${ix + iw - 62}" cy="${iy + 58}" r="42" fill="${theme.windowGlow}"/>
        <circle cx="${ix + iw - 62}" cy="${iy + 58}" r="22" fill="${theme.windowCelestial}"/>
        ${
          theme.mode === 'dark'
            ? `<circle cx="${ix + iw - 53}" cy="${iy + 52}" r="18" fill="${theme.windowSkyTop}"/>`
            : ''
        }
        ${fireflies}
        <path d="M ${ix} ${iy + ih - 82} Q ${ix + iw * 0.34} ${iy + ih - 134} ${ix + iw * 0.66} ${iy + ih - 94} T ${ix + iw} ${iy + ih - 110} L ${ix + iw} ${iy + ih} L ${ix} ${iy + ih} Z" fill="${theme.windowHillBack}"/>
        <path d="M ${ix} ${iy + ih - 50} Q ${ix + iw * 0.42} ${iy + ih - 88} ${ix + iw} ${iy + ih - 58} L ${ix + iw} ${iy + ih} L ${ix} ${iy + ih} Z" fill="${theme.windowHillFront}"/>
        <!-- Stylized Da Lat Pine Silhouettes -->
        <g fill="${theme.windowHillFront}" opacity="0.95">
          <polygon points="${ix + 48},${iy + ih - 118} ${ix + 24},${iy + ih - 45} ${ix + 72},${iy + ih - 45}"/>
          <polygon points="${ix + 48},${iy + ih - 138} ${ix + 30},${iy + ih - 82} ${ix + 66},${iy + ih - 82}"/>
          <polygon points="${ix + 226},${iy + ih - 112} ${ix + 202},${iy + ih - 40} ${ix + 250},${iy + ih - 40}"/>
          <polygon points="${ix + 226},${iy + ih - 132} ${ix + 208},${iy + ih - 78} ${ix + 244},${iy + ih - 78}"/>
        </g>
        <!-- Wooden Window Mullions -->
        <line x1="${ix + iw / 2}" y1="${iy}" x2="${ix + iw / 2}" y2="${iy + ih}" stroke="${theme.pinboardFrame}" stroke-width="5" stroke-opacity="0.55"/>
        <line x1="${ix}" y1="${iy + ih * 0.56}" x2="${ix + iw}" y2="${iy + ih * 0.56}" stroke="${theme.pinboardFrame}" stroke-width="5" stroke-opacity="0.55"/>
        <!-- Subtle Hint Pill -->
        <rect x="${ix + 28}" y="${iy + ih - 34}" width="${iw - 56}" height="24" rx="12" fill="${theme.cardBg}" fill-opacity="0.88"/>
        <text x="${ix + iw / 2}" y="${iy + ih - 18}" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" fill="${theme.textSecondary}">Add profile/avatar.jpg</text>
      </g>
    </g>
  `;
}
