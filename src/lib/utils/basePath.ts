/**
 * Safe URL, base-path (`/resume/`), HTML escaping, YouTube parsing, and clipboard helpers.
 */

const rawBase =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL
    ? import.meta.env.BASE_URL
    : '/resume/';

export const BASE_URL: string = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
export const SITE_ORIGIN = 'https://junepio.github.io';

/**
 * Resolves a relative runtime asset or route path against `import.meta.env.BASE_URL`.
 * Prevents double slashes, preserves external/protocol links, and safely encodes segments.
 */
export function withBase(rawPath: string | null | undefined): string {
  if (rawPath === null || rawPath === undefined) return '#';
  const trimmed = String(rawPath).trim();
  if (!trimmed) return BASE_URL;
  if (/^(https?:\/\/|mailto:|#|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }

  let cleaned = trimmed.replace(/^\/+/, '');
  const baseNoSlashes = BASE_URL.replace(/^\/+|\/+$/g, '');
  if (baseNoSlashes && cleaned.startsWith(`${baseNoSlashes}/`)) {
    cleaned = cleaned.slice(baseNoSlashes.length + 1);
  } else if (baseNoSlashes && cleaned === baseNoSlashes) {
    cleaned = '';
  }

  if (!cleaned) {
    return BASE_URL;
  }

  const normalized = typeof cleaned.normalize === 'function' ? cleaned.normalize('NFC') : cleaned;
  const encodedSegments = normalized
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  return `${BASE_URL}${encodedSegments}`;
}

/**
 * Builds an absolute canonical/Open Graph URL anchored at the GitHub Pages site + base.
 */
export function withSiteUrl(rawPath = ''): string {
  const baseRelative = rawPath ? withBase(rawPath) : BASE_URL;
  return new URL(baseRelative, SITE_ORIGIN).href;
}

export function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '#';
  const trimmed = url.trim();
  if (!trimmed) return '#';
  if (/^(https?:\/\/|mailto:|#)/i.test(trimmed)) {
    return trimmed;
  }
  return withBase(trimmed);
}

export function extractYouTubeId(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m && m[1]) return m[1];
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function getFallbackVideoThumbSvg(title: string): string {
  const label = escapeHtml((title || 'Cinema Preview').slice(0, 26));
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="#0B111C"/><stop offset="100%" stop-color="#1B1411"/>' +
    '</linearGradient></defs>' +
    '<rect width="640" height="360" fill="url(#g)"/>' +
    '<circle cx="320" cy="180" r="90" fill="#F59E0B" opacity="0.12"/>' +
    '<text x="320" y="290" text-anchor="middle" fill="#C59B5F" font-family="sans-serif" font-size="18">' +
    label +
    '</text></svg>';
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

function legacyCopySync(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.width = '1px';
    ta.style.height = '1px';
    ta.style.opacity = '0.001';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function copyTextSafe(text: string): Promise<void> {
  if (window.location.protocol === 'file:' || !window.isSecureContext) {
    if (legacyCopySync(text)) {
      return Promise.resolve();
    }
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).catch(() => {
      if (legacyCopySync(text)) return Promise.resolve();
      return Promise.reject(new Error('copy failed'));
    });
  }
  return legacyCopySync(text) ? Promise.resolve() : Promise.reject(new Error('copy failed'));
}
