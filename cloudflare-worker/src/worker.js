/**
 * cloudflare-worker/src/worker.js
 * ------------------------------------------------------------
 * 포트폴리오·이력서 방문자 행동 로그 수집 및 관리자 API (Cloudflare Workers + D1)
 * - POST /api/collect           : 방문 세션 및 이벤트 기록 (봇 필터링, IP 미저장)
 * - GET  /api/admin/sessions      : 필터·검색·통계 및 세션 목록 조회 (Bearer 토큰 필수)
 * - GET  /api/admin/sessions/:id  : 특정 방문 세션의 상세 행동 타임라인 조회
 * - PATCH /api/admin/sessions/:id : 메모 및 중요 별표 저장
 * - DELETE /api/admin/sessions    : 선택 세션 삭제 또는 전체 로그 초기화
 * - GET  /api/admin/export        : 전체 세션·이벤트 백업 JSON 반환
 */

const BOT_UA_PATTERN =
  /(googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|yeti|daumoa|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|applebot|semrushbot|ahrefsbot)/i;

function clampStr(val, maxLen) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampInt(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function resolveCorsOrigin(request, env) {
  const reqOrigin = request.headers.get('Origin') || '';
  const allowedRaw = (env && env.ALLOWED_ORIGIN ? String(env.ALLOWED_ORIGIN) : '*').trim();
  if (!allowedRaw || allowedRaw === '*') {
    return '*';
  }
  const list = allowedRaw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (reqOrigin && list.includes(reqOrigin)) {
    return reqOrigin;
  }
  return list[0] || '*';
}

function corsHeaders(request, env) {
  return {
    'Access-Control-Allow-Origin': resolveCorsOrigin(request, env),
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function jsonResponse(request, env, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(request, env)
    }
  });
}

async function sha256Bytes(text) {
  const encoded = new TextEncoder().encode(String(text || ''));
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return new Uint8Array(digest);
}

async function verifyAdminAuth(request, env) {
  const expected = env && env.ADMIN_TOKEN ? String(env.ADMIN_TOKEN).trim() : '';
  if (!expected) {
    return { ok: false, status: 503, error: 'ADMIN_TOKEN secret is not configured on Worker.' };
  }
  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const candidate = match ? match[1].trim() : '';
  if (!candidate) {
    return { ok: false, status: 401, error: 'Unauthorized: Missing Bearer token.' };
  }
  const [a, b] = await Promise.all([sha256Bytes(candidate), sha256Bytes(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  if (diff !== 0) {
    return { ok: false, status: 401, error: 'Unauthorized: Invalid admin token.' };
  }
  return { ok: true };
}

function sanitizeLitCandles(raw) {
  if (!Array.isArray(raw)) return '[]';
  const clean = [];
  for (let i = 0; i < raw.length; i++) {
    const id = clampInt(raw[i], 1, 5);
    if (clean.indexOf(id) === -1) clean.push(id);
  }
  clean.sort((a, b) => a - b);
  return JSON.stringify(clean);
}

async function handleCollect(request, env) {
  if (!env.DB) {
    return jsonResponse(request, env, { ok: false, error: 'D1 binding DB missing' }, 500);
  }

  const ua = request.headers.get('User-Agent') || '';
  if (BOT_UA_PATTERN.test(ua)) {
    return jsonResponse(request, env, { ok: true, ignored: 'bot' }, 202);
  }

  let body;
  try {
    const rawText = await request.text();
    if (!rawText || rawText.length > 65536) {
      return jsonResponse(request, env, { ok: false, error: 'Invalid payload size' }, 400);
    }
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse(request, env, { ok: false, error: 'Malformed JSON' }, 400);
  }

  if (!body || typeof body !== 'object') {
    return jsonResponse(request, env, { ok: false, error: 'Invalid body' }, 400);
  }

  const session = body.session && typeof body.session === 'object' ? body.session : {};
  const sessionId = clampStr(session.session_id, 64);
  const visitorId = clampStr(session.visitor_id, 64);
  if (!sessionId || !visitorId) {
    return jsonResponse(request, env, { ok: false, error: 'session_id and visitor_id required' }, 400);
  }

  const nowIso = new Date().toISOString();
  const startedAt = clampStr(session.started_at, 40) || nowIso;
  const lastSeenAt = clampStr(session.last_seen_at, 40) || nowIso;
  const durationSec = clampInt(session.duration_sec, 0, 86400);
  const refTag = clampStr(session.ref_tag, 100);
  const utmSource = clampStr(session.utm_source, 80);
  const utmMedium = clampStr(session.utm_medium, 80);
  const utmCampaign = clampStr(session.utm_campaign, 100);
  const referrer = clampStr(session.referrer, 300);
  const deviceType = clampStr(session.device_type, 24);
  const osBrowser = clampStr(session.os_browser, 80);
  const screenSize = clampStr(session.screen_size, 32);
  const country = clampStr(
    (request.cf && request.cf.country) || request.headers.get('CF-IPCountry') || '',
    16
  );

  const maxResumePct = clampInt(session.max_resume_pct, 0, 100);
  const maxCoverPct = clampInt(session.max_cover_pct, 0, 100);
  const openedResume = session.opened_resume ? 1 : 0;
  const openedCover = session.opened_cover ? 1 : 0;
  const openedQa = session.opened_qa ? 1 : 0;
  const litCandlesJson = sanitizeLitCandles(session.lit_candles);

  const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 25) : [];
  const validEvents = [];
  for (let i = 0; i < rawEvents.length; i++) {
    const ev = rawEvents[i];
    if (!ev || typeof ev !== 'object') continue;
    const evName = clampStr(ev.event_name, 64);
    if (!evName) continue;
    const createdAt = clampStr(ev.created_at, 40) || nowIso;
    const evLabel = clampStr(ev.event_label, 140);
    let metaJson = '{}';
    try {
      metaJson = clampStr(JSON.stringify(ev.meta || {}), 1200) || '{}';
    } catch {
      metaJson = '{}';
    }
    validEvents.push({ evName, createdAt, evLabel, metaJson });
  }

  const upsertSql = `
    INSERT INTO sessions (
      session_id, visitor_id, started_at, last_seen_at, duration_sec,
      ref_tag, utm_source, utm_medium, utm_campaign, referrer,
      device_type, os_browser, screen_size, country,
      max_resume_pct, max_cover_pct, opened_resume, opened_cover, opened_qa,
      lit_candles, event_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
      last_seen_at = CASE WHEN excluded.last_seen_at > sessions.last_seen_at THEN excluded.last_seen_at ELSE sessions.last_seen_at END,
      duration_sec = MAX(sessions.duration_sec, excluded.duration_sec),
      ref_tag = CASE WHEN sessions.ref_tag = '' THEN excluded.ref_tag ELSE sessions.ref_tag END,
      utm_source = CASE WHEN sessions.utm_source = '' THEN excluded.utm_source ELSE sessions.utm_source END,
      utm_medium = CASE WHEN sessions.utm_medium = '' THEN excluded.utm_medium ELSE sessions.utm_medium END,
      utm_campaign = CASE WHEN sessions.utm_campaign = '' THEN excluded.utm_campaign ELSE sessions.utm_campaign END,
      referrer = CASE WHEN sessions.referrer = '' THEN excluded.referrer ELSE sessions.referrer END,
      max_resume_pct = MAX(sessions.max_resume_pct, excluded.max_resume_pct),
      max_cover_pct = MAX(sessions.max_cover_pct, excluded.max_cover_pct),
      opened_resume = MAX(sessions.opened_resume, excluded.opened_resume),
      opened_cover = MAX(sessions.opened_cover, excluded.opened_cover),
      opened_qa = MAX(sessions.opened_qa, excluded.opened_qa),
      lit_candles = CASE WHEN length(excluded.lit_candles) >= length(sessions.lit_candles) THEN excluded.lit_candles ELSE sessions.lit_candles END,
      event_count = sessions.event_count + excluded.event_count
  `;

  const statements = [
    env.DB.prepare(upsertSql).bind(
      sessionId,
      visitorId,
      startedAt,
      lastSeenAt,
      durationSec,
      refTag,
      utmSource,
      utmMedium,
      utmCampaign,
      referrer,
      deviceType,
      osBrowser,
      screenSize,
      country,
      maxResumePct,
      maxCoverPct,
      openedResume,
      openedCover,
      openedQa,
      litCandlesJson,
      validEvents.length
    )
  ];

  const insertEvSql =
    'INSERT INTO events (session_id, created_at, event_name, event_label, meta_json) VALUES (?, ?, ?, ?, ?)';
  for (let i = 0; i < validEvents.length; i++) {
    const ev = validEvents[i];
    statements.push(
      env.DB.prepare(insertEvSql).bind(sessionId, ev.createdAt, ev.evName, ev.evLabel, ev.metaJson)
    );
  }

  await env.DB.batch(statements);
  return jsonResponse(request, env, { ok: true, accepted_events: validEvents.length }, 200);
}

function buildDateThreshold(daysParam) {
  if (!daysParam || daysParam === 'all') return '';
  const days = clampInt(daysParam, 1, 3650);
  const d = new Date(Date.now() - days * 86400 * 1000);
  return d.toISOString();
}

async function handleListSessions(request, env, url) {
  const days = url.searchParams.get('days') || 'all';
  const refFilter = clampStr(url.searchParams.get('ref'), 100);
  const actFilter = clampStr(url.searchParams.get('filter'), 32) || 'all';
  const search = clampStr(url.searchParams.get('q'), 100).toLowerCase();
  const limit = clampInt(url.searchParams.get('limit') || 200, 1, 500);

  const dateWhere = [];
  const dateBinds = [];
  const threshold = buildDateThreshold(days);
  if (threshold) {
    dateWhere.push('started_at >= ?');
    dateBinds.push(threshold);
  }

  const refWhereSql = dateWhere.length ? 'WHERE ' + dateWhere.join(' AND ') : '';
  const refRes = await env.DB.prepare(
    `SELECT ref_tag, COUNT(*) AS cnt FROM sessions ${refWhereSql} GROUP BY ref_tag ORDER BY cnt DESC`
  )
    .bind(...dateBinds)
    .all();

  const where = dateWhere.slice();
  const binds = dateBinds.slice();

  if (refFilter && refFilter !== 'ALL') {
    if (refFilter === '__NONE__') {
      where.push("ref_tag = ''");
    } else {
      where.push('ref_tag = ?');
      binds.push(refFilter);
    }
  }

  if (actFilter === 'resume') where.push('opened_resume = 1');
  else if (actFilter === 'cover') where.push('opened_cover = 1');
  else if (actFilter === 'qa') where.push('opened_qa = 1');
  else if (actFilter === 'starred') where.push('is_starred = 1');

  if (search) {
    where.push(
      '(LOWER(ref_tag) LIKE ? OR LOWER(referrer) LIKE ? OR LOWER(memo) LIKE ? OR LOWER(os_browser) LIKE ? OR LOWER(session_id) LIKE ? OR LOWER(utm_source) LIKE ?)'
    );
    const pat = '%' + search + '%';
    binds.push(pat, pat, pat, pat, pat, pat);
  }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const listSql = `SELECT * FROM sessions ${whereSql} ORDER BY started_at DESC LIMIT ?`;
  const listRes = await env.DB.prepare(listSql).bind(...binds, limit).all();
  const sessions = listRes.results || [];

  const summarySql = `
    SELECT
      COUNT(*) AS total_sessions,
      COUNT(DISTINCT visitor_id) AS unique_visitors,
      COALESCE(SUM(opened_resume), 0) AS resume_sessions,
      COALESCE(AVG(CASE WHEN opened_resume = 1 THEN max_resume_pct END), 0) AS avg_resume_pct,
      COALESCE(SUM(opened_cover), 0) AS cover_sessions,
      COALESCE(AVG(CASE WHEN opened_cover = 1 THEN max_cover_pct END), 0) AS avg_cover_pct,
      COALESCE(SUM(opened_qa), 0) AS qa_sessions,
      COALESCE(AVG(duration_sec), 0) AS avg_duration_sec
    FROM sessions
    ${whereSql}
  `;
  const summaryRow = await env.DB.prepare(summarySql).bind(...binds).first();

  return jsonResponse(request, env, {
    ok: true,
    summary: {
      total_sessions: Number(summaryRow?.total_sessions || 0),
      unique_visitors: Number(summaryRow?.unique_visitors || 0),
      resume_sessions: Number(summaryRow?.resume_sessions || 0),
      avg_resume_pct: Math.round(Number(summaryRow?.avg_resume_pct || 0)),
      cover_sessions: Number(summaryRow?.cover_sessions || 0),
      avg_cover_pct: Math.round(Number(summaryRow?.avg_cover_pct || 0)),
      qa_sessions: Number(summaryRow?.qa_sessions || 0),
      avg_duration_sec: Math.round(Number(summaryRow?.avg_duration_sec || 0))
    },
    ref_breakdown: (refRes.results || []).map((r) => ({
      ref_tag: r.ref_tag || '',
      count: Number(r.cnt || 0)
    })),
    sessions
  });
}

async function handleGetSessionDetail(request, env, sessionId) {
  const session = await env.DB.prepare('SELECT * FROM sessions WHERE session_id = ?')
    .bind(sessionId)
    .first();
  if (!session) {
    return jsonResponse(request, env, { ok: false, error: 'Session not found' }, 404);
  }
  const eventsRes = await env.DB.prepare(
    'SELECT id, session_id, created_at, event_name, event_label, meta_json FROM events WHERE session_id = ? ORDER BY id ASC'
  )
    .bind(sessionId)
    .all();
  return jsonResponse(request, env, {
    ok: true,
    session,
    events: eventsRes.results || []
  });
}

async function handlePatchSession(request, env, sessionId) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, env, { ok: false, error: 'Invalid JSON' }, 400);
  }
  const existing = await env.DB.prepare('SELECT session_id, memo, is_starred FROM sessions WHERE session_id = ?')
    .bind(sessionId)
    .first();
  if (!existing) {
    return jsonResponse(request, env, { ok: false, error: 'Session not found' }, 404);
  }

  const nextMemo =
    body && Object.prototype.hasOwnProperty.call(body, 'memo')
      ? clampStr(body.memo, 300)
      : existing.memo;
  const nextStarred =
    body && Object.prototype.hasOwnProperty.call(body, 'is_starred')
      ? body.is_starred
        ? 1
        : 0
      : existing.is_starred;

  await env.DB.prepare('UPDATE sessions SET memo = ?, is_starred = ? WHERE session_id = ?')
    .bind(nextMemo, nextStarred, sessionId)
    .run();

  return jsonResponse(request, env, {
    ok: true,
    session_id: sessionId,
    memo: nextMemo,
    is_starred: nextStarred
  });
}

async function handleDeleteSessions(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, env, { ok: false, error: 'Invalid JSON' }, 400);
  }

  if (body && body.delete_all === true) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM events'),
      env.DB.prepare('DELETE FROM sessions')
    ]);
    return jsonResponse(request, env, { ok: true, deleted_all: true });
  }

  const ids = Array.isArray(body?.session_ids)
    ? body.session_ids.map((id) => clampStr(id, 64)).filter(Boolean).slice(0, 200)
    : [];

  if (!ids.length) {
    return jsonResponse(request, env, { ok: false, error: 'No session_ids specified' }, 400);
  }

  const placeholders = ids.map(() => '?').join(',');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM events WHERE session_id IN (${placeholders})`).bind(...ids),
    env.DB.prepare(`DELETE FROM sessions WHERE session_id IN (${placeholders})`).bind(...ids)
  ]);

  return jsonResponse(request, env, { ok: true, deleted_count: ids.length });
}

async function handleExport(request, env) {
  const [sessionsRes, eventsRes] = await Promise.all([
    env.DB.prepare('SELECT * FROM sessions ORDER BY started_at DESC LIMIT 2000').all(),
    env.DB.prepare('SELECT * FROM events ORDER BY id ASC LIMIT 10000').all()
  ]);

  return jsonResponse(request, env, {
    ok: true,
    exported_at: new Date().toISOString(),
    sessions: sessionsRes.results || [],
    events: eventsRes.results || []
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;

    try {
      if (pathname === '/api/health' && request.method === 'GET') {
        return jsonResponse(request, env, { ok: true, service: 'resume-visitor-logger' });
      }

      if (pathname === '/api/collect' && request.method === 'POST') {
        return await handleCollect(request, env);
      }

      if (pathname.startsWith('/api/admin/')) {
        const auth = await verifyAdminAuth(request, env);
        if (!auth.ok) {
          return jsonResponse(request, env, { ok: false, error: auth.error }, auth.status);
        }

        if (pathname === '/api/admin/sessions' && request.method === 'GET') {
          return await handleListSessions(request, env, url);
        }
        if (pathname === '/api/admin/sessions' && request.method === 'DELETE') {
          return await handleDeleteSessions(request, env);
        }
        if (pathname === '/api/admin/export' && request.method === 'GET') {
          return await handleExport(request, env);
        }

        const detailMatch = pathname.match(/^\/api\/admin\/sessions\/([^/]+)$/);
        if (detailMatch) {
          const sid = decodeURIComponent(detailMatch[1]);
          if (request.method === 'GET') {
            return await handleGetSessionDetail(request, env, sid);
          }
          if (request.method === 'PATCH') {
            return await handlePatchSession(request, env, sid);
          }
        }
      }

      return jsonResponse(request, env, { ok: false, error: 'Not Found' }, 404);
    } catch (err) {
      return jsonResponse(
        request,
        env,
        { ok: false, error: err && err.message ? err.message : 'Internal Server Error' },
        500
      );
    }
  }
};
