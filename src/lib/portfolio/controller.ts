import { PORTFOLIO_DATA } from '../../data/portfolio';
import type { QaSheetId } from '../../data/types';
import { forestSoundEngine } from '../audio/forestSoundEngine';
import type { Hero3DController } from '../three/types';
import { copyTextSafe, escapeHtml, sanitizeUrl } from '../utils/basePath';
import { initForestAtmosphere, type FallbackAtmosphereHandle } from './fallbackCanvas';
import { initModals, type ModalsApi } from './modals';
import { renderShowcase } from './showcase';
import {
  emitCandleIgnite,
  emitCandleSync,
  setHoveredCandle,
  state,
  subscribeCandleHover,
  subscribeCandleIgnite,
  subscribeCandleState,
} from './state';
import {
  applyIgnoreQueryFlag,
  attribution,
  initAnalyticsProviders,
  telemetry,
  trackEvent,
} from './telemetry';

export function initPortfolioApp(): void {
  const dom = {
    body: document.body,
    forestStage: document.getElementById('forest-stage'),
    forestCanvas: document.getElementById('forest-canvas') as HTMLCanvasElement | null,
    candelabraShelf: document.getElementById('candelabra-shelf'),
    litCountNumber: document.getElementById('lit-count-number'),
    litSoundHint: document.getElementById('lit-sound-hint'),

    soundToggleBtn: document.getElementById('sound-toggle-btn'),
    soundToggleLabel: document.getElementById('sound-toggle-label'),
    soundVolumeSlider: document.getElementById('sound-volume-slider') as HTMLInputElement | null,
    soundVolumeValue: document.getElementById('sound-volume-value'),
    soundGuideTooltip: document.getElementById('sound-guide-tooltip'),

    lightAllBtn: document.getElementById('light-all-btn'),
    navResumeBtn: document.getElementById('nav-resume-btn'),
    navCoverBtn: document.getElementById('nav-cover-btn'),
    navLinkedinLink: document.getElementById('nav-linkedin-link') as HTMLAnchorElement | null,
    footerResumeBtn: document.getElementById('footer-resume-btn'),
    footerCoverBtn: document.getElementById('footer-cover-btn'),
    footerLinkedinLink: document.getElementById('footer-linkedin-link') as HTMLAnchorElement | null,

    showcaseContainer: document.getElementById('showcase-container'),
    showcaseEmptyState: document.getElementById('showcase-empty-state'),
    showcaseWorkspace: document.getElementById('showcase-workspace'),
    modeCandlePills: document.getElementById('mode-candle-pills'),
    viewModeBadge: document.getElementById('view-mode-badge'),
    toggleViewModeBtn: document.getElementById('toggle-view-mode-btn'),
    showcasePanels: document.getElementById('showcase-panels'),
    emptyIgniteFirstBtn: document.getElementById('empty-ignite-first-btn'),
    emptyLightAllBtn: document.getElementById('empty-light-all-btn'),

    toastContainer: document.getElementById('toast-container'),
  };

  let hero3D: Hero3DController | null = null;
  let fallback2D: FallbackAtmosphereHandle | null = null;

  function showToast(message: string): void {
    if (!dom.toastContainer) return;
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = message;
    dom.toastContainer.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.25s ease';
      setTimeout(() => {
        if (item.parentNode) item.parentNode.removeChild(item);
      }, 260);
    }, 2400);
  }

  function syncSoundUi(): void {
    if (!dom.soundToggleBtn) return;
    const st = forestSoundEngine.getState();
    dom.soundToggleBtn.setAttribute('aria-pressed', st.isEnabled ? 'true' : 'false');
    dom.soundToggleBtn.classList.toggle('is-on', st.isEnabled);
    dom.soundToggleBtn.classList.toggle('is-ducked', st.ducked);

    if (dom.soundToggleLabel) {
      dom.soundToggleLabel.textContent = st.isEnabled ? '밤숲 소리 On' : '밤숲 소리 Off';
    }
    if (dom.litSoundHint) {
      if (!st.isEnabled) {
        dom.litSoundHint.textContent = '· 사운드 Off';
      } else if (st.ducked) {
        dom.litSoundHint.textContent = '· 일시 음소거';
      } else {
        dom.litSoundHint.textContent =
          st.litCount === 0 ? '· 밤숲 바람 재생 중' : `· 바람 + 타닥거림 ${st.litCount}단계`;
      }
    }
  }

  const modals: ModalsApi = initModals({
    showToast,
    syncSoundUi,
    onModalStateChange: (anyOpen) => {
      if (hero3D) {
        if (anyOpen) hero3D.pause3D('modal');
        else hero3D.resume3D('modal');
      }
      if (fallback2D) {
        if (anyOpen) fallback2D.pause();
        else fallback2D.resume();
      }
    },
  });

  function hydrateChrome(): void {
    const p = PORTFOLIO_DATA.profile;
    const setText = (id: string, txt: string) => {
      const el = document.getElementById(id);
      if (el && txt) el.textContent = txt;
    };

    setText('nav-profile-name', p.name);
    setText('nav-profile-tagline', p.tagline);
    setText('stage-eyebrow', p.eyebrow);
    setText('stage-headline', p.headline);
    setText('stage-subheadline', p.subHeadline);
    setText('footer-name', p.name);
    setText('footer-tagline', p.tagline);

    [dom.navResumeBtn, dom.footerResumeBtn].forEach((btn) => {
      btn?.addEventListener('click', () => modals.openResumeModal(btn.id));
    });

    [dom.navCoverBtn, dom.footerCoverBtn].forEach((btn) => {
      btn?.addEventListener('click', () => modals.openCoverLetterModal(btn.id));
    });

    if (p.linkedinUrl) {
      const liUrl = sanitizeUrl(p.linkedinUrl);
      [dom.navLinkedinLink, dom.footerLinkedinLink].forEach((link) => {
        if (!link) return;
        link.href = liUrl;
        link.addEventListener('click', () => {
          forestSoundEngine.playSoftClick();
          trackEvent('click_linkedin_profile', { source: link.id, url: liUrl });
        });
      });
    }
  }

  function initSoundControls(): void {
    const defaultPct = Math.round((PORTFOLIO_DATA.siteConfig.defaultVolume || 0.45) * 100);
    if (dom.soundVolumeSlider) {
      dom.soundVolumeSlider.value = String(defaultPct);
    }
    if (dom.soundVolumeValue) {
      dom.soundVolumeValue.textContent = `${defaultPct}%`;
    }

    if (dom.soundGuideTooltip) {
      setTimeout(() => {
        dom.soundGuideTooltip?.classList.add('is-hidden');
      }, 4000);
    }

    dom.soundToggleBtn?.addEventListener('click', () => {
      dom.soundGuideTooltip?.classList.add('is-hidden');
      const enabled = forestSoundEngine.toggle();
      if (enabled) {
        forestSoundEngine.setLitCount(state.litCandles.size);
        forestSoundEngine.playSoftClick();
      }
      syncSoundUi();
      trackEvent('toggle_ambient_sound', {
        enabled,
        volume: Math.round(forestSoundEngine.getState().userVolume * 100),
      });
    });

    dom.soundVolumeSlider?.addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value) || 0;
      if (dom.soundVolumeValue) {
        dom.soundVolumeValue.textContent = `${pct}%`;
      }
      forestSoundEngine.setVolume(pct / 100);
    });

    document.addEventListener('visibilitychange', () => {
      forestSoundEngine.setDuck('tab-hidden', Boolean(document.hidden));
      syncSoundUi();
    });

    syncSoundUi();
  }

  function syncCandleVisuals(): void {
    const litCount = state.litCandles.size;
    dom.body.setAttribute('data-lit-count', String(litCount));
    dom.forestStage?.setAttribute('data-lit-count', String(litCount));
    if (dom.litCountNumber) {
      dom.litCountNumber.textContent = String(litCount);
    }

    if (dom.candelabraShelf) {
      dom.candelabraShelf.querySelectorAll('.candle-item').forEach((btn) => {
        const id = Number(btn.getAttribute('data-candle-id'));
        const isLit = state.litCandles.has(id);
        const isFocused = state.activeCandleId === id;
        const isHovered = state.hoveredCandleId === id;
        btn.classList.toggle('is-lit', isLit);
        btn.classList.toggle('is-focused', isFocused);
        btn.classList.toggle('is-3d-hovered', isHovered);
        btn.setAttribute('aria-selected', isFocused ? 'true' : 'false');
      });
    }

    if (dom.lightAllBtn) {
      const allLit = litCount === 5;
      dom.lightAllBtn.classList.toggle('is-all-lit', allLit);
      dom.lightAllBtn.innerHTML = allLit
        ? '5개의 촛불 모두 켜짐 <span aria-hidden="true">✦</span>'
        : '모든 촛불 켜기 <span aria-hidden="true">✦</span>';
    }

    emitCandleSync();
    syncSoundUi();
  }

  function handleCandleSelect(candleId: number): void {
    const meta = PORTFOLIO_DATA.candlesMeta.find((m) => m.id === candleId);
    if (!meta) return;

    const pan = ((candleId - 3) / 2) * 0.52;
    const wasLit = state.litCandles.has(candleId);

    if (!wasLit) {
      state.litCandles.add(candleId);
      forestSoundEngine.setLitCount(state.litCandles.size);
      forestSoundEngine.playCandleIgnite(pan, candleId);
      emitCandleIgnite(candleId);
      trackEvent('ignite_candle', {
        candle_id: candleId,
        candle_title: meta.title,
        lit_count: state.litCandles.size,
      });
    } else {
      forestSoundEngine.playCandleFocus(pan);
    }

    state.activeCandleId = candleId;
    if (state.viewMode !== 'all') {
      state.viewMode = 'single';
    }

    syncCandleVisuals();
    renderShowcase(dom);

    if (state.viewMode === 'all') {
      const targetPanel = document.getElementById(`panel-candle-${candleId}`);
      targetPanel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (dom.showcaseContainer) {
      const rect = dom.showcaseContainer.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.68) {
        dom.showcaseContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  function clearLightAllTimers(): void {
    state.lightAllTimers.forEach((t) => clearTimeout(t));
    state.lightAllTimers = [];
  }

  function lightAllCandles(): void {
    clearLightAllTimers();
    const unlitIds: number[] = [];
    PORTFOLIO_DATA.candlesMeta.forEach((meta) => {
      if (!state.litCandles.has(meta.id)) {
        unlitIds.push(meta.id);
      }
    });

    forestSoundEngine.playLightAll(unlitIds.length ? unlitIds : [1, 2, 3, 4, 5]);

    state.viewMode = 'all';
    if (!state.activeCandleId) {
      state.activeCandleId = 1;
    }

    if (unlitIds.length === 0) {
      syncCandleVisuals();
      renderShowcase(dom);
      trackEvent('light_all_candles', { newly_lit: 0 });
      return;
    }

    unlitIds.forEach((id, idx) => {
      const timerId = setTimeout(() => {
        state.litCandles.add(id);
        forestSoundEngine.setLitCount(state.litCandles.size);
        emitCandleIgnite(id);
        syncCandleVisuals();
        if (idx === unlitIds.length - 1) {
          renderShowcase(dom);
        }
      }, idx * 110);
      state.lightAllTimers.push(timerId);
    });

    renderShowcase(dom);
    trackEvent('light_all_candles', { newly_lit: unlitIds.length });

    if (dom.showcaseContainer) {
      const rect = dom.showcaseContainer.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.72) {
        dom.showcaseContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  function renderCandles(): void {
    const shelf = dom.candelabraShelf;
    if (!shelf) return;
    shelf.innerHTML = '';

    PORTFOLIO_DATA.candlesMeta.forEach((meta, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'candle-item';
      btn.setAttribute('data-candle-id', String(meta.id));
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', 'false');
      btn.setAttribute('aria-label', `${meta.numeral} ${meta.title} - ${meta.tooltip}`);

      btn.innerHTML =
        `<span class="candle-tooltip" role="tooltip">${escapeHtml(meta.tooltip)}</span>` +
        '<span class="candle-flame-rig" aria-hidden="true">' +
        '<span class="flame-halo"></span>' +
        '<span class="flame-layers"><span class="flame-outer"></span><span class="flame-inner"></span><span class="flame-core"></span></span>' +
        '</span>' +
        '<span class="candle-wick-wrap" aria-hidden="true"><span class="wick-ember"></span><span class="wick-stem"></span></span>' +
        '<span class="candle-wax" aria-hidden="true"></span>' +
        '<span class="brass-holder" aria-hidden="true"><span class="brass-cup"></span><span class="brass-stem"></span><span class="brass-base"></span></span>' +
        `<span class="brass-plaque">` +
        `<span class="plaque-num">${escapeHtml(meta.numeral)}</span>` +
        `<span class="plaque-title">${escapeHtml(meta.title)}</span>` +
        `<span class="plaque-sub">${escapeHtml(meta.subtitle)}</span>` +
        `</span>`;

      const pan = ((meta.id - 3) / 2) * 0.52;

      btn.addEventListener('mouseenter', () => {
        setHoveredCandle(meta.id);
        if (!state.litCandles.has(meta.id)) {
          forestSoundEngine.playEmberHover(pan);
        }
      });

      btn.addEventListener('mouseleave', () => {
        if (state.hoveredCandleId === meta.id) {
          setHoveredCandle(null);
        }
      });

      btn.addEventListener('click', () => handleCandleSelect(meta.id));

      btn.addEventListener('keydown', (e) => {
        const allBtns = Array.from(shelf.querySelectorAll<HTMLButtonElement>('.candle-item'));
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          allBtns[(idx + 1) % allBtns.length]?.focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          allBtns[(idx - 1 + allBtns.length) % allBtns.length]?.focus();
        } else if (e.key === 'Home') {
          e.preventDefault();
          allBtns[0]?.focus();
        } else if (e.key === 'End') {
          e.preventDefault();
          allBtns[allBtns.length - 1]?.focus();
        }
      });

      shelf.appendChild(btn);
    });

    subscribeCandleHover((hoveredId) => {
      shelf.querySelectorAll('.candle-item').forEach((btn) => {
        const id = Number(btn.getAttribute('data-candle-id'));
        btn.classList.toggle('is-3d-hovered', hoveredId === id);
      });
    });
  }

  function initDelegatedEvents(): void {
    dom.lightAllBtn?.addEventListener('click', lightAllCandles);
    dom.emptyLightAllBtn?.addEventListener('click', lightAllCandles);
    dom.emptyIgniteFirstBtn?.addEventListener('click', () => handleCandleSelect(1));

    dom.toggleViewModeBtn?.addEventListener('click', () => {
      forestSoundEngine.playSoftClick();
      if (state.viewMode === 'all') {
        state.viewMode = 'single';
        if (!state.activeCandleId) state.activeCandleId = 1;
        syncCandleVisuals();
        renderShowcase(dom);
      } else {
        lightAllCandles();
      }
    });

    dom.showcaseContainer?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const pillBtn = target.closest('[data-pill-candle]');
      if (pillBtn) {
        handleCandleSelect(Number(pillBtn.getAttribute('data-pill-candle')));
        return;
      }

      const accBtn = target.closest('.accordion-trigger');
      if (accBtn) {
        const targetId = accBtn.getAttribute('aria-controls');
        const bodyEl = targetId ? document.getElementById(targetId) : null;
        if (bodyEl) {
          const expanded = accBtn.getAttribute('aria-expanded') === 'true';
          accBtn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
          bodyEl.hidden = expanded;
          forestSoundEngine.playSoftClick();
        }
        return;
      }

      const copyBtn = target.closest('[data-copy-email]');
      if (copyBtn) {
        const email = copyBtn.getAttribute('data-copy-email') || '';
        forestSoundEngine.playSoftClick();
        copyTextSafe(email)
          .then(() => {
            showToast(`이메일이 클립보드에 복사되었습니다: ${email}`);
            trackEvent('copy_contact_email', { email });
          })
          .catch(() => {
            showToast('복사에 실패했습니다. 직접 선택해 복사해 주세요.');
          });
        return;
      }

      const videoBtn = target.closest('[data-play-video]');
      if (videoBtn) {
        modals.openVideoLightbox(
          videoBtn.getAttribute('data-play-video') || '',
          videoBtn.getAttribute('data-video-title') || undefined,
          videoBtn.getAttribute('data-video-section') || undefined
        );
        return;
      }

      const novelBtn = target.closest('[data-open-novel]');
      if (novelBtn) {
        modals.openNovelReader(novelBtn.getAttribute('data-open-novel') || '');
        return;
      }

      const appLanding = target.closest('[data-app-landing]');
      if (appLanding) {
        forestSoundEngine.playSoftClick();
        trackEvent('click_app_landing', {
          app_name: appLanding.getAttribute('data-app-landing'),
          url: appLanding.getAttribute('href'),
        });
        return;
      }

      const appStore = target.closest('[data-app-store]');
      if (appStore) {
        forestSoundEngine.playSoftClick();
        trackEvent('click_app_store', {
          app_name: appStore.getAttribute('data-app-store'),
          url: appStore.getAttribute('href'),
        });
        return;
      }

      const qaWorkbookBtn = target.closest('[data-open-qa-workbook]');
      if (qaWorkbookBtn) {
        modals.openQaWorkbookModal(
          (qaWorkbookBtn.getAttribute('data-open-qa-workbook') as QaSheetId) || 'test-cases'
        );
        return;
      }

      const qaDownloadLink = target.closest('[data-qa-download]');
      if (qaDownloadLink) {
        forestSoundEngine.playSoftClick();
        trackEvent('open_qa_portfolio', { source: 'xlsx_download_panel' });
        return;
      }

      const qaLink = target.closest('[data-qa-drive]');
      if (qaLink) {
        forestSoundEngine.playSoftClick();
        trackEvent('open_qa_portfolio', { url: qaLink.getAttribute('href') });
        return;
      }

      const ytLink = target.closest('[data-visit-yt]');
      if (ytLink) {
        forestSoundEngine.playSoftClick();
        trackEvent('visit_youtube_channel', { url: ytLink.getAttribute('href') });
        return;
      }

      const resumeBtn = target.closest('[data-open-resume]');
      if (resumeBtn) {
        modals.openResumeModal(resumeBtn.getAttribute('data-open-resume') || 'candle_1_panel');
        return;
      }

      const coverLetterBtn = target.closest('[data-open-cover-letter]');
      if (coverLetterBtn) {
        modals.openCoverLetterModal(coverLetterBtn.getAttribute('data-open-cover-letter') || 'candle_1_panel');
        return;
      }

      const linkedinLink = target.closest('[data-linkedin-link]');
      if (linkedinLink) {
        forestSoundEngine.playSoftClick();
        trackEvent('click_linkedin_profile', {
          source: 'candle_1_panel',
          url: linkedinLink.getAttribute('href'),
        });
      }
    });
  }

  const win = window as Window & {
    __PORTFOLIO_STATE__?: () => Record<string, unknown>;
    __HERO_3D__?: Hero3DController;
  };

  win.__PORTFOLIO_STATE__ = () => ({
    litCandles: Array.from(state.litCandles),
    litCount: state.litCandles.size,
    activeCandleId: state.activeCandleId,
    viewMode: state.viewMode,
    completedNovels: Array.from(state.completedNovels),
    attribution,
    sound: forestSoundEngine.getState(),
    hero3D: hero3D ? { backend: hero3D.backend, modelSource: hero3D.modelSource } : null,
  });

  // Boot
  initAnalyticsProviders();
  applyIgnoreQueryFlag(showToast);
  hydrateChrome();
  renderCandles();
  initSoundControls();
  initDelegatedEvents();
  syncCandleVisuals();
  renderShowcase(dom);

  fallback2D = initForestAtmosphere(dom.forestCanvas, dom.forestStage, dom.candelabraShelf);

  // Progressive WebGPU/TSL 3D Hero Stage Mount (falls back cleanly to 2D CSS/Canvas when unsupported or reduced-motion)
  const heroHost = document.getElementById('forest-3d-host');
  const heroCanvas = document.getElementById('forest-3d-canvas') as HTMLCanvasElement | null;
  if (heroHost && heroCanvas) {
    import('../three/forestHeroScene')
      .then(({ initForestHero3D }) =>
        initForestHero3D(heroHost, heroCanvas, dom.forestStage, {
          onCandleClick: (candleId) => handleCandleSelect(candleId),
          onCandleHover: (candleId) => setHoveredCandle(candleId),
        })
      )
      .then((ctrl) => {
        if (!ctrl) return;
        hero3D = ctrl;
        win.__HERO_3D__ = ctrl;

        // Sync initial state (in case user ignited candles during async GLB load)
        ctrl.syncCandles(state.litCandles, state.activeCandleId);
        if (state.hoveredCandleId !== null) {
          ctrl.setHoveredCandle(state.hoveredCandleId);
        }

        // Pause 3D immediately if a modal is already open
        if (document.body.classList.contains('modal-open')) {
          ctrl.pause3D('modal');
        }

        subscribeCandleState((litIds, activeId) => ctrl.syncCandles(litIds, activeId));
        subscribeCandleIgnite((candleId) => ctrl.triggerIgnite(candleId));
        subscribeCandleHover((candleId) => ctrl.setHoveredCandle(candleId));

        dom.forestStage?.classList.remove('is-2d-fallback');
        dom.forestStage?.classList.add('is-3d-active');
        fallback2D?.pause();
      })
      .catch((err) => {
        console.warn('[Hero3D] Falling back to 2D Midnight Forest stage:', err);
      });
  }

  trackEvent('page_view', { path: window.location.pathname || '/' });

  const handlePageExitBeacon = () => {
    const now = Date.now();
    if (now - telemetry.lastLeaveSentMs < 3000) return;
    telemetry.lastLeaveSentMs = now;
    const durationSec = Math.max(0, Math.round((now - telemetry.startedMs) / 1000));
    trackEvent('page_leave', { duration_sec: durationSec });
  };

  window.addEventListener('pagehide', handlePageExitBeacon);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      handlePageExitBeacon();
    }
  });
}
