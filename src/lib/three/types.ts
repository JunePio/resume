export interface Hero3DDebugState {
  paused: boolean;
  pauseReasons: string[];
  renderCount: number;
}

export interface Hero3DController {
  readonly backend: 'webgpu' | 'webgl2';
  readonly modelSource: 'glb' | 'procedural';
  syncCandles(litIds: ReadonlySet<number>, activeId: number | null): void;
  setHoveredCandle(candleId: number | null): void;
  triggerIgnite(candleId: number): void;
  pause3D(reason: string): void;
  resume3D(reason: string): void;
  getDebugState(): Hero3DDebugState;
  dispose(): void;
}
