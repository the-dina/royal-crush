import { getBottomActiveRowInCol } from '../engine/board';
import type { Board, DomainEvent, Pos } from '../engine/types';
import { posKey, samePos } from '../engine/types';
import {
  drawBoardFrame,
  drawCellBackground,
  drawChainOverlay,
  drawPiece,
  drawStarGlint,
  GEM_PALETTE,
} from './sprites';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  star: boolean;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
  scale: number;
}

interface BeamEffect {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

interface RingEffect {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

interface RocketDart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

interface PropellerArc {
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  elapsed: number;
  duration: number;
  color: string;
  arrived: boolean;
}

interface LightningBolt {
  points: ReadonlyArray<{ readonly x: number; readonly y: number }>;
  color: string;
  life: number;
  maxLife: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  swayPhase: number;
  w: number;
  h: number;
  color: string;
  life: number;
  maxLife: number;
}

interface PopFlash {
  pos: Pos;
  life: number;
  maxLife: number;
  color: string;
}

interface InvalidBounce {
  from: Pos;
  to: Pos;
  life: number;
  maxLife: number;
}

interface PieceTween {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsed: number;
  duration: number;
  kind: 'fall' | 'swap' | 'spawn';
}

interface ScalePop {
  elapsed: number;
  duration: number;
}

const DISCO_COLORS: ReadonlyArray<string> = [
  '#ff5d85',
  '#ffe57f',
  '#4ce699',
  '#5ca9ff',
  '#c084ff',
  '#ff9f43',
];

const CONFETTI_COLORS: ReadonlyArray<string> = [
  '#ffe57f',
  '#f42c5c',
  '#2e8bff',
  '#13b868',
  '#a855f7',
  '#fb923c',
];

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const easeOutBounce = (t: number): number => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
};

const cascadeBanner = (cascade: number): { readonly text: string; readonly color: string; readonly scale: number } => {
  if (cascade >= 5) return { text: `${cascade}× DIVINE!`, color: '#ff94d6', scale: 1.38 };
  if (cascade === 4) return { text: '4× Majestic!', color: '#7ef9c3', scale: 1.24 };
  if (cascade === 3) return { text: '3× Royal!', color: '#ffe57f', scale: 1.14 };
  return { text: '2× Sweet!', color: '#ffd6e0', scale: 1.0 };
};

const buildLightningPoints = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number
): ReadonlyArray<{ readonly x: number; readonly y: number }> => {
  const segments = 5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    const jitter = Math.sin(seed * 12.9898 + i * 78.233) * 11;
    pts.push({
      x: x1 + dx * t + nx * jitter,
      y: y1 + dy * t + ny * jitter,
    });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
};

/**
 * Event-driven 2D Canvas renderer with smooth piece tweens, twin rocket darts,
 * curved propeller arcs, rainbow disco lightning, layered bomb shockwaves,
 * escalating combo banners, and victory confetti.
 * Strictly stops requestAnimationFrame once all transient animations settle
 * (0% idle CPU/GPU while waiting for input).
 */
export class CanvasBoardRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private board: Board | null = null;
  private selected: Pos | null = null;
  private hintPositions: ReadonlyArray<Pos> = [];
  private batterySaver = false;
  private cellSize = 48;
  private offsetX = 0;
  private offsetY = 0;
  private width = 0;
  private height = 0;
  private rafId: number | null = null;
  private lastTs = 0;
  private fxSeed = 1;

  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private beams: BeamEffect[] = [];
  private rings: RingEffect[] = [];
  private darts: RocketDart[] = [];
  private propellers: PropellerArc[] = [];
  private bolts: LightningBolt[] = [];
  private confetti: ConfettiPiece[] = [];
  private flashes: PopFlash[] = [];
  private tweens = new Map<number, PieceTween>();
  private scalePops = new Map<string, ScalePop>();
  private bounce: InvalidBounce | null = null;
  private shakeTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
  }

  public setBatterySaver(enabled: boolean): void {
    this.batterySaver = enabled;
  }

  public resize(cssWidth: number, cssHeight: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(120, Math.floor(cssWidth));
    this.height = Math.max(120, Math.floor(cssHeight));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.recomputeLayout();
    this.drawFrame();
  }

  public setState(board: Board, selected: Pos | null, hintPositions: ReadonlyArray<Pos> = []): void {
    const layoutChanged =
      !this.board || this.board.rows !== board.rows || this.board.cols !== board.cols;
    this.board = board;
    this.selected = selected;
    this.hintPositions = hintPositions;
    if (layoutChanged) this.recomputeLayout();
    this.drawFrame();
  }

  public playEvents(events: ReadonlyArray<DomainEvent>): void {
    if (!this.board) return;
    const scaleDur = this.batterySaver ? 0.52 : 1;
    const particleBudget = this.batterySaver ? 2 : 7;

    for (const ev of events) {
      if (ev.type === 'Swapped') {
        const pieceA = this.board.cells[ev.to.row]?.[ev.to.col]?.piece;
        const pieceB = this.board.cells[ev.from.row]?.[ev.from.col]?.piece;
        const cFrom = this.cellCenter(ev.from);
        const cTo = this.cellCenter(ev.to);
        if (pieceA) {
          this.tweens.set(pieceA.id, {
            fromX: cFrom.cx,
            fromY: cFrom.cy,
            toX: cTo.cx,
            toY: cTo.cy,
            elapsed: 0,
            duration: 0.14 * scaleDur,
            kind: 'swap',
          });
        }
        if (pieceB) {
          this.tweens.set(pieceB.id, {
            fromX: cTo.cx,
            fromY: cTo.cy,
            toX: cFrom.cx,
            toY: cFrom.cy,
            elapsed: 0,
            duration: 0.14 * scaleDur,
            kind: 'swap',
          });
        }
      } else if (ev.type === 'PiecesFell') {
        for (const m of ev.moves) {
          if (this.tweens.has(m.pieceId)) continue;
          const from = this.cellCenter(m.from);
          const to = this.cellCenter(m.to);
          const dist = Math.max(1, Math.abs(m.to.row - m.from.row));
          this.tweens.set(m.pieceId, {
            fromX: from.cx,
            fromY: from.cy,
            toX: to.cx,
            toY: to.cy,
            elapsed: 0,
            duration: Math.min(0.32, 0.16 + dist * 0.035) * scaleDur,
            kind: 'fall',
          });
        }
      } else if (ev.type === 'PiecesSpawned') {
        for (const sp of ev.pieces) {
          const to = this.cellCenter(sp.pos);
          this.tweens.set(sp.pieceId, {
            fromX: to.cx,
            fromY: to.cy - this.cellSize * 1.15,
            toX: to.cx,
            toY: to.cy,
            elapsed: 0,
            duration: 0.24 * scaleDur,
            kind: 'spawn',
          });
        }
      } else if (ev.type === 'SpecialCreated') {
        this.scalePops.set(posKey(ev.pos), { elapsed: 0, duration: 0.3 * scaleDur });
        const { cx, cy } = this.cellCenter(ev.pos);
        this.rings.push({
          x: cx,
          y: cy,
          maxRadius: this.cellSize * 1.25,
          color: '#ffe57f',
          life: 0.36 * scaleDur,
          maxLife: 0.36 * scaleDur,
          lineWidth: 5,
        });
        this.spawnParticles(ev.pos, '#ffe57f', this.batterySaver ? 3 : 8);
      } else if (ev.type === 'InvalidSwap') {
        this.bounce = { from: ev.from, to: ev.to, life: 0.22 * scaleDur, maxLife: 0.22 * scaleDur };
      } else if (ev.type === 'Matched') {
        const col = GEM_PALETTE[ev.color].light;
        for (const p of ev.cells) {
          this.flashes.push({ pos: p, life: 0.28 * scaleDur, maxLife: 0.28 * scaleDur, color: col });
          this.spawnParticles(p, col, particleBudget);
        }
        if (ev.cascade >= 2 && ev.cells[0]) {
          const { cx, cy } = this.cellCenter(ev.cells[0]);
          const banner = cascadeBanner(ev.cascade);
          this.floatingTexts.push({
            x: cx,
            y: cy,
            text: banner.text,
            life: 0.85 * scaleDur,
            maxLife: 0.85 * scaleDur,
            color: banner.color,
            scale: banner.scale,
          });
          this.rings.push({
            x: cx,
            y: cy,
            maxRadius: this.cellSize * (1.2 + Math.min(3, ev.cascade) * 0.35),
            color: banner.color,
            life: 0.4 * scaleDur,
            maxLife: 0.4 * scaleDur,
            lineWidth: 5,
          });
        }
      } else if (ev.type === 'SpecialActivated') {
        this.triggerSpecialFx(ev.pos, ev.special, ev.targets, scaleDur);
      } else if (ev.type === 'ComboActivated') {
        this.triggerComboFx(ev.from, ev.to, ev.combo, ev.targets, scaleDur);
      } else if (ev.type === 'BlockerDamaged') {
        this.spawnParticles(ev.pos, ev.blockerType === 'crate' ? '#e5a967' : '#d2e2ff', particleBudget);
      } else if (ev.type === 'FrostCleared') {
        this.spawnParticles(ev.pos, '#d4f4ff', particleBudget + 1);
      } else if (ev.type === 'ChainBroken') {
        this.spawnParticles(ev.pos, '#ffe57f', particleBudget + 2);
      } else if (ev.type === 'CrownCollected') {
        const { cx, cy } = this.cellCenter(ev.pos);
        this.spawnParticles(ev.pos, '#ffe57f', particleBudget + 8);
        this.rings.push({
          x: cx,
          y: cy,
          maxRadius: this.cellSize * 2.2,
          color: '#ffe57f',
          life: 0.5 * scaleDur,
          maxLife: 0.5 * scaleDur,
          lineWidth: 7,
        });
        this.floatingTexts.push({
          x: cx,
          y: cy - this.cellSize * 0.35,
          text: 'Crown Saved!',
          life: 0.9 * scaleDur,
          maxLife: 0.9 * scaleDur,
          color: '#ffe57f',
          scale: 1.2,
        });
      } else if (ev.type === 'BoardReshuffled') {
        this.floatingTexts.push({
          x: this.width / 2,
          y: this.height / 2,
          text: 'Reshuffled!',
          life: 0.85 * scaleDur,
          maxLife: 0.85 * scaleDur,
          color: '#6ef5b8',
          scale: 1.2,
        });
      } else if (ev.type === 'LevelWon') {
        this.spawnVictoryConfetti(scaleDur);
      }
    }

    this.ensureAnimating();
  }

  private triggerSpecialFx(
    pos: Pos,
    special: 'rocket_h' | 'rocket_v' | 'propeller' | 'bomb' | 'disco',
    targets: ReadonlyArray<Pos>,
    scaleDur: number
  ): void {
    const { cx, cy } = this.cellCenter(pos);
    const speed = this.cellSize * 18;

    if (special === 'rocket_h') {
      this.darts.push(
        { x: cx, y: cy, vx: -speed, vy: 0, color: '#ffe57f', life: 0.38 * scaleDur, maxLife: 0.38 * scaleDur },
        { x: cx, y: cy, vx: speed, vy: 0, color: '#ffe57f', life: 0.38 * scaleDur, maxLife: 0.38 * scaleDur }
      );
      this.spawnBeamBurst(cx, cy, targets, '#ffe57f', 5.5, 0.3 * scaleDur, 16);
    } else if (special === 'rocket_v') {
      this.darts.push(
        { x: cx, y: cy, vx: 0, vy: -speed, color: '#ffe57f', life: 0.38 * scaleDur, maxLife: 0.38 * scaleDur },
        { x: cx, y: cy, vx: 0, vy: speed, color: '#ffe57f', life: 0.38 * scaleDur, maxLife: 0.38 * scaleDur }
      );
      this.spawnBeamBurst(cx, cy, targets, '#ffe57f', 5.5, 0.3 * scaleDur, 16);
    } else if (special === 'bomb') {
      this.spawnLayeredBombRings(cx, cy, 2.25, '#ffe57f', '#ff6b4a', scaleDur);
      this.spawnParticles(pos, '#ffad33', this.batterySaver ? 5 : 18);
    } else if (special === 'propeller') {
      const dest = targets.find((t) => Math.abs(t.row - pos.row) + Math.abs(t.col - pos.col) > 1) ?? targets[0] ?? pos;
      this.spawnPropellerArc(cx, cy, dest, '#5ca9ff', scaleDur);
    } else {
      // Disco lightning bolts
      this.spawnLightningBurst(cx, cy, targets, 14, 0.38 * scaleDur);
      this.spawnLayeredBombRings(cx, cy, 2.0, '#fff7bd', '#c084ff', scaleDur);
    }

    if (!this.batterySaver) {
      this.shakeTime = Math.max(this.shakeTime, special === 'bomb' || special === 'disco' ? 0.19 : 0.12);
    }
  }

  private triggerComboFx(
    _from: Pos,
    to: Pos,
    combo: string,
    targets: ReadonlyArray<Pos>,
    scaleDur: number
  ): void {
    const { cx, cy } = this.cellCenter(to);
    const speed = this.cellSize * 20;

    if (combo === 'rocket_rocket' || combo === 'rocket_bomb') {
      const rows = combo === 'rocket_bomb' ? [-1, 0, 1] : [0];
      for (const dr of rows) {
        const py = cy + dr * this.cellSize;
        this.darts.push(
          { x: cx, y: py, vx: -speed, vy: 0, color: '#ff94b0', life: 0.42 * scaleDur, maxLife: 0.42 * scaleDur },
          { x: cx, y: py, vx: speed, vy: 0, color: '#ff94b0', life: 0.42 * scaleDur, maxLife: 0.42 * scaleDur }
        );
      }
      for (const dc of rows) {
        const px = cx + dc * this.cellSize;
        this.darts.push(
          { x: px, y: cy, vx: 0, vy: -speed, color: '#ffe57f', life: 0.42 * scaleDur, maxLife: 0.42 * scaleDur },
          { x: px, y: cy, vx: 0, vy: speed, color: '#ffe57f', life: 0.42 * scaleDur, maxLife: 0.42 * scaleDur }
        );
      }
      this.spawnLayeredBombRings(cx, cy, 2.9, '#fff7d6', '#ff5d85', scaleDur);
    } else if (combo === 'bomb_bomb') {
      this.spawnLayeredBombRings(cx, cy, 3.6, '#fff8d1', '#ff5722', scaleDur);
      this.spawnParticles(to, '#ffe57f', this.batterySaver ? 6 : 24);
    } else if (combo.startsWith('propeller_')) {
      const farTargets = targets
        .filter((t) => Math.abs(t.row - to.row) + Math.abs(t.col - to.col) > 1)
        .slice(0, 3);
      for (const t of farTargets.length > 0 ? farTargets : [to]) {
        this.spawnPropellerArc(cx, cy, t, '#ffe57f', scaleDur);
      }
    } else if (combo.startsWith('disco_')) {
      this.spawnLightningBurst(cx, cy, targets, combo === 'disco_disco' ? 24 : 18, 0.46 * scaleDur);
      this.spawnLayeredBombRings(cx, cy, combo === 'disco_disco' ? 4.4 : 3.2, '#ffffff', '#c084ff', scaleDur);
    }

    this.floatingTexts.push({
      x: this.width / 2,
      y: Math.max(this.height * 0.28, cy - this.cellSize * 0.4),
      text: combo === 'disco_disco' ? 'ROYAL SWEEP!' : 'MEGA COMBO!',
      life: 0.95 * scaleDur,
      maxLife: 0.95 * scaleDur,
      color: '#ffe57f',
      scale: combo === 'disco_disco' ? 1.42 : 1.28,
    });

    if (!this.batterySaver) {
      this.shakeTime = Math.max(this.shakeTime, combo === 'disco_disco' ? 0.34 : 0.24);
    }
  }

  private spawnBeamBurst(
    cx: number,
    cy: number,
    targets: ReadonlyArray<Pos>,
    color: string,
    width: number,
    life: number,
    cap: number
  ): void {
    for (const t of targets.slice(0, cap)) {
      const tc = this.cellCenter(t);
      this.beams.push({
        fromX: cx,
        fromY: cy,
        toX: tc.cx,
        toY: tc.cy,
        color,
        width,
        life,
        maxLife: life,
      });
    }
  }

  private spawnLayeredBombRings(
    cx: number,
    cy: number,
    radiusCells: number,
    innerColor: string,
    outerColor: string,
    scaleDur: number
  ): void {
    this.rings.push(
      {
        x: cx,
        y: cy,
        maxRadius: this.cellSize * radiusCells * 0.72,
        color: innerColor,
        life: 0.32 * scaleDur,
        maxLife: 0.32 * scaleDur,
        lineWidth: 9,
      },
      {
        x: cx,
        y: cy,
        maxRadius: this.cellSize * radiusCells,
        color: outerColor,
        life: 0.48 * scaleDur,
        maxLife: 0.48 * scaleDur,
        lineWidth: 6,
      }
    );
  }

  private spawnPropellerArc(
    fromX: number,
    fromY: number,
    dest: Pos,
    color: string,
    scaleDur: number
  ): void {
    const to = this.cellCenter(dest);
    const midX = (fromX + to.cx) / 2;
    const midY = Math.min(fromY, to.cy) - this.cellSize * 1.4;
    this.propellers.push({
      fromX,
      fromY,
      ctrlX: midX + (this.fxSeed % 2 === 0 ? 1 : -1) * this.cellSize * 0.85,
      ctrlY: midY,
      toX: to.cx,
      toY: to.cy,
      elapsed: 0,
      duration: 0.42 * scaleDur,
      color,
      arrived: false,
    });
    this.fxSeed += 1;
  }

  private spawnLightningBurst(
    cx: number,
    cy: number,
    targets: ReadonlyArray<Pos>,
    cap: number,
    life: number
  ): void {
    const picked = targets.slice(0, cap);
    picked.forEach((t, idx) => {
      const tc = this.cellCenter(t);
      const color = DISCO_COLORS[idx % DISCO_COLORS.length] ?? '#ffe57f';
      this.bolts.push({
        points: buildLightningPoints(cx, cy, tc.cx, tc.cy, this.fxSeed + idx),
        color,
        life,
        maxLife: life,
      });
    });
    this.fxSeed += picked.length + 1;
  }

  private spawnVictoryConfetti(scaleDur: number): void {
    const count = this.batterySaver ? 16 : 44;
    for (let i = 0; i < count; i += 1) {
      const seed = (i + 1) * 37.71;
      const spread = ((Math.sin(seed) + 1) / 2) * this.width;
      const vx = Math.cos(seed * 1.9) * 58;
      const vy = 85 + ((Math.sin(seed * 2.7) + 1) / 2) * 120;
      const life = (1.6 + ((Math.cos(seed * 0.8) + 1) / 2) * 0.9) * scaleDur;
      this.confetti.push({
        x: spread,
        y: -12 - (i % 6) * 14,
        vx,
        vy,
        rot: seed,
        vrot: Math.sin(seed) * 7,
        swayPhase: seed,
        w: 7 + (i % 4) * 2,
        h: 4 + (i % 3),
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? '#ffe57f',
        life,
        maxLife: life,
      });
    }
  }

  public pointToCell(clientX: number, clientY: number): Pos | null {
    if (!this.board) return null;
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? this.width / rect.width : 1;
    const scaleY = rect.height > 0 ? this.height / rect.height : 1;
    const x = (clientX - rect.left) * scaleX - this.offsetX;
    const y = (clientY - rect.top) * scaleY - this.offsetY;
    const col = Math.floor(x / this.cellSize);
    const row = Math.floor(y / this.cellSize);
    if (row < 0 || row >= this.board.rows || col < 0 || col >= this.board.cols) {
      return null;
    }
    return { row, col };
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private recomputeLayout(): void {
    if (!this.board) return;
    const padding = 12;
    const availW = this.width - padding * 2;
    const availH = this.height - padding * 2;
    this.cellSize = Math.floor(Math.min(availW / this.board.cols, availH / this.board.rows));
    const totalW = this.cellSize * this.board.cols;
    const totalH = this.cellSize * this.board.rows;
    this.offsetX = Math.floor((this.width - totalW) / 2);
    this.offsetY = Math.floor((this.height - totalH) / 2);
  }

  private cellCenter(pos: Pos): { readonly cx: number; readonly cy: number } {
    return {
      cx: this.offsetX + (pos.col + 0.5) * this.cellSize,
      cy: this.offsetY + (pos.row + 0.5) * this.cellSize,
    };
  }

  private spawnParticles(pos: Pos, color: string, count: number): void {
    if (count <= 0) return;
    const { cx, cy } = this.cellCenter(pos);
    const scaleDur = this.batterySaver ? 0.52 : 1;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (i % 2 === 0 ? 0.22 : -0.18);
      const speed = this.cellSize * (1.4 + (i % 3) * 0.72);
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 28,
        life: 0.44 * scaleDur,
        maxLife: 0.44 * scaleDur,
        color,
        size: Math.max(3, this.cellSize * (i % 2 === 0 ? 0.145 : 0.085)),
        star: i % 2 === 0,
      });
    }
  }

  private hasActiveAnimations(): boolean {
    return (
      this.particles.length > 0 ||
      this.floatingTexts.length > 0 ||
      this.beams.length > 0 ||
      this.rings.length > 0 ||
      this.darts.length > 0 ||
      this.propellers.length > 0 ||
      this.bolts.length > 0 ||
      this.confetti.length > 0 ||
      this.flashes.length > 0 ||
      this.tweens.size > 0 ||
      this.scalePops.size > 0 ||
      this.bounce !== null ||
      this.shakeTime > 0
    );
  }

  private ensureAnimating(): void {
    if (this.rafId !== null || !this.hasActiveAnimations()) {
      this.drawFrame();
      return;
    }
    this.lastTs = performance.now();
    const tick = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;
      this.step(dt);
      this.drawFrame();
      if (this.hasActiveAnimations()) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        // Strictly 0% idle CPU/GPU once settled
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private step(dt: number): void {
    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 140 * dt;
      return p.life > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((t) => {
      t.life -= dt;
      t.y -= 36 * dt;
      return t.life > 0;
    });

    this.beams = this.beams.filter((b) => {
      b.life -= dt;
      return b.life > 0;
    });

    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      return r.life > 0;
    });

    this.bolts = this.bolts.filter((b) => {
      b.life -= dt;
      return b.life > 0;
    });

    this.darts = this.darts.filter((d) => {
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (!this.batterySaver && d.life > 0 && this.particles.length < 140) {
        this.particles.push({
          x: d.x,
          y: d.y,
          vx: (Math.sin(d.life * 90) * 28),
          vy: (Math.cos(d.life * 90) * 28),
          life: 0.18,
          maxLife: 0.18,
          color: d.color,
          size: Math.max(3, this.cellSize * 0.1),
          star: true,
        });
      }
      return d.life > 0;
    });

    this.propellers = this.propellers.filter((prop) => {
      prop.elapsed += dt;
      if (prop.elapsed >= prop.duration && !prop.arrived) {
        prop.arrived = true;
        this.rings.push({
          x: prop.toX,
          y: prop.toY,
          maxRadius: this.cellSize * 1.45,
          color: prop.color,
          life: this.batterySaver ? 0.2 : 0.34,
          maxLife: this.batterySaver ? 0.2 : 0.34,
          lineWidth: 6,
        });
      }
      return prop.elapsed < prop.duration;
    });

    this.confetti = this.confetti.filter((c) => {
      c.life -= dt;
      c.swayPhase += dt * 5;
      c.x += (c.vx + Math.sin(c.swayPhase) * 26) * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      return c.life > 0;
    });

    this.flashes = this.flashes.filter((f) => {
      f.life -= dt;
      return f.life > 0;
    });

    for (const [id, tw] of this.tweens.entries()) {
      tw.elapsed += dt;
      if (tw.elapsed >= tw.duration) this.tweens.delete(id);
    }

    for (const [key, pop] of this.scalePops.entries()) {
      pop.elapsed += dt;
      if (pop.elapsed >= pop.duration) this.scalePops.delete(key);
    }

    if (this.bounce) {
      this.bounce.life -= dt;
      if (this.bounce.life <= 0) this.bounce = null;
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.board) return;

    const shakeAmp = this.shakeTime > 0 ? Math.min(6.5, this.shakeTime * 30) : 0;
    const sx = shakeAmp > 0 ? Math.sin(this.shakeTime * 95) * shakeAmp : 0;
    const sy = shakeAmp > 0 ? Math.cos(this.shakeTime * 79) * shakeAmp : 0;

    ctx.save();
    ctx.translate(sx, sy);

    const flashMap = new Map<string, PopFlash>();
    for (const f of this.flashes) flashMap.set(posKey(f.pos), f);

    const boardW = this.cellSize * this.board.cols;
    const boardH = this.cellSize * this.board.rows;
    drawBoardFrame(ctx, this.offsetX, this.offsetY, boardW, boardH);

    const bottomRowByCol: number[] = [];
    let hasCrowns = false;
    for (let c = 0; c < this.board.cols; c += 1) {
      bottomRowByCol.push(getBottomActiveRowInCol(this.board, c));
      for (let r = 0; r < this.board.rows; r += 1) {
        if (this.board.cells[r]?.[c]?.piece?.kind === 'crown') hasCrowns = true;
      }
    }

    for (let r = 0; r < this.board.rows; r += 1) {
      for (let c = 0; c < this.board.cols; c += 1) {
        const cell = this.board.cells[r]?.[c];
        if (!cell) continue;
        const pos = { row: r, col: c };
        const x = this.offsetX + c * this.cellSize;
        const y = this.offsetY + r * this.cellSize;
        const isSelected = this.selected !== null && samePos(this.selected, pos);
        const isHinted = this.hintPositions.some((hp) => samePos(hp, pos));
        const isBottomExit = hasCrowns && bottomRowByCol[c] === r;
        drawCellBackground(ctx, x, y, this.cellSize, cell, r, c, isSelected, isHinted, isBottomExit);

        const flash = flashMap.get(posKey(pos));
        if (flash) {
          ctx.fillStyle = flash.color;
          ctx.globalAlpha = (flash.life / flash.maxLife) * 0.62;
          ctx.fillRect(x + 2, y + 2, this.cellSize - 4, this.cellSize - 4);
          ctx.globalAlpha = 1;
        }
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(this.offsetX - 4, this.offsetY - 4, boardW + 8, boardH + 8);
    ctx.clip();

    for (let r = 0; r < this.board.rows; r += 1) {
      for (let c = 0; c < this.board.cols; c += 1) {
        const cell = this.board.cells[r]?.[c];
        if (!cell || !cell.active || !cell.piece) continue;
        const pos = { row: r, col: c };
        const x = this.offsetX + c * this.cellSize;
        const y = this.offsetY + r * this.cellSize;
        const isSelected = this.selected !== null && samePos(this.selected, pos);

        let { cx, cy } = this.cellCenter(pos);
        const tw = this.tweens.get(cell.piece.id);
        if (tw) {
          const p = Math.min(1, tw.elapsed / tw.duration);
          const eased = tw.kind === 'fall' ? easeOutBounce(p) : easeOutCubic(p);
          cx = tw.fromX + (tw.toX - tw.fromX) * eased;
          cy = tw.fromY + (tw.toY - tw.fromY) * eased;
        }

        if (this.bounce) {
          const prog = 1 - this.bounce.life / this.bounce.maxLife;
          const offset = Math.sin(prog * Math.PI) * this.cellSize * 0.28;
          if (samePos(pos, this.bounce.from)) {
            cx += (this.bounce.to.col - this.bounce.from.col) * offset;
            cy += (this.bounce.to.row - this.bounce.from.row) * offset;
          } else if (samePos(pos, this.bounce.to)) {
            cx += (this.bounce.from.col - this.bounce.to.col) * offset;
            cy += (this.bounce.from.row - this.bounce.to.row) * offset;
          }
        }

        let scale = isSelected ? 1.13 : 1;
        const pop = this.scalePops.get(posKey(pos));
        if (pop) {
          const p = Math.min(1, pop.elapsed / pop.duration);
          scale *= 0.62 + 0.38 * easeOutCubic(p) + Math.sin(p * Math.PI) * 0.26;
        }

        drawPiece(ctx, cell.piece, cx, cy, this.cellSize, scale, 1);
        if (cell.chained) {
          drawChainOverlay(ctx, x, y, this.cellSize);
        }
      }
    }
    ctx.restore();

    // Shockwave rings
    for (const r of this.rings) {
      const p = 1 - r.life / r.maxLife;
      const radius = r.maxRadius * easeOutCubic(p);
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - p) * 0.9);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.5, (1 - p) * r.lineWidth);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Beams
    for (const b of this.beams) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.fromX, b.fromY);
      ctx.lineTo(b.toX, b.toY);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, b.width * 0.36);
      ctx.stroke();
      ctx.restore();
    }

    // Jagged rainbow Disco lightning bolts
    for (const bolt of this.bolts) {
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      bolt.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = bolt.color;
      ctx.lineWidth = 5.5;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Fire-trailed Rocket darts
    for (const d of this.darts) {
      const alpha = Math.max(0, d.life / d.maxLife);
      const angle = Math.atan2(d.vy, d.vx);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(d.x, d.y);
      ctx.rotate(angle);
      const tailLen = this.cellSize * 1.15;
      const tailGrad = ctx.createLinearGradient(-tailLen, 0, this.cellSize * 0.25, 0);
      tailGrad.addColorStop(0, 'rgba(255, 110, 40, 0)');
      tailGrad.addColorStop(0.55, d.color);
      tailGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = tailGrad;
      ctx.beginPath();
      ctx.moveTo(this.cellSize * 0.32, 0);
      ctx.lineTo(-tailLen, -this.cellSize * 0.19);
      ctx.lineTo(-tailLen, this.cellSize * 0.19);
      ctx.closePath();
      ctx.fill();
      drawStarGlint(ctx, this.cellSize * 0.22, 0, this.cellSize * 0.26, '#fffdf0');
      ctx.restore();
    }

    // Spinning curved Crown Propellers
    for (const prop of this.propellers) {
      const t = Math.min(1, prop.elapsed / prop.duration);
      const e = easeOutCubic(t);
      const inv = 1 - e;
      const px = inv * inv * prop.fromX + 2 * inv * e * prop.ctrlX + e * e * prop.toX;
      const py = inv * inv * prop.fromY + 2 * inv * e * prop.ctrlY + e * e * prop.toY;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(prop.elapsed * 26);
      const bladeR = this.cellSize * 0.32;
      ctx.fillStyle = prop.color;
      ctx.strokeStyle = '#fff8d4';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i += 1) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.beginPath();
        ctx.ellipse(0, -bladeR * 0.65, bladeR * 0.3, bladeR * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      drawStarGlint(ctx, 0, 0, bladeR * 0.6, '#ffffff');
      ctx.restore();
    }

    // Star & diamond particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      if (p.star) {
        drawStarGlint(ctx, p.x, p.y, p.size, p.color);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Victory confetti ribbons
    for (const c of this.confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (c.life / c.maxLife) * 1.4));
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    // Escalating royal callout banners
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.floatingTexts) {
      const p = 1 - t.life / t.maxLife;
      const popScale = p < 0.2 ? easeOutBack(p / 0.2) : 1;
      const fontSize = Math.max(16, Math.floor(this.cellSize * 0.4 * t.scale * popScale));
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.globalAlpha = Math.max(0, p > 0.7 ? (1 - p) / 0.3 : 1);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#120826';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();

    ctx.restore();
  }
}
