import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAvatarPanel } from './avatar.mjs';
import { renderIconSvg } from './icons.mjs';
import {
  escXml,
  FONT_DISPLAY,
  FONT_MONO,
  formatShortDate,
  LANG_COLORS,
  THEMES,
  wrapLines,
} from './themes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(REPO_ROOT, 'README.md');
const PREVIEW_PATH = path.join(REPO_ROOT, 'preview.html');

function createSampleGitHubData(username) {
  const weeks = [];
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 52 * 7 + 1);

  let total = 0;
  let longest = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (let w = 0; w < 52; w += 1) {
    const contributionDays = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + w * 7 + d);
      const iso = date.toISOString().slice(0, 10);

      // Deterministic pleasant pattern with a clear streak window around weeks 36-39
      const inStreak = w >= 36 && w <= 38 && !(w === 36 && d < 2) && !(w === 38 && d > 5);
      const wave = (Math.sin(w * 0.55 + d * 1.1) + Math.cos(w * 0.25 - d * 0.7) + 2) / 4;
      const count = inStreak ? 3 + ((w + d) % 7) : wave > 0.48 ? Math.floor(wave * 8) : 0;
      const level =
        count === 0
          ? 'NONE'
          : count <= 2
            ? 'FIRST_QUARTILE'
            : count <= 4
              ? 'SECOND_QUARTILE'
              : count <= 7
                ? 'THIRD_QUARTILE'
                : 'FOURTH_QUARTILE';

      total += count;
      if (count > 0) {
        if (run === 0) runStart = iso;
        run += 1;
        if (run > longest) {
          longest = run;
          longestStart = runStart;
          longestEnd = iso;
        }
      } else {
        run = 0;
        runStart = null;
      }

      contributionDays.push({ date: iso, contributionCount: count, contributionLevel: level });
    }
    weeks.push({ contributionDays });
  }

  return {
    isSample: true,
    fetchedAt: null,
    username,
    stats: {
      commits: 386,
      prs: 28,
      issues: 14,
      stars: 19,
      repos: 18,
      followers: 12,
    },
    languages: [
      { name: 'TypeScript', color: '#3178c6', percent: 52 },
      { name: 'JavaScript', color: '#d9b53b', percent: 18 },
      { name: 'Python', color: '#4b8bbe', percent: 13 },
      { name: 'CSS', color: '#6f9bc4', percent: 9 },
      { name: 'HTML', color: '#d96b43', percent: 5 },
      { name: 'Other', color: '#8f998a', percent: 3 },
    ],
    calendar: {
      totalContributions: total,
      startDate: weeks[0].contributionDays[0].date,
      endDate: weeks[51].contributionDays[6].date,
      weeks,
      streak: {
        current: 6,
        currentStart: weeks[51].contributionDays[0].date,
        currentEnd: weeks[51].contributionDays[5].date,
        longest,
        longestStart,
        longestEnd,
      },
    },
    repositories: [],
  };
}

function resolveProjects(config, ghData) {
  const repoMap = new Map(
    (ghData.repositories ?? []).map((repo) => [repo.name.toLowerCase(), repo]),
  );
  const picked = [];
  const used = new Set();

  for (const item of config.featuredProjects ?? []) {
    const key = item.repo.toLowerCase();
    const live = repoMap.get(key);
    used.add(key);
    picked.push({
      name: item.name,
      repo: item.repo,
      url: item.url || live?.url || `https://github.com/${config.username}/${item.repo}`,
      description: item.description || live?.description || 'Featured open-source project.',
      language: item.language || live?.language || 'TypeScript',
      stars: live?.stars ?? 0,
      tags: item.tags?.length ? item.tags.slice(0, 3) : (live?.topics ?? []).slice(0, 3),
    });
  }

  // Fill up to 4 cards automatically from public GitHub repos sorted by stars then recency
  const candidates = (ghData.repositories ?? [])
    .filter((repo) => !used.has(repo.name.toLowerCase()))
    .filter((repo) => repo.name.toLowerCase() !== config.username.toLowerCase())
    .sort((a, b) => b.stars - a.stars || String(b.pushedAt).localeCompare(String(a.pushedAt)));

  for (const repo of candidates) {
    if (picked.length >= 4) break;
    used.add(repo.name.toLowerCase());
    picked.push({
      name: repo.name,
      repo: repo.name,
      url: repo.url,
      description: repo.description || 'Public GitHub repository crafted with clean code.',
      language: repo.language || 'Code',
      stars: repo.stars ?? 0,
      tags: repo.topics?.length ? repo.topics.slice(0, 3) : [repo.language || 'Code', 'GitHub'],
    });
  }

  if (picked.length < 4 && config.fallbackFourthProject) {
    const fb = config.fallbackFourthProject;
    const live = repoMap.get(fb.repo.toLowerCase());
    picked.push({
      name: fb.name,
      repo: fb.repo,
      url: fb.url,
      description: fb.description,
      language: fb.language,
      stars: live?.stars ?? 0,
      tags: fb.tags.slice(0, 3),
    });
  }

  return picked.slice(0, 4);
}

function wrapSvg(width, height, styles, body, title) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escXml(title)}">
  <title>${escXml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    ${styles}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
    }
  </style>
  ${body}
</svg>
`;
}

function renderSampleBadge(theme, x, y, isSample) {
  if (!isSample) return '';
  return `
    <g>
      <rect x="${x}" y="${y}" width="84" height="22" rx="11" fill="${theme.innerBg}" stroke="${theme.accents.terracotta}" stroke-opacity="0.5" stroke-width="1"/>
      <text x="${x + 42}" y="${y + 14.5}" text-anchor="middle" font-family="${FONT_MONO}" font-size="10" font-weight="600" fill="${theme.accents.terracotta}">Sample data</text>
    </g>
  `;
}

async function renderHeaderCard(config, theme) {
  const W = 1280;
  const H = 370;
  const avatarMarkup = await buildAvatarPanel(config.avatar, REPO_ROOT, theme, {
    x: 34,
    y: 34,
    width: 302,
    height: 302,
  });

  const highlights = (config.highlights ?? []).slice(0, 3);
  const pillColors = [theme.accents.pine, theme.accents.sun, theme.accents.terracotta];
  let pillCursorX = 376;
  const pillsMarkup = highlights
    .map((label, idx) => {
      const pw = Math.max(122, label.length * 8.6 + 38);
      const px = pillCursorX;
      pillCursorX += pw + 12;
      const dotColor = pillColors[idx % pillColors.length];
      return `
        <g class="fade-up" style="animation-delay:${(0.45 + idx * 0.12).toFixed(2)}s">
          <rect x="${px}" y="274" width="${pw}" height="34" rx="17" fill="${theme.innerBg}" stroke="${theme.innerBorder}" stroke-width="1.2"/>
          <circle cx="${px + 18}" cy="291" r="4.5" fill="${dotColor}"/>
          <text x="${px + 31}" y="295.5" font-family="${FONT_MONO}" font-size="13" font-weight="600" fill="${theme.textPrimary}">${escXml(label)}</text>
        </g>
      `;
    })
    .join('');

  const ambientDots =
    theme.mode === 'dark'
      ? `
        <circle class="ff ff1" cx="1120" cy="84" r="3" fill="${theme.accents.sun}"/>
        <circle class="ff ff2" cx="1186" cy="138" r="2.2" fill="${theme.accents.sun}"/>
        <circle class="ff ff3" cx="1042" cy="122" r="2.4" fill="${theme.accents.terracotta}"/>
        <circle class="ff ff1" cx="1218" cy="212" r="2.6" fill="${theme.accents.pine}"/>
      `
      : `
        <circle class="ff ff1" cx="1142" cy="88" r="3.2" fill="${theme.accents.sun}" fill-opacity="0.45"/>
        <circle class="ff ff2" cx="1205" cy="142" r="2.5" fill="${theme.accents.pine}" fill-opacity="0.38"/>
        <circle class="ff ff3" cx="1064" cy="116" r="2.4" fill="${theme.accents.terracotta}" fill-opacity="0.35"/>
      `;

  const styles = `
    .ht-dot {
      transform-box: fill-box;
      transform-origin: center;
      animation: dotRipple 12s ease-in-out infinite;
    }
    @keyframes dotRipple {
      0%, 72%, 100% { transform: scale(1); opacity: 1; }
      82% { transform: scale(0.18); opacity: 0.15; }
      92% { transform: scale(1.1); opacity: 1; }
    }
    .pulse-dot { animation: pulse 2.6s ease-in-out infinite; }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.35; }
    }
    .underline-draw {
      stroke-dasharray: 290;
      stroke-dashoffset: 0;
      animation: drawLine 12s ease-in-out infinite;
    }
    @keyframes drawLine {
      0%, 74%, 100% { stroke-dashoffset: 0; }
      82% { stroke-dashoffset: 290; }
      94% { stroke-dashoffset: 0; }
    }
    .fade-up { animation: gentlePulse 12s ease-in-out infinite; }
    @keyframes gentlePulse {
      0%, 76%, 100% { opacity: 1; }
      84% { opacity: 0.45; }
      95% { opacity: 1; }
    }
    .ff { animation: floatFirefly 6.5s ease-in-out infinite; }
    .ff2 { animation-delay: 1.7s; animation-duration: 7.8s; }
    .ff3 { animation-delay: 3.1s; animation-duration: 5.9s; }
    @keyframes floatFirefly {
      0%, 100% { transform: translate(0, 0); opacity: 0.85; }
      50% { transform: translate(6px, -10px); opacity: 0.25; }
    }
    .cloud-drift { animation: cloud 11s ease-in-out infinite; }
    .cloud-drift2 { animation: cloud 14s ease-in-out infinite reverse; }
    @keyframes cloud {
      0%, 100% { transform: translateX(0); }
      50% { transform: translateX(10px); }
    }
  `;

  const body = `
    <defs>
      <clipPath id="header-clip">
        <rect x="0" y="0" width="${W}" height="${H}" rx="22"/>
      </clipPath>
    </defs>
    <g clip-path="url(#header-clip)">
      <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="22" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
      <!-- Soft Da Lat mountain and pine silhouette backdrop on the right -->
      <path d="M 780 ${H} Q 930 278 1065 312 T ${W} 274 L ${W} ${H} Z" fill="${theme.accents.pine}" fill-opacity="${theme.mode === 'light' ? '0.09' : '0.13'}"/>
      <path d="M 920 ${H} Q 1085 304 ${W} 324 L ${W} ${H} Z" fill="${theme.accents.pine}" fill-opacity="${theme.mode === 'light' ? '0.14' : '0.2'}"/>
      <g fill="${theme.accents.pine}" fill-opacity="${theme.mode === 'light' ? '0.18' : '0.26'}">
        <polygon points="1165,248 1142,326 1188,326"/>
        <polygon points="1165,224 1147,286 1183,286"/>
        <polygon points="1218,266 1198,334 1238,334"/>
        <polygon points="1218,246 1203,298 1233,298"/>
      </g>
      ${ambientDots}

      ${avatarMarkup}

      <!-- Studio Location Pill -->
      <rect x="376" y="48" width="384" height="32" rx="16" fill="${theme.innerBg}" stroke="${theme.innerBorder}" stroke-width="1"/>
      <circle class="pulse-dot" cx="396" cy="64" r="5" fill="${theme.accents.pine}"/>
      <text x="411" y="68.5" font-family="${FONT_MONO}" font-size="12.5" font-weight="700" letter-spacing="0.9" fill="${theme.textSecondary}">${escXml(config.studioBadge)}</text>

      <!-- Display Name and Hand-drawn Accent Underline -->
      <text x="374" y="150" font-family="${FONT_DISPLAY}" font-size="56" font-weight="900" letter-spacing="1.2" fill="${theme.textPrimary}">${escXml(config.displayName)}</text>
      <path class="underline-draw" d="M 378 168 Q 515 162 664 169" fill="none" stroke="${theme.accents.terracotta}" stroke-width="4.5" stroke-linecap="round"/>

      <!-- Role and Craft Description -->
      <text x="376" y="212" font-family="${FONT_DISPLAY}" font-size="22" font-weight="700" fill="${theme.accents.pine}">${escXml(config.role)}</text>
      <text x="376" y="244" font-family="${FONT_DISPLAY}" font-size="16" font-weight="500" fill="${theme.textSecondary}">Crafting modular enterprise dashboards, smooth UI state &amp; cozy interactive 3D web experiences.</text>

      ${pillsMarkup}

      <!-- Subtle corner signature -->
      <text x="1244" y="58" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">@${escXml(config.username)}</text>
    </g>
  `;

  return wrapSvg(W, H, styles, body, `${config.displayName} — Cozy Da Lat Studio Header`);
}

function renderJournalCard(config, theme) {
  const W = 1280;
  const rows = (config.journal ?? []).slice(0, 4);
  const H = 88 + rows.length * 46 + 18;

  const styles = `
    .trail-line {
      stroke-dasharray: 220;
      stroke-dashoffset: 0;
      animation: drawTrail 13s ease-in-out infinite;
    }
    @keyframes drawTrail {
      0%, 75%, 100% { stroke-dashoffset: 0; }
      84% { stroke-dashoffset: 220; }
      95% { stroke-dashoffset: 0; }
    }
    .entry-row { animation: rowReveal 13s ease-in-out infinite; }
    @keyframes rowReveal {
      0%, 75%, 100% { opacity: 1; transform: translateX(0); }
      83% { opacity: 0.2; transform: translateX(-8px); }
      94% { opacity: 1; transform: translateX(0); }
    }
  `;

  const rowMarkup = rows
    .map((item, idx) => {
      const y = 94 + idx * 46;
      const accent = theme.accents[item.accent] ?? theme.accents.pine;
      const delay = (idx * 0.14).toFixed(2);
      return `
        <g class="entry-row" style="animation-delay:${delay}s">
          ${idx > 0 ? `<line x1="68" y1="${y - 23}" x2="${W - 36}" y2="${y - 23}" stroke="${theme.cardBorder}" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="3 5"/>` : ''}
          <circle cx="48" cy="${y}" r="6.5" fill="${accent}" stroke="${theme.cardBg}" stroke-width="2.5"/>
          <rect x="74" y="${y - 13}" width="66" height="24" rx="12" fill="${theme.innerBg}" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.2"/>
          <text x="107" y="${y + 3}" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${accent}">${escXml(item.tag)}</text>
          <text x="158" y="${y + 5}" font-family="${FONT_DISPLAY}" font-size="17" font-weight="600" fill="${theme.textPrimary}">${escXml(item.text)}</text>
          <text x="${W - 40}" y="${y + 4}" text-anchor="end" font-family="${FONT_MONO}" font-size="13" fill="${theme.textMuted}">${escXml(item.meta)}</text>
        </g>
      `;
    })
    .join('');

  const lineStartY = 94;
  const lineEndY = 94 + Math.max(0, rows.length - 1) * 46;

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <!-- Bookmark Ribbon -->
    <path d="M ${W - 76} 1 L ${W - 44} 1 L ${W - 44} 38 L ${W - 60} 28 L ${W - 76} 38 Z" fill="${theme.accents.terracotta}" fill-opacity="0.88"/>
    <text x="36" y="44" font-family="${FONT_MONO}" font-size="14" font-weight="700" letter-spacing="1.1" fill="${theme.accents.pine}">STUDIO JOURNAL · FIELD NOTES</text>
    <line x1="36" y1="60" x2="${W - 96}" y2="60" stroke="${theme.cardBorder}" stroke-width="1.2"/>
    <line class="trail-line" x1="48" y1="${lineStartY}" x2="48" y2="${lineEndY}" stroke="${theme.accents.pine}" stroke-opacity="0.45" stroke-width="2.5" stroke-dasharray="5 5"/>
    ${rowMarkup}
  `;

  return wrapSvg(W, H, styles, body, 'Studio Journal — About Nguyen Viet Quoc');
}

function renderPinboardCard(config, theme) {
  const W = 1280;
  const H = 318;
  const items = (config.stack ?? []).slice(0, 16);
  const cols = 8;
  const boardX = 20;
  const boardY = 56;
  const boardW = W - 40;
  const boardH = H - 76;
  const gapX = 14;
  const gapY = 16;
  const padX = 22;
  const padY = 20;
  const tileW = (boardW - padX * 2 - gapX * (cols - 1)) / cols;
  const tileH = (boardH - padY * 2 - gapY) / 2;

  const styles = `
    .pin-note {
      transform-box: fill-box;
      transform-origin: 50% 10%;
      animation: noteSway 14s ease-in-out infinite;
    }
    @keyframes noteSway {
      0%, 74%, 100% { transform: rotate(0deg); opacity: 1; }
      81% { transform: rotate(-3.5deg); opacity: 0.72; }
      89% { transform: rotate(2.2deg); opacity: 1; }
      95% { transform: rotate(0deg); opacity: 1; }
    }
  `;

  const tilesMarkup = items
    .map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const tx = boardX + padX + col * (tileW + gapX);
      const ty = boardY + padY + row * (tileH + gapY);
      const pinColor = theme.accents[item.pin] ?? theme.accents.terracotta;
      const iconSize = 30;
      const iconX = tx + (tileW - iconSize) / 2;
      const iconY = ty + 24;
      const delay = (idx * 0.08).toFixed(2);
      const iconColor = theme.mode === 'light' ? theme.textPrimary : theme.textPrimary;

      return `
        <g class="pin-note" style="animation-delay:${delay}s">
          <rect x="${(tx + 2).toFixed(1)}" y="${(ty + 4).toFixed(1)}" width="${tileW.toFixed(1)}" height="${tileH.toFixed(1)}" rx="12" fill="${theme.shadow}"/>
          <rect x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" width="${tileW.toFixed(1)}" height="${tileH.toFixed(1)}" rx="12" fill="${theme.pinboardNote}" stroke="${theme.pinboardNoteBorder}" stroke-width="1.4"/>
          <!-- Push Pin -->
          <circle cx="${(tx + tileW / 2).toFixed(1)}" cy="${(ty + 8).toFixed(1)}" r="5" fill="${pinColor}" stroke="${theme.pinboardNote}" stroke-width="1.5"/>
          <circle cx="${(tx + tileW / 2 - 1.4).toFixed(1)}" cy="${(ty + 6.6).toFixed(1)}" r="1.4" fill="#ffffff" fill-opacity="0.7"/>
          ${renderIconSvg(item.slug, iconX.toFixed(1), iconY.toFixed(1), iconSize, iconColor)}
          <text x="${(tx + tileW / 2).toFixed(1)}" y="${(ty + tileH - 15).toFixed(1)}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="13.5" font-weight="700" fill="${theme.textPrimary}">${escXml(item.name)}</text>
        </g>
      `;
    })
    .join('');

  const body = `
    <defs>
      <pattern id="cork-${theme.mode}" width="18" height="18" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="1" fill="${theme.pinboardFrame}" fill-opacity="0.16"/>
        <circle cx="13" cy="11" r="1.1" fill="${theme.pinboardFrame}" fill-opacity="0.12"/>
      </pattern>
    </defs>
    <!-- Wooden Bookshelf Frame -->
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="${theme.pinboardFrame}" stroke="${theme.pinboardFrameBorder}" stroke-width="2.5"/>
    <!-- Header Bar -->
    <rect x="20" y="14" width="290" height="30" rx="10" fill="${theme.pinboardHeader}"/>
    <text x="36" y="34" font-family="${FONT_MONO}" font-size="13.5" font-weight="700" letter-spacing="0.9" fill="${theme.pinboardHeaderText}">CORK PINBOARD · TECH STACK</text>
    <text x="${W - 26}" y="33" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.pinboardHeaderText}" fill-opacity="0.82">${items.length} tools pinned</text>
    <!-- Cork Surface -->
    <rect x="${boardX}" y="${boardY}" width="${boardW}" height="${boardH}" rx="14" fill="${theme.pinboardSurface}" stroke="${theme.pinboardFrameBorder}" stroke-width="1.5"/>
    <rect x="${boardX}" y="${boardY}" width="${boardW}" height="${boardH}" rx="14" fill="url(#cork-${theme.mode})"/>
    ${tilesMarkup}
  `;

  return wrapSvg(W, H, styles, body, 'Cork Pinboard — Tech Stack');
}

function renderStatsCard(ghData, theme) {
  const W = 630;
  const H = 296;
  const metrics = [
    { label: 'Commits', value: ghData.stats.commits, color: theme.accents.pine },
    { label: 'PRs', value: ghData.stats.prs, color: theme.accents.hydrangea },
    { label: 'Issues', value: ghData.stats.issues, color: theme.accents.lavender },
    { label: 'Stars', value: ghData.stats.stars, color: theme.accents.sun },
    { label: 'Repos', value: ghData.stats.repos, color: theme.accents.terracotta },
  ];

  const maxLog = Math.max(...metrics.map((m) => Math.log10(m.value + 1)), 1.5);
  const maxBlocks = 11;
  const blockW = 72;
  const blockH = 11;
  const blockGap = 4;
  const baseBottomY = 248;
  const startX = 48;
  const colGap = 44;

  const styles = `
    .stat-block {
      transform-box: fill-box;
      transform-origin: bottom center;
      animation: growBlock 12s ease-in-out infinite;
    }
    @keyframes growBlock {
      0%, 74%, 100% { transform: scaleY(1); opacity: 1; }
      82% { transform: scaleY(0.1); opacity: 0.15; }
      93% { transform: scaleY(1); opacity: 1; }
    }
  `;

  const columnsMarkup = metrics
    .map((metric, idx) => {
      const cx = startX + idx * (blockW + colGap);
      const ratio = metric.value === 0 ? 0.08 : Math.log10(metric.value + 1) / maxLog;
      const count = metric.value === 0 ? 1 : Math.max(2, Math.min(maxBlocks, Math.round(ratio * maxBlocks)));

      const blocks = [];
      for (let b = 0; b < count; b += 1) {
        const by = baseBottomY - (b + 1) * (blockH + blockGap);
        const shadeOpacity = (0.48 + (b / Math.max(1, count - 1)) * 0.52).toFixed(2);
        const delay = (idx * 0.12 + b * 0.045).toFixed(2);
        blocks.push(
          `<rect class="stat-block" x="${cx}" y="${by}" width="${blockW}" height="${blockH}" rx="4.5" fill="${metric.color}" fill-opacity="${shadeOpacity}" style="animation-delay:${delay}s"/>`,
        );
      }

      const topY = baseBottomY - count * (blockH + blockGap) - 10;
      return `
        <g>
          <!-- subtle track outline -->
          <rect x="${cx}" y="${baseBottomY - maxBlocks * (blockH + blockGap)}" width="${blockW}" height="${maxBlocks * (blockH + blockGap)}" rx="8" fill="${theme.barTrack}" fill-opacity="0.35"/>
          ${blocks.join('')}
          <text x="${cx + blockW / 2}" y="${topY}" text-anchor="middle" font-family="${FONT_MONO}" font-size="16" font-weight="800" fill="${theme.textPrimary}">${metric.value.toLocaleString('en-US')}</text>
          <text x="${cx + blockW / 2}" y="272" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="13.5" font-weight="700" fill="${theme.textSecondary}">${escXml(metric.label)}</text>
        </g>
      `;
    })
    .join('');

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <text x="30" y="42" font-family="${FONT_MONO}" font-size="14" font-weight="700" letter-spacing="0.9" fill="${theme.accents.pine}">STUDIO METRICS · GITHUB</text>
    ${renderSampleBadge(theme, W - 112, 24, ghData.isSample)}
    <line x1="30" y1="56" x2="${W - 30}" y2="56" stroke="${theme.cardBorder}" stroke-width="1.2"/>
    ${columnsMarkup}
  `;

  return wrapSvg(W, H, styles, body, 'GitHub Stats — Studio Metrics');
}

function renderLanguagesCard(ghData, theme) {
  const W = 630;
  const H = 296;
  const langs = (ghData.languages ?? []).slice(0, 6);
  const barX = 30;
  const barY = 74;
  const barW = W - 60;
  const barH = 18;

  const styles = `
    .lang-bar {
      transform-box: fill-box;
      transform-origin: left center;
      animation: slideBar 12s ease-in-out infinite;
    }
    @keyframes slideBar {
      0%, 74%, 100% { transform: scaleX(1); }
      83% { transform: scaleX(0.05); }
      95% { transform: scaleX(1); }
    }
  `;

  let segX = barX;
  const paletteAccents = [
    theme.accents.pine,
    theme.accents.terracotta,
    theme.accents.hydrangea,
    theme.accents.sun,
    theme.accents.lavender,
    theme.textMuted,
  ];

  const stackedSegments = langs
    .map((lang, idx) => {
      const w = Math.max(6, (lang.percent / 100) * barW);
      const x = segX;
      segX += w;
      const color = LANG_COLORS[lang.name] ?? lang.color ?? paletteAccents[idx % paletteAccents.length];
      return `<rect x="${x.toFixed(1)}" y="${barY}" width="${(w - 2).toFixed(1)}" height="${barH}" rx="4" fill="${color}"/>`;
    })
    .join('');

  const rowsMarkup = langs
    .map((lang, idx) => {
      const y = 122 + idx * 27;
      const color = LANG_COLORS[lang.name] ?? lang.color ?? paletteAccents[idx % paletteAccents.length];
      const trackX = 180;
      const trackW = 355;
      const fillW = Math.max(8, (lang.percent / 100) * trackW);
      const delay = (idx * 0.1).toFixed(2);
      return `
        <g>
          <circle cx="38" cy="${y - 4}" r="5.5" fill="${color}"/>
          <text x="54" y="${y}" font-family="${FONT_DISPLAY}" font-size="14.5" font-weight="700" fill="${theme.textPrimary}">${escXml(lang.name)}</text>
          <rect x="${trackX}" y="${y - 10}" width="${trackW}" height="10" rx="5" fill="${theme.barTrack}"/>
          <rect class="lang-bar" x="${trackX}" y="${y - 10}" width="${fillW.toFixed(1)}" height="10" rx="5" fill="${color}" style="animation-delay:${delay}s"/>
          <text x="${W - 30}" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="13.5" font-weight="700" fill="${theme.textSecondary}">${lang.percent}%</text>
        </g>
      `;
    })
    .join('');

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <text x="30" y="42" font-family="${FONT_MONO}" font-size="14" font-weight="700" letter-spacing="0.9" fill="${theme.accents.terracotta}">CRAFT PALETTE · LANGUAGES</text>
    ${renderSampleBadge(theme, W - 112, 24, ghData.isSample)}
    <line x1="30" y1="56" x2="${W - 30}" y2="56" stroke="${theme.cardBorder}" stroke-width="1.2"/>
    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="9" fill="${theme.barTrack}"/>
    <g class="lang-bar">${stackedSegments}</g>
    ${rowsMarkup}
  `;

  return wrapSvg(W, H, styles, body, 'Craft Palette — Top Languages');
}

function renderStreakCard(ghData, theme) {
  const W = 1280;
  const H = 266;
  const weeks = (ghData.calendar?.weeks ?? []).slice(-52);
  const streak = ghData.calendar?.streak ?? { current: 0, longest: 0 };

  const levelIdx = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };

  const gridX = 36;
  const gridY = 90;
  const cell = 13;
  const gap = 4;
  const step = cell + gap;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let lastMonth = -1;
  const monthLabels = [];
  const cells = [];

  let streakStep = 0;
  weeks.forEach((week, wIdx) => {
    const firstDay = week.contributionDays?.[0];
    if (firstDay?.date) {
      const month = Number(firstDay.date.slice(5, 7)) - 1;
      if (month !== lastMonth && wIdx < 50) {
        lastMonth = month;
        monthLabels.push(
          `<text x="${gridX + wIdx * step}" y="${gridY - 10}" font-family="${FONT_MONO}" font-size="11" fill="${theme.textMuted}">${monthNames[month]}</text>`,
        );
      }
    }

    (week.contributionDays ?? []).forEach((day, dIdx) => {
      const cx = gridX + wIdx * step;
      const cy = gridY + dIdx * step;
      const lvl = levelIdx[day.contributionLevel] ?? 0;
      const fill = theme.contrib[lvl] ?? theme.contrib[0];
      const inLongest =
        streak.longest > 0 &&
        streak.longestStart &&
        streak.longestEnd &&
        day.date >= streak.longestStart &&
        day.date <= streak.longestEnd;

      if (inLongest) {
        const delay = (streakStep * 0.08).toFixed(2);
        streakStep += 1;
        cells.push(
          `<rect class="streak-cell" x="${cx}" y="${cy}" width="${cell}" height="${cell}" rx="3.5" fill="${fill}" stroke="${theme.streakOutline}" stroke-width="1.6" style="animation-delay:${delay}s"/>`,
        );
      } else {
        cells.push(`<rect x="${cx}" y="${cy}" width="${cell}" height="${cell}" rx="3.5" fill="${fill}"/>`);
      }
    });
  });

  const statPanelX = 948;
  const statPanelW = 296;
  const statItems = [
    {
      title: 'TOTAL CONTRIBUTIONS',
      value: (ghData.calendar?.totalContributions ?? 0).toLocaleString('en-US'),
      sub: `${formatShortDate(ghData.calendar?.startDate)} – ${formatShortDate(ghData.calendar?.endDate)}`,
      color: theme.accents.pine,
    },
    {
      title: 'CURRENT STREAK',
      value: `${streak.current} ${streak.current === 1 ? 'day' : 'days'}`,
      sub: streak.current > 0 ? `${formatShortDate(streak.currentStart)} – ${formatShortDate(streak.currentEnd)}` : 'Ready for next commit',
      color: theme.accents.hydrangea,
    },
    {
      title: 'LONGEST STREAK',
      value: `${streak.longest} ${streak.longest === 1 ? 'day' : 'days'}`,
      sub: streak.longest > 0 ? `${formatShortDate(streak.longestStart)} – ${formatShortDate(streak.longestEnd)}` : '—',
      color: theme.accents.terracotta,
    },
  ];

  const statsMarkup = statItems
    .map((item, idx) => {
      const sy = 70 + idx * 60;
      return `
        <g>
          <rect x="${statPanelX}" y="${sy}" width="${statPanelW}" height="52" rx="12" fill="${theme.innerBg}" stroke="${theme.innerBorder}" stroke-width="1.1"/>
          <rect x="${statPanelX + 10}" y="${sy + 11}" width="4" height="30" rx="2" fill="${item.color}"/>
          <text x="${statPanelX + 24}" y="${sy + 21}" font-family="${FONT_MONO}" font-size="10.5" font-weight="700" letter-spacing="0.6" fill="${theme.textMuted}">${item.title}</text>
          <text x="${statPanelX + 24}" y="${sy + 41}" font-family="${FONT_MONO}" font-size="11" fill="${theme.textSecondary}">${escXml(item.sub)}</text>
          <text x="${statPanelX + statPanelW - 14}" y="${sy + 31}" text-anchor="end" font-family="${FONT_MONO}" font-size="18" font-weight="800" fill="${item.color}">${escXml(item.value)}</text>
        </g>
      `;
    })
    .join('');

  const legendMarkup = theme.contrib
    .map((c, idx) => `<rect x="${806 + idx * 18}" y="228" width="12" height="12" rx="3" fill="${c}"/>`)
    .join('');

  const styles = `
    .streak-cell {
      animation: streakGlow 11s ease-in-out infinite;
    }
    @keyframes streakGlow {
      0%, 70%, 100% { stroke-opacity: 1; fill-opacity: 1; }
      82% { stroke-opacity: 0.25; fill-opacity: 0.45; }
      92% { stroke-opacity: 1; fill-opacity: 1; }
    }
  `;

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <text x="36" y="42" font-family="${FONT_MONO}" font-size="14" font-weight="700" letter-spacing="0.9" fill="${theme.accents.pine}">CONTRIBUTION TRAIL · PAST 12 MONTHS</text>
    ${renderSampleBadge(theme, W - 118, 24, ghData.isSample)}
    <line x1="36" y1="56" x2="${W - 36}" y2="56" stroke="${theme.cardBorder}" stroke-width="1.2"/>
    ${monthLabels.join('')}
    ${cells.join('')}
    <text x="36" y="238" font-family="${FONT_MONO}" font-size="11.5" fill="${theme.textMuted}">Outlined cells highlight the longest contribution streak</text>
    <text x="794" y="238" text-anchor="end" font-family="${FONT_MONO}" font-size="11" fill="${theme.textMuted}">Less</text>
    ${legendMarkup}
    <text x="902" y="238" font-family="${FONT_MONO}" font-size="11" fill="${theme.textMuted}">More</text>
    ${statsMarkup}
  `;

  return wrapSvg(W, H, styles, body, 'Contribution Trail — 12 Month Activity & Streak');
}

function renderProjectsHeadingCard(theme) {
  const W = 1280;
  const H = 64;
  const dots = [
    theme.accents.pine,
    theme.accents.sun,
    theme.accents.terracotta,
    theme.accents.hydrangea,
    theme.accents.lavender,
  ];
  const decorativeDots = dots
    .map((c, idx) => `<circle cx="${W - 110 + idx * 18}" cy="32" r="5" fill="${c}"/>`)
    .join('');

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <text x="34" y="37" font-family="${FONT_MONO}" font-size="14.5" font-weight="700" letter-spacing="1" fill="${theme.accents.pine}">WORKSTATION SHOWCASE · FEATURED PROJECTS</text>
    <text x="530" y="37" font-family="${FONT_DISPLAY}" font-size="14" fill="${theme.textMuted}">Click any card to inspect the repository</text>
    ${decorativeDots}
  `;

  return wrapSvg(W, H, '', body, 'Featured Projects Header');
}

function renderProjectCard(project, index, theme) {
  const W = 630;
  const H = 192;
  const accents = [
    theme.accents.pine,
    theme.accents.terracotta,
    theme.accents.hydrangea,
    theme.accents.sun,
  ];
  const topAccent = accents[index % accents.length];
  const langColor = LANG_COLORS[project.language] ?? theme.accents.pine;
  const descLines = wrapLines(project.description, 64, 2);

  let tagX = 28;
  const tagsMarkup = (project.tags ?? [])
    .slice(0, 3)
    .map((tag) => {
      const tw = Math.max(66, tag.length * 7.8 + 22);
      const x = tagX;
      tagX += tw + 8;
      return `
        <rect x="${x}" y="138" width="${tw}" height="26" rx="13" fill="${theme.innerBg}" stroke="${theme.innerBorder}" stroke-width="1"/>
        <text x="${x + tw / 2}" y="155" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${theme.textSecondary}">${escXml(tag)}</text>
      `;
    })
    .join('');

  const starMarkup =
    project.stars > 0
      ? `<text x="${W - 28}" y="44" text-anchor="end" font-family="${FONT_MONO}" font-size="13" font-weight="700" fill="${theme.accents.sun}">★ ${project.stars}</text>`
      : `<text x="${W - 28}" y="44" text-anchor="end" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">OPEN ↗</text>`;

  const styles = `
    .accent-bar { animation: shimmerBar 11s ease-in-out infinite; animation-delay: ${(index * 0.35).toFixed(2)}s; }
    @keyframes shimmerBar {
      0%, 75%, 100% { opacity: 1; }
      85% { opacity: 0.45; }
      95% { opacity: 1; }
    }
  `;

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <rect class="accent-bar" x="28" y="14" width="64" height="5" rx="2.5" fill="${topAccent}"/>
    <text x="28" y="50" font-family="${FONT_DISPLAY}" font-size="21" font-weight="800" fill="${theme.textPrimary}">${escXml(project.name)}</text>
    ${starMarkup}
    <text x="28" y="84" font-family="${FONT_DISPLAY}" font-size="15" font-weight="500" fill="${theme.textSecondary}">${escXml(descLines[0] ?? '')}</text>
    ${descLines[1] ? `<text x="28" y="106" font-family="${FONT_DISPLAY}" font-size="15" font-weight="500" fill="${theme.textSecondary}">${escXml(descLines[1])}</text>` : ''}
    ${tagsMarkup}
    <circle cx="${W - 118}" cy="151" r="5" fill="${langColor}"/>
    <text x="${W - 107}" y="155" font-family="${FONT_MONO}" font-size="12.5" font-weight="600" fill="${theme.textSecondary}">${escXml(project.language)}</text>
  `;

  return wrapSvg(W, H, styles, body, `Project: ${project.name}`);
}

function renderLinkCard(link, index, theme) {
  const W = 304;
  const H = 78;
  const accent = theme.accents[link.accent] ?? theme.accents.pine;

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <rect x="14" y="15" width="48" height="48" rx="13" fill="${theme.innerBg}" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.2"/>
    ${renderIconSvg(link.slug, 26, 27, 24, accent)}
    <text x="76" y="37" font-family="${FONT_DISPLAY}" font-size="17" font-weight="800" fill="${theme.textPrimary}">${escXml(link.label)}</text>
    <text x="76" y="56" font-family="${FONT_MONO}" font-size="12" fill="${theme.textMuted}">${escXml(link.sub)}</text>
    <text x="${W - 20}" y="44" text-anchor="end" font-family="${FONT_MONO}" font-size="15" font-weight="700" fill="${accent}">↗</text>
  `;

  return wrapSvg(W, H, '', body, `${link.label} — ${link.sub}`);
}

function renderFooterCard(config, theme) {
  const W = 1280;
  const H = 104;

  const styles = `
    .steam {
      fill: none;
      stroke: ${theme.accents.terracotta};
      stroke-width: 2.2;
      stroke-linecap: round;
      animation: riseSteam 3.6s ease-in-out infinite;
    }
    .steam2 { animation-delay: 1.1s; stroke: ${theme.accents.sun}; }
    .steam3 { animation-delay: 2.2s; stroke: ${theme.accents.pine}; }
    @keyframes riseSteam {
      0% { transform: translateY(4px); opacity: 0; }
      40% { opacity: 0.85; }
      100% { transform: translateY(-9px); opacity: 0; }
    }
  `;

  const body = `
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="2"/>
    <!-- Animated Warm Tea Cup -->
    <g transform="translate(36, 20)">
      <path class="steam" d="M 14 22 Q 10 15 14 9"/>
      <path class="steam steam2" d="M 24 20 Q 28 13 24 7"/>
      <path class="steam steam3" d="M 34 22 Q 30 15 34 9"/>
      <path d="M 6 30 H 42 V 45 A 14 14 0 0 1 28 59 H 20 A 14 14 0 0 1 6 45 Z" fill="${theme.innerBg}" stroke="${theme.accents.pine}" stroke-width="2.4"/>
      <path d="M 42 35 H 47 A 6 6 0 0 1 47 47 H 42" fill="none" stroke="${theme.accents.pine}" stroke-width="2.4"/>
      <line x1="4" y1="63" x2="46" y2="63" stroke="${theme.accents.terracotta}" stroke-width="2.4" stroke-linecap="round"/>
    </g>
    <text x="114" y="48" font-family="${FONT_DISPLAY}" font-size="17" font-weight="800" fill="${theme.textPrimary}">Thanks for stopping by the studio.</text>
    <text x="114" y="72" font-family="${FONT_MONO}" font-size="13" fill="${theme.textSecondary}">${escXml(config.footerNote)}</text>
    <rect x="${W - 190}" y="34" width="154" height="36" rx="18" fill="${theme.innerBg}" stroke="${theme.innerBorder}" stroke-width="1.2"/>
    <text x="${W - 113}" y="56.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="12.5" font-weight="700" fill="${theme.accents.pine}">DA LAT · VI / EN</text>
  `;

  return wrapSvg(W, H, styles, body, 'Tea Corner Footer');
}

function validateSvg(name, svg) {
  if (!svg.startsWith('<?xml') || !svg.includes('<svg') || !svg.trim().endsWith('</svg>')) {
    throw new Error(`Invalid SVG envelope in ${name}`);
  }
  // Ensure no unescaped ampersands outside XML comments and standard entities
  const withoutComments = svg.replace(/<!--[\s\S]*?-->/g, '');
  const badAmp = withoutComments.match(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/);
  if (badAmp) {
    throw new Error(`Unescaped ampersand found in ${name}`);
  }
}

function pictureTag(cardBase, alt, widthAttr = '100%') {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${cardBase}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/${cardBase}-light.svg" />
  <img alt="${escXml(alt)}" src="./profile/cards/${cardBase}-light.svg" width="${widthAttr}" />
</picture>`;
}

function buildReadme(config, projects) {
  const projectLinks = projects
    .map(
      (project, idx) =>
        `<a href="${project.url}">\n${pictureTag(`project-${idx}`, `${project.name} — ${project.description}`, '49%')}\n</a>`,
    );

  const linkButtons = (config.links ?? [])
    .slice(0, 4)
    .map(
      (link, idx) =>
        `<a href="${link.url}">\n${pictureTag(`link-${idx}`, `${link.label} (${link.sub})`, '23.8%')}\n</a>`,
    );

  return `<!-- Auto-generated by profile/render.mjs — edit profile/config.json instead -->
<p align="center">
${pictureTag('header', `${config.displayName} — Cozy Da Lat Studio Header`, '100%')}
</p>

<p align="center">
${pictureTag('journal', 'Studio Journal — About Nguyen Viet Quoc', '100%')}
</p>

<p align="center">
${pictureTag('pinboard', 'Cork Pinboard — Tech Stack', '100%')}
</p>

<p align="center">
${pictureTag('stats', 'GitHub Studio Metrics', '49%')}
&nbsp;
${pictureTag('languages', 'Craft Palette — Top Languages', '49%')}
</p>

<p align="center">
${pictureTag('streak', 'Contribution Trail — Past 12 Months', '100%')}
</p>

<p align="center">
${pictureTag('projects-heading', 'Workstation Showcase — Featured Projects', '100%')}
</p>

<p align="center">
${projectLinks[0] ?? ''}
&nbsp;
${projectLinks[1] ?? ''}
</p>

<p align="center">
${projectLinks[2] ?? ''}
&nbsp;
${projectLinks[3] ?? ''}
</p>

<p align="center">
${linkButtons.join('\n&nbsp;\n')}
</p>

<p align="center">
${pictureTag('footer', 'Tea Corner — Cozy Da Lat Studio Footer', '100%')}
</p>
`;
}

function buildPreviewHtml(config, projects) {
  const renderSection = (mode) => `
    <div class="gh-readme theme-${mode}" data-mode="${mode}">
      <img class="w-full" src="./profile/cards/header-${mode}.svg" alt="Header" />
      <img class="w-full" src="./profile/cards/journal-${mode}.svg" alt="Journal" />
      <img class="w-full" src="./profile/cards/pinboard-${mode}.svg" alt="Pinboard" />
      <div class="row-2">
        <img src="./profile/cards/stats-${mode}.svg" alt="Stats" />
        <img src="./profile/cards/languages-${mode}.svg" alt="Languages" />
      </div>
      <img class="w-full" src="./profile/cards/streak-${mode}.svg" alt="Streak" />
      <img class="w-full" src="./profile/cards/projects-heading-${mode}.svg" alt="Projects Heading" />
      <div class="row-2">
        ${projects
          .map(
            (p, i) =>
              `<a href="${p.url}" target="_blank" rel="noopener noreferrer"><img src="./profile/cards/project-${i}-${mode}.svg" alt="${escXml(p.name)}" /></a>`,
          )
          .join('')}
      </div>
      <div class="row-4">
        ${(config.links ?? [])
          .slice(0, 4)
          .map(
            (l, i) =>
              `<a href="${l.url}" target="_blank" rel="noopener noreferrer"><img src="./profile/cards/link-${i}-${mode}.svg" alt="${escXml(l.label)}" /></a>`,
          )
          .join('')}
      </div>
      <img class="w-full" src="./profile/cards/footer-${mode}.svg" alt="Footer" />
    </div>
  `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Preview — ${escXml(config.displayName)} GitHub Profile</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; transition: background .25s ease; }
    body.dark { background: #0d1117; color: #e6edf3; }
    body.light { background: #ffffff; color: #1f2328; }
    .toolbar { position: sticky; top: 0; z-index: 10; display: flex; justify-content: center; gap: 12px; padding: 14px; backdrop-filter: blur(8px); border-bottom: 1px solid rgba(128,128,128,.2); }
    button { cursor: pointer; border: 1px solid rgba(128,128,128,.35); background: transparent; color: inherit; padding: 8px 16px; border-radius: 999px; font-weight: 600; }
    button.active { background: #4f6642; color: #fbf6e9; border-color: #4f6642; }
    .gh-readme { max-width: 896px; margin: 28px auto 64px; padding: 0 16px; display: none; flex-direction: column; gap: 12px; }
    .gh-readme.visible { display: flex; }
    .w-full { width: 100%; display: block; }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .row-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    .row-2 img, .row-4 img { width: 100%; display: block; }
  </style>
</head>
<body class="dark">
  <div class="toolbar">
    <button id="btn-dark" class="active" onclick="setMode('dark')">Gentle Night (Dark)</button>
    <button id="btn-light" onclick="setMode('light')">Cozy Da Lat (Light)</button>
  </div>
  ${renderSection('dark')}
  ${renderSection('light')}
  <script>
    function setMode(mode) {
      document.body.className = mode;
      document.querySelectorAll('.gh-readme').forEach((el) => {
        el.classList.toggle('visible', el.dataset.mode === mode);
      });
      document.getElementById('btn-dark').classList.toggle('active', mode === 'dark');
      document.getElementById('btn-light').classList.toggle('active', mode === 'light');
    }
    setMode('dark');
  </script>
</body>
</html>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  let ghData;
  try {
    ghData = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));
  } catch {
    ghData = createSampleGitHubData(config.username);
  }

  const projects = resolveProjects(config, ghData);
  await fs.mkdir(CARDS_DIR, { recursive: true });

  let written = 0;
  for (const mode of ['light', 'dark']) {
    const theme = THEMES[mode];
    const cards = [
      ['header', await renderHeaderCard(config, theme)],
      ['journal', renderJournalCard(config, theme)],
      ['pinboard', renderPinboardCard(config, theme)],
      ['stats', renderStatsCard(ghData, theme)],
      ['languages', renderLanguagesCard(ghData, theme)],
      ['streak', renderStreakCard(ghData, theme)],
      ['projects-heading', renderProjectsHeadingCard(theme)],
      ...projects.map((project, idx) => [`project-${idx}`, renderProjectCard(project, idx, theme)]),
      ...(config.links ?? []).slice(0, 4).map((link, idx) => [`link-${idx}`, renderLinkCard(link, idx, theme)]),
      ['footer', renderFooterCard(config, theme)],
    ];

    for (const [base, svg] of cards) {
      const fileName = `${base}-${mode}.svg`;
      validateSvg(fileName, svg);
      await fs.writeFile(path.join(CARDS_DIR, fileName), svg, 'utf8');
      written += 1;
    }
  }

  await fs.writeFile(README_PATH, buildReadme(config, projects), 'utf8');
  await fs.writeFile(PREVIEW_PATH, buildPreviewHtml(config, projects), 'utf8');

  console.log(
    `Rendered ${written} validated SVG cards (${ghData.isSample ? 'sample data' : 'live GitHub data'}), updated README.md and preview.html.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
