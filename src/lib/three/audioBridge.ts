import { forestSoundEngine } from '../audio/forestSoundEngine';

export interface SmoothedAudioState {
  energy: number;
  bass: number;
  crackle: number;
  isAudioActive: boolean;
}

/**
 * Web Audio AnalyserNode 메트릭을 프레임 레이트 독립 지수 평활화(EMA)로 변환하고,
 * 사운드 Off 또는 자동 음소거 시 잔잔한 시간 기반 프로시저럴 호흡값으로 폴백합니다.
 */
export class AudioShaderBridge {
  private energy = 0.22;
  private bass = 0.18;
  private crackle = 0.08;

  public update(dtSec: number, elapsedSec: number): SmoothedAudioState {
    const metrics = forestSoundEngine.getAudioMetrics();
    const clampedDt = Math.min(0.1, Math.max(0.001, dtSec));
    const smoothRate = 1 - Math.exp(-clampedDt * 8.5);
    const fastRate = 1 - Math.exp(-clampedDt * 14.0);

    if (metrics.isActive) {
      this.energy += (metrics.energy - this.energy) * smoothRate;
      this.bass += (metrics.bass - this.bass) * smoothRate;
      this.crackle += (metrics.crackle - this.crackle) * fastRate;
      return {
        energy: this.energy,
        bass: this.bass,
        crackle: this.crackle,
        isAudioActive: true,
      };
    }

    // 사운드 Off 상태: 시간 기반 차분한 숨결 파형으로 자연스러운 일렁임 유지
    const idleEnergy =
      0.2 + 0.08 * Math.sin(elapsedSec * 1.15) + 0.04 * Math.sin(elapsedSec * 2.73);
    const idleBass = 0.16 + 0.06 * Math.sin(elapsedSec * 0.85 + 0.8);
    const idleCrackle = 0.07 + 0.05 * Math.max(0, Math.sin(elapsedSec * 3.9));

    this.energy += (idleEnergy - this.energy) * smoothRate;
    this.bass += (idleBass - this.bass) * smoothRate;
    this.crackle += (idleCrackle - this.crackle) * smoothRate;

    return {
      energy: this.energy,
      bass: this.bass,
      crackle: this.crackle,
      isAudioActive: false,
    };
  }
}
