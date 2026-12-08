import { PORTFOLIO_DATA } from '../../data/portfolio';
import { NOVELS_DATA } from '../../data/novels';
import { QA_WORKBOOK_DATA } from '../../data/qaWorkbook';
import type { QaSheetId } from '../../data/types';
import { forestSoundEngine } from '../audio/forestSoundEngine';
import { copyTextSafe, escapeHtml, extractYouTubeId, sanitizeUrl, withBase } from '../utils/basePath';
import { getNovelStats, renderSafeLocalImg } from './showcase';
import { state, type DocumentTheme, type ReaderTheme } from './state';
import { telemetry, trackEvent } from './telemetry';

export interface ModalsBridgeOptions {
  showToast: (msg: string) => void;
  syncSoundUi: () => void;
  onModalStateChange?: (anyOpen: boolean) => void;
}

export interface ModalsApi {
  openVideoLightbox: (youtubeUrl: string, title?: string, sourceSection?: string) => void;
  openNovelReader: (novelId: string) => void;
  openQaWorkbookModal: (initialSheet?: QaSheetId) => void;
  openResumeModal: (source?: string, sectionId?: string) => void;
  openCoverLetterModal: (source?: string, sectionId?: string) => void;
}

export function initModals(opts: ModalsBridgeOptions): ModalsApi {
  const { showToast, syncSoundUi, onModalStateChange } = opts;

  const dom = {
    body: document.body,
    videoLightbox: document.getElementById('video-lightbox'),
    lightboxTitle: document.getElementById('lightbox-title'),
    lightboxBadge: document.getElementById('lightbox-badge'),
    lightboxIframe: document.getElementById('lightbox-iframe') as HTMLIFrameElement | null,
    lightboxExternalLink: document.getElementById('lightbox-external-link') as HTMLAnchorElement | null,
    lightboxCloseBtn: document.getElementById('lightbox-close-btn'),

    ebookModal: document.getElementById('ebook-modal'),
    ebookProgressBar: document.getElementById('ebook-progress-bar'),
    ebookProgressText: document.getElementById('ebook-progress-text'),
    ebookCategoryBadge: document.getElementById('ebook-category-badge'),
    ebookTitle: document.getElementById('ebook-title'),
    ebookStats: document.getElementById('ebook-stats'),
    ebookScrollBody: document.getElementById('ebook-scroll-body'),
    ebookManuscript: document.getElementById('ebook-manuscript'),
    manuscriptGenre: document.getElementById('manuscript-genre'),
    manuscriptTitle: document.getElementById('manuscript-title'),
    manuscriptLogline: document.getElementById('manuscript-logline'),
    ebookContent: document.getElementById('ebook-content'),
    ebookFontDec: document.getElementById('ebook-font-dec'),
    ebookFontInc: document.getElementById('ebook-font-inc'),
    ebookFontSizeLabel: document.getElementById('ebook-font-size-label'),
    ebookFontSerif: document.getElementById('ebook-font-serif'),
    ebookFontSans: document.getElementById('ebook-font-sans'),
    ebookCloseBtn: document.getElementById('ebook-close-btn'),

    qaModal: document.getElementById('qa-workbook-modal'),
    qaModalDownloadLink: document.getElementById('qa-modal-download-link') as HTMLAnchorElement | null,
    qaModalCloseBtn: document.getElementById('qa-modal-close-btn'),
    qaTabsBar: document.getElementById('qa-tabs-bar'),
    qaFilterBar: document.getElementById('qa-filter-bar'),
    qaSearchInput: document.getElementById('qa-search-input') as HTMLInputElement | null,
    qaCategoryFilter: document.getElementById('qa-category-filter') as HTMLSelectElement | null,
    qaStatusPills: document.getElementById('qa-status-pills'),
    qaVisibleCount: document.getElementById('qa-visible-count'),
    qaModalBody: document.getElementById('qa-modal-body'),

    clModal: document.getElementById('cover-letter-modal'),
    clProgressBar: document.getElementById('cl-progress-bar'),
    clProgressText: document.getElementById('cl-progress-text'),
    clModalBadge: document.getElementById('cl-modal-badge'),
    clModalTitle: document.getElementById('cl-modal-title'),
    clModalSubtitle: document.getElementById('cl-modal-subtitle'),
    clFontDec: document.getElementById('cl-font-dec'),
    clFontInc: document.getElementById('cl-font-inc'),
    clFontSizeLabel: document.getElementById('cl-font-size-label'),
    clModalCloseBtn: document.getElementById('cl-modal-close-btn'),
    clTocBar: document.getElementById('cl-toc-bar'),
    clModalBody: document.getElementById('cl-modal-body'),

    rmModal: document.getElementById('resume-modal'),
    rmProgressBar: document.getElementById('rm-progress-bar'),
    rmProgressText: document.getElementById('rm-progress-text'),
    rmModalBadge: document.getElementById('rm-modal-badge'),
    rmModalTitle: document.getElementById('rm-modal-title'),
    rmModalSubtitle: document.getElementById('rm-modal-subtitle'),
    rmFontDec: document.getElementById('rm-font-dec'),
    rmFontInc: document.getElementById('rm-font-inc'),
    rmFontSizeLabel: document.getElementById('rm-font-size-label'),
    rmModalCloseBtn: document.getElementById('rm-modal-close-btn'),
    rmTocBar: document.getElementById('rm-toc-bar'),
    rmModalBody: document.getElementById('rm-modal-body'),
  };

  function syncModalBodyLock(): void {
    const anyOpen = Boolean(
      (dom.videoLightbox && !dom.videoLightbox.hidden) ||
        (dom.ebookModal && !dom.ebookModal.hidden) ||
        (dom.qaModal && !dom.qaModal.hidden) ||
        (dom.rmModal && !dom.rmModal.hidden) ||
        (dom.clModal && !dom.clModal.hidden)
    );
    dom.body.classList.toggle('modal-open', anyOpen);
    if (onModalStateChange) {
      onModalStateChange(anyOpen);
    }
  }

  // ---- Cinema Video Lightbox ----
  function openVideoLightbox(youtubeUrl: string, title?: string, sourceSection?: string): void {
    const ytId = extractYouTubeId(youtubeUrl);
    if (!ytId || !dom.videoLightbox) {
      showToast('유효한 유튜브 영상 링크를 확인해 주세요.');
      return;
    }

    state.lastTriggerEl = document.activeElement as HTMLElement | null;

    forestSoundEngine.playSoftClick();
    forestSoundEngine.setDuck('video-modal', true);
    syncSoundUi();

    if (dom.lightboxTitle) dom.lightboxTitle.textContent = title || '포트폴리오 영상';
    if (dom.lightboxBadge) {
      dom.lightboxBadge.textContent =
        sourceSection === 'ios_app_demo'
          ? 'IOS APP DEMO'
          : sourceSection === 'qa_guma_demo'
            ? 'AI APP RESULT DEMO'
            : sourceSection === 'qa_automation_demo'
              ? 'QA TEST AUTOMATION'
              : sourceSection === 'physical_ai_demo'
                ? 'PHYSICAL AI · ROS2 DEMO'
                : sourceSection === 'youtube_archive'
                  ? 'YOUTUBE ARCHIVE'
                  : 'FEATURED SHOWREEL';
    }
    if (dom.lightboxExternalLink) {
      dom.lightboxExternalLink.href = `https://www.youtube.com/watch?v=${ytId}`;
    }
    if (dom.lightboxIframe) {
      dom.lightboxIframe.src = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`;
    }

    dom.videoLightbox.hidden = false;
    syncModalBodyLock();

    if (dom.lightboxCloseBtn) {
      dom.lightboxCloseBtn.focus();
    }

    trackEvent('play_video', {
      video_title: title || '',
      youtube_id: ytId,
      source_section: sourceSection || 'unknown',
    });
  }

  function closeVideoLightbox(): void {
    if (!dom.videoLightbox || dom.videoLightbox.hidden) return;
    if (dom.lightboxIframe) {
      dom.lightboxIframe.src = '';
    }
    dom.videoLightbox.hidden = true;
    syncModalBodyLock();

    forestSoundEngine.setDuck('video-modal', false);
    forestSoundEngine.playSoftClick();
    syncSoundUi();

    if (state.lastTriggerEl && typeof state.lastTriggerEl.focus === 'function') {
      state.lastTriggerEl.focus();
    }
  }

  // ---- Candle E-Book Reader ----
  function formatManuscriptHtml(rawText: string): string {
    const paragraphs = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/);

    return paragraphs
      .map((block) => {
        const trimmed = block.trim();
        if (!trimmed) return '';
        if (trimmed === '---') {
          return '<hr class="manuscript-rule">';
        }
        const isSectionHeader =
          /^\[[^\]]+\]$/.test(trimmed) || (/^#/.test(trimmed) && trimmed.length < 48);
        if (isSectionHeader) {
          return `<p class="manuscript-section-heading">${escapeHtml(trimmed)}</p>`;
        }
        return `<p>${escapeHtml(trimmed).replace(/\n/g, '<br>')}</p>`;
      })
      .join('');
  }

  function applyReaderPreferences(): void {
    if (!dom.ebookModal || !dom.ebookManuscript) return;
    dom.ebookModal.setAttribute('data-reader-theme', state.readerTheme);
    dom.ebookModal.setAttribute('data-reader-font', state.readerFont);
    dom.ebookManuscript.style.fontSize = `${state.readerFontSize}px`;
    if (dom.ebookFontSizeLabel) {
      dom.ebookFontSizeLabel.textContent = `${state.readerFontSize}px`;
    }
    if (dom.ebookFontSerif) {
      dom.ebookFontSerif.classList.toggle('is-active', state.readerFont === 'serif');
    }
    if (dom.ebookFontSans) {
      dom.ebookFontSans.classList.toggle('is-active', state.readerFont === 'sans');
    }
    dom.ebookModal.querySelectorAll('.reader-theme-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-theme') === state.readerTheme);
    });
  }

  function updateReaderScrollProgress(): void {
    if (!dom.ebookScrollBody || !state.activeNovelId) return;
    const el = dom.ebookScrollBody;
    const scrollable = el.scrollHeight - el.clientHeight;
    const pct =
      scrollable <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((el.scrollTop / scrollable) * 100)));

    if (dom.ebookProgressBar) dom.ebookProgressBar.style.width = `${pct}%`;
    if (dom.ebookProgressText) dom.ebookProgressText.textContent = `${pct}%`;
    if (pct > telemetry.currentNovelMaxPct) telemetry.currentNovelMaxPct = pct;

    if (pct >= 90 && !state.completedNovels.has(state.activeNovelId)) {
      state.completedNovels.add(state.activeNovelId);
      const novel = NOVELS_DATA.find((n) => n.id === state.activeNovelId);
      trackEvent('complete_novel_read', {
        novel_id: state.activeNovelId,
        novel_title: novel ? novel.title : '',
        progress_percent: pct,
      });
    }
  }

  function openNovelReader(novelId: string): void {
    const novel = NOVELS_DATA.find((n) => n.id === novelId);
    if (!novel || !dom.ebookModal) return;

    state.lastTriggerEl = document.activeElement as HTMLElement | null;
    state.activeNovelId = novel.id;
    telemetry.currentNovelMaxPct = 0;
    telemetry.novelOpenedAtMs = Date.now();

    forestSoundEngine.playPaperRustle();

    const stats = getNovelStats(novel);
    if (dom.ebookCategoryBadge) dom.ebookCategoryBadge.textContent = novel.category;
    if (dom.ebookTitle) dom.ebookTitle.textContent = novel.title;
    if (dom.ebookStats) {
      dom.ebookStats.textContent = `${stats.cleanChars.toLocaleString('ko-KR')}자 · 약 ${stats.estMinutes}분 소요`;
    }
    if (dom.manuscriptGenre) dom.manuscriptGenre.textContent = `${novel.category} · ${novel.genre}`;
    if (dom.manuscriptTitle) dom.manuscriptTitle.textContent = novel.title;
    if (dom.manuscriptLogline) dom.manuscriptLogline.textContent = novel.logline;
    if (dom.ebookContent) dom.ebookContent.innerHTML = formatManuscriptHtml(novel.content);

    applyReaderPreferences();
    dom.ebookModal.hidden = false;
    syncModalBodyLock();

    if (dom.ebookScrollBody) {
      dom.ebookScrollBody.scrollTop = 0;
      updateReaderScrollProgress();
      dom.ebookScrollBody.focus();
    }

    trackEvent('read_novel', {
      novel_id: novel.id,
      novel_title: novel.title,
      category: novel.category,
    });
  }

  function closeNovelReader(): void {
    if (!dom.ebookModal || dom.ebookModal.hidden) return;
    forestSoundEngine.playPaperRustle();
    const closingNovelId = state.activeNovelId;
    const closingNovel = NOVELS_DATA.find((n) => n.id === closingNovelId);
    if (closingNovelId) {
      trackEvent('close_novel', {
        novel_id: closingNovelId,
        novel_title: closingNovel ? closingNovel.title : '',
        max_progress_percent: telemetry.currentNovelMaxPct,
      });
    }
    dom.ebookModal.hidden = true;
    state.activeNovelId = null;
    syncModalBodyLock();

    if (state.lastTriggerEl && typeof state.lastTriggerEl.focus === 'function') {
      state.lastTriggerEl.focus();
    }
  }

  // ---- QA Deliverable 3-Sheet Web Viewer ----
  function syncQaControlsForSheet(): void {
    if (!dom.qaFilterBar) return;
    const sheet = state.qaSheet;

    if (dom.qaTabsBar) {
      dom.qaTabsBar.querySelectorAll('.qa-sheet-tab').forEach((tab) => {
        const active = tab.getAttribute('data-qa-sheet') === sheet;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    if (sheet === 'report') {
      dom.qaFilterBar.hidden = true;
      return;
    }

    dom.qaFilterBar.hidden = false;

    if (dom.qaCategoryFilter) {
      if (sheet === 'test-cases') {
        const majors: string[] = [];
        QA_WORKBOOK_DATA.testCases.forEach((tc) => {
          if (tc.major && !majors.includes(tc.major)) majors.push(tc.major);
        });
        dom.qaCategoryFilter.hidden = false;
        dom.qaCategoryFilter.innerHTML =
          `<option value="ALL">전체 대분류 (${majors.length})</option>` +
          majors.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
        dom.qaCategoryFilter.value = majors.includes(state.qaCategory) ? state.qaCategory : 'ALL';
      } else {
        dom.qaCategoryFilter.hidden = true;
      }
    }

    if (dom.qaStatusPills) {
      const options =
        sheet === 'test-cases'
          ? [
              { val: 'ALL', label: '전체' },
              { val: 'PASS', label: 'PASS' },
              { val: 'FAIL', label: 'FAIL' },
            ]
          : [
              { val: 'ALL', label: '전체' },
              { val: 'Major', label: 'Major' },
              { val: 'Minor', label: 'Minor' },
              { val: 'Trivial', label: 'Trivial' },
            ];
      dom.qaStatusPills.innerHTML = options
        .map((opt) => {
          const isActive = state.qaStatus === opt.val;
          return `<button type="button" class="qa-filter-pill${
            isActive ? ' is-active' : ''
          }" data-qa-status="${escapeHtml(opt.val)}">${escapeHtml(opt.label)}</button>`;
        })
        .join('');
    }
  }

  function renderQaWorkbookBody(): void {
    if (!dom.qaModalBody) return;
    const q = state.qaSearch.trim().toLowerCase();

    if (state.qaSheet === 'test-cases') {
      const rows = QA_WORKBOOK_DATA.testCases.filter((tc) => {
        if (state.qaCategory !== 'ALL' && tc.major !== state.qaCategory) return false;
        if (state.qaStatus !== 'ALL' && tc.result !== state.qaStatus) return false;
        if (q) {
          const hay = `${tc.id} ${tc.major} ${tc.middle} ${tc.minor} ${tc.title} ${tc.steps} ${tc.expected} ${tc.actual}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (dom.qaVisibleCount) {
        dom.qaVisibleCount.textContent = `${rows.length} / ${QA_WORKBOOK_DATA.testCases.length}건`;
      }

      if (!rows.length) {
        dom.qaModalBody.innerHTML = '<p class="qa-empty-msg">검색 조건에 일치하는 테스트케이스가 없습니다.</p>';
        return;
      }

      const bodyRows = rows
        .map((tc) => {
          const resCls = tc.result === 'PASS' ? 'qa-badge-pass' : 'qa-badge-fail';
          return (
            `<tr>` +
            `<td class="mono-num qa-col-id">${escapeHtml(tc.id)}</td>` +
            `<td class="qa-col-cat"><strong>${escapeHtml(tc.major)}</strong><span>${escapeHtml(
              tc.middle
            )} · ${escapeHtml(tc.minor)}</span></td>` +
            `<td class="qa-col-title">${escapeHtml(tc.title)}</td>` +
            `<td>${escapeHtml(tc.steps)}</td>` +
            `<td>${escapeHtml(tc.expected)}</td>` +
            `<td>${escapeHtml(tc.actual)}</td>` +
            `<td class="qa-col-status"><span class="${resCls}">${escapeHtml(tc.result)}</span></td>` +
            `<td class="mono-num qa-col-date">${escapeHtml(tc.date)}</td>` +
            `</tr>`
          );
        })
        .join('');

      dom.qaModalBody.innerHTML =
        `<div class="qa-table-wrap"><table class="qa-table">` +
        `<thead><tr><th>TC-ID</th><th>분류 (대/중/소)</th><th>테스트 제목</th><th>테스트 절차</th><th>기대결과</th><th>실제 결과</th><th>결과</th><th>수행일</th></tr></thead>` +
        `<tbody>${bodyRows}</tbody></table></div>`;
      return;
    }

    if (state.qaSheet === 'defects') {
      const rows = QA_WORKBOOK_DATA.defects.filter((df) => {
        if (state.qaStatus !== 'ALL' && df.severity !== state.qaStatus) return false;
        if (q) {
          const hay = `${df.id} ${df.severity} ${df.title} ${df.detail} ${df.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (dom.qaVisibleCount) {
        dom.qaVisibleCount.textContent = `${rows.length} / ${QA_WORKBOOK_DATA.defects.length}건`;
      }

      if (!rows.length) {
        dom.qaModalBody.innerHTML = '<p class="qa-empty-msg">검색 조건에 일치하는 결함 항목이 없습니다.</p>';
        return;
      }

      const bodyRows = rows
        .map((df) => {
          const sevCls =
            df.severity === 'Major'
              ? 'qa-sev-major'
              : df.severity === 'Minor'
                ? 'qa-sev-minor'
                : 'qa-sev-trivial';
          return (
            `<tr>` +
            `<td class="mono-num qa-col-id">${escapeHtml(df.id)}</td>` +
            `<td class="qa-col-status"><span class="${sevCls}">${escapeHtml(df.severity)}</span></td>` +
            `<td class="qa-col-freq">${escapeHtml(df.frequency)}</td>` +
            `<td class="qa-col-title">${escapeHtml(df.title)}</td>` +
            `<td>${escapeHtml(df.detail || '-')}</td>` +
            `<td>${escapeHtml(df.note || '-')}</td>` +
            `<td class="mono-num qa-col-date">${escapeHtml(df.date)}</td>` +
            `</tr>`
          );
        })
        .join('');

      dom.qaModalBody.innerHTML =
        `<div class="qa-table-wrap"><table class="qa-table">` +
        `<thead><tr><th>결함ID</th><th>심각도</th><th>재현빈도</th><th>결함 제목</th><th>상세 내용</th><th>조치/비고</th><th>식별일</th></tr></thead>` +
        `<tbody>${bodyRows}</tbody></table></div>`;
      return;
    }

    const r = QA_WORKBOOK_DATA.report;
    const conclusionsHtml = (r.conclusions || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('');

    dom.qaModalBody.innerHTML =
      `<div class="qa-report-wrap">` +
      `<div class="qa-report-overview">` +
      `<div><span>테스트 대상</span><strong>${escapeHtml(r.overview.target)}</strong></div>` +
      `<div><span>목적</span><strong>${escapeHtml(r.overview.purpose)}</strong></div>` +
      `<div><span>작성자 / 팀</span><strong>${escapeHtml(r.overview.author)} (${escapeHtml(
        r.overview.organization
      )})</strong></div>` +
      `<div><span>수행 기준일</span><strong class="mono-num">${escapeHtml(r.overview.date)}</strong></div>` +
      `</div>` +
      `<div class="qa-report-kpis">` +
      `<div class="qa-kpi-card"><span>총 설계 TC 수</span><strong class="mono-num">${r.initialSummary.totalTc}건</strong><p>미실행 0건 · 100% 수행</p></div>` +
      `<div class="qa-kpi-card"><span>1차 수행 PASS율</span><strong class="mono-num">${escapeHtml(
        r.initialSummary.passRate
      )}</strong><p>PASS ${r.initialSummary.pass} · FAIL ${r.initialSummary.fail}</p></div>` +
      `<div class="qa-kpi-card is-accent"><span>보완 후 최종 PASS율</span><strong class="mono-num">${escapeHtml(
        r.followUpResults.finalPassRate
      )}</strong><p>PASS ${r.followUpResults.finalPass} · 잔여 ${r.followUpResults.finalFail}</p></div>` +
      `<div class="qa-kpi-card"><span>식별 결함 총계</span><strong class="mono-num">${r.defectMetrics.totalBugs}건</strong><p>Critical 0 · Major ${r.defectMetrics.major} · Minor ${r.defectMetrics.minor} · Trivial ${r.defectMetrics.trivial}</p></div>` +
      `</div>` +
      `<div class="qa-report-grid">` +
      `<div class="qa-report-box"><h4>심각도별 결함 분포 (Defect Metrics)</h4><ul class="qa-breakdown-list">` +
      `<li><span>Critical (치명적)</span><strong class="mono-num">0건</strong></li>` +
      `<li><span>Major (주요)</span><strong class="mono-num">${r.defectMetrics.major}건</strong></li>` +
      `<li><span>Minor (경미)</span><strong class="mono-num">${r.defectMetrics.minor}건</strong></li>` +
      `<li><span>Trivial (사소)</span><strong class="mono-num">${r.defectMetrics.trivial}건</strong></li>` +
      `</ul></div>` +
      `<div class="qa-report-box"><h4>결함 보완 · 유지 검토 결과</h4><ul class="qa-breakdown-list">` +
      `<li><span>기능 수정 반영 (Fixed)</span><strong class="mono-num">${r.followUpResults.fixed}건</strong></li>` +
      `<li><span>수정 불필요 판정</span><strong class="mono-num">${r.followUpResults.noFixNeeded}건</strong></li>` +
      `<li><span>추후 고도화 검토</span><strong class="mono-num">${r.followUpResults.deferred}건</strong></li>` +
      `</ul></div>` +
      `</div>` +
      `<div class="qa-report-box"><h4>종합 의견 및 결론 (Conclusion)</h4><ul class="detail-list">${conclusionsHtml}</ul></div>` +
      `</div>`;
  }

  function openQaWorkbookModal(initialSheet: QaSheetId = 'test-cases'): void {
    if (!dom.qaModal) return;
    state.lastTriggerEl = document.activeElement as HTMLElement | null;
    state.qaSheet = initialSheet || 'test-cases';
    state.qaSearch = '';
    state.qaCategory = 'ALL';
    state.qaStatus = 'ALL';

    if (dom.qaSearchInput) dom.qaSearchInput.value = '';
    if (dom.qaModalDownloadLink) {
      dom.qaModalDownloadLink.href = withBase(QA_WORKBOOK_DATA.fileName);
      dom.qaModalDownloadLink.download = QA_WORKBOOK_DATA.downloadName;
    }

    syncQaControlsForSheet();
    renderQaWorkbookBody();

    dom.qaModal.hidden = false;
    syncModalBodyLock();

    forestSoundEngine.playPaperRustle();
    if (dom.qaModalBody) dom.qaModalBody.scrollTop = 0;
    if (dom.qaModalCloseBtn) dom.qaModalCloseBtn.focus();

    trackEvent('open_qa_portfolio', {
      source: 'web_workbook_viewer',
      sheet: state.qaSheet,
      tc_count: QA_WORKBOOK_DATA.testCases.length,
    });
  }

  function closeQaWorkbookModal(): void {
    if (!dom.qaModal || dom.qaModal.hidden) return;
    forestSoundEngine.playSoftClick();
    dom.qaModal.hidden = true;
    syncModalBodyLock();
    if (state.lastTriggerEl && typeof state.lastTriggerEl.focus === 'function') {
      state.lastTriggerEl.focus();
    }
  }

  // ---- Cover Letter Dedicated Web Reader Modal ----
  function renderCoverLetterModal(): void {
    const cl = PORTFOLIO_DATA.coverLetter;
    if (!cl || !dom.clModal || state.clRendered) return;

    if (dom.clModalBadge) dom.clModalBadge.textContent = cl.badge || 'COVER LETTER';
    if (dom.clModalTitle) dom.clModalTitle.textContent = cl.title || '이준영 자기소개서';
    if (dom.clModalSubtitle) dom.clModalSubtitle.textContent = cl.subtitle || '';

    const sections = Array.isArray(cl.sections) ? cl.sections : [];

    if (dom.clTocBar) {
      dom.clTocBar.innerHTML = sections
        .map(
          (sec, idx) =>
            `<button type="button" class="cl-toc-pill${idx === 0 ? ' is-active' : ''}" data-cl-jump="${escapeHtml(
              sec.id
            )}">` +
            `<span class="cl-toc-num">${escapeHtml(sec.num)}</span>` +
            `<span>${escapeHtml(sec.tabLabel || sec.title)}</span>` +
            `</button>`
        )
        .join('');
    }

    const highlightsHtml = (cl.highlights || [])
      .map(
        (h) =>
          `<div class="cl-highlight-item"><span>${escapeHtml(h.label)}</span><strong>${escapeHtml(
            h.value
          )}</strong></div>`
      )
      .join('');

    const sectionsHtml = sections
      .map((sec) => {
        let bodyHtml = '';
        if (Array.isArray(sec.paragraphs) && sec.paragraphs.length) {
          bodyHtml += `<div class="cl-paragraphs">${sec.paragraphs
            .map((p) => `<p>${escapeHtml(p)}</p>`)
            .join('')}</div>`;
        }
        if (Array.isArray(sec.careerItems) && sec.careerItems.length) {
          bodyHtml +=
            `<div class="cl-career-stack">` +
            sec.careerItems
              .map((item) => {
                const tasksHtml = (item.tasks || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('');
                return (
                  `<div class="cl-career-card">` +
                  `<div class="cl-career-card-top">` +
                  `<span class="cl-career-period mono-num">${escapeHtml(item.period)}</span>` +
                  `<strong class="cl-career-org">${escapeHtml(item.org)}</strong>` +
                  `</div>` +
                  `<h4 class="cl-career-role">${escapeHtml(item.role)}</h4>` +
                  (item.companyDesc ? `<p class="cl-career-company-desc">${escapeHtml(item.companyDesc)}</p>` : '') +
                  `<ul class="cl-career-tasks">${tasksHtml}</ul>` +
                  `</div>`
                );
              })
              .join('') +
            `</div>`;
        }

        return (
          `<section class="cl-chapter-section" id="cl-sec-${escapeHtml(sec.id)}" data-cl-section="${escapeHtml(
            sec.id
          )}">` +
          `<header class="cl-chapter-head">` +
          `<span class="cl-chapter-num">${escapeHtml(sec.num)}</span>` +
          `<h3 class="cl-chapter-title">${escapeHtml(sec.title)}</h3>` +
          `</header>` +
          (sec.lead ? `<p class="cl-chapter-lead">${escapeHtml(sec.lead)}</p>` : '') +
          bodyHtml +
          `</section>`
        );
      })
      .join('');

    if (dom.clModalBody) {
      dom.clModalBody.innerHTML =
        `<article class="cl-reader-article">` +
        (highlightsHtml ? `<div class="cl-highlights-strip">${highlightsHtml}</div>` : '') +
        sectionsHtml +
        `</article>`;
    }

    state.clActiveSection = sections.length ? sections[0].id : '';
    state.clRendered = true;
  }

  function applyCoverLetterPreferences(): void {
    if (!dom.clModal) return;
    dom.clModal.setAttribute('data-cl-theme', state.clTheme);
    dom.clModal.style.setProperty('--cl-font-size', `${state.clFontSize}px`);
    if (dom.clFontSizeLabel) {
      dom.clFontSizeLabel.textContent = `${state.clFontSize}px`;
    }
    dom.clModal.querySelectorAll('[data-cl-theme-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-cl-theme-btn') === state.clTheme);
    });
  }

  function setActiveCoverLetterToc(sectionId: string): void {
    if (!sectionId || !dom.clTocBar) return;
    state.clActiveSection = sectionId;
    dom.clTocBar.querySelectorAll('[data-cl-jump]').forEach((pill) => {
      pill.classList.toggle('is-active', pill.getAttribute('data-cl-jump') === sectionId);
    });
  }

  function updateCoverLetterScroll(): void {
    if (!dom.clModalBody || !dom.clModal || dom.clModal.hidden) return;
    const el = dom.clModalBody;
    const scrollable = el.scrollHeight - el.clientHeight;
    const pct =
      scrollable <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((el.scrollTop / scrollable) * 100)));

    if (dom.clProgressBar) dom.clProgressBar.style.width = `${pct}%`;
    if (dom.clProgressText) dom.clProgressText.textContent = `${pct}%`;
    if (pct > telemetry.currentCoverMaxPct) telemetry.currentCoverMaxPct = pct;
    if (pct > telemetry.maxCoverPct) telemetry.maxCoverPct = pct;

    const sections = el.querySelectorAll('.cl-chapter-section');
    if (sections.length && Date.now() > state.clTocLockUntil) {
      const containerTop = el.getBoundingClientRect().top;
      let currentId = sections[0].getAttribute('data-cl-section') || '';
      sections.forEach((sec) => {
        const relTop = sec.getBoundingClientRect().top - containerTop;
        if (relTop <= 110) {
          currentId = sec.getAttribute('data-cl-section') || currentId;
        }
      });
      if (scrollable > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 16) {
        currentId = sections[sections.length - 1].getAttribute('data-cl-section') || currentId;
      }
      if (currentId && currentId !== state.clActiveSection) {
        setActiveCoverLetterToc(currentId);
      }
    }

    if (pct >= 90 && !state.coverLetterCompleted) {
      state.coverLetterCompleted = true;
      trackEvent('complete_cover_letter_read', { progress_percent: pct });
    }
  }

  function openCoverLetterModal(source?: string, sectionId?: string): void {
    if (!dom.clModal) return;
    renderCoverLetterModal();
    state.lastTriggerEl = document.activeElement as HTMLElement | null;
    telemetry.currentCoverMaxPct = 0;
    telemetry.coverOpenedAtMs = Date.now();

    applyCoverLetterPreferences();
    dom.clModal.hidden = false;
    syncModalBodyLock();

    forestSoundEngine.playPaperRustle();

    if (dom.clModalBody) {
      if (sectionId) {
        const target = document.getElementById(`cl-sec-${sectionId}`);
        if (target) {
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
          setActiveCoverLetterToc(sectionId);
        } else {
          dom.clModalBody.scrollTop = 0;
        }
      } else {
        dom.clModalBody.scrollTop = 0;
        const firstSection = PORTFOLIO_DATA.coverLetter.sections[0]?.id || '';
        if (firstSection) setActiveCoverLetterToc(firstSection);
      }
      updateCoverLetterScroll();
      dom.clModalBody.focus();
    }

    trackEvent('open_cover_letter', { source: source || 'unknown' });
  }

  function closeCoverLetterModal(skipFocusRestore?: boolean): void {
    if (!dom.clModal || dom.clModal.hidden) return;
    forestSoundEngine.playSoftClick();
    const readSec = telemetry.coverOpenedAtMs
      ? Math.max(0, Math.round((Date.now() - telemetry.coverOpenedAtMs) / 1000))
      : 0;
    trackEvent('close_cover_letter', {
      max_progress_percent: telemetry.currentCoverMaxPct,
      read_sec: readSec,
    });
    dom.clModal.hidden = true;
    syncModalBodyLock();
    if (!skipFocusRestore && state.lastTriggerEl && typeof state.lastTriggerEl.focus === 'function') {
      state.lastTriggerEl.focus();
    }
  }

  // ---- Official Web Resume Modal ----
  function renderResumeModal(): void {
    const rm = PORTFOLIO_DATA.resumeData;
    if (!rm || !dom.rmModal || state.rmRendered) return;

    if (dom.rmModalBadge) dom.rmModalBadge.textContent = rm.badge || 'OFFICIAL WEB RESUME';
    if (dom.rmModalTitle) dom.rmModalTitle.textContent = rm.title || '이준영 공식 이력서';
    if (dom.rmModalSubtitle) dom.rmModalSubtitle.textContent = rm.subtitle || '';

    const sections = Array.isArray(rm.sections) ? rm.sections : [];

    if (dom.rmTocBar) {
      dom.rmTocBar.innerHTML = sections
        .map(
          (sec, idx) =>
            `<button type="button" class="cl-toc-pill${idx === 0 ? ' is-active' : ''}" data-rm-jump="${escapeHtml(
              sec.id
            )}">` +
            `<span class="cl-toc-num">${escapeHtml(sec.num)}</span>` +
            `<span>${escapeHtml(sec.tabLabel || sec.title)}</span>` +
            `</button>`
        )
        .join('');
    }

    const h = rm.header;
    const photoHtml = h.photo
      ? `<div class="rm-photo-frame">${renderSafeLocalImg(
          h.photo,
          `${h.name || '이준영'} 프로필 증명사진`,
          'rm-photo-img'
        )}</div>`
      : '';

    const linksHtml = (h.links || [])
      .map(
        (lk) =>
          `<a class="rm-contact-chip" href="${sanitizeUrl(
            lk.url
          )}" target="_blank" rel="noopener">${escapeHtml(lk.label)} ↗</a>`
      )
      .join('');

    const profileHeaderHtml =
      `<div class="rm-profile-card">` +
      photoHtml +
      `<div class="rm-profile-info">` +
      `<div class="rm-profile-name-row"><h3>${escapeHtml(h.name)}</h3><span>${escapeHtml(
        h.englishName
      )}</span></div>` +
      `<p class="rm-profile-role">${escapeHtml(h.role)}</p>` +
      `<div class="rm-contact-grid">` +
      (h.email
        ? `<div class="rm-contact-chip rm-email-chip"><span>${escapeHtml(
            h.email
          )}</span><button type="button" class="rm-copy-btn" data-copy-email="${escapeHtml(
            h.email
          )}">복사</button></div>`
        : '') +
      (h.linkedinUrl
        ? `<a class="rm-contact-chip" href="${sanitizeUrl(
            h.linkedinUrl
          )}" target="_blank" rel="noopener">LinkedIn (${escapeHtml(
            h.linkedinLabel || 'younghwen'
          )}) ↗</a>`
        : '') +
      linksHtml +
      `</div>` +
      `</div>` +
      `</div>`;

    const kpisHtml =
      Array.isArray(h.metrics) && h.metrics.length
        ? `<div class="rm-kpis-grid">${h.metrics
            .map(
              (m) =>
                `<div class="cl-highlight-item"><span>${escapeHtml(m.label)}</span><strong>${escapeHtml(
                  m.value
                )}</strong></div>`
            )
            .join('')}</div>`
        : '';

    const sec1Meta = sections[0] || { id: 'career', num: '01', title: '경력사항 및 상용 프로덕트' };
    const careersHtml = (rm.careers || [])
      .map((c) => {
        const isFeatured = c.category === '상용 프로덕트' || c.category === 'AI · QA 프로젝트';
        return (
          `<div class="cl-career-card">` +
          `<div class="cl-career-card-top">` +
          `<span class="rm-career-cat${isFeatured ? ' is-featured' : ''}">${escapeHtml(c.category)}</span>` +
          `<span class="cl-career-period mono-num">${escapeHtml(c.period)}</span>` +
          `<strong class="cl-career-org">${escapeHtml(c.org)}</strong>` +
          `</div>` +
          `<h4 class="cl-career-role">${escapeHtml(c.position)}</h4>` +
          `<p class="rm-career-duties">${escapeHtml(c.duties)}</p>` +
          (c.stack ? `<div class="rm-stack-line">${escapeHtml(c.stack)}</div>` : '') +
          `</div>`
        );
      })
      .join('');

    const sec2Meta = sections[1] || { id: 'education', num: '02', title: '학력사항 및 주요 대외·연구 활동' };
    const eduHtml = (rm.education || [])
      .map(
        (ed) =>
          `<div class="rm-edu-card">` +
          `<div class="rm-edu-main"><span class="cl-career-period mono-num">${escapeHtml(
            ed.period
          )}</span><h4>${escapeHtml(ed.school)}</h4><p>${escapeHtml(ed.major)}</p></div>` +
          `<div class="rm-edu-meta"><span>${escapeHtml(ed.degree)}</span><strong>학점 ${escapeHtml(
            ed.gpa
          )}</strong></div>` +
          `</div>`
      )
      .join('');

    const actHtml = (rm.activities || [])
      .map(
        (act) =>
          `<div class="cl-career-card">` +
          `<div class="cl-career-card-top">` +
          `<span class="rm-career-cat">${escapeHtml(act.type)}</span>` +
          `<span class="cl-career-period mono-num">${escapeHtml(act.period)}</span>` +
          `<strong class="cl-career-org">${escapeHtml(act.org)}</strong>` +
          `</div>` +
          `<h4 class="cl-career-role">${escapeHtml(act.role)}</h4>` +
          `<p class="rm-career-duties" style="margin-bottom:0">${escapeHtml(act.desc)}</p>` +
          `</div>`
      )
      .join('');

    const sec3Meta = sections[2] || { id: 'training', num: '03', title: '직업훈련 및 전문교육 이수이력' };
    const trainingsHtml = (rm.trainings || [])
      .map(
        (tr) =>
          `<div class="rm-training-item">` +
          `<div class="rm-training-meta"><span class="rm-training-period mono-num">${escapeHtml(
            tr.period
          )}</span><span class="rm-training-org">${escapeHtml(tr.org)}</span></div>` +
          `<div class="rm-training-body"><strong>${escapeHtml(tr.course)}</strong><p>${escapeHtml(
            tr.detail
          )}</p></div>` +
          `</div>`
      )
      .join('');

    const sec4Meta = sections[3] || { id: 'certifications', num: '04', title: '보유 자격면허 및 핵심 기술 역량' };
    const certsHtml = (rm.certifications || [])
      .map(
        (cert) =>
          `<div class="rm-cert-card"><div><strong>${escapeHtml(cert.name)}</strong><span>${escapeHtml(
            cert.issuer
          )}</span></div><span class="rm-cert-date mono-num">${escapeHtml(cert.date)}</span></div>`
      )
      .join('');

    const skillsHtml = (rm.skillGroups || [])
      .map(
        (sg) =>
          `<div class="rm-skill-card"><h4>${escapeHtml(sg.group)}</h4><p>${escapeHtml(sg.items)}</p></div>`
      )
      .join('');

    const sectionsHtml =
      `<section class="cl-chapter-section" id="rm-sec-${escapeHtml(sec1Meta.id)}" data-rm-section="${escapeHtml(sec1Meta.id)}">` +
      `<header class="cl-chapter-head"><span class="cl-chapter-num">${escapeHtml(sec1Meta.num)}</span><h3 class="cl-chapter-title">${escapeHtml(sec1Meta.title)}</h3></header>` +
      `<div class="cl-career-stack">${careersHtml}</div>` +
      `</section>` +
      `<section class="cl-chapter-section" id="rm-sec-${escapeHtml(sec2Meta.id)}" data-rm-section="${escapeHtml(sec2Meta.id)}">` +
      `<header class="cl-chapter-head"><span class="cl-chapter-num">${escapeHtml(sec2Meta.num)}</span><h3 class="cl-chapter-title">${escapeHtml(sec2Meta.title)}</h3></header>` +
      eduHtml +
      `<div class="rm-activity-list">${actHtml}</div>` +
      `</section>` +
      `<section class="cl-chapter-section" id="rm-sec-${escapeHtml(sec3Meta.id)}" data-rm-section="${escapeHtml(sec3Meta.id)}">` +
      `<header class="cl-chapter-head"><span class="cl-chapter-num">${escapeHtml(sec3Meta.num)}</span><h3 class="cl-chapter-title">${escapeHtml(sec3Meta.title)}</h3></header>` +
      `<div class="rm-training-list">${trainingsHtml}</div>` +
      `</section>` +
      `<section class="cl-chapter-section" id="rm-sec-${escapeHtml(sec4Meta.id)}" data-rm-section="${escapeHtml(sec4Meta.id)}">` +
      `<header class="cl-chapter-head"><span class="cl-chapter-num">${escapeHtml(sec4Meta.num)}</span><h3 class="cl-chapter-title">${escapeHtml(sec4Meta.title)}</h3></header>` +
      `<div class="rm-cert-grid">${certsHtml}</div>` +
      `<div class="rm-skill-grid">${skillsHtml}</div>` +
      `</section>`;

    if (dom.rmModalBody) {
      dom.rmModalBody.innerHTML =
        `<article class="cl-reader-article rm-reader-article">${profileHeaderHtml}${kpisHtml}${sectionsHtml}</article>`;
    }

    state.rmActiveSection = sections.length ? sections[0].id : '';
    state.rmRendered = true;
  }

  function applyResumePreferences(): void {
    if (!dom.rmModal) return;
    dom.rmModal.setAttribute('data-cl-theme', state.rmTheme);
    dom.rmModal.style.setProperty('--cl-font-size', `${state.rmFontSize}px`);
    if (dom.rmFontSizeLabel) {
      dom.rmFontSizeLabel.textContent = `${state.rmFontSize}px`;
    }
    dom.rmModal.querySelectorAll('[data-rm-theme-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-rm-theme-btn') === state.rmTheme);
    });
  }

  function setActiveResumeToc(sectionId: string): void {
    if (!sectionId || !dom.rmTocBar) return;
    state.rmActiveSection = sectionId;
    dom.rmTocBar.querySelectorAll('[data-rm-jump]').forEach((pill) => {
      pill.classList.toggle('is-active', pill.getAttribute('data-rm-jump') === sectionId);
    });
  }

  function updateResumeScroll(): void {
    if (!dom.rmModalBody || !dom.rmModal || dom.rmModal.hidden) return;
    const el = dom.rmModalBody;
    const scrollable = el.scrollHeight - el.clientHeight;
    const pct =
      scrollable <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((el.scrollTop / scrollable) * 100)));

    if (dom.rmProgressBar) dom.rmProgressBar.style.width = `${pct}%`;
    if (dom.rmProgressText) dom.rmProgressText.textContent = `${pct}%`;
    if (pct > telemetry.currentResumeMaxPct) telemetry.currentResumeMaxPct = pct;
    if (pct > telemetry.maxResumePct) telemetry.maxResumePct = pct;

    const sections = el.querySelectorAll('.cl-chapter-section');
    if (sections.length && Date.now() > state.rmTocLockUntil) {
      const containerTop = el.getBoundingClientRect().top;
      let currentId = sections[0].getAttribute('data-rm-section') || '';
      sections.forEach((sec) => {
        const relTop = sec.getBoundingClientRect().top - containerTop;
        if (relTop <= 110) {
          currentId = sec.getAttribute('data-rm-section') || currentId;
        }
      });
      if (scrollable > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 16) {
        currentId = sections[sections.length - 1].getAttribute('data-rm-section') || currentId;
      }
      if (currentId && currentId !== state.rmActiveSection) {
        setActiveResumeToc(currentId);
      }
    }

    if (pct >= 90 && !state.resumeCompleted) {
      state.resumeCompleted = true;
      trackEvent('complete_resume_read', { progress_percent: pct });
    }
  }

  function openResumeModal(source?: string, sectionId?: string): void {
    if (!dom.rmModal) return;
    renderResumeModal();
    state.lastTriggerEl = document.activeElement as HTMLElement | null;
    telemetry.currentResumeMaxPct = 0;
    telemetry.resumeOpenedAtMs = Date.now();

    applyResumePreferences();
    dom.rmModal.hidden = false;
    syncModalBodyLock();

    forestSoundEngine.playPaperRustle();

    if (dom.rmModalBody) {
      if (sectionId) {
        const target = document.getElementById(`rm-sec-${sectionId}`);
        if (target) {
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
          setActiveResumeToc(sectionId);
        } else {
          dom.rmModalBody.scrollTop = 0;
        }
      } else {
        dom.rmModalBody.scrollTop = 0;
        const firstSection = PORTFOLIO_DATA.resumeData.sections[0]?.id || '';
        if (firstSection) setActiveResumeToc(firstSection);
      }
      updateResumeScroll();
      dom.rmModalBody.focus();
    }

    trackEvent('open_resume', { source: source || 'unknown' });
  }

  function closeResumeModal(skipFocusRestore?: boolean): void {
    if (!dom.rmModal || dom.rmModal.hidden) return;
    forestSoundEngine.playSoftClick();
    const readSec = telemetry.resumeOpenedAtMs
      ? Math.max(0, Math.round((Date.now() - telemetry.resumeOpenedAtMs) / 1000))
      : 0;
    trackEvent('close_resume', {
      max_progress_percent: telemetry.currentResumeMaxPct,
      read_sec: readSec,
    });
    dom.rmModal.hidden = true;
    syncModalBodyLock();
    if (!skipFocusRestore && state.lastTriggerEl && typeof state.lastTriggerEl.focus === 'function') {
      state.lastTriggerEl.focus();
    }
  }

  // ---- Modal Event Wiring ----
  if (dom.videoLightbox) {
    dom.videoLightbox.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.getAttribute('data-close-lightbox') === 'true') {
        closeVideoLightbox();
      }
    });
  }
  dom.lightboxCloseBtn?.addEventListener('click', closeVideoLightbox);

  dom.ebookCloseBtn?.addEventListener('click', closeNovelReader);
  dom.ebookScrollBody?.addEventListener('scroll', updateReaderScrollProgress, { passive: true });
  dom.ebookFontDec?.addEventListener('click', () => {
    state.readerFontSize = Math.max(15, state.readerFontSize - 1);
    applyReaderPreferences();
    forestSoundEngine.playSoftClick();
  });
  dom.ebookFontInc?.addEventListener('click', () => {
    state.readerFontSize = Math.min(23, state.readerFontSize + 1);
    applyReaderPreferences();
    forestSoundEngine.playSoftClick();
  });
  dom.ebookFontSerif?.addEventListener('click', () => {
    state.readerFont = 'serif';
    applyReaderPreferences();
    forestSoundEngine.playPaperRustle();
  });
  dom.ebookFontSans?.addEventListener('click', () => {
    state.readerFont = 'sans';
    applyReaderPreferences();
    forestSoundEngine.playPaperRustle();
  });
  dom.ebookModal?.querySelectorAll('.reader-theme-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.readerTheme = (btn.getAttribute('data-theme') as ReaderTheme) || 'parchment';
      applyReaderPreferences();
      forestSoundEngine.playPaperRustle();
    });
  });

  if (dom.qaModal) {
    dom.qaModal.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.getAttribute('data-close-qa-modal') === 'true') {
        closeQaWorkbookModal();
      }
    });
  }
  dom.qaModalCloseBtn?.addEventListener('click', closeQaWorkbookModal);
  dom.qaModalDownloadLink?.addEventListener('click', () => {
    forestSoundEngine.playSoftClick();
    trackEvent('open_qa_portfolio', { source: 'xlsx_download_modal' });
  });
  dom.qaTabsBar?.addEventListener('click', (e) => {
    const tabBtn = (e.target as HTMLElement | null)?.closest('[data-qa-sheet]');
    if (!tabBtn) return;
    state.qaSheet = (tabBtn.getAttribute('data-qa-sheet') as QaSheetId) || 'test-cases';
    state.qaStatus = 'ALL';
    state.qaCategory = 'ALL';
    syncQaControlsForSheet();
    renderQaWorkbookBody();
    if (dom.qaModalBody) dom.qaModalBody.scrollTop = 0;
    forestSoundEngine.playPaperRustle();
    trackEvent('switch_qa_sheet', { sheet: state.qaSheet });
  });
  dom.qaSearchInput?.addEventListener('input', (e) => {
    state.qaSearch = (e.target as HTMLInputElement).value || '';
    renderQaWorkbookBody();
  });
  dom.qaCategoryFilter?.addEventListener('change', (e) => {
    state.qaCategory = (e.target as HTMLSelectElement).value || 'ALL';
    renderQaWorkbookBody();
    forestSoundEngine.playSoftClick();
  });
  dom.qaStatusPills?.addEventListener('click', (e) => {
    const pill = (e.target as HTMLElement | null)?.closest('[data-qa-status]');
    if (!pill) return;
    state.qaStatus = pill.getAttribute('data-qa-status') || 'ALL';
    syncQaControlsForSheet();
    renderQaWorkbookBody();
    forestSoundEngine.playSoftClick();
  });

  if (dom.clModal) {
    dom.clModal.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.getAttribute('data-close-cl-modal') === 'true') {
        closeCoverLetterModal();
      }
    });
    dom.clModal.querySelectorAll('[data-cl-theme-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.clTheme = (btn.getAttribute('data-cl-theme-btn') as DocumentTheme) || 'dark';
        applyCoverLetterPreferences();
        forestSoundEngine.playPaperRustle();
      });
    });
  }
  dom.clModalCloseBtn?.addEventListener('click', () => closeCoverLetterModal());
  dom.clFontDec?.addEventListener('click', () => {
    state.clFontSize = Math.max(14, state.clFontSize - 1);
    applyCoverLetterPreferences();
    forestSoundEngine.playSoftClick();
  });
  dom.clFontInc?.addEventListener('click', () => {
    state.clFontSize = Math.min(21, state.clFontSize + 1);
    applyCoverLetterPreferences();
    forestSoundEngine.playSoftClick();
  });
  dom.clTocBar?.addEventListener('click', (e) => {
    const pill = (e.target as HTMLElement | null)?.closest('[data-cl-jump]');
    if (!pill) return;
    const secId = pill.getAttribute('data-cl-jump');
    const target = secId ? document.getElementById(`cl-sec-${secId}`) : null;
    if (target && secId) {
      state.clTocLockUntil = Date.now() + 800;
      setActiveCoverLetterToc(secId);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      forestSoundEngine.playPaperRustle();
    }
  });
  if (dom.clModalBody) {
    dom.clModalBody.addEventListener('wheel', () => { state.clTocLockUntil = 0; }, { passive: true });
    dom.clModalBody.addEventListener('touchstart', () => { state.clTocLockUntil = 0; }, { passive: true });
    dom.clModalBody.addEventListener('scroll', updateCoverLetterScroll, { passive: true });
  }

  if (dom.rmModal) {
    dom.rmModal.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.getAttribute('data-close-rm-modal') === 'true') {
        closeResumeModal();
      }
    });
    dom.rmModal.querySelectorAll('[data-rm-theme-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.rmTheme = (btn.getAttribute('data-rm-theme-btn') as DocumentTheme) || 'dark';
        applyResumePreferences();
        forestSoundEngine.playPaperRustle();
      });
    });
  }
  dom.rmModalCloseBtn?.addEventListener('click', () => closeResumeModal());
  dom.rmFontDec?.addEventListener('click', () => {
    state.rmFontSize = Math.max(14, state.rmFontSize - 1);
    applyResumePreferences();
    forestSoundEngine.playSoftClick();
  });
  dom.rmFontInc?.addEventListener('click', () => {
    state.rmFontSize = Math.min(21, state.rmFontSize + 1);
    applyResumePreferences();
    forestSoundEngine.playSoftClick();
  });
  dom.rmTocBar?.addEventListener('click', (e) => {
    const pill = (e.target as HTMLElement | null)?.closest('[data-rm-jump]');
    if (!pill) return;
    const secId = pill.getAttribute('data-rm-jump');
    const target = secId ? document.getElementById(`rm-sec-${secId}`) : null;
    if (target && secId) {
      state.rmTocLockUntil = Date.now() + 800;
      setActiveResumeToc(secId);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      forestSoundEngine.playPaperRustle();
    }
  });
  if (dom.rmModalBody) {
    dom.rmModalBody.addEventListener('wheel', () => { state.rmTocLockUntil = 0; }, { passive: true });
    dom.rmModalBody.addEventListener('touchstart', () => { state.rmTocLockUntil = 0; }, { passive: true });
    dom.rmModalBody.addEventListener('scroll', updateResumeScroll, { passive: true });
    dom.rmModalBody.addEventListener('click', (e) => {
      const copyBtn = (e.target as HTMLElement | null)?.closest('[data-copy-email]');
      if (copyBtn) {
        const email = copyBtn.getAttribute('data-copy-email') || '';
        forestSoundEngine.playSoftClick();
        copyTextSafe(email)
          .then(() => {
            showToast(`이메일이 클립보드에 복사되었습니다: ${email}`);
            trackEvent('copy_contact_email', { email, source: 'resume_modal' });
          })
          .catch(() => {
            showToast('복사에 실패했습니다. 직접 선택해 복사해 주세요.');
          });
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (dom.videoLightbox && !dom.videoLightbox.hidden) {
      closeVideoLightbox();
    } else if (dom.qaModal && !dom.qaModal.hidden) {
      closeQaWorkbookModal();
    } else if (dom.rmModal && !dom.rmModal.hidden) {
      closeResumeModal();
    } else if (dom.clModal && !dom.clModal.hidden) {
      closeCoverLetterModal();
    } else if (dom.ebookModal && !dom.ebookModal.hidden) {
      closeNovelReader();
    }
  });

  return {
    openVideoLightbox,
    openNovelReader,
    openQaWorkbookModal,
    openResumeModal,
    openCoverLetterModal,
  };
}
