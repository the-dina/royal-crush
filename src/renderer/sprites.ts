import type { Cell, GemColor, Piece, SpecialKind } from '../engine/types';

export const GEM_PALETTE: Record<
  GemColor,
  {
    readonly main: string;
    readonly mid: string;
    readonly light: string;
    readonly dark: string;
    readonly deep: string;
    readonly stroke: string;
    readonly glow: string;
  }
> = {
  ruby: {
    main: '#f42c5c',
    mid: '#ff5d85',
    light: '#ffd0de',
    dark: '#9b0933',
    deep: '#5c041e',
    stroke: '#ffe3ec',
    glow: 'rgba(255, 80, 128, 0.45)',
  },
  sapphire: {
    main: '#1f7aff',
    mid: '#5ca9ff',
    light: '#d4ebff',
    dark: '#0b3e9e',
    deep: '#06205c',
    stroke: '#e0f1ff',
    glow: 'rgba(66, 158, 255, 0.45)',
  },
  emerald: {
    main: '#13b868',
    mid: '#4ce699',
    light: '#ccfde3',
    dark: '#076b3a',
    deep: '#033c20',
    stroke: '#dbffed',
    glow: 'rgba(42, 224, 134, 0.45)',
  },
  topaz: {
    main: '#f5b000',
    mid: '#ffd54a',
    light: '#fff6c2',
    dark: '#a86300',
    deep: '#613400',
    stroke: '#fff8d4',
    glow: 'rgba(255, 206, 56, 0.45)',
  },
  amethyst: {
    main: '#9747ff',
    mid: '#c084ff',
    light: '#f0e0ff',
    dark: '#5217a3',
    deep: '#2b095c',
    stroke: '#f5ebff',
    glow: 'rgba(182, 114, 255, 0.45)',
  },
};

export const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void => {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
};

export const drawStarGlint = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color = 'rgba(255,255,255,0.92)'
): void => {
  const innerR = outerR * 0.24;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
};

export const drawBoardFrame = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void => {
  ctx.save();

  drawRoundedRect(ctx, x - 9, y - 9, w + 18, h + 18, 18);
  ctx.fillStyle = '#0d0719';
  ctx.fill();

  const rimGrad = ctx.createLinearGradient(x - 7, y - 7, x + w + 7, y + h + 7);
  rimGrad.addColorStop(0, '#ffe899');
  rimGrad.addColorStop(0.28, '#c98a00');
  rimGrad.addColorStop(0.5, '#fff3b8');
  rimGrad.addColorStop(0.75, '#b87600');
  rimGrad.addColorStop(1, '#ffe57f');
  drawRoundedRect(ctx, x - 7, y - 7, w + 14, h + 14, 16);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  const bedGrad = ctx.createRadialGradient(x + w / 2, y + h * 0.4, w * 0.08, x + w / 2, y + h / 2, w * 0.72);
  bedGrad.addColorStop(0, '#1e133b');
  bedGrad.addColorStop(1, '#0e081d');
  drawRoundedRect(ctx, x - 4, y - 4, w + 8, h + 8, 12);
  ctx.fillStyle = bedGrad;
  ctx.fill();

  drawRoundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 11);
  ctx.strokeStyle = 'rgba(255, 229, 127, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const corners: ReadonlyArray<readonly [number, number]> = [
    [x - 6, y - 6],
    [x + w + 6, y - 6],
    [x - 6, y + h + 6],
    [x + w + 6, y + h + 6],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx + 5, cy);
    ctx.lineTo(cx, cy + 5);
    ctx.lineTo(cx - 5, cy);
    ctx.closePath();
    ctx.fillStyle = '#ffe57f';
    ctx.fill();
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();
};

export const drawCellBackground = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  cell: Cell,
  row: number,
  col: number,
  selected: boolean,
  hinted: boolean,
  isBottomExit: boolean
): void => {
  if (!cell.active) {
    return;
  }

  const pad = Math.max(1.5, size * 0.042);
  const w = size - pad * 2;
  const rx = x + pad;
  const ry = y + pad;
  const rad = size * 0.17;

  const isLight = (row + col) % 2 === 0;
  const tileGrad = ctx.createLinearGradient(rx, ry, rx, ry + w);
  if (isLight) {
    tileGrad.addColorStop(0, '#322257');
    tileGrad.addColorStop(0.55, '#261945');
    tileGrad.addColorStop(1, '#1d1236');
  } else {
    tileGrad.addColorStop(0, '#271a46');
    tileGrad.addColorStop(0.55, '#1e1338');
    tileGrad.addColorStop(1, '#150d29');
  }

  drawRoundedRect(ctx, rx, ry, w, w, rad);
  ctx.fillStyle = tileGrad;
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = isLight ? 'rgba(204, 178, 255, 0.16)' : 'rgba(170, 140, 235, 0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  if (cell.frostHp > 0) {
    const frostGrad = ctx.createLinearGradient(rx, ry, rx + w, ry + w);
    if (cell.frostHp >= 2) {
      frostGrad.addColorStop(0, 'rgba(224, 248, 255, 0.92)');
      frostGrad.addColorStop(0.5, 'rgba(128, 212, 248, 0.82)');
      frostGrad.addColorStop(1, 'rgba(56, 152, 214, 0.9)');
    } else {
      frostGrad.addColorStop(0, 'rgba(220, 247, 255, 0.58)');
      frostGrad.addColorStop(0.5, 'rgba(118, 206, 246, 0.44)');
      frostGrad.addColorStop(1, 'rgba(56, 152, 214, 0.55)');
    }
    drawRoundedRect(ctx, rx, ry, w, w, rad);
    ctx.fillStyle = frostGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 252, 255, 0.95)';
    ctx.lineWidth = Math.max(1.5, size * 0.045);
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.moveTo(rx + w * 0.1, ry + w * 0.25);
    ctx.lineTo(rx + w * 0.46, ry + w * 0.08);
    ctx.lineTo(rx + w * 0.62, ry + w * 0.18);
    ctx.lineTo(rx + w * 0.18, ry + w * 0.48);
    ctx.closePath();
    ctx.fill();

    if (cell.frostHp === 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx + w * 0.28, ry + w * 0.2);
      ctx.lineTo(rx + w * 0.52, ry + w * 0.5);
      ctx.lineTo(rx + w * 0.78, ry + w * 0.36);
      ctx.moveTo(rx + w * 0.52, ry + w * 0.5);
      ctx.lineTo(rx + w * 0.64, ry + w * 0.84);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(rx + w * 0.72, ry + w * 0.18);
      ctx.lineTo(rx + w * 0.84, ry + w * 0.3);
      ctx.moveTo(rx + w * 0.84, ry + w * 0.18);
      ctx.lineTo(rx + w * 0.72, ry + w * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (isBottomExit) {
    ctx.save();
    const cx = x + size / 2;
    const by = y + size - pad - 1;
    const arrowGrad = ctx.createLinearGradient(cx, by - size * 0.18, cx, by);
    arrowGrad.addColorStop(0, 'rgba(255, 229, 127, 0.15)');
    arrowGrad.addColorStop(1, 'rgba(255, 213, 74, 0.92)');
    ctx.fillStyle = arrowGrad;
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.2, by - size * 0.13);
    ctx.lineTo(cx + size * 0.2, by - size * 0.13);
    ctx.lineTo(cx, by + 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (selected || hinted) {
    ctx.save();
    drawRoundedRect(ctx, rx, ry, w, w, rad);
    ctx.fillStyle = selected ? 'rgba(255, 229, 127, 0.16)' : 'rgba(126, 249, 195, 0.14)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffe57f' : '#6ef5b8';
    ctx.lineWidth = Math.max(2.6, size * 0.072);
    ctx.stroke();
    ctx.restore();
  }
};

const drawRubyPath = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void => {
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.94);
  ctx.bezierCurveTo(cx - r * 1.18, cy + r * 0.22, cx - r * 1.04, cy - r * 0.92, cx, cy - r * 0.28);
  ctx.bezierCurveTo(cx + r * 1.04, cy - r * 0.92, cx + r * 1.18, cy + r * 0.22, cx, cy + r * 0.94);
  ctx.closePath();
};

const drawSapphirePath = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void => {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.95);
  ctx.lineTo(cx + r * 0.86, cy - r * 0.5);
  ctx.lineTo(cx + r * 0.74, cy + r * 0.34);
  ctx.lineTo(cx, cy + r * 0.96);
  ctx.lineTo(cx - r * 0.74, cy + r * 0.34);
  ctx.lineTo(cx - r * 0.86, cy - r * 0.5);
  ctx.closePath();
};

const drawEmeraldPath = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void => {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.98);
  ctx.lineTo(cx + r * 0.84, cy - r * 0.06);
  ctx.lineTo(cx, cy + r * 0.98);
  ctx.lineTo(cx - r * 0.84, cy - r * 0.06);
  ctx.closePath();
};

const drawTopazPath = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void => {
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.78, cy + r * 0.68);
  ctx.lineTo(cx - r * 0.92, cy - r * 0.34);
  ctx.lineTo(cx - r * 0.36, cy + r * 0.04);
  ctx.lineTo(cx, cy - r * 0.9);
  ctx.lineTo(cx + r * 0.36, cy + r * 0.04);
  ctx.lineTo(cx + r * 0.92, cy - r * 0.34);
  ctx.lineTo(cx + r * 0.78, cy + r * 0.68);
  ctx.closePath();
};

const drawAmethystPath = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void => {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4 + Math.PI / 8;
    const px = cx + Math.cos(angle) * r * 0.92;
    const py = cy + Math.sin(angle) * r * 0.92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
};

const traceGemPath = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: GemColor
): void => {
  if (color === 'ruby') drawRubyPath(ctx, cx, cy, r);
  else if (color === 'sapphire') drawSapphirePath(ctx, cx, cy, r);
  else if (color === 'emerald') drawEmeraldPath(ctx, cx, cy, r);
  else if (color === 'topaz') drawTopazPath(ctx, cx, cy, r);
  else drawAmethystPath(ctx, cx, cy, r);
};

const drawGemShape = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: GemColor
): void => {
  const pal = GEM_PALETTE[color];
  ctx.save();

  ctx.save();
  ctx.translate(0, r * 0.14);
  traceGemPath(ctx, cx, cy, r * 0.98, color);
  ctx.fillStyle = 'rgba(5, 2, 14, 0.55)';
  ctx.fill();
  ctx.restore();

  const grad = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.38, r * 0.08, cx, cy + r * 0.1, r * 1.18);
  grad.addColorStop(0, pal.light);
  grad.addColorStop(0.28, pal.mid);
  grad.addColorStop(0.68, pal.main);
  grad.addColorStop(0.92, pal.dark);
  grad.addColorStop(1, pal.deep);

  traceGemPath(ctx, cx, cy, r, color);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = pal.stroke;
  ctx.lineWidth = Math.max(1.2, r * 0.095);
  ctx.stroke();

  ctx.save();
  const facetGrad = ctx.createLinearGradient(cx - r * 0.45, cy - r * 0.55, cx + r * 0.45, cy + r * 0.55);
  facetGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  facetGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
  facetGrad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  traceGemPath(ctx, cx, cy - r * 0.03, r * 0.56, color);
  ctx.fillStyle = facetGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = Math.max(0.8, r * 0.055);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = Math.max(0.7, r * 0.045);
  if (color === 'emerald') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.96);
    ctx.lineTo(cx, cy - r * 0.54);
    ctx.moveTo(cx + r * 0.82, cy - r * 0.06);
    ctx.lineTo(cx + r * 0.46, cy - r * 0.06);
    ctx.moveTo(cx, cy + r * 0.96);
    ctx.lineTo(cx, cy + r * 0.52);
    ctx.moveTo(cx - r * 0.82, cy - r * 0.06);
    ctx.lineTo(cx - r * 0.46, cy - r * 0.06);
    ctx.stroke();
  } else if (color === 'sapphire') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.92);
    ctx.lineTo(cx, cy + r * 0.92);
    ctx.stroke();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.ellipse(cx - r * 0.26, cy - r * 0.3, r * 0.22, r * 0.12, -0.55, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.fill();
  drawStarGlint(ctx, cx - r * 0.32, cy - r * 0.36, r * 0.24, 'rgba(255, 255, 255, 0.92)');

  ctx.restore();
};

const drawSpecial = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  special: SpecialKind,
  color?: GemColor
): void => {
  ctx.save();

  const auraGrad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.18);
  auraGrad.addColorStop(0, special === 'disco' ? 'rgba(255, 224, 150, 0.55)' : 'rgba(255, 220, 100, 0.36)');
  auraGrad.addColorStop(1, 'rgba(255, 200, 60, 0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
  ctx.fill();

  if (special === 'disco') {
    const discGrad = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.3, r * 0.08, cx, cy, r * 0.96);
    discGrad.addColorStop(0, '#fffce0');
    discGrad.addColorStop(0.28, '#f0abfc');
    discGrad.addColorStop(0.58, '#6366f1');
    discGrad.addColorStop(0.85, '#1e1b4b');
    discGrad.addColorStop(1, '#09061a');

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    ctx.fillStyle = discGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 232, 138, 0.85)';
    ctx.lineWidth = Math.max(1.8, r * 0.11);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.9, r * 0.36, -0.45, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.stroke();

    const studs: ReadonlyArray<readonly [number, number, string]> = [
      [-0.4, -0.28, '#ff4d7e'],
      [0.4, -0.28, '#22e58b'],
      [-0.4, 0.28, '#3da5ff'],
      [0.4, 0.28, '#ffe04d'],
      [0, -0.5, '#c084ff'],
      [0, 0.5, '#ff8f40'],
    ];
    for (const [dx, dy, fill] of studs) {
      ctx.beginPath();
      ctx.arc(cx + dx * r, cy + dy * r, r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.8, r * 0.045);
      ctx.stroke();
    }
    drawStarGlint(ctx, cx, cy, r * 0.46, '#fffdf0');
    ctx.restore();
    return;
  }

  if (special === 'bomb') {
    const bombGrad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.24, r * 0.08, cx, cy + r * 0.08, r * 0.96);
    bombGrad.addColorStop(0, '#8d7cb8');
    bombGrad.addColorStop(0.32, '#3d2f5e');
    bombGrad.addColorStop(0.76, '#1a112e');
    bombGrad.addColorStop(1, '#090512');

    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.1, r * 0.84, 0, Math.PI * 2);
    ctx.fillStyle = bombGrad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.1, r * 0.84, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#f5b700';
    ctx.fillRect(cx - r, cy + r * 0.02, r * 2, r * 0.18);
    ctx.fillStyle = '#ffe899';
    ctx.fillRect(cx - r, cy + r * 0.02, r * 2, r * 0.06);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.1, r * 0.84, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffe57f';
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.stroke();

    drawRoundedRect(ctx, cx - r * 0.26, cy - r * 0.84, r * 0.52, r * 0.26, r * 0.08);
    ctx.fillStyle = '#f5b700';
    ctx.fill();
    ctx.strokeStyle = '#fff3bf';
    ctx.lineWidth = Math.max(1.2, r * 0.06);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + r * 0.1, cy - r * 0.78);
    ctx.quadraticCurveTo(cx + r * 0.42, cy - r * 1.06, cx + r * 0.58, cy - r * 0.76);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.stroke();

    drawStarGlint(ctx, cx + r * 0.58, cy - r * 0.76, r * 0.36, '#ffae33');
    drawStarGlint(ctx, cx + r * 0.58, cy - r * 0.76, r * 0.2, '#fffbe6');
    ctx.restore();
    return;
  }

  if (special === 'propeller') {
    const baseColor = color ? GEM_PALETTE[color].main : '#2e8bff';
    const lightColor = color ? GEM_PALETTE[color].light : '#b8ddff';
    const darkColor = color ? GEM_PALETTE[color].dark : '#0e4296';

    for (let i = 0; i < 4; i += 1) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
      const bladeGrad = ctx.createLinearGradient(-r * 0.3, -r * 0.9, r * 0.3, -r * 0.1);
      bladeGrad.addColorStop(0, lightColor);
      bladeGrad.addColorStop(0.5, baseColor);
      bladeGrad.addColorStop(1, darkColor);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.5, r * 0.28, r * 0.46, 0, 0, Math.PI * 2);
      ctx.fillStyle = bladeGrad;
      ctx.fill();
      ctx.strokeStyle = '#fff3bf';
      ctx.lineWidth = Math.max(1.4, r * 0.09);
      ctx.stroke();
      ctx.restore();
    }

    const hubGrad = ctx.createRadialGradient(cx - r * 0.1, cy - r * 0.1, r * 0.04, cx, cy, r * 0.34);
    hubGrad.addColorStop(0, '#fffce0');
    hubGrad.addColorStop(0.55, '#f5b700');
    hubGrad.addColorStop(1, '#9e6200');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.strokeStyle = '#fff8d4';
    ctx.lineWidth = Math.max(1.4, r * 0.08);
    ctx.stroke();
    drawStarGlint(ctx, cx, cy, r * 0.22, '#ffffff');
    ctx.restore();
    return;
  }

  const isHoriz = special === 'rocket_h';
  const pal = color ? GEM_PALETTE[color] : GEM_PALETTE.topaz;
  ctx.translate(cx, cy);
  if (!isHoriz) ctx.rotate(Math.PI / 2);

  ctx.save();
  ctx.translate(0, r * 0.12);
  drawRoundedRect(ctx, -r * 0.58, -r * 0.4, r * 1.16, r * 0.8, r * 0.22);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();
  ctx.restore();

  const bodyGrad = ctx.createLinearGradient(0, -r * 0.42, 0, r * 0.42);
  bodyGrad.addColorStop(0, pal.light);
  bodyGrad.addColorStop(0.42, pal.main);
  bodyGrad.addColorStop(1, pal.dark);
  drawRoundedRect(ctx, -r * 0.58, -r * 0.4, r * 1.16, r * 0.8, r * 0.22);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffe57f';
  ctx.lineWidth = Math.max(1.8, r * 0.1);
  ctx.stroke();

  ctx.fillStyle = '#ffe066';
  ctx.fillRect(-r * 0.18, -r * 0.39, r * 0.12, r * 0.78);
  ctx.fillRect(r * 0.06, -r * 0.39, r * 0.12, r * 0.78);

  const tipGrad = ctx.createLinearGradient(0, -r * 0.46, 0, r * 0.46);
  tipGrad.addColorStop(0, '#fffce0');
  tipGrad.addColorStop(0.5, '#f5b700');
  tipGrad.addColorStop(1, '#a66800');
  ctx.fillStyle = tipGrad;
  ctx.strokeStyle = '#fff3bf';
  ctx.lineWidth = Math.max(1, r * 0.06);

  ctx.beginPath();
  ctx.moveTo(-r * 1.0, 0);
  ctx.lineTo(-r * 0.44, -r * 0.46);
  ctx.lineTo(-r * 0.44, r * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(r * 1.0, 0);
  ctx.lineTo(r * 0.44, -r * 0.46);
  ctx.lineTo(r * 0.44, r * 0.46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
};

const drawCrown = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void => {
  ctx.save();

  const aura = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.15);
  aura.addColorStop(0, 'rgba(255, 224, 102, 0.48)');
  aura.addColorStop(1, 'rgba(255, 196, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.16, r * 0.54, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#b80f3c';
  ctx.fill();

  const grad = ctx.createLinearGradient(cx, cy - r * 0.85, cx, cy + r * 0.78);
  grad.addColorStop(0, '#fff7bd');
  grad.addColorStop(0.5, '#f5b700');
  grad.addColorStop(1, '#9e6200');
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.82, cy + r * 0.48);
  ctx.lineTo(cx - r * 0.94, cy - r * 0.42);
  ctx.lineTo(cx - r * 0.4, cy + r * 0.04);
  ctx.lineTo(cx, cy - r * 0.82);
  ctx.lineTo(cx + r * 0.4, cy + r * 0.04);
  ctx.lineTo(cx + r * 0.94, cy - r * 0.42);
  ctx.lineTo(cx + r * 0.82, cy + r * 0.48);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#fff9d6';
  ctx.lineWidth = Math.max(1.4, r * 0.09);
  ctx.stroke();

  const tips: ReadonlyArray<readonly [number, number]> = [
    [cx - r * 0.94, cy - r * 0.44],
    [cx, cy - r * 0.84],
    [cx + r * 0.94, cy - r * 0.44],
  ];
  for (const [tx, ty] of tips) {
    ctx.beginPath();
    ctx.arc(tx, ty, r * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = '#fffbe6';
    ctx.fill();
  }

  drawRoundedRect(ctx, cx - r * 0.84, cy + r * 0.44, r * 1.68, r * 0.32, r * 0.1);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.stroke();

  const jewels: ReadonlyArray<readonly [number, number, string]> = [
    [cx - r * 0.46, cy + r * 0.6, '#2e8bff'],
    [cx, cy + r * 0.6, '#f42c5c'],
    [cx + r * 0.46, cy + r * 0.6, '#13b868'],
  ];
  for (const [jx, jy, fill] of jewels) {
    ctx.beginPath();
    ctx.arc(jx, jy, r * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  drawStarGlint(ctx, cx - r * 0.25, cy - r * 0.25, r * 0.22, '#ffffff');
  ctx.restore();
};

const drawBlocker = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  blockerType: 'crate' | 'shield',
  hp: number
): void => {
  ctx.save();
  const s = r * 1.92;
  const x = cx - s / 2;
  const y = cy - s / 2;

  if (blockerType === 'crate') {
    drawRoundedRect(ctx, x, y + r * 0.1, s, s, r * 0.24);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();

    const woodGrad = ctx.createLinearGradient(x, y, x + s, y + s);
    woodGrad.addColorStop(0, hp >= 2 ? '#d99a52' : '#b87639');
    woodGrad.addColorStop(0.55, '#995c26');
    woodGrad.addColorStop(1, '#5e3411');
    drawRoundedRect(ctx, x, y, s, s, r * 0.22);
    ctx.fillStyle = woodGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(54, 26, 6, 0.42)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    for (const frac of [0.33, 0.67]) {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.08, y + s * frac);
      ctx.lineTo(x + s * 0.92, y + s * frac);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(248, 212, 160, 0.4)';
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.18, y + s * 0.82);
    ctx.lineTo(x + s * 0.82, y + s * 0.18);
    ctx.stroke();

    drawRoundedRect(ctx, x, y, s, s, r * 0.22);
    ctx.strokeStyle = hp >= 2 ? '#ffe57f' : '#e6bd8a';
    ctx.lineWidth = Math.max(1.8, r * 0.11);
    ctx.stroke();

    if (hp >= 2) {
      drawRoundedRect(ctx, x + s * 0.12, y + s * 0.12, s * 0.76, s * 0.76, r * 0.13);
      ctx.strokeStyle = 'rgba(255, 229, 127, 0.85)';
      ctx.lineWidth = Math.max(1.4, r * 0.08);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#2d1404';
      ctx.lineWidth = Math.max(1.4, r * 0.075);
      ctx.beginPath();
      ctx.moveTo(x + s * 0.24, y + s * 0.12);
      ctx.lineTo(x + s * 0.48, y + s * 0.46);
      ctx.lineTo(x + s * 0.38, y + s * 0.62);
      ctx.lineTo(x + s * 0.72, y + s * 0.86);
      ctx.stroke();
    }

    const rivets: ReadonlyArray<readonly [number, number]> = [
      [x + s * 0.14, y + s * 0.14],
      [x + s * 0.86, y + s * 0.14],
      [x + s * 0.14, y + s * 0.86],
      [x + s * 0.86, y + s * 0.86],
    ];
    ctx.fillStyle = hp >= 2 ? '#ffe57f' : '#c9b39c';
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.save();
    ctx.translate(0, r * 0.1);
    drawSapphirePath(ctx, cx, cy, r * 1.0);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fill();
    ctx.restore();

    const shieldGrad = ctx.createLinearGradient(cx - r, y, cx + r, y + s);
    shieldGrad.addColorStop(0, '#e2eaff');
    shieldGrad.addColorStop(0.32, '#8fa3cc');
    shieldGrad.addColorStop(0.68, '#46567d');
    shieldGrad.addColorStop(1, '#232c45');
    drawSapphirePath(ctx, cx, cy, r * 1.0);
    ctx.fillStyle = shieldGrad;
    ctx.fill();
    ctx.strokeStyle = '#ffe57f';
    ctx.lineWidth = Math.max(2.2, r * 0.13);
    ctx.stroke();

    drawSapphirePath(ctx, cx, cy, r * 0.64);
    ctx.fillStyle = hp >= 3 ? '#6d28d9' : hp === 2 ? '#1e40af' : '#991b1b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 229, 127, 0.72)';
    ctx.lineWidth = Math.max(1.2, r * 0.065);
    ctx.stroke();

    for (let i = 0; i < hp; i += 1) {
      const px = cx + (i - (hp - 1) / 2) * r * 0.38;
      ctx.beginPath();
      ctx.arc(px, cy, r * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe57f';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    drawStarGlint(ctx, cx - r * 0.35, cy - r * 0.45, r * 0.22, 'rgba(255,255,255,0.85)');
  }
  ctx.restore();
};

export const drawPiece = (
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  cx: number,
  cy: number,
  cellSize: number,
  scale = 1,
  alpha = 1
): void => {
  const r = cellSize * 0.41 * scale;
  if (r <= 1 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (piece.kind === 'gem') {
    drawGemShape(ctx, cx, cy, r, piece.color);
  } else if (piece.kind === 'special') {
    drawSpecial(ctx, cx, cy, r, piece.special, piece.color);
  } else if (piece.kind === 'crown') {
    drawCrown(ctx, cx, cy, r);
  } else {
    drawBlocker(ctx, cx, cy, r, piece.blockerType, piece.hp);
  }
  ctx.restore();
};

export const drawChainOverlay = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void => {
  ctx.save();
  const drawDiagonalChain = (x1: number, y1: number, x2: number, y2: number): void => {
    const steps = 4;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      const angle = Math.atan2(y2 - y1, x2 - x1) + (i % 2 === 0 ? 0 : Math.PI / 6);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.11, size * 0.055, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#6e4500';
      ctx.lineWidth = Math.max(2.6, size * 0.075);
      ctx.stroke();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = Math.max(1.4, size * 0.04);
      ctx.stroke();
      ctx.restore();
    }
  };

  drawDiagonalChain(x + size * 0.14, y + size * 0.14, x + size * 0.86, y + size * 0.86);
  drawDiagonalChain(x + size * 0.86, y + size * 0.14, x + size * 0.14, y + size * 0.86);

  const cx = x + size / 2;
  const cy = y + size / 2;
  drawRoundedRect(ctx, cx - size * 0.11, cy - size * 0.09, size * 0.22, size * 0.18, size * 0.05);
  ctx.fillStyle = '#f5b700';
  ctx.fill();
  ctx.strokeStyle = '#fff3bf';
  ctx.lineWidth = Math.max(1.2, size * 0.03);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.035, 0, Math.PI * 2);
  ctx.fillStyle = '#4a2c00';
  ctx.fill();
  ctx.restore();
};
