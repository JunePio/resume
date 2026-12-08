import { PORTFOLIO_DATA } from '../../data/portfolio';
import { NOVELS_DATA } from '../../data/novels';
import { QA_WORKBOOK_DATA } from '../../data/qaWorkbook';
import type { NovelItem } from '../../data/types';
import {
  escapeHtml,
  extractYouTubeId,
  getFallbackVideoThumbSvg,
  sanitizeUrl,
  withBase,
} from '../utils/basePath';
import { state } from './state';

export function renderSafeLocalImg(rawPath: string | undefined, altText: string, className: string): string {
  if (!rawPath) return '';
  const src = withBase(rawPath);
  return (
    `<img class="${escapeHtml(className)}" src="${escapeHtml(src)}" alt="${escapeHtml(altText)}" loading="lazy" ` +
    `onerror="this.onerror=null;if(this.parentElement)this.parentElement.classList.add('is-img-fallback');">`
  );
}

export function getAppIconSvg(type: string): string {
  if (type === 'posepik') {
    return (
      '<svg viewBox="0 0 44 44" width="38" height="38" fill="none" aria-hidden="true">' +
      '<rect x="6" y="10" width="32" height="24" rx="7" stroke="#FBBF24" stroke-width="2.2"/>' +
      '<circle cx="22" cy="22" r="6.5" stroke="#FFFDF5" stroke-width="2"/>' +
      '<circle cx="22" cy="18.2" r="2.1" fill="#FBBF24"/>' +
      '<path d="M17.5 26.2C18.5 23.8 25.5 23.8 26.5 26.2" stroke="#FBBF24" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="32.5" cy="15.2" r="1.6" fill="#F59E0B"/>' +
      '</svg>'
    );
  }
  return (
    '<svg viewBox="0 0 44 44" width="38" height="38" fill="none" aria-hidden="true">' +
    '<rect x="9" y="12" width="20" height="24" rx="4" fill="rgba(56,189,248,0.16)" stroke="#38BDF8" stroke-width="2"/>' +
    '<rect x="15" y="8" width="20" height="24" rx="4" fill="#101A2B" stroke="#FBBF24" stroke-width="2"/>' +
    '<path d="M25 14L26.5 18.2L30.5 19.7L26.5 21.2L25 25.4L23.5 21.2L19.5 19.7L23.5 18.2L25 14Z" fill="#FFFDF5"/>' +
    '</svg>'
  );
}

export function getNovelStats(novel: NovelItem): { cleanChars: number; estMinutes: number } {
  const cleanChars = String(novel.content || '').replace(/\s+/g, '').length;
  const estMinutes = Math.max(1, Math.round(cleanChars / 500));
  return { cleanChars, estMinutes };
}

function renderPanel1Html(): string {
  const p = PORTFOLIO_DATA.profile;
  const li = PORTFOLIO_DATA.linkedinProfile;
  const linkedinHref = sanitizeUrl(p.linkedinUrl);
  const trainingCount = PORTFOLIO_DATA.resumeData?.trainings?.length ?? 11;
  const certCount = PORTFOLIO_DATA.resumeData?.certifications?.length ?? 7;

  const highlightsHtml = p.highlights
    .map(
      (h) =>
        `<div class="highlight-card">` +
        `<span class="highlight-label">${escapeHtml(h.label)}</span>` +
        `<strong class="highlight-value">${escapeHtml(h.value)}</strong>` +
        `<p class="highlight-detail">${escapeHtml(h.detail)}</p>` +
        `</div>`
    )
    .join('');

  const keywordsHtml = p.keywords.map((tag) => `<span class="tech-tag">${escapeHtml(tag)}</span>`).join('');

  let careerSnapshotHtml = '';
  if (li) {
    const expHtml = (li.experiences || [])
      .map(
        (exp) =>
          `<div class="career-timeline-item">` +
          `<div class="career-item-head">` +
          `<span class="career-period mono-num">${escapeHtml(exp.period)}</span>` +
          `<strong class="career-org">${escapeHtml(exp.org)}</strong>` +
          `</div>` +
          `<h5 class="career-role">${escapeHtml(exp.role)}</h5>` +
          `<p class="career-desc">${escapeHtml(exp.desc)}</p>` +
          `</div>`
      )
      .join('');

    const eduHtml = (li.education || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('');
    const certHtml = (li.certifications || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('');

    careerSnapshotHtml =
      `<div class="linkedin-resume-section">` +
      `<div class="linkedin-section-head">` +
      `<div>` +
      `<span class="mono-badge">${escapeHtml(li.badge || 'CAREER & LINKEDIN SNAPSHOT')}</span>` +
      `<h3 class="linkedin-section-title">${escapeHtml(li.headline)}</h3>` +
      `</div>` +
      (p.linkedinUrl
        ? `<a class="btn-brass-solid" href="${linkedinHref}" target="_blank" rel="noopener" data-linkedin-link="true">LinkedIn 프로필 바로가기 ↗</a>`
        : '') +
      `</div>` +
      `<p class="linkedin-about-copy">${escapeHtml(li.about)}</p>` +
      `<div class="career-bento-grid">` +
      `<div class="career-block">` +
      `<h4 class="career-block-title">주요 경력 및 프로덕트 타임라인</h4>` +
      `<div class="career-timeline">${expHtml}</div>` +
      `</div>` +
      `<div class="career-side-stack">` +
      `<div class="career-block">` +
      `<h4 class="career-block-title">교육 · 훈련 이수</h4>` +
      `<ul class="career-bullet-list">${eduHtml}</ul>` +
      `</div>` +
      `<div class="career-block">` +
      `<h4 class="career-block-title">보유 자격증</h4>` +
      `<ul class="career-bullet-list">${certHtml}</ul>` +
      `</div>` +
      `</div>` +
      `</div>` +
      `</div>`;
  }

  const cupPhotoHtml = p.cardProfilePhoto
    ? `<div class="profile-cup-frame">${renderSafeLocalImg(
        p.cardProfilePhoto,
        `${p.name} 커피잔 라떼아트 프로필 사진`,
        'profile-cup-img'
      )}</div>`
    : '';

  return (
    `<div class="profile-grid">` +
    `<div class="profile-summary-box">` +
    `<div class="profile-hero-head">` +
    cupPhotoHtml +
    `<div class="profile-hero-titles">` +
    `<div class="profile-name-row">` +
    `<h3>${escapeHtml(p.name)}</h3>` +
    `<span>${escapeHtml(p.englishName)} · ${escapeHtml(p.tagline)}</span>` +
    `</div>` +
    `<p class="profile-hero-caption">따뜻한 시선으로 일상의 문제를 포착하고 프로덕트로 빚어냅니다.</p>` +
    `</div>` +
    `</div>` +
    `<p class="profile-bio">${escapeHtml(p.summary)}</p>` +
    `<div class="tag-list">${keywordsHtml}</div>` +
    `<div class="highlights-grid">${highlightsHtml}</div>` +
    `</div>` +
    `<div class="credentials-column">` +
    `<div class="doc-card">` +
    `<div class="doc-card-head">` +
    `<h4 class="doc-card-title">연락처 &amp; LinkedIn</h4>` +
    `<span class="mono-badge">CONTACT</span>` +
    `</div>` +
    `<p class="doc-card-sub">이메일을 원클릭 복사하거나 LinkedIn 프로필을 바로 열람할 수 있습니다.</p>` +
    `<div class="email-copy-row">` +
    `<span class="email-value">${escapeHtml(p.email)}</span>` +
    `<button type="button" class="btn-brass-solid" data-copy-email="${escapeHtml(p.email)}">이메일 복사</button>` +
    `</div>` +
    (p.linkedinUrl
      ? `<a class="btn-brass-outline" href="${linkedinHref}" target="_blank" rel="noopener" data-linkedin-link="true">LinkedIn (${escapeHtml(
          p.linkedinLabel || 'younghwen'
        )}) ↗</a>`
      : '') +
    `</div>` +
    `<div class="doc-card">` +
    `<div class="doc-card-head">` +
    `<h4 class="doc-card-title">공식 이력서 (웹 열람)</h4>` +
    `<span class="mono-badge">RESUME</span>` +
    `</div>` +
    `<p class="doc-card-sub">인적 프로필, 4년+ 실무 및 상용 iOS 경력, 학력·대외활동, 직업훈련 ${trainingCount}건, 자격증 ${certCount}종을 웹에서 바로 확인합니다.</p>` +
    `<button type="button" class="btn-brass-solid" data-open-resume="candle_1_panel">이력서 바로 보기 ✦</button>` +
    `</div>` +
    `<div class="doc-card">` +
    `<div class="doc-card-head">` +
    `<h4 class="doc-card-title">자기소개서 (웹 열람)</h4>` +
    `<span class="mono-badge">COVER LETTER</span>` +
    `</div>` +
    `<p class="doc-card-sub">성격·가치관, 4년+ 실무 및 상용 iOS 앱 기술서, 지원동기를 사이트 내 전용 리더로 바로 읽습니다.</p>` +
    `<button type="button" class="btn-brass-solid" data-open-cover-letter="candle_1_panel">자기소개서 바로 읽기 ✦</button>` +
    `</div>` +
    `</div>` +
    `</div>` +
    careerSnapshotHtml
  );
}

function renderPanel2Html(): string {
  const cards = PORTFOLIO_DATA.iosApps
    .map((app, idx) => {
      const badgeList = app.badges || app.statusBadges || [];
      const badges = badgeList
        .map((b, bIdx) => {
          const cls = bIdx === 0 ? 'status-badge-live' : 'status-badge-platform';
          return `<span class="${cls}">${escapeHtml(b)}</span>`;
        })
        .join('');

      const tagList = app.techTags || app.tags || [];
      const tags = tagList.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('');

      const highlightList = app.highlights || [];
      const highlightsHtml = highlightList
        .map(
          (item) =>
            `<div class="app-highlight-item">` +
            `<span class="app-highlight-label">${escapeHtml(item.label)}</span>` +
            `<strong class="app-highlight-title">${escapeHtml(item.title)}</strong>` +
            `<p class="app-highlight-desc">${escapeHtml(item.desc)}</p>` +
            `</div>`
        )
        .join('');

      const accBodyId = `acc-ios-${app.id}-${idx}`;
      const analyticsAppName = app.analyticsName || app.name;
      const landingHref = sanitizeUrl(app.landingUrl || app.websiteUrl);
      const landingText = app.landingLabel || '공식 웹사이트';
      const hasAppStore = Boolean(app.appStoreUrl && app.appStoreUrl.trim());
      const demoYtId = extractYouTubeId(app.demoVideoUrl);

      const appStoreBtnHtml = hasAppStore
        ? `<a class="btn-brass-outline" href="${sanitizeUrl(
            app.appStoreUrl
          )}" target="_blank" rel="noopener" data-app-store="${escapeHtml(analyticsAppName)}">App Store에서 보기 ↗</a>`
        : '';

      const demoBtnHtml = demoYtId
        ? `<button type="button" class="btn-brass-solid" data-play-video="${escapeHtml(
            app.demoVideoUrl
          )}" data-video-title="${escapeHtml(
            app.demoVideoTitle || `${app.name} 시연 영상`
          )}" data-video-section="ios_app_demo">${escapeHtml(app.demoVideoLabel || '시연 영상 재생 ▶')}</button>`
        : '';

      return (
        `<article class="app-card">` +
        `<div class="app-card-top">` +
        `<div class="ios-icon-frame is-${escapeHtml(app.iconType || app.id)}">${getAppIconSvg(
          app.iconType || app.id
        )}</div>` +
        `<div class="app-title-meta">` +
        `<div class="app-badges">${badges}</div>` +
        `<h3 class="app-name">${escapeHtml(app.name)}</h3>` +
        `<p class="app-category">${escapeHtml(app.subtitle || app.categoryLabel)}</p>` +
        `</div>` +
        `</div>` +
        `<p class="app-oneliner">${escapeHtml(app.summary || app.oneLiner)}</p>` +
        `<div class="tag-list">${tags}</div>` +
        `<div class="accordion-wrap">` +
        `<button type="button" class="accordion-trigger" aria-expanded="false" aria-controls="${accBodyId}">` +
        `<span>개발 아키텍처 · 실기기 QA · 운영 성과 보기</span>` +
        `<span class="accordion-chevron" aria-hidden="true">▼</span>` +
        `</button>` +
        `<div class="accordion-body" id="${accBodyId}" hidden>` +
        `<div class="app-highlights-stack">${highlightsHtml}</div>` +
        `</div>` +
        `</div>` +
        `<div class="app-cta-group">` +
        `<a class="btn-brass-solid" href="${landingHref}" target="_blank" rel="noopener" data-app-landing="${escapeHtml(
          analyticsAppName
        )}">${escapeHtml(landingText)} ↗</a>` +
        appStoreBtnHtml +
        demoBtnHtml +
        `</div>` +
        `</article>`
      );
    })
    .join('');

  return `<div class="apps-bento-grid">${cards}</div>`;
}

function renderPanel3Html(): string {
  const fv = PORTFOLIO_DATA.featuredVideo;
  const qa = PORTFOLIO_DATA.qaPortfolio;
  const fvId = extractYouTubeId(fv.youtubeUrl);
  const fvThumb = fvId ? `https://i.ytimg.com/vi/${fvId}/hqdefault.jpg` : getFallbackVideoThumbSvg(fv.title);
  const fvFallback = getFallbackVideoThumbSvg(fv.title);

  const summaryHtml = fv.summaryLines
    .map(
      (s) =>
        `<div class="summary-line-item"><strong>${escapeHtml(s.label)}</strong><span>${escapeHtml(s.text)}</span></div>`
    )
    .join('');

  const metricsHtml = qa.metrics
    .map(
      (m) =>
        `<div class="qa-metric-box"><span class="qa-metric-label">${escapeHtml(
          m.label
        )}</span><span class="qa-metric-value">${escapeHtml(m.value)}</span></div>`
    )
    .join('');

  const qaDetailsHtml = qa.summaryDetails.map((d) => `<li>${escapeHtml(d)}</li>`).join('');

  const xlsxHref = withBase(QA_WORKBOOK_DATA.fileName);
  const openQaViewerBtnHtml =
    '<button type="button" class="btn-brass-solid" data-open-qa-workbook="test-cases">' +
    'QA 문서 웹에서 바로 보기 (3시트 · 219 TC) ↗</button>';
  const downloadXlsxBtnHtml =
    xlsxHref && xlsxHref !== '#'
      ? `<a class="btn-brass-outline" href="${escapeHtml(xlsxHref)}" download="${escapeHtml(
          QA_WORKBOOK_DATA.downloadName
        )}" data-qa-download="true">원본 Excel (.xlsx) 다운로드 ⬇</a>`
      : '';
  const driveBtnHtml =
    qa.driveUrl && qa.driveUrl.trim()
      ? `<a class="btn-ghost-sm" href="${sanitizeUrl(qa.driveUrl)}" target="_blank" rel="noopener" data-qa-drive="true">Google Drive ↗</a>`
      : '';

  const guma = qa.gumaProject;
  const gumaYtId = guma ? extractYouTubeId(guma.demoVideoUrl) : '';
  const gumaThumb = gumaYtId
    ? `https://i.ytimg.com/vi/${gumaYtId}/hqdefault.jpg`
    : guma
      ? getFallbackVideoThumbSvg(guma.demoTitle)
      : '';
  const gumaFallback = guma ? getFallbackVideoThumbSvg(guma.demoTitle) : '';
  const gumaRolesHtml =
    guma && Array.isArray(guma.myRoles)
      ? guma.myRoles
          .map(
            (r) =>
              `<div class="guma-role-card"><span class="mono-badge">${escapeHtml(
                r.badge
              )}</span><h5>${escapeHtml(r.title)}</h5><p>${escapeHtml(r.desc)}</p></div>`
          )
          .join('')
      : '';

  const gumaHtml = guma
    ? `<div class="guma-project-wrap">` +
      `<div class="guma-role-header"><span class="mono-badge">${escapeHtml(
        guma.badge
      )}</span><h4>이준영 프로젝트 담당 역할 &amp; 결과물 시연</h4></div>` +
      `<div class="guma-role-grid">${gumaRolesHtml}</div>` +
      (gumaYtId
        ? `<div class="qa-demo-card guma-demo-card">` +
          `<button type="button" class="video-thumb-btn" data-play-video="${escapeHtml(
            guma.demoVideoUrl
          )}" data-video-title="${escapeHtml(
            guma.demoTitle
          )}" data-video-section="qa_guma_demo" aria-label="구마야 산책가자 시연 영상 재생">` +
          `<img class="video-thumb-img" src="${gumaThumb}" alt="${escapeHtml(
            guma.demoTitle
          )} 썸네일" loading="lazy" onerror="this.onerror=null;this.src='${gumaFallback}';">` +
          `<span class="video-play-halo" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>` +
          (guma.demoDuration ? `<span class="video-duration-pill">${escapeHtml(guma.demoDuration)}</span>` : '') +
          `</button>` +
          `<div class="qa-demo-info">` +
          `<span class="mono-badge">PROJECT RESULT DEMO</span>` +
          `<h4>${escapeHtml(guma.demoTitle)}</h4>` +
          `<p class="qa-demo-desc">${escapeHtml(guma.demoDesc)}</p>` +
          `<div class="qa-demo-actions">` +
          `<button type="button" class="btn-brass-solid" data-play-video="${escapeHtml(
            guma.demoVideoUrl
          )}" data-video-title="${escapeHtml(
            guma.demoTitle
          )}" data-video-section="qa_guma_demo">결과물 시연 영상 보기 ▶</button>` +
          `<button type="button" class="btn-brass-outline" data-open-qa-workbook="report">테스트 결과 보고서 보기 ↗</button>` +
          `</div>` +
          `</div>` +
          `</div>`
        : '') +
      `</div>`
    : '';

  const autoDemo = qa.automationDemo;
  const autoYtId = autoDemo ? extractYouTubeId(autoDemo.youtubeUrl) : '';
  const autoThumb = autoYtId
    ? `https://i.ytimg.com/vi/${autoYtId}/hqdefault.jpg`
    : autoDemo
      ? getFallbackVideoThumbSvg(autoDemo.title)
      : '';
  const autoFallback = autoDemo ? getFallbackVideoThumbSvg(autoDemo.title) : '';
  const autoTagsHtml =
    autoDemo && Array.isArray(autoDemo.techTags)
      ? autoDemo.techTags.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('')
      : '';

  const autoDemoCardHtml = autoDemo
    ? `<div class="qa-demo-card">` +
      `<button type="button" class="video-thumb-btn" data-play-video="${escapeHtml(
        autoDemo.youtubeUrl
      )}" data-video-title="${escapeHtml(
        autoDemo.title
      )}" data-video-section="qa_automation_demo" aria-label="스마트폰 테스트 자동화 시연 영상 재생: ${escapeHtml(
        autoDemo.title
      )}">` +
      `<img class="video-thumb-img" src="${autoThumb}" alt="${escapeHtml(
        autoDemo.title
      )} 썸네일" loading="lazy" onerror="this.onerror=null;this.src='${autoFallback}';">` +
      `<span class="video-play-halo" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>` +
      (autoDemo.duration ? `<span class="video-duration-pill">${escapeHtml(autoDemo.duration)}</span>` : '') +
      `</button>` +
      `<div class="qa-demo-info">` +
      `<span class="mono-badge">${escapeHtml(autoDemo.badge)}</span>` +
      `<h4>${escapeHtml(autoDemo.title)}</h4>` +
      `<p class="qa-demo-desc">${escapeHtml(autoDemo.description)}</p>` +
      `<div class="tag-list">${autoTagsHtml}</div>` +
      `<div class="qa-demo-actions">` +
      `<button type="button" class="btn-brass-solid" data-play-video="${escapeHtml(
        autoDemo.youtubeUrl
      )}" data-video-title="${escapeHtml(
        autoDemo.title
      )}" data-video-section="qa_automation_demo">시연 영상 재생 ▶</button>` +
      `</div>` +
      `</div>` +
      `</div>`
    : '';

  const physicalAi = PORTFOLIO_DATA.physicalAiShowcase;
  let physicalAiHtml = '';
  if (physicalAi && Array.isArray(physicalAi.demos) && physicalAi.demos.length) {
    const paMetricsHtml = (physicalAi.metrics || [])
      .map(
        (m) =>
          `<div class="qa-metric-box"><span class="qa-metric-label">${escapeHtml(
            m.label
          )}</span><span class="qa-metric-value">${escapeHtml(m.value)}</span></div>`
      )
      .join('');

    const paDemosHtml = physicalAi.demos
      .map((demo) => {
        const ytId = extractYouTubeId(demo.youtubeUrl);
        const thumbUrl = ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : getFallbackVideoThumbSvg(demo.title);
        const fallback = getFallbackVideoThumbSvg(demo.title);
        const tagsHtml = (demo.techTags || []).map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('');

        return (
          `<article class="physical-ai-demo-card">` +
          `<button type="button" class="video-thumb-btn" data-play-video="${escapeHtml(
            demo.youtubeUrl
          )}" data-video-title="${escapeHtml(
            demo.title
          )}" data-video-section="physical_ai_demo" aria-label="${escapeHtml(demo.title)} 시연 영상 재생">` +
          `<img class="video-thumb-img" src="${thumbUrl}" alt="${escapeHtml(
            demo.title
          )} 썸네일" width="480" height="360" loading="lazy" onerror="this.onerror=null;this.src='${fallback}';">` +
          `<span class="video-play-halo" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>` +
          (demo.duration ? `<span class="video-duration-pill">${escapeHtml(demo.duration)}</span>` : '') +
          `</button>` +
          `<div class="physical-ai-demo-body">` +
          `<span class="mono-badge">${escapeHtml(demo.badge)}</span>` +
          `<h4>${escapeHtml(demo.title)}</h4>` +
          `<p class="qa-demo-desc">${escapeHtml(demo.description)}</p>` +
          `<div class="tag-list">${tagsHtml}</div>` +
          `<div class="qa-demo-actions">` +
          `<button type="button" class="btn-brass-solid" data-play-video="${escapeHtml(
            demo.youtubeUrl
          )}" data-video-title="${escapeHtml(
            demo.title
          )}" data-video-section="physical_ai_demo">시연 영상 재생 ▶</button>` +
          `</div>` +
          `</div>` +
          `</article>`
        );
      })
      .join('');

    physicalAiHtml =
      `<div class="qa-card physical-ai-card">` +
      `<div class="qa-header-row">` +
      `<div>` +
      `<span class="mono-badge">${escapeHtml(physicalAi.badge)}</span>` +
      `<h3>${escapeHtml(physicalAi.title)}</h3>` +
      `<p class="qa-subtitle">${escapeHtml(physicalAi.subtitle)}</p>` +
      `</div>` +
      `</div>` +
      (paMetricsHtml ? `<div class="qa-metrics-grid">${paMetricsHtml}</div>` : '') +
      `<div class="physical-ai-demo-grid">${paDemosHtml}</div>` +
      `</div>`;
  }

  return (
    `<div class="vision-qa-stack">` +
    `<div class="featured-video-card">` +
    `<button type="button" class="video-thumb-btn" data-play-video="${escapeHtml(
      fv.youtubeUrl
    )}" data-video-title="${escapeHtml(
      fv.title
    )}" data-video-section="featured_portfolio" aria-label="대표 포트폴리오 영상 재생: ${escapeHtml(fv.title)}">` +
    `<img class="video-thumb-img" src="${fvThumb}" alt="${escapeHtml(
      fv.title
    )} 썸네일" loading="lazy" onerror="this.onerror=null;this.src='${fvFallback}';">` +
    `<span class="video-play-halo" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>` +
    (fv.duration ? `<span class="video-duration-pill">${escapeHtml(fv.duration)}</span>` : '') +
    `</button>` +
    `<div class="featured-video-info">` +
    `<span class="mono-badge">${escapeHtml(fv.badge)}</span>` +
    `<h3>${escapeHtml(fv.title)}</h3>` +
    `<div class="summary-3line">${summaryHtml}</div>` +
    `<button type="button" class="btn-brass-solid" data-play-video="${escapeHtml(
      fv.youtubeUrl
    )}" data-video-title="${escapeHtml(
      fv.title
    )}" data-video-section="featured_portfolio">시네마 모드로 영상 보기 ▶</button>` +
    `</div>` +
    `</div>` +
    `<div class="qa-card">` +
    `<div class="qa-header-row">` +
    `<div>` +
    `<span class="mono-badge">${escapeHtml(qa.badge)}</span>` +
    `<h3>${escapeHtml(qa.title)}</h3>` +
    `<p class="qa-subtitle">${escapeHtml(qa.subtitle)}</p>` +
    `</div>` +
    `<div class="qa-header-actions">${openQaViewerBtnHtml}${downloadXlsxBtnHtml}${driveBtnHtml}</div>` +
    `</div>` +
    `<div class="qa-metrics-grid">${metricsHtml}</div>` +
    gumaHtml +
    autoDemoCardHtml +
    `<div class="accordion-wrap" style="margin-bottom:0">` +
    `<button type="button" class="accordion-trigger" aria-expanded="false" aria-controls="acc-qa-summary">` +
    `<span>검증 요약 상세 보기</span><span class="accordion-chevron" aria-hidden="true">▼</span>` +
    `</button>` +
    `<div class="accordion-body" id="acc-qa-summary" hidden><ul class="detail-list">${qaDetailsHtml}</ul></div>` +
    `</div>` +
    `</div>` +
    physicalAiHtml +
    `</div>`
  );
}

function renderPanel4Html(): string {
  const ch = PORTFOLIO_DATA.youtubeChannel;
  const cardsHtml = PORTFOLIO_DATA.videoArchive
    .map((v) => {
      const ytId = extractYouTubeId(v.youtubeUrl);
      const thumbUrl = ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : getFallbackVideoThumbSvg(v.title);
      const fallback = getFallbackVideoThumbSvg(v.title);
      const tags = v.tags.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('');

      return (
        `<article class="archive-card">` +
        `<button type="button" class="video-thumb-btn" data-play-video="${escapeHtml(
          v.youtubeUrl
        )}" data-video-title="${escapeHtml(
          v.title
        )}" data-video-section="youtube_archive" aria-label="영상 재생: ${escapeHtml(v.title)}">` +
        `<img class="video-thumb-img" src="${thumbUrl}" alt="${escapeHtml(
          v.title
        )} 썸네일" loading="lazy" onerror="this.onerror=null;this.src='${fallback}';">` +
        `<span class="video-play-halo" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>` +
        (v.duration ? `<span class="video-duration-pill">${escapeHtml(v.duration)}</span>` : '') +
        `</button>` +
        `<div class="archive-card-body">` +
        `<h3 class="archive-card-title">${escapeHtml(v.title)}</h3>` +
        `<p class="archive-card-goal">${escapeHtml(v.goal)}</p>` +
        `<div class="tag-list">${tags}</div>` +
        `</div>` +
        `</article>`
      );
    })
    .join('');

  return (
    `<div class="yt-banner-card">` +
    `<div class="yt-banner-copy">` +
    `<span class="mono-badge">${escapeHtml(ch.badge)}</span>` +
    `<h3>${escapeHtml(ch.name)}</h3>` +
    `<p>${escapeHtml(ch.description)}</p>` +
    `<p class="yt-direction">${escapeHtml(ch.direction)}</p>` +
    `</div>` +
    `<a class="btn-brass-solid" href="${sanitizeUrl(
      ch.channelUrl
    )}" target="_blank" rel="noopener" data-visit-yt="true">유튜브 채널 방문하기 ↗</a>` +
    `</div>` +
    `<div class="video-archive-grid">${cardsHtml}</div>`
  );
}

function renderPanel5Html(): string {
  const cards = NOVELS_DATA.map((novel) => {
    const stats = getNovelStats(novel);
    const teaser =
      novel.firstSentence ||
      String(novel.content || '')
        .split('\n')
        .find((line) => line.trim().length > 10 && !line.trim().startsWith('[')) ||
      '';

    return (
      `<article class="novel-card">` +
      `<div class="novel-card-meta">` +
      `<div class="novel-meta-left">` +
      `<span class="novel-cat-badge">[${escapeHtml(novel.category)}]</span>` +
      `<span class="novel-genre">${escapeHtml(novel.genre)}</span>` +
      `</div>` +
      `<span class="novel-read-time">약 ${stats.estMinutes}분 읽기</span>` +
      `</div>` +
      `<h3 class="novel-card-title">${escapeHtml(novel.title)}</h3>` +
      `<p class="novel-logline">${escapeHtml(novel.logline)}</p>` +
      `<div class="novel-teaser-box">` +
      `<span class="novel-teaser-label">FIRST SENTENCE TEASER</span>` +
      `<p class="novel-teaser-quote">“${escapeHtml(teaser)}”</p>` +
      `</div>` +
      `<div class="novel-card-footer">` +
      `<span class="novel-char-count">${stats.cleanChars.toLocaleString('ko-KR')}자 (공백 제외)</span>` +
      `<button type="button" class="btn-brass-solid" data-open-novel="${escapeHtml(novel.id)}">촛불 리더기로 읽기 ↗</button>` +
      `</div>` +
      `</article>`
    );
  }).join('');

  return `<div class="novels-grid">${cards}</div>`;
}

function renderPanelBodyHtml(candleId: number): string {
  switch (candleId) {
    case 1:
      return renderPanel1Html();
    case 2:
      return renderPanel2Html();
    case 3:
      return renderPanel3Html();
    case 4:
      return renderPanel4Html();
    case 5:
      return renderPanel5Html();
    default:
      return '';
  }
}

export interface ShowcaseDomRefs {
  showcaseEmptyState: HTMLElement | null;
  showcaseWorkspace: HTMLElement | null;
  viewModeBadge: HTMLElement | null;
  toggleViewModeBtn: HTMLElement | null;
  modeCandlePills: HTMLElement | null;
  showcasePanels: HTMLElement | null;
}

export function renderShowcase(dom: ShowcaseDomRefs): void {
  if (!dom.showcaseWorkspace || !dom.showcasePanels || !dom.showcaseEmptyState) return;

  const hasLit = state.litCandles.size > 0;
  if (!hasLit) {
    dom.showcaseEmptyState.hidden = false;
    dom.showcaseWorkspace.hidden = true;
    return;
  }

  dom.showcaseEmptyState.hidden = true;
  dom.showcaseWorkspace.hidden = false;

  if (dom.viewModeBadge) {
    dom.viewModeBadge.textContent =
      state.viewMode === 'all' ? '5개 전체 통합 보기' : '단일 촛불 집중 보기';
  }
  if (dom.toggleViewModeBtn) {
    dom.toggleViewModeBtn.textContent =
      state.viewMode === 'all' ? '선택한 촛불만 보기' : '5개 전체 통합 보기';
  }

  if (dom.modeCandlePills) {
    dom.modeCandlePills.innerHTML = PORTFOLIO_DATA.candlesMeta
      .map((meta) => {
        const isLit = state.litCandles.has(meta.id);
        const isActive = state.activeCandleId === meta.id;
        return (
          `<button type="button" class="mode-pill${isLit ? ' is-lit' : ''}${
            isActive ? ' is-active' : ''
          }" data-pill-candle="${meta.id}">` +
          `<span class="pill-dot" aria-hidden="true"></span>` +
          `<span>${escapeHtml(meta.numeral)} ${escapeHtml(meta.title)}</span>` +
          `</button>`
        );
      })
      .join('');
  }

  const idsToRender =
    state.viewMode === 'all'
      ? PORTFOLIO_DATA.candlesMeta.map((m) => m.id)
      : [state.activeCandleId || 1];

  dom.showcasePanels.innerHTML = idsToRender
    .map((id) => {
      const meta = PORTFOLIO_DATA.candlesMeta.find((m) => m.id === id);
      if (!meta) return '';
      return (
        `<section class="showcase-panel" id="panel-candle-${id}" aria-labelledby="panel-title-${id}">` +
        `<header class="panel-header">` +
        `<div>` +
        `<p class="panel-eyebrow">${escapeHtml(meta.panelEyebrow)}</p>` +
        `<h2 class="panel-title" id="panel-title-${id}">${escapeHtml(meta.panelTitle)}</h2>` +
        `</div>` +
        `<span class="mono-badge">${escapeHtml(meta.numeral)} · ${escapeHtml(meta.subtitle)}</span>` +
        `</header>` +
        renderPanelBodyHtml(id) +
        `</section>`
      );
    })
    .join('');
}
