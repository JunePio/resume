import type { QaSheetId } from '../../data/types';

export type ViewMode = 'single' | 'all';
export type ReaderFont = 'serif' | 'sans';
export type ReaderTheme = 'parchment' | 'white' | 'dark';
export type DocumentTheme = 'dark' | 'parchment' | 'white';

export interface AppState {
  litCandles: Set<number>;
  activeCandleId: number | null;
  hoveredCandleId: number | null;
  viewMode: ViewMode;
  completedNovels: Set<string>;
  activeNovelId: string | null;
  readerFontSize: number;
  readerFont: ReaderFont;
  readerTheme: ReaderTheme;
  lastTriggerEl: HTMLElement | null;
  lightAllTimers: Array<ReturnType<typeof setTimeout>>;
  qaSheet: QaSheetId;
  qaSearch: string;
  qaCategory: string;
  qaStatus: string;
  clFontSize: number;
  clTheme: DocumentTheme;
  clActiveSection: string;
  clTocLockUntil: number;
  coverLetterCompleted: boolean;
  clRendered: boolean;
  rmFontSize: number;
  rmTheme: DocumentTheme;
  rmActiveSection: string;
  rmTocLockUntil: number;
  resumeCompleted: boolean;
  rmRendered: boolean;
}

export const state: AppState = {
  litCandles: new Set<number>(),
  activeCandleId: null,
  hoveredCandleId: null,
  viewMode: 'single',
  completedNovels: new Set<string>(),
  activeNovelId: null,
  readerFontSize: 17,
  readerFont: 'serif',
  readerTheme: 'parchment',
  lastTriggerEl: null,
  lightAllTimers: [],
  qaSheet: 'test-cases',
  qaSearch: '',
  qaCategory: 'ALL',
  qaStatus: 'ALL',
  clFontSize: 16,
  clTheme: 'dark',
  clActiveSection: '',
  clTocLockUntil: 0,
  coverLetterCompleted: false,
  clRendered: false,
  rmFontSize: 16,
  rmTheme: 'dark',
  rmActiveSection: '',
  rmTocLockUntil: 0,
  resumeCompleted: false,
  rmRendered: false,
};

type CandleSyncListener = (litIds: ReadonlySet<number>, activeId: number | null) => void;
type CandleIgniteListener = (candleId: number) => void;
type HoverListener = (candleId: number | null) => void;

const candleSyncListeners = new Set<CandleSyncListener>();
const candleIgniteListeners = new Set<CandleIgniteListener>();
const hoverListeners = new Set<HoverListener>();

export function subscribeCandleState(fn: CandleSyncListener): () => void {
  candleSyncListeners.add(fn);
  return () => candleSyncListeners.delete(fn);
}

export function subscribeCandleIgnite(fn: CandleIgniteListener): () => void {
  candleIgniteListeners.add(fn);
  return () => candleIgniteListeners.delete(fn);
}

export function subscribeCandleHover(fn: HoverListener): () => void {
  hoverListeners.add(fn);
  return () => hoverListeners.delete(fn);
}

export function emitCandleSync(): void {
  candleSyncListeners.forEach((fn) => fn(state.litCandles, state.activeCandleId));
}

export function emitCandleIgnite(candleId: number): void {
  candleIgniteListeners.forEach((fn) => fn(candleId));
}

export function setHoveredCandle(candleId: number | null): void {
  if (state.hoveredCandleId === candleId) return;
  state.hoveredCandleId = candleId;
  hoverListeners.forEach((fn) => fn(candleId));
}
