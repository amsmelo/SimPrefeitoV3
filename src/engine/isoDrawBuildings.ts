import { BuildingSize, PublicCategory, TileBuilding, TilePrivate } from '../types/game';

export const TILE_W = 64;
export const TILE_H = 32;

/**
 * Converts local tile coordinates (u, v in [-0.5..0.5], z in pixels up)
 * to screen coordinates relative to tile center (cx, cy).
 */
export function isoLocal(cx: number, cy: number, u: number, v: number, z = 0): [number, number] {
  const sx = cx + (u - v) * (TILE_W / 2);
  const sy = cy + (u + v) * (TILE_H / 2) - z;
  return [sx, sy];
}

/**
 * Draws a crisp 3-face illuminated isometric prism (top, left sunlit, right shaded).
 * u0..u1 and v0..v1 are within [-0.5..0.5]. z0 is base height, h is extrusion height.
 */
export function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  z0: number,
  h: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor = 'rgba(15, 23, 42, 0.14)'
): void {
  const z1 = z0 + h;
  const p00t = isoLocal(cx, cy, u0, v0, z1);
  const p10t = isoLocal(cx, cy, u1, v0, z1);
  const p11t = isoLocal(cx, cy, u1, v1, z1);
  const p01t = isoLocal(cx, cy, u0, v1, z1);

  const p10b = isoLocal(cx, cy, u1, v0, z0);
  const p11b = isoLocal(cx, cy, u1, v1, z0);
  const p01b = isoLocal(cx, cy, u0, v1, z0);

  // Left visible face (v = v1, u from u0 to u1) - Sunlit side
  ctx.beginPath();
  ctx.moveTo(p01t[0], p01t[1]);
  ctx.lineTo(p11t[0], p11t[1]);
  ctx.lineTo(p11b[0], p11b[1]);
  ctx.lineTo(p01b[0], p01b[1]);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Right visible face (u = u1, v from v0 to v1) - Shaded side
  ctx.beginPath();
  ctx.moveTo(p10t[0], p10t[1]);
  ctx.lineTo(p11t[0], p11t[1]);
  ctx.lineTo(p11b[0], p11b[1]);
  ctx.lineTo(p10b[0], p10b[1]);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  ctx.stroke();

  // Top face
  ctx.beginPath();
  ctx.moveTo(p00t[0], p00t[1]);
  ctx.lineTo(p10t[0], p10t[1]);
  ctx.lineTo(p11t[0], p11t[1]);
  ctx.lineTo(p01t[0], p01t[1]);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();
  ctx.stroke();
}

export function drawIsoQuad(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  z: number,
  fill: string,
  stroke?: string
): void {
  const a = isoLocal(cx, cy, u0, v0, z);
  const b = isoLocal(cx, cy, u1, v0, z);
  const c = isoLocal(cx, cy, u1, v1, z);
  const d = isoLocal(cx, cy, u0, v1, z);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineTo(c[0], c[1]);
  ctx.lineTo(d[0], d[1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

export function drawIsoCylinder(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  u: number,
  v: number,
  z0: number,
  h: number,
  rx: number,
  topColor: string,
  sideColorLeft: string,
  sideColorRight: string
): void {
  const ry = rx * 0.5;
  const [bx, by] = isoLocal(cx, cy, u, v, z0);
  const [tx, ty] = isoLocal(cx, cy, u, v, z0 + h);

  // Cylinder body gradient
  const grad = ctx.createLinearGradient(bx - rx, by, bx + rx, by);
  grad.addColorStop(0, sideColorLeft);
  grad.addColorStop(0.55, sideColorLeft);
  grad.addColorStop(1, sideColorRight);

  ctx.beginPath();
  ctx.moveTo(tx - rx, ty);
  ctx.lineTo(bx - rx, by);
  ctx.ellipse(bx, by, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(tx + rx, ty);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Top ellipse
  ctx.beginPath();
  ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = topColor;
  ctx.fill();
  ctx.stroke();
}

function drawTree(ctx: CanvasRenderingContext2D, cx: number, cy: number, u: number, v: number, scale = 1): void {
  const [bx, by] = isoLocal(cx, cy, u, v, 0);
  // Shadow
  ctx.beginPath();
  ctx.ellipse(bx + 2, by + 1, 5 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fill();
  // Trunk
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.2 * scale;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx, by - 5.5 * scale);
  ctx.stroke();
  // Canopy puffs
  ctx.beginPath();
  ctx.arc(bx, by - 8.5 * scale, 5.2 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#16a34a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx - 1.5 * scale, by - 10 * scale, 3.4 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#4ade80';
  ctx.fill();
}

function drawGroundPad(ctx: CanvasRenderingContext2D, cx: number, cy: number, color = '#e2e8f0'): void {
  drawIsoQuad(ctx, cx, cy, -0.44, -0.44, 0.44, 0.44, 0.5, color, 'rgba(148, 163, 184, 0.45)');
}

function drawFacadeWindows(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  zBase: number,
  floors: number,
  floorH: number,
  color = '#38bdf8'
): void {
  for (let f = 0; f < floors; f++) {
    const z = zBase + 3 + f * floorH;
    // Left face (v = v1)
    const lA = isoLocal(cx, cy, u0 + 0.08, v1, z);
    const lB = isoLocal(cx, cy, u1 - 0.08, v1, z);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(lA[0], lA[1]);
    ctx.lineTo(lB[0], lB[1]);
    ctx.stroke();

    // Right face (u = u1)
    const rA = isoLocal(cx, cy, u1, v0 + 0.08, z);
    const rB = isoLocal(cx, cy, u1, v1 - 0.08, z);
    ctx.strokeStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(rA[0], rA[1]);
    ctx.lineTo(rB[0], rB[1]);
    ctx.stroke();
  }
}

export function drawPublicBuilding(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  building: TileBuilding,
  timeSec: number
): void {
  const { category, size } = building;

  ctx.save();
  // Subtle squash & stretch pop animation on new construction
  if (building.popAnim && building.popAnim > 0) {
    const s = 1 + Math.sin(building.popAnim * Math.PI) * 0.14;
    ctx.translate(cx, cy);
    ctx.scale(1 / Math.sqrt(s), s);
    ctx.translate(-cx, -cy);
  }

  switch (category) {
    case 'saude':
      drawSaude(ctx, cx, cy, size);
      break;
    case 'educacao':
      drawEducacao(ctx, cx, cy, size);
      break;
    case 'agua':
      drawAgua(ctx, cx, cy, size);
      break;
    case 'esgoto':
      drawEsgoto(ctx, cx, cy, size, timeSec);
      break;
    case 'energia':
      drawEnergia(ctx, cx, cy, size, timeSec);
      break;
    case 'lazer':
      drawLazer(ctx, cx, cy, size, timeSec);
      break;
    default:
      break;
  }

  // Deficit de equipe indicator if LDO vetoed concursos
  if (building.staffingRatio < 0.99) {
    const bob = Math.sin(timeSec * 4) * 2;
    const badgeY = cy - (size === 'G' ? 54 : size === 'M' ? 38 : 28) + bob;
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, badgeY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', cx, badgeY + 0.5);
  }

  ctx.restore();
}

function drawSaude(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: BuildingSize): void {
  drawGroundPad(ctx, cx, cy, '#f1f5f9');
  if (size === 'P') {
    // UBS: crisp white single-story clinic with red cross on roof and teal awning
    drawIsoBox(ctx, cx, cy, -0.34, -0.3, 0.34, 0.32, 1, 13, '#ffffff', '#f1f5f9', '#cbd5e1');
    // Blue entrance canopy
    drawIsoBox(ctx, cx, cy, -0.14, 0.32, 0.14, 0.42, 1, 6, '#38bdf8', '#0284c7', '#0369a1');
    // Bold Red Cross on roof
    const [rx, ry] = isoLocal(cx, cy, 0, 0, 14.5);
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(rx - 5, ry);
    ctx.lineTo(rx + 5, ry);
    ctx.moveTo(rx, ry - 3);
    ctx.lineTo(rx, ry + 3);
    ctx.stroke();
  } else if (size === 'M') {
    // UPA 24h: 2 stories, urgent care wing, ambulance bay
    drawIsoBox(ctx, cx, cy, -0.36, -0.34, 0.34, 0.2, 1, 22, '#ffffff', '#f8fafc', '#cbd5e1');
    // Red emergency band
    drawIsoBox(ctx, cx, cy, -0.36, -0.34, 0.34, 0.2, 19, 3, '#f43f5e', '#e11d48', '#be123c');
    drawFacadeWindows(ctx, cx, cy, -0.34, -0.32, 0.32, 0.18, 2, 2, 7.5, '#38bdf8');
    // Ambulance bay canopy + mini ambulance
    drawIsoBox(ctx, cx, cy, -0.28, 0.2, 0.2, 0.42, 8, 2.5, '#f43f5e', '#e11d48', '#9f1239');
    drawIsoBox(ctx, cx, cy, -0.18, 0.24, 0.08, 0.38, 1, 5.5, '#ffffff', '#e2e8f0', '#cbd5e1');
    // Roof cross
    const [rx, ry] = isoLocal(cx, cy, 0, -0.07, 23);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(rx - 5, ry);
    ctx.lineTo(rx + 5, ry);
    ctx.moveTo(rx, ry - 3);
    ctx.lineTo(rx, ry + 3);
    ctx.stroke();
  } else {
    // Hospital Municipal (G): 4-story medical tower + side wing + rooftop "H" helipad
    drawIsoBox(ctx, cx, cy, -0.4, -0.38, 0.38, 0.36, 1, 14, '#f8fafc', '#e2e8f0', '#cbd5e1');
    drawIsoBox(ctx, cx, cy, -0.28, -0.28, 0.28, 0.24, 15, 29, '#ffffff', '#f1f5f9', '#cbd5e1');
    drawFacadeWindows(ctx, cx, cy, -0.28, -0.28, 0.28, 0.24, 15, 4, 6.5, '#0ea5e9');
    // Red Cross sign on top front rim
    drawIsoBox(ctx, cx, cy, -0.28, -0.28, 0.28, 0.24, 42, 2.5, '#f8fafc', '#e11d48', '#be123c');
    // Helipad ring & "H"
    const [hx, hy] = isoLocal(cx, cy, 0, -0.02, 45);
    ctx.beginPath();
    ctx.ellipse(hx, hy, 10, 5.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', hx, hy + 0.5);
  }
}

function drawEducacao(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: BuildingSize): void {
  drawGroundPad(ctx, cx, cy, '#fef9c3');
  if (size === 'P') {
    // Creche: orange roof pavilion + playground
    drawIsoBox(ctx, cx, cy, -0.35, -0.34, 0.32, 0.08, 1, 11, '#fffbeb', '#fef3c7', '#fde68a');
    // Pitched-feel orange cap roof
    drawIsoBox(ctx, cx, cy, -0.38, -0.37, 0.35, 0.11, 12, 3.5, '#fb923c', '#ea580c', '#c2410c');
    // Colorful mini playground
    drawIsoQuad(ctx, cx, cy, -0.32, 0.14, 0.3, 0.4, 1, '#86efac', '#22c55e');
    drawIsoBox(ctx, cx, cy, -0.2, 0.2, -0.04, 0.34, 1, 5, '#f43f5e', '#e11d48', '#be123c');
    drawIsoBox(ctx, cx, cy, 0.06, 0.22, 0.22, 0.34, 1, 4, '#38bdf8', '#0284c7', '#0369a1');
  } else if (size === 'M') {
    // Escola Municipal: 2-story school + painted sports court
    drawIsoBox(ctx, cx, cy, -0.38, -0.38, 0.36, -0.02, 1, 20, '#fef3c7', '#fde68a', '#f59e0b');
    drawIsoBox(ctx, cx, cy, -0.4, -0.4, 0.38, 0.0, 21, 3, '#ea580c', '#c2410c', '#9a3412');
    drawFacadeWindows(ctx, cx, cy, -0.38, -0.38, 0.36, -0.02, 2, 2, 8, '#0284c7');
    // Quadra poliesportiva
    drawIsoQuad(ctx, cx, cy, -0.34, 0.08, 0.34, 0.4, 1.2, '#2563eb', '#ffffff');
    const c1 = isoLocal(cx, cy, 0, 0.08, 1.5);
    const c2 = isoLocal(cx, cy, 0, 0.4, 1.5);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(c1[0], c1[1]);
    ctx.lineTo(c2[0], c2[1]);
    ctx.stroke();
  } else {
    // Complexo Educacional (G): 3-story L-campus + sports court + flag/tower
    drawIsoBox(ctx, cx, cy, -0.4, -0.4, 0.38, -0.06, 1, 30, '#fffbeb', '#fde68a', '#f59e0b');
    drawIsoBox(ctx, cx, cy, -0.4, -0.06, -0.08, 0.36, 1, 22, '#fef3c7', '#fcd34d', '#d97706');
    drawIsoBox(ctx, cx, cy, -0.42, -0.42, 0.4, -0.04, 31, 3.2, '#d97706', '#b45309', '#92400e');
    drawFacadeWindows(ctx, cx, cy, -0.4, -0.4, 0.38, -0.06, 3, 3, 8, '#0369a1');
    // Quadra poliesportiva coberta/aberta no pátio
    drawIsoQuad(ctx, cx, cy, -0.02, 0.04, 0.38, 0.4, 1.2, '#0ea5e9', '#ffffff');
    drawTree(ctx, cx, cy, 0.32, 0.02, 0.7);
  }
}

function drawAgua(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: BuildingSize): void {
  drawGroundPad(ctx, cx, cy, '#e0f2fe');
  if (size === 'P') {
    // Reservatório Elevado: blue cylindrical water tower on stilts
    const legs: [number, number][] = [
      [-0.14, -0.14],
      [0.14, -0.14],
      [-0.14, 0.14],
      [0.14, 0.14],
    ];
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    for (const [lu, lv] of legs) {
      const b = isoLocal(cx, cy, lu, lv, 1);
      const t = isoLocal(cx, cy, lu * 0.7, lv * 0.7, 15);
      ctx.beginPath();
      ctx.moveTo(b[0], b[1]);
      ctx.lineTo(t[0], t[1]);
      ctx.stroke();
    }
    drawIsoCylinder(ctx, cx, cy, 0, 0, 14, 16, 10, '#7dd3fc', '#0ea5e9', '#0369a1');
  } else if (size === 'M') {
    // ETA Regional: blue flocculation basins + control house
    drawIsoBox(ctx, cx, cy, -0.38, -0.36, -0.04, 0.36, 1, 7, '#cbd5e1', '#94a3b8', '#64748b');
    drawIsoQuad(ctx, cx, cy, -0.34, -0.32, -0.08, -0.02, 8.2, '#38bdf8');
    drawIsoQuad(ctx, cx, cy, -0.34, 0.04, -0.08, 0.32, 8.2, '#0ea5e9');
    drawIsoBox(ctx, cx, cy, 0.06, -0.28, 0.36, 0.28, 1, 16, '#f8fafc', '#e2e8f0', '#94a3b8');
    drawIsoBox(ctx, cx, cy, 0.06, -0.28, 0.36, 0.28, 15, 2.5, '#0284c7', '#0369a1', '#075985');
  } else {
    // Complexo de Abastecimento (G): twin silos + 3 basins + control center
    drawIsoBox(ctx, cx, cy, -0.4, -0.38, 0.38, 0.38, 1, 5, '#cbd5e1', '#94a3b8', '#64748b');
    drawIsoQuad(ctx, cx, cy, -0.36, -0.32, 0.0, 0.02, 6.2, '#38bdf8');
    drawIsoQuad(ctx, cx, cy, -0.36, 0.08, 0.0, 0.34, 6.2, '#0284c7');
    drawIsoCylinder(ctx, cx, cy, 0.2, -0.18, 6, 22, 8.5, '#bae6fd', '#0ea5e9', '#0369a1');
    drawIsoCylinder(ctx, cx, cy, 0.2, 0.16, 6, 18, 8.5, '#7dd3fc', '#0284c7', '#075985');
  }
}

function drawEsgoto(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: BuildingSize,
  timeSec: number
): void {
  drawGroundPad(ctx, cx, cy, '#ccfbf1');
  if (size === 'P') {
    // Estação Elevatória: concrete pump house + teal pipework
    drawIsoBox(ctx, cx, cy, -0.32, -0.28, 0.26, 0.26, 1, 11, '#e2e8f0', '#cbd5e1', '#94a3b8');
    drawIsoBox(ctx, cx, cy, -0.32, -0.28, 0.26, 0.26, 11, 2.5, '#14b8a6', '#0d9488', '#0f766e');
    drawIsoCylinder(ctx, cx, cy, 0.28, 0.0, 1, 8, 5, '#5eead4', '#0d9488', '#115e59');
  } else if (size === 'M') {
    // ETE Compacta: circular clarifier tank + metallic catwalk (passarela)
    drawIsoCylinder(ctx, cx, cy, -0.05, 0.02, 1, 7, 15, '#14b8a6', '#94a3b8', '#64748b');
    // Water surface inner ring
    const [wx, wy] = isoLocal(cx, cy, -0.05, 0.02, 8.2);
    ctx.beginPath();
    ctx.ellipse(wx, wy, 12, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0d9488';
    ctx.fill();
    // Rotating scraper arm / passarela
    const angle = timeSec * 0.6;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx - 12, wy);
    ctx.lineTo(wx + 12, wy);
    ctx.stroke();
    ctx.strokeStyle = '#99f6e4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + Math.cos(angle) * 10, wy + Math.sin(angle) * 5);
    ctx.stroke();
    // Small control kiosk
    drawIsoBox(ctx, cx, cy, 0.22, -0.34, 0.4, -0.1, 1, 10, '#f8fafc', '#cbd5e1', '#94a3b8');
  } else {
    // Complexo ETE (G): twin circular clarifiers + treatment hall
    drawIsoCylinder(ctx, cx, cy, -0.18, 0.14, 1, 8, 11, '#2dd4bf', '#94a3b8', '#64748b');
    drawIsoCylinder(ctx, cx, cy, 0.18, 0.14, 1, 8, 11, '#14b8a6', '#94a3b8', '#64748b');
    // Catwalks over both tanks
    const [a1, b1] = isoLocal(cx, cy, -0.18, 0.14, 9.2);
    const [a2, b2] = isoLocal(cx, cy, 0.18, 0.14, 9.2);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a1 - 9, b1);
    ctx.lineTo(a1 + 9, b1);
    ctx.moveTo(a2 - 9, b2);
    ctx.lineTo(a2 + 9, b2);
    ctx.stroke();
    // Main plant hall
    drawIsoBox(ctx, cx, cy, -0.36, -0.38, 0.36, -0.12, 1, 18, '#f1f5f9', '#cbd5e1', '#94a3b8');
    drawIsoBox(ctx, cx, cy, -0.36, -0.38, 0.36, -0.12, 18, 2.5, '#0d9488', '#0f766e', '#115e59');
  }
}

function drawEnergia(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: BuildingSize,
  timeSec: number
): void {
  drawGroundPad(ctx, cx, cy, '#fef3c7');
  if (size === 'P') {
    // Subestação: transformers + yellow safety band + insulators
    drawIsoBox(ctx, cx, cy, -0.34, -0.28, 0.12, 0.24, 1, 11, '#cbd5e1', '#94a3b8', '#64748b');
    drawIsoBox(ctx, cx, cy, -0.34, -0.28, 0.12, 0.24, 10, 2, '#facc15', '#eab308', '#ca8a04');
    // Twin transformer coils
    drawIsoCylinder(ctx, cx, cy, 0.24, -0.12, 1, 10, 4.5, '#94a3b8', '#64748b', '#475569');
    drawIsoCylinder(ctx, cx, cy, 0.24, 0.14, 1, 10, 4.5, '#94a3b8', '#64748b', '#475569');
  } else if (size === 'M') {
    // Usina Solar Municipal: rows of gleaming navy photovoltaic panels
    const rows = [-0.3, -0.04, 0.22];
    for (const rv of rows) {
      drawIsoBox(ctx, cx, cy, -0.36, rv - 0.08, 0.34, rv + 0.08, 2, 4.5, '#1e3a8a', '#1d4ed8', '#172554', '#93c5fd');
    }
    // Inverter box
    drawIsoBox(ctx, cx, cy, 0.26, -0.36, 0.4, -0.2, 1, 7, '#f8fafc', '#eab308', '#ca8a04');
  } else {
    // Parque Energético (G): Solar panels + animated spinning wind turbine!
    drawIsoBox(ctx, cx, cy, -0.38, 0.04, 0.36, 0.2, 2, 4, '#1e3a8a', '#1d4ed8', '#172554', '#93c5fd');
    drawIsoBox(ctx, cx, cy, -0.38, 0.24, 0.36, 0.38, 2, 4, '#1e3a8a', '#1d4ed8', '#172554', '#93c5fd');
    drawIsoBox(ctx, cx, cy, -0.36, -0.36, -0.04, -0.06, 1, 10, '#f8fafc', '#e2e8f0', '#94a3b8');

    // Wind turbine mast
    const [bx, by] = isoLocal(cx, cy, 0.18, -0.22, 1);
    const hubY = by - 40;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx, hubY);
    ctx.stroke();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Spinning 3 blades
    const rot = timeSec * 2.4;
    for (let i = 0; i < 3; i++) {
      const a = rot + (i * Math.PI * 2) / 3;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx, hubY);
      ctx.lineTo(bx + Math.cos(a) * 14, hubY + Math.sin(a) * 14);
      ctx.stroke();
    }
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(bx, hubY, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLazer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: BuildingSize,
  timeSec: number
): void {
  if (size === 'P') {
    // Praça Arborizada
    drawIsoQuad(ctx, cx, cy, -0.44, -0.44, 0.44, 0.44, 0.5, '#dcfce7', '#86efac');
    drawIsoQuad(ctx, cx, cy, -0.22, -0.22, 0.22, 0.22, 0.8, '#e2e8f0');
    drawIsoCylinder(ctx, cx, cy, 0, 0, 1, 3, 6, '#38bdf8', '#cbd5e1', '#94a3b8');
    drawTree(ctx, cx, cy, -0.28, -0.28, 0.9);
    drawTree(ctx, cx, cy, 0.28, -0.26, 0.85);
    drawTree(ctx, cx, cy, -0.26, 0.28, 0.85);
    drawTree(ctx, cx, cy, 0.28, 0.28, 0.9);
  } else if (size === 'M') {
    // Quadra Poliesportiva
    drawIsoQuad(ctx, cx, cy, -0.45, -0.45, 0.45, 0.45, 0.5, '#e2e8f0', '#94a3b8');
    drawIsoQuad(ctx, cx, cy, -0.36, -0.3, 0.36, 0.3, 1, '#0284c7', '#ffffff');
    drawIsoQuad(ctx, cx, cy, -0.26, -0.2, 0.26, 0.2, 1.2, '#f97316', '#ffffff');
    // Bleacher stand
    drawIsoBox(ctx, cx, cy, -0.36, -0.42, 0.36, -0.33, 1, 5, '#cbd5e1', '#94a3b8', '#64748b');
  } else {
    // Parque Urbano com Lago
    drawIsoQuad(ctx, cx, cy, -0.46, -0.46, 0.46, 0.46, 0.5, '#4ade80', '#22c55e');
    // Shimmering mini-lake
    const [lx, ly] = isoLocal(cx, cy, 0.05, 0.05, 1);
    ctx.beginPath();
    ctx.ellipse(lx, ly, 16, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Ripple glint
    const glint = Math.sin(timeSec * 3) * 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lx - 5 + glint, ly - 1);
    ctx.lineTo(lx + 2 + glint, ly - 1);
    ctx.stroke();
    // Trees & gazebo
    drawTree(ctx, cx, cy, -0.32, -0.26, 1.05);
    drawTree(ctx, cx, cy, -0.26, 0.26, 0.95);
    drawTree(ctx, cx, cy, 0.3, -0.28, 1.0);
    drawIsoBox(ctx, cx, cy, -0.32, -0.02, -0.14, 0.14, 1, 7, '#f59e0b', '#fef3c7', '#fcd34d');
  }
}

export function drawPrivateBuilding(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  priv: TilePrivate
): void {
  const { zone, size, variant } = priv;

  ctx.save();
  if (priv.popAnim && priv.popAnim > 0) {
    const s = 1 + Math.sin(priv.popAnim * Math.PI) * 0.12;
    ctx.translate(cx, cy);
    ctx.scale(1 / Math.sqrt(s), s);
    ctx.translate(-cx, -cy);
  }

  if (zone === 'residential') {
    const roofs = ['#ea580c', '#dc2626', '#d97706'];
    const walls = ['#fefce8', '#fff7ed', '#f8fafc'];
    const roof = roofs[variant % roofs.length];
    const wall = walls[variant % walls.length];

    if (size === 'P') {
      // Casa térrea aconchegante
      drawIsoBox(ctx, cx, cy, -0.26, -0.22, 0.26, 0.24, 0.5, 9, wall, '#f1f5f9', '#cbd5e1');
      drawIsoBox(ctx, cx, cy, -0.3, -0.26, 0.3, 0.28, 9.5, 3, roof, '#b91c1c', '#991b1b');
      drawTree(ctx, cx, cy, 0.32, -0.28, 0.6);
    } else if (size === 'M') {
      // Sobrado / Residencial 2 andares
      drawIsoBox(ctx, cx, cy, -0.3, -0.28, 0.3, 0.28, 0.5, 17, wall, '#e2e8f0', '#cbd5e1');
      drawIsoBox(ctx, cx, cy, -0.32, -0.3, 0.32, 0.3, 17.5, 3, roof, '#c2410c', '#9a3412');
      drawFacadeWindows(ctx, cx, cy, -0.3, -0.28, 0.3, 0.28, 2, 2, 6.5, '#38bdf8');
    } else {
      // Edifício Residencial (G)
      drawGroundPad(ctx, cx, cy, '#e2e8f0');
      drawIsoBox(ctx, cx, cy, -0.28, -0.28, 0.28, 0.28, 1, 34, '#f8fafc', '#fef3c7', '#e2e8f0');
      drawFacadeWindows(ctx, cx, cy, -0.28, -0.28, 0.28, 0.28, 3, 4, 7, '#0ea5e9');
      drawIsoBox(ctx, cx, cy, -0.14, -0.14, 0.14, 0.14, 35, 4, '#cbd5e1', '#94a3b8', '#64748b');
    }
  } else if (zone === 'commercial') {
    const awnings = ['#2563eb', '#0d9488', '#7c3aed'];
    const accent = awnings[variant % awnings.length];
    drawGroundPad(ctx, cx, cy, '#e2e8f0');

    if (size === 'P') {
      drawIsoBox(ctx, cx, cy, -0.3, -0.28, 0.3, 0.28, 1, 11, '#f8fafc', '#e2e8f0', '#cbd5e1');
      drawIsoBox(ctx, cx, cy, -0.32, -0.3, 0.32, 0.3, 10, 2.5, accent, accent, '#1e293b');
    } else if (size === 'M') {
      drawIsoBox(ctx, cx, cy, -0.32, -0.3, 0.32, 0.3, 1, 21, '#f8fafc', '#dbeafe', '#bfdbfe');
      drawFacadeWindows(ctx, cx, cy, -0.32, -0.3, 0.32, 0.3, 3, 2, 7.5, accent);
      drawIsoBox(ctx, cx, cy, -0.32, -0.3, 0.32, 0.3, 20, 2.5, accent, accent, '#1e3a8a');
    } else {
      // Torre Comercial envidraçada
      drawIsoBox(ctx, cx, cy, -0.3, -0.3, 0.3, 0.3, 1, 40, '#e0f2fe', '#38bdf8', '#0284c7');
      drawFacadeWindows(ctx, cx, cy, -0.3, -0.3, 0.3, 0.3, 3, 5, 7, '#f0f9ff');
      drawIsoBox(ctx, cx, cy, -0.2, -0.2, 0.2, 0.2, 41, 4, '#f8fafc', '#94a3b8', '#64748b');
    }
  } else {
    // Industrial
    drawGroundPad(ctx, cx, cy, '#cbd5e1');
    if (size === 'P') {
      drawIsoBox(ctx, cx, cy, -0.34, -0.28, 0.32, 0.28, 1, 10, '#94a3b8', '#cbd5e1', '#64748b');
      drawIsoBox(ctx, cx, cy, -0.34, -0.28, 0.32, 0.28, 10, 2, '#f59e0b', '#d97706', '#b45309');
    } else if (size === 'M') {
      drawIsoBox(ctx, cx, cy, -0.36, -0.34, 0.34, 0.32, 1, 15, '#cbd5e1', '#94a3b8', '#64748b');
      drawIsoCylinder(ctx, cx, cy, -0.2, -0.2, 16, 12, 3.5, '#64748b', '#475569', '#334155');
    } else {
      drawIsoBox(ctx, cx, cy, -0.38, -0.36, 0.36, 0.34, 1, 20, '#94a3b8', '#cbd5e1', '#475569');
      drawIsoBox(ctx, cx, cy, -0.38, -0.36, 0.36, 0.34, 19, 2.5, '#ea580c', '#c2410c', '#9a3412');
      drawIsoCylinder(ctx, cx, cy, -0.22, -0.22, 21, 18, 4, '#475569', '#64748b', '#334155');
      drawIsoCylinder(ctx, cx, cy, -0.02, -0.22, 21, 14, 4, '#475569', '#64748b', '#334155');
    }
  }

  ctx.restore();
}

export function getCategoryIconColor(cat: PublicCategory): string {
  switch (cat) {
    case 'saude':
      return '#e11d48';
    case 'educacao':
      return '#d97706';
    case 'agua':
      return '#0284c7';
    case 'esgoto':
      return '#0d9488';
    case 'energia':
      return '#eab308';
    case 'viario':
      return '#475569';
    case 'lazer':
      return '#16a34a';
  }
}
