import { PORTFOLIO_DATA } from '../../data/portfolio';
import { copyTextSafe, escapeHtml, withBase } from '../utils/basePath';

const IGNORE_TRACKING_KEY = 'portfolio_ignore_tracking';
const LOCAL_MIRROR_KEY = 'portfolio_local_telemetry_v1';
const ADMIN_API_URL_KEY = 'portfolio_admin_api_url';
const ADMIN_TOKEN_LOCAL_KEY = 'portfolio_admin_token';
const ADMIN_TOKEN_SESSION_KEY = 'portfolio_admin_token_sess';

interface AdminSessionRow {
  session_id: string;
  visitor_id?: string;
  started_at?: string;
  duration_sec?: number;
  ref_tag?: string;
  utm_source?: string;
  referrer?: string;
  device_type?: string;
  os_browser?: string;
  screen_size?: string;
  country?: string;
  opened_resume?: number;
  max_resume_pct?: number;
  opened_cover?: number;
  max_cover_pct?: number;
  opened_qa?: number;
  lit_candles?: string | number[];
  event_count?: number;
  is_starred?: number;
  memo?: string;
}

interface AdminEventRow {
  id?: number;
  session_id?: string;
  created_at?: string;
  event_name?: string;
  event_label?: string;
  meta_json?: string;
}

interface AdminSummary {
  total_sessions?: number;
  unique_visitors?: number;
  resume_sessions?: number;
  avg_resume_pct?: number;
  cover_sessions?: number;
  avg_cover_pct?: number;
  qa_sessions?: number;
  avg_duration_sec?: number;
}

export function initAdminConsole(): void {
  const state = {
    mode: 'local' as 'remote' | 'local',
    apiUrl: '',
    token: '',
    days: 'all',
    ref: 'ALL',
    activity: 'all',
    search: '',
    sessions: [] as AdminSessionRow[],
    refBreakdown: [] as Array<{ ref_tag: string; count: number }>,
    summary: null as AdminSummary | null,
    selectedIds: new Set<string>(),
    expandedIds: new Set<string>(),
    eventsCache: {} as Record<string, AdminEventRow[]>,
  };

  const dom = {
    modeBadge: document.getElementById('admin-mode-badge'),
    ignoreToggle: document.getElementById('ignore-device-toggle') as HTMLInputElement | null,
    toggleAuthBtn: document.getElementById('toggle-auth-panel-btn'),
    refreshBtn: document.getElementById('refresh-btn'),

    authPanel: document.getElementById('auth-panel'),
    authForm: document.getElementById('auth-form') as HTMLFormElement | null,
    apiUrlInput: document.getElementById('api-url-input') as HTMLInputElement | null,
    adminTokenInput: document.getElementById('admin-token-input') as HTMLInputElement | null,
    rememberTokenChk: document.getElementById('remember-token-chk') as HTMLInputElement | null,
    useLocalBtn: document.getElementById('use-local-btn'),
    authStatusMsg: document.getElementById('auth-status-msg'),

    kpiSessions: document.getElementById('kpi-sessions'),
    kpiVisitors: document.getElementById('kpi-visitors'),
    kpiResume: document.getElementById('kpi-resume'),
    kpiResumeSub: document.getElementById('kpi-resume-sub'),
    kpiCover: document.getElementById('kpi-cover'),
    kpiCoverSub: document.getElementById('kpi-cover-sub'),
    kpiQa: document.getElementById('kpi-qa'),
    kpiDuration: document.getElementById('kpi-duration'),

    refBaseUrl: document.getElementById('ref-base-url') as HTMLInputElement | null,
    refCodeInput: document.getElementById('ref-code-input') as HTMLInputElement | null,
    refUtmInput: document.getElementById('ref-utm-input') as HTMLInputElement | null,
    refPreviewUrl: document.getElementById('ref-preview-url'),
    refCopyBtn: document.getElementById('ref-copy-btn'),
    refChipsBar: document.getElementById('ref-chips-bar'),

    filterDays: document.getElementById('filter-days') as HTMLSelectElement | null,
    filterActivity: document.getElementById('filter-activity') as HTMLSelectElement | null,
    filterSearch: document.getElementById('filter-search') as HTMLInputElement | null,
    selectAllChk: document.getElementById('select-all-chk') as HTMLInputElement | null,
    deleteSelectedBtn: document.getElementById('delete-selected-btn') as HTMLButtonElement | null,
    deleteAllBtn: document.getElementById('delete-all-btn'),
    exportCsvBtn: document.getElementById('export-csv-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),

    sessionsCountLabel: document.getElementById('sessions-count-label'),
    sessionsList: document.getElementById('sessions-list'),
    toastContainer: document.getElementById('admin-toast-container'),
  };

  function safeLocalGet(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeLocalSet(key: string, val: string): void {
    try {
      window.localStorage.setItem(key, String(val));
    } catch {
      // ignore
    }
  }

  function safeLocalRemove(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  function showToast(msg: string): void {
    if (!dom.toastContainer) return;
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = msg;
    dom.toastContainer.appendChild(item);
    setTimeout(() => {
      if (item.parentNode) item.parentNode.removeChild(item);
    }, 2400);
  }

  function formatDuration(sec: unknown): string {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s}초`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}분 ${rem}초`;
  }

  function formatDateTimeKst(iso?: string): string {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return iso;
    }
  }

  function formatTimeOnly(iso?: string): string {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return iso;
    }
  }

  function parseLitCandles(raw: string | number[] | undefined): number[] {
    if (Array.isArray(raw)) return raw;
    try {
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function getPortfolioBaseHref(): string {
    if (typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null') {
      return new URL(withBase(''), window.location.origin).href;
    }
    return PORTFOLIO_DATA.siteConfig.canonicalUrl || 'https://junepio.github.io/resume/';
  }

  function readLocalStore(): {
    sessions: AdminSessionRow[];
    eventsBySession: Record<string, AdminEventRow[]>;
  } {
    try {
      const raw = safeLocalGet(LOCAL_MIRROR_KEY);
      const parsed = raw ? JSON.parse(raw) : { sessions: [], eventsBySession: {} };
      return {
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        eventsBySession:
          parsed.eventsBySession && typeof parsed.eventsBySession === 'object' ? parsed.eventsBySession : {},
      };
    } catch {
      return { sessions: [], eventsBySession: {} };
    }
  }

  function writeLocalStore(store: {
    sessions: AdminSessionRow[];
    eventsBySession: Record<string, AdminEventRow[]>;
  }): void {
    safeLocalSet(LOCAL_MIRROR_KEY, JSON.stringify(store));
  }

  function queryLocalSessions() {
    const store = readLocalStore();
    let dateFiltered = store.sessions.slice();
    if (state.days !== 'all') {
      const daysNum = Number(state.days) || 7;
      const threshold = Date.now() - daysNum * 86400 * 1000;
      dateFiltered = dateFiltered.filter((s) => new Date(s.started_at || 0).getTime() >= threshold);
    }

    const refMap: Record<string, number> = {};
    dateFiltered.forEach((s) => {
      const key = s.ref_tag || '';
      refMap[key] = (refMap[key] || 0) + 1;
    });
    const refBreakdown = Object.keys(refMap)
      .map((k) => ({ ref_tag: k, count: refMap[k] }))
      .sort((a, b) => b.count - a.count);

    const rows = dateFiltered.filter((s) => {
      if (state.ref !== 'ALL') {
        if (state.ref === '__NONE__' && s.ref_tag) return false;
        if (state.ref !== '__NONE__' && s.ref_tag !== state.ref) return false;
      }
      if (state.activity === 'resume' && !s.opened_resume) return false;
      if (state.activity === 'cover' && !s.opened_cover) return false;
      if (state.activity === 'qa' && !s.opened_qa) return false;
      if (state.activity === 'starred' && !s.is_starred) return false;
      if (state.search.trim()) {
        const q = state.search.trim().toLowerCase();
        const hay = [s.ref_tag, s.referrer, s.memo, s.os_browser, s.session_id, s.utm_source]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const visitorSet = new Set<string>();
    let resumeCnt = 0;
    let resumePctSum = 0;
    let coverCnt = 0;
    let coverPctSum = 0;
    let qaCnt = 0;
    let durSum = 0;
    rows.forEach((s) => {
      if (s.visitor_id) visitorSet.add(s.visitor_id);
      if (s.opened_resume) {
        resumeCnt += 1;
        resumePctSum += Number(s.max_resume_pct || 0);
      }
      if (s.opened_cover) {
        coverCnt += 1;
        coverPctSum += Number(s.max_cover_pct || 0);
      }
      if (s.opened_qa) qaCnt += 1;
      durSum += Number(s.duration_sec || 0);
    });

    return {
      ok: true,
      summary: {
        total_sessions: rows.length,
        unique_visitors: visitorSet.size,
        resume_sessions: resumeCnt,
        avg_resume_pct: resumeCnt ? Math.round(resumePctSum / resumeCnt) : 0,
        cover_sessions: coverCnt,
        avg_cover_pct: coverCnt ? Math.round(coverPctSum / coverCnt) : 0,
        qa_sessions: qaCnt,
        avg_duration_sec: rows.length ? Math.round(durSum / rows.length) : 0,
      },
      ref_breakdown: refBreakdown,
      sessions: rows,
    };
  }

  async function apiRequest<T = Record<string, unknown>>(path: string, options?: RequestInit): Promise<T> {
    const baseUrl = state.apiUrl.replace(/\/+$/, '');
    const opts: RequestInit = { ...(options || {}) };
    opts.headers = {
      Authorization: `Bearer ${state.token}`,
      ...((options?.headers as Record<string, string>) || {}),
    };
    const res = await fetch(baseUrl + path, opts);
    let data: (T & { ok?: boolean; error?: string }) | null = null;
    try {
      data = await res.json();
    } catch {
      data = { ok: false, error: 'Invalid response' } as T & { ok?: boolean; error?: string };
    }
    if (!res.ok || !data || data.ok === false) {
      throw new Error((data && data.error) || `HTTP ${res.status}`);
    }
    return data;
  }

  function syncModeBadge(): void {
    if (!dom.modeBadge) return;
    if (state.mode === 'remote') {
      dom.modeBadge.textContent = '원격 Cloudflare D1';
      dom.modeBadge.className = 'mode-pill is-remote';
    } else {
      dom.modeBadge.textContent = '로컬 미리보기';
      dom.modeBadge.className = 'mode-pill is-local';
    }
  }

  function setAuthStatus(msg: string, isErr: boolean): void {
    if (!dom.authStatusMsg) return;
    dom.authStatusMsg.textContent = msg || '';
    dom.authStatusMsg.classList.toggle('is-error', Boolean(isErr));
  }

  function renderSummary(): void {
    const sm = state.summary || {};
    if (dom.kpiSessions) dom.kpiSessions.textContent = String(sm.total_sessions || 0);
    if (dom.kpiVisitors) dom.kpiVisitors.textContent = String(sm.unique_visitors || 0);
    if (dom.kpiResume) dom.kpiResume.textContent = `${sm.resume_sessions || 0}건`;
    if (dom.kpiResumeSub) dom.kpiResumeSub.textContent = `평균 진행률 ${sm.avg_resume_pct || 0}%`;
    if (dom.kpiCover) dom.kpiCover.textContent = `${sm.cover_sessions || 0}건`;
    if (dom.kpiCoverSub) dom.kpiCoverSub.textContent = `평균 진행률 ${sm.avg_cover_pct || 0}%`;
    if (dom.kpiQa) dom.kpiQa.textContent = `${sm.qa_sessions || 0}건`;
    if (dom.kpiDuration) dom.kpiDuration.textContent = formatDuration(sm.avg_duration_sec || 0);
  }

  function renderRefChips(): void {
    if (!dom.refChipsBar) return;
    const total = state.refBreakdown.reduce((acc, item) => acc + Number(item.count || 0), 0);

    const chips = [
      `<button type="button" class="ref-chip-btn${
        state.ref === 'ALL' ? ' is-active' : ''
      }" data-ref-chip="ALL">전체 (${total})</button>`,
    ];

    state.refBreakdown.forEach((item) => {
      const val = item.ref_tag ? item.ref_tag : '__NONE__';
      const label = item.ref_tag ? item.ref_tag : '직접/미지정';
      chips.push(
        `<button type="button" class="ref-chip-btn${
          state.ref === val ? ' is-active' : ''
        }" data-ref-chip="${escapeHtml(val)}">${escapeHtml(label)} (${item.count})</button>`
      );
    });

    dom.refChipsBar.innerHTML = chips.join('');
  }

  function syncSelectionUi(): void {
    const count = state.selectedIds.size;
    if (dom.deleteSelectedBtn) {
      dom.deleteSelectedBtn.disabled = count === 0;
      dom.deleteSelectedBtn.textContent = `선택 삭제 (${count})`;
    }
    if (dom.selectAllChk) {
      dom.selectAllChk.checked =
        state.sessions.length > 0 && state.sessions.every((s) => state.selectedIds.has(s.session_id));
    }
  }

  function renderTimelineHtml(events: AdminEventRow[]): string {
    if (!events || !events.length) {
      return '<p class="timeline-meta">기록된 상세 이벤트가 없습니다.</p>';
    }
    return (
      `<ul class="timeline-list">` +
      events
        .map((ev) => {
          let metaDisplay = '';
          try {
            const parsed = JSON.parse(ev.meta_json || '{}') as Record<string, unknown>;
            const keys = Object.keys(parsed);
            if (keys.length) {
              metaDisplay = keys.map((k) => `${k}: ${String(parsed[k])}`).join(' · ');
            }
          } catch {
            // ignore
          }
          return (
            `<li class="timeline-item">` +
            `<span class="timeline-time">${escapeHtml(formatTimeOnly(ev.created_at))}</span>` +
            `<div>` +
            `<span class="timeline-label">${escapeHtml(ev.event_label || ev.event_name)}</span>` +
            (metaDisplay ? `<span class="timeline-meta">${escapeHtml(metaDisplay)}</span>` : '') +
            `</div>` +
            `</li>`
          );
        })
        .join('') +
      `</ul>`
    );
  }

  function renderSessionsList(): void {
    if (dom.sessionsCountLabel) {
      dom.sessionsCountLabel.textContent = `${state.sessions.length}건 표시`;
    }
    if (!dom.sessionsList) return;

    if (!state.sessions.length) {
      dom.sessionsList.innerHTML =
        '<div class="empty-state">조건에 해당하는 방문 기록이 없습니다. 포트폴리오 페이지를 열어 탐색하면 실시간으로 기록됩니다.</div>';
      syncSelectionUi();
      return;
    }

    dom.sessionsList.innerHTML = state.sessions
      .map((s) => {
        const candles = parseLitCandles(s.lit_candles);
        const isChecked = state.selectedIds.has(s.session_id);
        const isExpanded = state.expandedIds.has(s.session_id);
        const cachedEvents = state.eventsCache[s.session_id];

        return (
          `<article class="session-card${s.is_starred ? ' is-starred' : ''}" data-session-id="${escapeHtml(
            s.session_id
          )}">` +
          `<div class="session-top-row">` +
          `<div class="session-left">` +
          `<input type="checkbox" class="session-chk" data-select-session="${escapeHtml(s.session_id)}"${
            isChecked ? ' checked' : ''
          } aria-label="세션 선택">` +
          `<button type="button" class="star-btn${s.is_starred ? ' is-on' : ''}" data-toggle-star="${escapeHtml(
            s.session_id
          )}" aria-label="중요 표시 토글">${s.is_starred ? '★' : '☆'}</button>` +
          `<div class="session-meta-stack">` +
          `<div class="session-badges-line">` +
          `<span class="session-time mono-num">${escapeHtml(formatDateTimeKst(s.started_at))}</span>` +
          `<span class="tag-pill mono-num">체류 ${escapeHtml(formatDuration(s.duration_sec))}</span>` +
          (s.ref_tag
            ? `<span class="tag-pill is-ref">ref=${escapeHtml(s.ref_tag)}</span>`
            : '<span class="tag-pill">직접 유입</span>') +
          (s.utm_source ? `<span class="tag-pill">utm=${escapeHtml(s.utm_source)}</span>` : '') +
          (s.opened_resume ? `<span class="tag-pill is-progress">이력서 ${s.max_resume_pct || 0}%</span>` : '') +
          (s.opened_cover ? `<span class="tag-pill is-progress">자소서 ${s.max_cover_pct || 0}%</span>` : '') +
          (s.opened_qa ? '<span class="tag-pill is-progress">QA 뷰어</span>' : '') +
          (candles.length ? `<span class="tag-pill">촛불 ${escapeHtml(candles.join(','))}</span>` : '') +
          `</div>` +
          `<div class="session-env-line">${escapeHtml(s.device_type || '-')} · ${escapeHtml(s.os_browser || '-')}${
            s.screen_size ? ` (${escapeHtml(s.screen_size)})` : ''
          }${s.country ? ` · ${escapeHtml(s.country)}` : ''}${
            s.referrer ? ` · 이전 경로: ${escapeHtml(s.referrer)}` : ''
          } · 이벤트 ${s.event_count || 0}건</div>` +
          `</div>` +
          `</div>` +
          `<div class="session-right-actions">` +
          `<button type="button" class="btn-outline-sm" data-toggle-timeline="${escapeHtml(s.session_id)}">${
            isExpanded ? '타임라인 접기 ▲' : '상세 타임라인 보기 ▼'
          }</button>` +
          `</div>` +
          `</div>` +
          `<div class="session-memo-row">` +
          `<input type="text" class="memo-input" data-memo-input="${escapeHtml(s.session_id)}" value="${escapeHtml(
            s.memo || ''
          )}" placeholder="예: 네이버 HR 담당자 1차 열람 (메모 입력 후 저장)">` +
          `<button type="button" class="btn-ghost-sm" data-save-memo="${escapeHtml(s.session_id)}">메모 저장</button>` +
          `</div>` +
          `<div class="timeline-drawer" data-timeline-box="${escapeHtml(s.session_id)}"${isExpanded ? '' : ' hidden'}>` +
          (isExpanded
            ? cachedEvents
              ? renderTimelineHtml(cachedEvents)
              : '<p class="timeline-meta">불러오는 중...</p>'
            : '') +
          `</div>` +
          `</article>`
        );
      })
      .join('');

    syncSelectionUi();
  }

  function renderDashboard(): void {
    syncModeBadge();
    renderSummary();
    renderRefChips();
    renderSessionsList();
  }

  async function loadDashboard(): Promise<void> {
    setAuthStatus('', false);
    if (state.mode === 'remote') {
      if (!state.apiUrl || !state.token) {
        if (dom.authPanel) dom.authPanel.hidden = false;
        setAuthStatus('원격 Worker URL과 관리자 토큰을 입력해 연결해 주세요.', true);
        return;
      }
      try {
        const params = new URLSearchParams();
        params.set('days', state.days);
        if (state.ref !== 'ALL') params.set('ref', state.ref);
        if (state.activity !== 'all') params.set('filter', state.activity);
        if (state.search.trim()) params.set('q', state.search.trim());

        const data = await apiRequest<{
          sessions?: AdminSessionRow[];
          ref_breakdown?: Array<{ ref_tag: string; count: number }>;
          summary?: AdminSummary;
        }>(`/api/admin/sessions?${params.toString()}`);

        state.sessions = data.sessions || [];
        state.refBreakdown = data.ref_breakdown || [];
        state.summary = data.summary || {};
        if (dom.authPanel) dom.authPanel.hidden = true;
        renderDashboard();
      } catch (err) {
        if (dom.authPanel) dom.authPanel.hidden = false;
        setAuthStatus(`원격 DB 조회 실패: ${(err as Error).message}`, true);
      }
      return;
    }

    const localData = queryLocalSessions();
    state.sessions = localData.sessions;
    state.refBreakdown = localData.ref_breakdown;
    state.summary = localData.summary;
    renderDashboard();
  }

  async function fetchSessionEvents(sessionId: string): Promise<AdminEventRow[]> {
    if (state.mode === 'remote') {
      const data = await apiRequest<{ events?: AdminEventRow[] }>(
        `/api/admin/sessions/${encodeURIComponent(sessionId)}`
      );
      state.eventsCache[sessionId] = data.events || [];
      return state.eventsCache[sessionId];
    }
    const store = readLocalStore();
    state.eventsCache[sessionId] = store.eventsBySession[sessionId] || [];
    return state.eventsCache[sessionId];
  }

  async function updateSessionMeta(
    sessionId: string,
    patch: { memo?: string; is_starred?: number }
  ): Promise<void> {
    if (state.mode === 'remote') {
      await apiRequest(`/api/admin/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      return;
    }
    const store = readLocalStore();
    const target = store.sessions.find((s) => s.session_id === sessionId);
    if (target) {
      if (Object.prototype.hasOwnProperty.call(patch, 'memo')) target.memo = patch.memo;
      if (Object.prototype.hasOwnProperty.call(patch, 'is_starred')) {
        target.is_starred = patch.is_starred ? 1 : 0;
      }
      writeLocalStore(store);
    }
  }

  async function deleteSessions(sessionIds: string[], deleteAll: boolean): Promise<void> {
    if (state.mode === 'remote') {
      await apiRequest('/api/admin/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deleteAll ? { delete_all: true } : { session_ids: sessionIds }),
      });
      return;
    }
    const store = readLocalStore();
    if (deleteAll) {
      writeLocalStore({ sessions: [], eventsBySession: {} });
      return;
    }
    const idSet = new Set(sessionIds);
    store.sessions = store.sessions.filter((s) => !idSet.has(s.session_id));
    sessionIds.forEach((id) => {
      delete store.eventsBySession[id];
    });
    writeLocalStore(store);
  }

  async function fetchExportData(): Promise<{
    ok: boolean;
    exported_at: string;
    sessions: AdminSessionRow[];
    events: AdminEventRow[];
  }> {
    if (state.mode === 'remote') {
      return await apiRequest('/api/admin/export');
    }
    const store = readLocalStore();
    const allEvents: AdminEventRow[] = [];
    Object.keys(store.eventsBySession).forEach((sid) => {
      (store.eventsBySession[sid] || []).forEach((ev) => allEvents.push(ev));
    });
    return {
      ok: true,
      exported_at: new Date().toISOString(),
      sessions: store.sessions,
      events: allEvents,
    };
  }

  function updateRefPreview(): void {
    if (!dom.refPreviewUrl) return;
    const base = (dom.refBaseUrl?.value.trim()) || getPortfolioBaseHref();
    const refCode = dom.refCodeInput ? dom.refCodeInput.value.trim() : '';
    const utm = dom.refUtmInput ? dom.refUtmInput.value.trim() : '';
    try {
      const u = new URL(base);
      if (refCode) u.searchParams.set('ref', refCode);
      if (utm) u.searchParams.set('utm_source', utm);
      dom.refPreviewUrl.textContent = u.toString();
    } catch {
      const params: string[] = [];
      if (refCode) params.push(`ref=${encodeURIComponent(refCode)}`);
      if (utm) params.push(`utm_source=${encodeURIComponent(utm)}`);
      dom.refPreviewUrl.textContent =
        base + (params.length ? `${base.includes('?') ? '&' : '?'}${params.join('&')}` : '');
    }
  }

  function csvCell(val: unknown): string {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  }

  function downloadFile(filename: string, content: string, mime: string): void {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  async function handleExportCsv(): Promise<void> {
    try {
      const data = await fetchExportData();
      const header = [
        'session_id',
        'started_at',
        'duration_sec',
        'ref_tag',
        'utm_source',
        'referrer',
        'device_type',
        'os_browser',
        'country',
        'opened_resume',
        'max_resume_pct',
        'opened_cover',
        'max_cover_pct',
        'opened_qa',
        'lit_candles',
        'event_count',
        'is_starred',
        'memo',
      ];
      const lines = [header.join(',')];
      (data.sessions || []).forEach((s) => {
        lines.push(
          [
            s.session_id,
            s.started_at,
            s.duration_sec,
            s.ref_tag,
            s.utm_source,
            s.referrer,
            s.device_type,
            s.os_browser,
            s.country,
            s.opened_resume,
            s.max_resume_pct,
            s.opened_cover,
            s.max_cover_pct,
            s.opened_qa,
            s.lit_candles,
            s.event_count,
            s.is_starred,
            s.memo,
          ]
            .map(csvCell)
            .join(',')
        );
      });
      const stamp = new Date().toISOString().slice(0, 10);
      downloadFile(`portfolio-visitor-logs-${stamp}.csv`, `\uFEFF${lines.join('\r\n')}`, 'text/csv;charset=utf-8');
      showToast('CSV 파일이 다운로드되었습니다.');
    } catch (err) {
      showToast(`CSV 내보내기 실패: ${(err as Error).message}`);
    }
  }

  async function handleExportJson(): Promise<void> {
    try {
      const data = await fetchExportData();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadFile(
        `portfolio-visitor-logs-${stamp}.json`,
        JSON.stringify(data, null, 2),
        'application/json;charset=utf-8'
      );
      showToast('JSON 백업 파일이 다운로드되었습니다.');
    } catch (err) {
      showToast(`JSON 내보내기 실패: ${(err as Error).message}`);
    }
  }

  if (dom.ignoreToggle) {
    dom.ignoreToggle.checked = safeLocalGet(IGNORE_TRACKING_KEY) === 'true';
    dom.ignoreToggle.addEventListener('change', () => {
      if (dom.ignoreToggle?.checked) {
        safeLocalSet(IGNORE_TRACKING_KEY, 'true');
        showToast('내 기기 접속 기록 제외가 켜졌습니다.');
      } else {
        safeLocalRemove(IGNORE_TRACKING_KEY);
        showToast('내 기기 접속 기록 제외가 꺼졌습니다.');
      }
    });
  }

  const defaultApiUrl =
    safeLocalGet(ADMIN_API_URL_KEY) ||
    (PORTFOLIO_DATA.analyticsConfig.logApiUrl ? String(PORTFOLIO_DATA.analyticsConfig.logApiUrl).trim() : '');
  let savedToken = '';
  try {
    savedToken = window.sessionStorage.getItem(ADMIN_TOKEN_SESSION_KEY) || '';
  } catch {
    savedToken = '';
  }
  if (!savedToken) {
    savedToken = safeLocalGet(ADMIN_TOKEN_LOCAL_KEY) || '';
    if (savedToken && dom.rememberTokenChk) dom.rememberTokenChk.checked = true;
  }

  if (dom.apiUrlInput && defaultApiUrl) dom.apiUrlInput.value = defaultApiUrl;
  if (dom.adminTokenInput && savedToken) dom.adminTokenInput.value = savedToken;

  if (defaultApiUrl && savedToken) {
    state.mode = 'remote';
    state.apiUrl = defaultApiUrl;
    state.token = savedToken;
    if (dom.authPanel) dom.authPanel.hidden = true;
  } else {
    state.mode = 'local';
    if (dom.authPanel) dom.authPanel.hidden = Boolean(defaultApiUrl);
  }

  if (dom.refBaseUrl) {
    dom.refBaseUrl.value = getPortfolioBaseHref();
    updateRefPreview();
  }

  dom.toggleAuthBtn?.addEventListener('click', () => {
    if (dom.authPanel) dom.authPanel.hidden = !dom.authPanel.hidden;
  });

  dom.refreshBtn?.addEventListener('click', () => {
    loadDashboard();
    showToast('로그 목록을 새로고침했습니다.');
  });

  dom.authForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = dom.apiUrlInput ? dom.apiUrlInput.value.trim().replace(/\/+$/, '') : '';
    const tok = dom.adminTokenInput ? dom.adminTokenInput.value.trim() : '';
    if (!url || !tok) {
      setAuthStatus('Worker URL과 관리자 토큰을 모두 입력해 주세요.', true);
      return;
    }
    state.mode = 'remote';
    state.apiUrl = url;
    state.token = tok;
    safeLocalSet(ADMIN_API_URL_KEY, url);
    try {
      window.sessionStorage.setItem(ADMIN_TOKEN_SESSION_KEY, tok);
    } catch {
      // ignore
    }
    if (dom.rememberTokenChk?.checked) {
      safeLocalSet(ADMIN_TOKEN_LOCAL_KEY, tok);
    } else {
      safeLocalRemove(ADMIN_TOKEN_LOCAL_KEY);
    }
    loadDashboard();
  });

  dom.useLocalBtn?.addEventListener('click', () => {
    state.mode = 'local';
    if (dom.authPanel) dom.authPanel.hidden = true;
    loadDashboard();
    showToast('로컬 브라우저 미러 모드로 전환했습니다.');
  });

  [dom.refBaseUrl, dom.refCodeInput, dom.refUtmInput].forEach((inp) => {
    inp?.addEventListener('input', updateRefPreview);
  });

  dom.refCopyBtn?.addEventListener('click', () => {
    const txt = dom.refPreviewUrl?.textContent || '';
    copyTextSafe(txt)
      .then(() => showToast('지원처 추적 링크가 복사되었습니다.'))
      .catch(() => showToast('복사에 실패했습니다. 직접 선택해 복사해 주세요.'));
  });

  dom.refChipsBar?.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement | null)?.closest('[data-ref-chip]');
    if (!chip) return;
    state.ref = chip.getAttribute('data-ref-chip') || 'ALL';
    loadDashboard();
  });

  dom.filterDays?.addEventListener('change', () => {
    state.days = dom.filterDays?.value || 'all';
    loadDashboard();
  });

  dom.filterActivity?.addEventListener('change', () => {
    state.activity = dom.filterActivity?.value || 'all';
    loadDashboard();
  });

  if (dom.filterSearch) {
    let searchTimer: ReturnType<typeof setTimeout> | null = null;
    dom.filterSearch.addEventListener('input', () => {
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = dom.filterSearch?.value || '';
        loadDashboard();
      }, 200);
    });
  }

  dom.selectAllChk?.addEventListener('change', () => {
    if (dom.selectAllChk?.checked) {
      state.sessions.forEach((s) => state.selectedIds.add(s.session_id));
    } else {
      state.selectedIds.clear();
    }
    renderSessionsList();
  });

  dom.deleteSelectedBtn?.addEventListener('click', async () => {
    const ids = Array.from(state.selectedIds);
    if (!ids.length) return;
    if (!window.confirm(`선택한 ${ids.length}개의 방문 세션을 삭제할까요?`)) return;
    try {
      await deleteSessions(ids, false);
      state.selectedIds.clear();
      showToast(`${ids.length}개 세션을 삭제했습니다.`);
      loadDashboard();
    } catch (err) {
      showToast(`삭제 실패: ${(err as Error).message}`);
    }
  });

  dom.deleteAllBtn?.addEventListener('click', async () => {
    if (!window.confirm('저장된 모든 방문 로그를 영구 삭제하시겠습니까?')) return;
    try {
      await deleteSessions([], true);
      state.selectedIds.clear();
      state.expandedIds.clear();
      state.eventsCache = {};
      showToast('모든 방문 로그를 초기화했습니다.');
      loadDashboard();
    } catch (err) {
      showToast(`초기화 실패: ${(err as Error).message}`);
    }
  });

  dom.exportCsvBtn?.addEventListener('click', handleExportCsv);
  dom.exportJsonBtn?.addEventListener('click', handleExportJson);

  if (dom.sessionsList) {
    dom.sessionsList.addEventListener('change', (e) => {
      const chk = (e.target as HTMLElement | null)?.closest('[data-select-session]') as HTMLInputElement | null;
      if (!chk) return;
      const sid = chk.getAttribute('data-select-session') || '';
      if (chk.checked) state.selectedIds.add(sid);
      else state.selectedIds.delete(sid);
      syncSelectionUi();
    });

    dom.sessionsList.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const starBtn = target.closest('[data-toggle-star]');
      if (starBtn) {
        const sid = starBtn.getAttribute('data-toggle-star') || '';
        const s = state.sessions.find((item) => item.session_id === sid);
        if (!s) return;
        const nextStar = s.is_starred ? 0 : 1;
        try {
          await updateSessionMeta(sid, { is_starred: nextStar });
          s.is_starred = nextStar;
          renderSessionsList();
        } catch (err) {
          showToast(`별표 변경 실패: ${(err as Error).message}`);
        }
        return;
      }

      const saveBtn = target.closest('[data-save-memo]');
      if (saveBtn) {
        const sid = saveBtn.getAttribute('data-save-memo') || '';
        const input = dom.sessionsList?.querySelector(`[data-memo-input="${sid}"]`) as HTMLInputElement | null;
        const memoVal = input ? input.value.trim() : '';
        try {
          await updateSessionMeta(sid, { memo: memoVal });
          const s = state.sessions.find((item) => item.session_id === sid);
          if (s) s.memo = memoVal;
          showToast('메모가 저장되었습니다.');
        } catch (err) {
          showToast(`메모 저장 실패: ${(err as Error).message}`);
        }
        return;
      }

      const toggleBtn = target.closest('[data-toggle-timeline]');
      if (toggleBtn) {
        const sid = toggleBtn.getAttribute('data-toggle-timeline') || '';
        if (state.expandedIds.has(sid)) {
          state.expandedIds.delete(sid);
          renderSessionsList();
        } else {
          state.expandedIds.add(sid);
          renderSessionsList();
          if (!state.eventsCache[sid]) {
            try {
              await fetchSessionEvents(sid);
              renderSessionsList();
            } catch (err) {
              showToast(`타임라인 불러오기 실패: ${(err as Error).message}`);
            }
          }
        }
      }
    });
  }

  loadDashboard();
}
