import { PORTFOLIO_DATA } from '../../data/portfolio';
import { state } from './state';

const ATTRIBUTION_KEY = 'portfolio_attribution';
const IGNORE_TRACKING_KEY = 'portfolio_ignore_tracking';
const VISITOR_ID_KEY = 'portfolio_visitor_id';
const SESSION_ID_KEY = 'portfolio_session_id';
const LOCAL_MIRROR_KEY = 'portfolio_local_telemetry_v1';

const memoryStorage: Record<string, string> = {};

export interface TrackedEventRecord {
  event: string;
  params: Record<string, unknown>;
  timestamp: string;
}

const TRACKED_EVENTS_LOG: TrackedEventRecord[] = [];

export function safeSessionGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return Object.prototype.hasOwnProperty.call(memoryStorage, key) ? memoryStorage[key] : null;
  }
}

export function safeSessionSet(key: string, val: string): void {
  memoryStorage[key] = String(val);
  try {
    window.sessionStorage.setItem(key, String(val));
  } catch {
    // ignore
  }
}

export function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return Object.prototype.hasOwnProperty.call(memoryStorage, key) ? memoryStorage[key] : null;
  }
}

export function safeLocalSet(key: string, val: string): void {
  memoryStorage[key] = String(val);
  try {
    window.localStorage.setItem(key, String(val));
  } catch {
    // ignore
  }
}

export function safeLocalRemove(key: string): void {
  delete memoryStorage[key];
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function generateRandomId(prefix: string): string {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return `${prefix}_${window.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateVisitorId(): string {
  let vid = safeLocalGet(VISITOR_ID_KEY);
  if (!vid) {
    vid = generateRandomId('v');
    safeLocalSet(VISITOR_ID_KEY, vid);
  }
  return vid;
}

function getOrCreateSessionId(): string {
  let sid = safeSessionGet(SESSION_ID_KEY);
  if (!sid) {
    sid = generateRandomId('s');
    safeSessionSet(SESSION_ID_KEY, sid);
  }
  return sid;
}

export function isTrackingIgnored(): boolean {
  return safeLocalGet(IGNORE_TRACKING_KEY) === 'true';
}

export function applyIgnoreQueryFlag(showToast: (msg: string) => void): void {
  const params = new URLSearchParams(window.location.search || '');
  const flag = params.get('ignore_me');
  if (flag === '1' || flag === 'true') {
    safeLocalSet(IGNORE_TRACKING_KEY, 'true');
    showToast('내 기기 제외가 활성화되었습니다. 이 브라우저의 방문은 기록되지 않습니다.');
  } else if (flag === '0' || flag === 'false') {
    safeLocalRemove(IGNORE_TRACKING_KEY);
    showToast('내 기기 제외가 해제되었습니다.');
  }
}

function detectClientEnv(): { deviceType: string; osBrowser: string; screenSize: string } {
  const ua = navigator.userAgent || '';
  let deviceType = 'Desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'Tablet';
  } else if (/Mobi|Android|iPhone|iPod/i.test(ua)) {
    deviceType = 'Mobile';
  }

  let os = 'Other OS';
  if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Whale\//i.test(ua)) browser = 'Whale';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  const w = window.screen && window.screen.width ? window.screen.width : window.innerWidth;
  const h = window.screen && window.screen.height ? window.screen.height : window.innerHeight;
  return {
    deviceType,
    osBrowser: `${os} · ${browser}`,
    screenSize: `${w}×${h}`,
  };
}

function captureAttribution(): Record<string, string> {
  let saved: Record<string, string> = {};
  try {
    const prevRaw = safeSessionGet(ATTRIBUTION_KEY);
    if (prevRaw) saved = JSON.parse(prevRaw) || {};
  } catch {
    saved = {};
  }

  const params = new URLSearchParams(window.location.search || '');
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref'];
  let changed = false;
  keys.forEach((k) => {
    const val = params.get(k);
    if (val) {
      saved[k] = val;
      changed = true;
    }
  });

  if (!saved.referrer && document.referrer) {
    saved.referrer = document.referrer;
    changed = true;
  }

  if (changed) {
    safeSessionSet(ATTRIBUTION_KEY, JSON.stringify(saved));
  }
  return saved;
}

export const attribution = captureAttribution();
const clientEnv = detectClientEnv();

interface QueuedEvent {
  created_at: string;
  event_name: string;
  event_label: string;
  meta: Record<string, unknown>;
}

export const telemetry = {
  visitorId: getOrCreateVisitorId(),
  sessionId: getOrCreateSessionId(),
  startedAt: new Date().toISOString(),
  startedMs: Date.now(),
  maxResumePct: 0,
  currentResumeMaxPct: 0,
  resumeOpenedAtMs: 0,
  maxCoverPct: 0,
  currentCoverMaxPct: 0,
  coverOpenedAtMs: 0,
  currentNovelMaxPct: 0,
  novelOpenedAtMs: 0,
  openedResume: 0,
  openedCover: 0,
  openedQa: 0,
  queue: [] as QueuedEvent[],
  flushTimer: null as ReturnType<typeof setTimeout> | null,
  lastLeaveSentMs: 0,
};

function getLogApiUrl(): string {
  const win = window as Window & { __PORTFOLIO_LOG_API_OVERRIDE__?: string };
  if (typeof win.__PORTFOLIO_LOG_API_OVERRIDE__ === 'string' && win.__PORTFOLIO_LOG_API_OVERRIDE__.trim()) {
    return win.__PORTFOLIO_LOG_API_OVERRIDE__.trim().replace(/\/+$/, '');
  }
  const cfg = PORTFOLIO_DATA.analyticsConfig;
  return cfg.logApiUrl && typeof cfg.logApiUrl === 'string'
    ? cfg.logApiUrl.trim().replace(/\/+$/, '')
    : '';
}

function formatEventLabel(eventName: string, params: Record<string, unknown>): string {
  const p = params || {};
  switch (eventName) {
    case 'page_view':
      return '포트폴리오 사이트 진입';
    case 'ignite_candle':
      return `촛불 점화: ${String(p.candle_title || `제${String(p.candle_id || '')}초`)}`;
    case 'light_all_candles':
      return '5개 모든 촛불 켜기';
    case 'open_resume':
      return `공식 웹 이력서 열람 (${String(p.source || 'direct')})`;
    case 'complete_resume_read':
      return '공식 이력서 90%+ 완독';
    case 'close_resume':
      return `공식 이력서 닫기 (진행률 ${Number(p.max_progress_percent || 0)}%, ${Number(p.read_sec || 0)}초)`;
    case 'open_cover_letter':
      return `자기소개서 열람 (${String(p.source || 'direct')})`;
    case 'complete_cover_letter_read':
      return '자기소개서 90%+ 완독';
    case 'close_cover_letter':
      return `자기소개서 닫기 (진행률 ${Number(p.max_progress_percent || 0)}%, ${Number(p.read_sec || 0)}초)`;
    case 'open_qa_portfolio':
      if (String(p.source || '').includes('xlsx')) return 'QA 원본 Excel 다운로드';
      return `QA 산출물 뷰어 열람 (${String(p.sheet || 'view')})`;
    case 'switch_qa_sheet':
      return `QA 시트 탭 전환: ${String(p.sheet || '')}`;
    case 'play_video':
      return `영상 재생: ${String(p.video_title || p.youtube_id || '')}`;
    case 'read_novel':
      return `창작 원고 읽기: ${String(p.novel_title || '')}`;
    case 'complete_novel_read':
      return `창작 원고 완독: ${String(p.novel_title || '')}`;
    case 'close_novel':
      return `창작 원고 닫기: ${String(p.novel_title || '')} (${Number(p.max_progress_percent || 0)}%)`;
    case 'copy_contact_email':
      return '이메일 주소 복사';
    case 'click_linkedin_profile':
      return 'LinkedIn 프로필 클릭';
    case 'click_app_landing':
      return `상용 앱 사이트 이동: ${String(p.app_name || '')}`;
    case 'click_app_store':
      return `App Store 이동: ${String(p.app_name || '')}`;
    case 'visit_youtube_channel':
      return 'YouTube 채널 방문';
    case 'toggle_ambient_sound':
      return `밤숲 사운드 ${p.enabled ? 'On' : 'Off'}`;
    case 'page_leave':
      return `사이트 이탈 (체류 ${Number(p.duration_sec || 0)}초)`;
    default:
      return eventName;
  }
}

interface SessionSnapshot {
  session_id: string;
  visitor_id: string;
  started_at: string;
  last_seen_at: string;
  duration_sec: number;
  ref_tag: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  referrer: string;
  device_type: string;
  os_browser: string;
  screen_size: string;
  country: string;
  max_resume_pct: number;
  max_cover_pct: number;
  opened_resume: number;
  opened_cover: number;
  opened_qa: number;
  lit_candles: number[];
}

function buildSessionSnapshot(nowIso?: string): SessionSnapshot {
  const litArr = Array.from(state.litCandles).sort((a, b) => a - b);
  const durationSec = Math.max(0, Math.round((Date.now() - telemetry.startedMs) / 1000));
  return {
    session_id: telemetry.sessionId,
    visitor_id: telemetry.visitorId,
    started_at: telemetry.startedAt,
    last_seen_at: nowIso || new Date().toISOString(),
    duration_sec: durationSec,
    ref_tag: attribution.ref || '',
    utm_source: attribution.utm_source || '',
    utm_medium: attribution.utm_medium || '',
    utm_campaign: attribution.utm_campaign || '',
    referrer: attribution.referrer || '',
    device_type: clientEnv.deviceType,
    os_browser: clientEnv.osBrowser,
    screen_size: clientEnv.screenSize,
    country: 'LOCAL',
    max_resume_pct: telemetry.maxResumePct,
    max_cover_pct: telemetry.maxCoverPct,
    opened_resume: telemetry.openedResume,
    opened_cover: telemetry.openedCover,
    opened_qa: telemetry.openedQa,
    lit_candles: litArr,
  };
}

function saveEventToLocalMirror(sessionSnap: SessionSnapshot, eventEntry: QueuedEvent): void {
  const cfg = PORTFOLIO_DATA.analyticsConfig;
  if (cfg.enableLocalMirror === false) return;
  try {
    const raw = safeLocalGet(LOCAL_MIRROR_KEY);
    const store = raw
      ? (JSON.parse(raw) as {
          sessions: Array<Record<string, unknown>>;
          eventsBySession: Record<string, Array<Record<string, unknown>>>;
        })
      : { sessions: [], eventsBySession: {} };
    if (!Array.isArray(store.sessions)) store.sessions = [];
    if (!store.eventsBySession || typeof store.eventsBySession !== 'object') {
      store.eventsBySession = {};
    }

    let existing = store.sessions.find((s) => s.session_id === sessionSnap.session_id);
    if (!existing) {
      existing = {
        ...sessionSnap,
        lit_candles: JSON.stringify(sessionSnap.lit_candles || []),
        event_count: 0,
        memo: '',
        is_starred: 0,
      };
      store.sessions.unshift(existing);
    } else {
      existing.last_seen_at = sessionSnap.last_seen_at;
      existing.duration_sec = Math.max(Number(existing.duration_sec || 0), sessionSnap.duration_sec || 0);
      existing.max_resume_pct = Math.max(Number(existing.max_resume_pct || 0), sessionSnap.max_resume_pct || 0);
      existing.max_cover_pct = Math.max(Number(existing.max_cover_pct || 0), sessionSnap.max_cover_pct || 0);
      existing.opened_resume = Math.max(Number(existing.opened_resume || 0), sessionSnap.opened_resume || 0);
      existing.opened_cover = Math.max(Number(existing.opened_cover || 0), sessionSnap.opened_cover || 0);
      existing.opened_qa = Math.max(Number(existing.opened_qa || 0), sessionSnap.opened_qa || 0);
      existing.lit_candles = JSON.stringify(sessionSnap.lit_candles || []);
    }

    const evList = store.eventsBySession[sessionSnap.session_id] || [];
    evList.push({
      id: evList.length + 1,
      session_id: sessionSnap.session_id,
      created_at: eventEntry.created_at,
      event_name: eventEntry.event_name,
      event_label: eventEntry.event_label,
      meta_json: JSON.stringify(eventEntry.meta || {}),
    });
    store.eventsBySession[sessionSnap.session_id] = evList;
    existing.event_count = evList.length;

    if (store.sessions.length > 100) {
      const removed = store.sessions.slice(100);
      store.sessions = store.sessions.slice(0, 100);
      removed.forEach((r) => {
        delete store.eventsBySession[String(r.session_id)];
      });
    }

    safeLocalSet(LOCAL_MIRROR_KEY, JSON.stringify(store));
  } catch {
    // localStorage 실패 무시
  }
}

export function flushTelemetryQueue(useBeacon: boolean): void {
  if (telemetry.flushTimer) {
    clearTimeout(telemetry.flushTimer);
    telemetry.flushTimer = null;
  }
  const apiUrl = getLogApiUrl();
  if (!apiUrl || isTrackingIgnored() || telemetry.queue.length === 0) {
    return;
  }

  const eventsBatch = telemetry.queue.splice(0, 25);
  const bodyStr = JSON.stringify({
    session: buildSessionSnapshot(),
    events: eventsBatch,
  });
  const endpoint = `${apiUrl}/api/collect`;

  if (useBeacon && navigator && typeof navigator.sendBeacon === 'function') {
    try {
      const sent = navigator.sendBeacon(endpoint, bodyStr);
      if (sent) return;
    } catch {
      // fallback to fetch below
    }
  }

  if (typeof window.fetch === 'function') {
    try {
      window
        .fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: bodyStr,
          keepalive: true,
        })
        .catch(() => {});
    } catch {
      // ignore
    }
  }
}

export function initAnalyticsProviders(): void {
  const win = window as Window & {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __PORTFOLIO_TRACKED_EVENTS?: TrackedEventRecord[];
    __PORTFOLIO_FLUSH_LOGS__?: () => void;
  };
  win.__PORTFOLIO_TRACKED_EVENTS = TRACKED_EVENTS_LOG;
  win.__PORTFOLIO_FLUSH_LOGS__ = () => flushTelemetryQueue(false);

  const cfg = PORTFOLIO_DATA.analyticsConfig;
  if (cfg.gaMeasurementId && cfg.gaMeasurementId.trim()) {
    const gaId = cfg.gaMeasurementId.trim();
    win.dataLayer = win.dataLayer || [];
    win.gtag = (...args: unknown[]) => {
      win.dataLayer?.push(args);
    };
    win.gtag('js', new Date());
    win.gtag('config', gaId, { anonymize_ip: true });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.appendChild(script);
  }

  if (cfg.cloudflareToken && cfg.cloudflareToken.trim()) {
    const cfScript = document.createElement('script');
    cfScript.defer = true;
    cfScript.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    cfScript.setAttribute('data-cf-beacon', JSON.stringify({ token: cfg.cloudflareToken.trim() }));
    document.head.appendChild(cfScript);
  }
}

export function trackEvent(eventName: string, eventParams?: Record<string, unknown>): void {
  const payload = { ...attribution, ...(eventParams || {}) };
  const nowIso = new Date().toISOString();
  TRACKED_EVENTS_LOG.push({
    event: eventName,
    params: payload,
    timestamp: nowIso,
  });

  const win = window as Window & { gtag?: (...args: unknown[]) => void };
  if (typeof win.gtag === 'function') {
    win.gtag('event', eventName, payload);
  }

  if (PORTFOLIO_DATA.analyticsConfig.debugMode) {
    console.info('[Analytics Event]', eventName, payload);
  }

  if (isTrackingIgnored()) return;

  if (eventName === 'open_resume') telemetry.openedResume = 1;
  else if (eventName === 'open_cover_letter') telemetry.openedCover = 1;
  else if (eventName === 'open_qa_portfolio') telemetry.openedQa = 1;

  const eventEntry: QueuedEvent = {
    created_at: nowIso,
    event_name: eventName,
    event_label: formatEventLabel(eventName, eventParams || {}),
    meta: eventParams || {},
  };

  const snap = buildSessionSnapshot(nowIso);
  saveEventToLocalMirror(snap, eventEntry);

  if (getLogApiUrl()) {
    telemetry.queue.push(eventEntry);
    if (eventName === 'page_leave') {
      flushTelemetryQueue(true);
    } else if (telemetry.queue.length >= 8) {
      flushTelemetryQueue(false);
    } else if (!telemetry.flushTimer) {
      telemetry.flushTimer = setTimeout(() => flushTelemetryQueue(false), 700);
    }
  }
}
