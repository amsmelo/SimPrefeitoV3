import React, { useEffect, useRef } from 'react';
import { BUILDING_BY_ID } from '../data/catalog';
import {
  drawIsoQuad,
  drawPrivateBuilding,
  drawPublicBuilding,
  isoLocal,
  TILE_H,
  TILE_W,
} from '../engine/isoDrawBuildings';
import {
  DIRS,
  getRoadBitmask,
  inBounds,
  validateBuildingPlacement,
} from '../engine/mapSimulation';
import {
  BuildingSize,
  FloatingFeedback,
  GameState,
  GRID_SIZE,
  MapOverlay,
  TileData,
  ToolMode,
  Vehicle,
} from '../types/game';

interface IsometricMapCanvasProps {
  gameState: GameState;
  toolMode: ToolMode;
  selectedSpecId: string;
  overlay: MapOverlay;
  selectedTile: { x: number; y: number } | null;
  cameraCommand: { type: 'zoomIn' | 'zoomOut' | 'center'; seq: number } | null;
  feedbacks: FloatingFeedback[];
  onTileClick: (x: number, y: number) => void;
  onTileHover?: (tile: { x: number; y: number } | null) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const VEHICLE_COLORS = ['#ef4444', '#2563eb', '#f59e0b', '#10b981', '#6366f1', '#f8fafc', '#ec4899'];

function tileToWorld(gx: number, gy: number): [number, number] {
  const wx = (gx - gy) * (TILE_W / 2);
  const wy = (gx + gy) * (TILE_H / 2);
  return [wx, wy];
}

function worldToTile(wx: number, wy: number): [number, number] {
  const gx = Math.floor((wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2 + 0.5);
  const gy = Math.floor((wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2 + 0.5);
  return [gx, gy];
}

const MIN_ZOOM = 0.34;
const MAX_ZOOM = 2.2;
const STARTER_CENTER_X = 15.5;
const STARTER_CENTER_Y = 16;

function clampCameraPosition(camX: number, camY: number): [number, number] {
  // World diamond spans roughly x: [-GRID_SIZE*TILE_W/2, +GRID_SIZE*TILE_W/2], y: [0, GRID_SIZE*TILE_H]
  const maxAbsX = (GRID_SIZE * TILE_W) / 2 + 120;
  const minCamY = -(GRID_SIZE * TILE_H + 140);
  const maxCamY = 140;
  return [
    Math.max(-maxAbsX, Math.min(maxAbsX, camX)),
    Math.max(minCamY, Math.min(maxCamY, camY)),
  ];
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  fill: string,
  stroke?: string,
  lineWidth = 0.75
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - TILE_H / 2);
  ctx.lineTo(cx + TILE_W / 2, cy);
  ctx.lineTo(cx, cy + TILE_H / 2);
  ctx.lineTo(cx - TILE_W / 2, cy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * Draws an organic continuous river tile:
 * - Seamless water fill (slight 0.6px bleed to eliminate anti-alias hairlines between river tiles)
 * - Sandy/earthy riverbank (#fde68a) drawn ONLY on edges adjacent to grass!
 * - Animated sparkling water ripples
 */
function drawRiverTile(
  ctx: CanvasRenderingContext2D,
  grid: TileData[][],
  x: number,
  y: number,
  cx: number,
  cy: number,
  timeSec: number
): void {
  // Base water diamond with slight expansion to prevent seams
  const hw = TILE_W / 2 + 0.6;
  const hh = TILE_H / 2 + 0.35;
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
  const waveShade = Math.sin(timeSec * 1.8 + x * 0.6 + y * 0.5) * 6;
  ctx.fillStyle = waveShade > 0 ? '#38bdf8' : '#2fb6f2';
  ctx.fill();

  // Check 4 neighbors: draw sandy bank strip ONLY where touching grass
  const isGrass = (nx: number, ny: number) => inBounds(nx, ny) && grid[ny][nx].terrain === 'grass';

  // Edge N (y-1): top-right edge from (0,-0.5) to (0.5,0) -> u=-0.5..0.5, v=-0.5
  if (isGrass(x, y - 1)) {
    drawIsoQuad(ctx, cx, cy, -0.5, -0.5, 0.5, -0.34, 0, '#fde68a');
    drawIsoQuad(ctx, cx, cy, -0.5, -0.34, 0.5, -0.27, 0, '#7dd3fc');
  }
  // Edge S (y+1): bottom-left edge -> u=-0.5..0.5, v=0.34..0.5
  if (isGrass(x, y + 1)) {
    drawIsoQuad(ctx, cx, cy, -0.5, 0.34, 0.5, 0.5, 0, '#fde68a');
    drawIsoQuad(ctx, cx, cy, -0.5, 0.27, 0.5, 0.34, 0, '#7dd3fc');
  }
  // Edge W (x-1): top-left edge -> u=-0.5..-0.34, v=-0.5..0.5
  if (isGrass(x - 1, y)) {
    drawIsoQuad(ctx, cx, cy, -0.5, -0.5, -0.34, 0.5, 0, '#fde68a');
    drawIsoQuad(ctx, cx, cy, -0.34, -0.5, -0.27, 0.5, 0, '#7dd3fc');
  }
  // Edge E (x+1): bottom-right edge -> u=0.34..0.5, v=-0.5..0.5
  if (isGrass(x + 1, y)) {
    drawIsoQuad(ctx, cx, cy, 0.34, -0.5, 0.5, 0.5, 0, '#fde68a');
    drawIsoQuad(ctx, cx, cy, 0.27, -0.5, 0.34, 0.5, 0, '#7dd3fc');
  }

  // Subtle animated sunlit ripple
  const rippleShift = ((timeSec * 0.45 + x * 0.23 + y * 0.37) % 1) - 0.5;
  const [rx1, ry1] = isoLocal(cx, cy, -0.14, rippleShift * 0.45, 0);
  const [rx2, ry2] = isoLocal(cx, cy, 0.14, rippleShift * 0.45, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(rx1, ry1);
  ctx.lineTo(rx2, ry2);
  ctx.stroke();
}

/**
 * Draws a continuous bitmask road or automatic isometric bridge over river.
 * Zero transverse lines cutting across asphalt! Sidewalks/curbs ONLY on outer non-connected edges.
 */
function drawRoadOrBridge(
  ctx: CanvasRenderingContext2D,
  grid: TileData[][],
  tile: TileData,
  cx: number,
  cy: number
): void {
  const size = tile.roadSize as BuildingSize;
  const mask = getRoadBitmask(grid, tile.x, tile.y);
  const hasN = (mask & 1) !== 0;
  const hasE = (mask & 2) !== 0;
  const hasS = (mask & 4) !== 0;
  const hasW = (mask & 8) !== 0;

  const isBridge = tile.isBridge;
  const zDeck = isBridge ? 4.5 : 0.4;

  // Bridge piers dipping into river
  if (isBridge) {
    const pierPts: [number, number][] = [
      [-0.25, -0.25],
      [0.25, 0.25],
    ];
    for (const [pu, pv] of pierPts) {
      const [bx, by] = isoLocal(cx, cy, pu, pv, 0);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(bx - 2.5, by - 4.5, 5, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(bx - 3.5, by + 1, 7, 1.4);
    }
  }

  // Asphalt half-width by road tier
  const hw = size === 'G' ? 0.34 : size === 'M' ? 0.3 : 0.25;
  const sw = isBridge ? hw + 0.09 : 0.48; // Sidewalk / bridge deck outer width

  const sidewalkColor = isBridge ? '#cbd5e1' : '#e2e8f0';
  const asphaltColor = size === 'G' ? '#334155' : size === 'M' ? '#3f4b5b' : '#475569';

  // 1. Sidewalk / Bridge base deck (expanded along connected directions)
  drawIsoQuad(
    ctx,
    cx,
    cy,
    hasW ? -0.51 : -sw,
    hasN ? -0.51 : -sw,
    hasE ? 0.51 : sw,
    hasS ? 0.51 : sw,
    zDeck - 0.3,
    sidewalkColor
  );

  // Bridge thickness edge shadow
  if (isBridge) {
    const pSW = isoLocal(cx, cy, hasW ? -0.51 : -sw, hasS ? 0.51 : sw, zDeck - 0.3);
    const pSE = isoLocal(cx, cy, hasE ? 0.51 : sw, hasS ? 0.51 : sw, zDeck - 0.3);
    const pNE = isoLocal(cx, cy, hasE ? 0.51 : sw, hasN ? -0.51 : -sw, zDeck - 0.3);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(pSW[0], pSW[1] + 1.6);
    ctx.lineTo(pSE[0], pSE[1] + 1.6);
    ctx.lineTo(pNE[0], pNE[1] + 1.6);
    ctx.stroke();
  }

  // 2. Continuous Asphalt Core + Connected Arms (seamless, no cross seams!)
  drawIsoQuad(ctx, cx, cy, -hw, -hw, hw, hw, zDeck, asphaltColor);
  if (hasN) drawIsoQuad(ctx, cx, cy, -hw, -0.52, hw, -hw + 0.02, zDeck, asphaltColor);
  if (hasS) drawIsoQuad(ctx, cx, cy, -hw, hw - 0.02, hw, 0.52, zDeck, asphaltColor);
  if (hasW) drawIsoQuad(ctx, cx, cy, -0.52, -hw, -hw + 0.02, hw, zDeck, asphaltColor);
  if (hasE) drawIsoQuad(ctx, cx, cy, hw - 0.02, -hw, 0.52, hw, zDeck, asphaltColor);

  // 3. Curbs / Guardrails ONLY on non-connected outer edges
  const curbColor = isBridge ? '#f8fafc' : '#94a3b8';
  const curbWidth = isBridge ? 2.0 : 1.1;
  ctx.strokeStyle = curbColor;
  ctx.lineWidth = curbWidth;

  const drawEdgeLine = (u0: number, v0: number, u1: number, v1: number, zOff = 0) => {
    const a = isoLocal(cx, cy, u0, v0, zDeck + zOff);
    const b = isoLocal(cx, cy, u1, v1, zDeck + zOff);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  };

  const railZ = isBridge ? 3.5 : 0.2;
  if (!hasN) drawEdgeLine(hasW ? -0.5 : -hw, -hw, hasE ? 0.5 : hw, -hw, railZ);
  if (!hasS) drawEdgeLine(hasW ? -0.5 : -hw, hw, hasE ? 0.5 : hw, hw, railZ);
  if (!hasW) drawEdgeLine(-hw, hasN ? -0.5 : -hw, -hw, hasS ? 0.5 : hw, railZ);
  if (!hasE) drawEdgeLine(hw, hasN ? -0.5 : -hw, hw, hasS ? 0.5 : hw, railZ);

  // 4. Road Center Markings (Continuous along connected axes, no cross-bar at intersections)
  const isIntersection = (hasN || hasS) && (hasE || hasW);
  if (!isIntersection) {
    const markingColor = size === 'M' ? '#facc15' : size === 'G' ? '#fde047' : 'rgba(248, 250, 252, 0.72)';
    ctx.strokeStyle = markingColor;
    ctx.lineWidth = size === 'P' ? 1.1 : 1.7;
    if (size === 'P') ctx.setLineDash([3, 3]);
    else ctx.setLineDash([]);

    if (hasN || hasS) {
      const a = isoLocal(cx, cy, 0, hasN ? -0.48 : 0, zDeck + 0.2);
      const b = isoLocal(cx, cy, 0, hasS ? 0.48 : 0, zDeck + 0.2);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    } else if (hasE || hasW) {
      const a = isoLocal(cx, cy, hasW ? -0.48 : 0, 0, zDeck + 0.2);
      const b = isoLocal(cx, cy, hasE ? 0.48 : 0, 0, zDeck + 0.2);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}

function getServiceCoverageColor(value: number): string {
  if (value >= 70) return 'rgba(16, 185, 129, 0.50)'; // Plenamente Atendido (#10b981)
  if (value >= 40) return 'rgba(234, 179, 8, 0.46)'; // Cobertura Moderada (#eab308)
  if (value >= 1) return 'rgba(249, 115, 22, 0.44)'; // Cobertura Baixa (#f97316)
  return 'rgba(239, 68, 68, 0.36)'; // Sem Cobertura (#ef4444)
}

function getOverlayColor(overlay: MapOverlay, tile: TileData): string | null {
  if (overlay === 'normal' || tile.terrain === 'river') return null;
  if (overlay === 'saude') return getServiceCoverageColor(tile.healthCoverage);
  if (overlay === 'educacao') return getServiceCoverageColor(tile.educationCoverage);
  if (overlay === 'agua') return getServiceCoverageColor(tile.waterCoverage);
  if (overlay === 'esgoto') return getServiceCoverageColor(tile.sewageCoverage);
  if (overlay === 'energia') return getServiceCoverageColor(tile.energyCoverage);
  if (overlay === 'lazer') return getServiceCoverageColor(tile.leisureCoverage);
  if (overlay === 'iptu') {
    const v = tile.landValue;
    if (v >= 72) return 'rgba(99, 102, 241, 0.54)'; // Alto Padrão (#6366f1)
    if (v >= 48) return 'rgba(245, 158, 11, 0.48)'; // Valorizado (#f59e0b)
    if (v >= 26) return 'rgba(20, 184, 166, 0.44)'; // Médio (#14b8a6)
    return 'rgba(186, 230, 253, 0.54)'; // Baixo Valor (#bae6fd)
  }
  return null;
}

export const IsometricMapCanvas: React.FC<IsometricMapCanvasProps> = ({
  gameState,
  toolMode,
  selectedSpecId,
  overlay,
  selectedTile,
  cameraCommand,
  feedbacks,
  onTileClick,
  onTileHover,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(gameState);
  const toolRef = useRef({ toolMode, selectedSpecId, overlay, selectedTile });
  const feedbacksRef = useRef(feedbacks);

  stateRef.current = gameState;
  toolRef.current = { toolMode, selectedSpecId, overlay, selectedTile };
  feedbacksRef.current = feedbacks;

  const cameraRef = useRef({
    x: 0,
    y: -360, // Centered nicely on starter town
    zoom: 1.05,
    initialized: false,
  });

  const hoverRef = useRef<{ x: number; y: number } | null>(null);
  const vehiclesRef = useRef<Vehicle[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    pinchDist: 0,
    pinchZoom: 1,
  });

  // Handle explicit camera zoom/center buttons
  useEffect(() => {
    if (!cameraCommand) return;
    const cam = cameraRef.current;
    if (cameraCommand.type === 'zoomIn') {
      cam.zoom = Math.min(MAX_ZOOM, cam.zoom * 1.2);
    } else if (cameraCommand.type === 'zoomOut') {
      cam.zoom = Math.max(MIN_ZOOM, cam.zoom / 1.2);
    } else if (cameraCommand.type === 'center') {
      const [wx, wy] = tileToWorld(STARTER_CENTER_X, STARTER_CENTER_Y);
      cam.x = -wx;
      cam.y = -wy;
      cam.zoom = window.innerWidth < 768 ? 0.72 : 0.96;
    }
  }, [cameraCommand]);

  // Spawn celebration/construction particles when new feedbacks appear
  const lastFeedbackIdRef = useRef<number>(0);
  useEffect(() => {
    for (const fb of feedbacks) {
      if (fb.id > lastFeedbackIdRef.current) {
        lastFeedbackIdRef.current = fb.id;
        const [wx, wy] = tileToWorld(fb.tileX, fb.tileY);
        for (let i = 0; i < 12; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 22 + Math.random() * 42;
          particlesRef.current.push({
            x: wx,
            y: wy - 6,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.5 - 28,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.3,
            color: i % 2 === 0 ? '#facc15' : '#ffffff',
            size: 2.2 + Math.random() * 2,
          });
        }
      }
    }
  }, [feedbacks]);

  // Main isolated animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const centerOnStarterCity = () => {
      const [wx, wy] = tileToWorld(STARTER_CENTER_X, STARTER_CENTER_Y);
      cameraRef.current.x = -wx;
      cameraRef.current.y = -wy;
      cameraRef.current.zoom = window.innerWidth < 768 ? 0.72 : 0.96;
      cameraRef.current.initialized = true;
    };

    if (!cameraRef.current.initialized) {
      centerOnStarterCity();
    }

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let nextVehicleId = 1;

    const ensureVehicles = (grid: TileData[][]) => {
      const roadTiles: { x: number; y: number }[] = [];
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (grid[y][x].roadSize) roadTiles.push({ x, y });
        }
      }
      if (roadTiles.length < 2) {
        vehiclesRef.current = [];
        return;
      }

      const desiredCount = Math.min(38, Math.max(8, Math.floor(roadTiles.length / 4)));

      // Remove vehicles that are no longer on road tiles
      vehiclesRef.current = vehiclesRef.current.filter(
        (v) =>
          inBounds(v.x, v.y) &&
          grid[v.y][v.x].roadSize !== null &&
          inBounds(v.targetX, v.targetY) &&
          grid[v.targetY][v.targetX].roadSize !== null
      );

      while (vehiclesRef.current.length < desiredCount) {
        const start = roadTiles[Math.floor(Math.random() * roadTiles.length)];
        const neighbors = DIRS.map((d) => ({ x: start.x + d.dx, y: start.y + d.dy })).filter(
          (n) => inBounds(n.x, n.y) && grid[n.y][n.x].roadSize !== null
        );
        if (neighbors.length === 0) break;
        const next = neighbors[Math.floor(Math.random() * neighbors.length)];
        const isBus = nextVehicleId % 5 === 0;
        vehiclesRef.current.push({
          id: nextVehicleId++,
          x: start.x,
          y: start.y,
          targetX: next.x,
          targetY: next.y,
          prevX: start.x,
          prevY: start.y,
          progress: Math.random(),
          speed: isBus ? 1.05 : 1.4 + Math.random() * 0.65,
          kind: isBus ? 'bus' : 'car',
          color: isBus ? '#0284c7' : VEHICLE_COLORS[nextVehicleId % VEHICLE_COLORS.length],
        });
      }
    };

    const updateVehicles = (grid: TileData[][], dt: number) => {
      ensureVehicles(grid);
      for (const v of vehiclesRef.current) {
        v.progress += v.speed * dt;
        if (v.progress >= 1) {
          v.progress -= 1;
          const oldX = v.x;
          const oldY = v.y;
          v.x = v.targetX;
          v.y = v.targetY;
          v.prevX = oldX;
          v.prevY = oldY;

          const neighbors = DIRS.map((d) => ({ x: v.x + d.dx, y: v.y + d.dy })).filter(
            (n) => inBounds(n.x, n.y) && grid[n.y][n.x].roadSize !== null
          );
          if (neighbors.length === 0) continue;
          const forward = neighbors.filter((n) => !(n.x === v.prevX && n.y === v.prevY));
          const pool = forward.length > 0 ? forward : neighbors;
          const pick = pool[Math.floor(Math.random() * pool.length)];
          v.targetX = pick.x;
          v.targetY = pick.y;
        }
      }
    };

    const render = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      elapsed += dt;

      const state = stateRef.current;
      const { toolMode: curTool, selectedSpecId: curSpecId, overlay: curOverlay, selectedTile: curSel } =
        toolRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewW = canvas.width / dpr;
      const viewH = canvas.height / dpr;

      // Gentle live camera pan during Title Menu
      if (state.phase === 'TITLE_MENU') {
        const [wx, wy] = tileToWorld(
          STARTER_CENTER_X + Math.sin(elapsed * 0.18) * 1.6,
          STARTER_CENTER_Y + Math.cos(elapsed * 0.14) * 1.3
        );
        cameraRef.current.x = -wx + (viewW > 900 ? 110 : 0);
        cameraRef.current.y = -wy;
      }

      updateVehicles(state.grid, dt);

      // Update pop animations on structures
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const st = state.grid[y][x].structure;
          if (st?.popAnim && st.popAnim > 0) {
            st.popAnim = Math.max(0, st.popAnim - dt * 3.5);
          }
        }
      }

      // Clear with sunny sky-blue daylight gradient (#e0f2fe)
      ctx.save();
      ctx.scale(dpr, dpr);
      const skyGrad = ctx.createLinearGradient(0, 0, 0, viewH);
      skyGrad.addColorStop(0, '#bae6fd');
      skyGrad.addColorStop(0.45, '#e0f2fe');
      skyGrad.addColorStop(1, '#f0f9ff');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, viewW, viewH);

      // Soft sunlit clouds in background corners
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      const cloudDrift = (elapsed * 6) % (viewW + 300);
      ctx.beginPath();
      ctx.ellipse(cloudDrift - 120, 62, 70, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cloudDrift - 85, 55, 45, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Apply camera transform
      const cam = cameraRef.current;
      ctx.translate(viewW / 2 + cam.x * cam.zoom, viewH / 2 + cam.y * cam.zoom);
      ctx.scale(cam.zoom, cam.zoom);

      // Draw island base slab thickness (earth skirt under the 24x24 isometric board)
      const [southX, southY] = tileToWorld(GRID_SIZE - 1, GRID_SIZE - 1);
      const [westX, westY] = tileToWorld(0, GRID_SIZE - 1);
      const [eastX, eastY] = tileToWorld(GRID_SIZE - 1, 0);
      const skirtDepth = 18;
      // Left earth edge
      ctx.beginPath();
      ctx.moveTo(westX - TILE_W / 2, westY);
      ctx.lineTo(southX, southY + TILE_H / 2);
      ctx.lineTo(southX, southY + TILE_H / 2 + skirtDepth);
      ctx.lineTo(westX - TILE_W / 2, westY + skirtDepth);
      ctx.closePath();
      ctx.fillStyle = '#a16207';
      ctx.fill();
      // Right earth edge
      ctx.beginPath();
      ctx.moveTo(eastX + TILE_W / 2, eastY);
      ctx.lineTo(southX, southY + TILE_H / 2);
      ctx.lineTo(southX, southY + TILE_H / 2 + skirtDepth);
      ctx.lineTo(eastX + TILE_W / 2, eastY + skirtDepth);
      ctx.closePath();
      ctx.fillStyle = '#854d0e';
      ctx.fill();

      // PASS 1: Terrain (Grass & Organic Continuous River), Overlays, Roads & Bridges
      for (let sum = 0; sum <= (GRID_SIZE - 1) * 2; sum++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const y = sum - x;
          if (y < 0 || y >= GRID_SIZE) continue;
          const tile = state.grid[y][x];
          const [cx, cy] = tileToWorld(x, y);

          if (tile.terrain === 'river') {
            drawRiverTile(ctx, state.grid, x, y, cx, cy, elapsed);
          } else {
            const checker = (x + y) % 2 === 0;
            const grassFill = checker ? '#86efac' : '#74e89e';
            drawDiamond(ctx, cx, cy, grassFill, 'rgba(22, 163, 74, 0.14)', 0.65);
          }

          // Thematic overlay tint
          const ovColor = getOverlayColor(curOverlay, tile);
          if (ovColor) {
            drawDiamond(ctx, cx, cy, ovColor);
          }

          // Roads & Bridges
          if (tile.roadSize) {
            drawRoadOrBridge(ctx, state.grid, tile, cx, cy);
          }

          // Selected tile highlight
          if (curSel && curSel.x === x && curSel.y === y) {
            drawDiamond(ctx, cx, cy, 'rgba(14, 165, 233, 0.22)', '#0284c7', 2.0);
          }
        }
      }

      // PASS 2: Vehicles on roads & bridges
      for (const v of vehiclesRef.current) {
        const ix = v.x + (v.targetX - v.x) * v.progress;
        const iy = v.y + (v.targetY - v.y) * v.progress;
        const tile = state.grid[v.y][v.x];
        const z = tile.isBridge ? 6.2 : 2.2;
        // Slight lane offset so opposing cars pass neatly
        const dx = v.targetX - v.x;
        const dy = v.targetY - v.y;
        const laneU = -dy * 0.08;
        const laneV = dx * 0.08;
        const [wx, wy] = tileToWorld(ix, iy);
        const [vx, vy] = isoLocal(wx, wy, laneU, laneV, z);

        // Shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.beginPath();
        ctx.ellipse(vx, vy + 1.5, v.kind === 'bus' ? 5.8 : 3.8, v.kind === 'bus' ? 3 : 2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Vehicle body
        ctx.fillStyle = v.color;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = 0.8;
        const bw = v.kind === 'bus' ? 10 : 6.4;
        const bh = v.kind === 'bus' ? 5.2 : 3.8;
        ctx.beginPath();
        ctx.roundRect(vx - bw / 2, vy - bh, bw, bh, 1.5);
        ctx.fill();
        ctx.stroke();

        // Roof highlight / windshield
        ctx.fillStyle = v.kind === 'bus' ? '#facc15' : 'rgba(255,255,255,0.72)';
        ctx.fillRect(vx - bw / 2 + 1.2, vy - bh + 0.8, bw - 2.4, 1.4);
      }

      // PASS 3: Painter's order (back-to-front) 2.5D Buildings
      for (let sum = 0; sum <= (GRID_SIZE - 1) * 2; sum++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          const y = sum - x;
          if (y < 0 || y >= GRID_SIZE) continue;
          const tile = state.grid[y][x];
          if (!tile.structure) continue;
          const [cx, cy] = tileToWorld(x, y);
          if (tile.structure.kind === 'public') {
            drawPublicBuilding(ctx, cx, cy, tile.structure, elapsed);
          } else {
            drawPrivateBuilding(ctx, cx, cy, tile.structure);
          }
        }
      }

      // PASS 4: Hover preview & coverage radius ring (during PLAYING)
      const hov = hoverRef.current;
      if (state.phase === 'PLAYING' && hov && inBounds(hov.x, hov.y)) {
        const [hx, hy] = tileToWorld(hov.x, hov.y);
        if (curTool === 'build') {
          const spec = BUILDING_BY_ID[curSpecId];
          const check = validateBuildingPlacement(state, hov.x, hov.y, curSpecId);
          // Coverage preview circle
          if (spec && spec.category !== 'viario' && spec.coverageRadius > 1) {
            ctx.beginPath();
            ctx.ellipse(
              hx,
              hy,
              spec.coverageRadius * (TILE_W * 0.48),
              spec.coverageRadius * (TILE_H * 0.48),
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = !check.valid
              ? 'rgba(244, 63, 94, 0.08)'
              : check.inPpa
                ? 'rgba(14, 165, 233, 0.11)'
                : 'rgba(245, 158, 11, 0.11)';
            ctx.fill();
            ctx.strokeStyle = !check.valid
              ? 'rgba(225, 29, 72, 0.45)'
              : check.inPpa
                ? 'rgba(2, 132, 199, 0.55)'
                : 'rgba(217, 119, 6, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          drawDiamond(
            ctx,
            hx,
            hy,
            !check.valid
              ? 'rgba(239, 68, 68, 0.4)'
              : check.inPpa
                ? 'rgba(34, 197, 94, 0.38)'
                : 'rgba(245, 158, 11, 0.4)',
            !check.valid ? '#dc2626' : check.inPpa ? '#15803d' : '#d97706',
            2
          );
        } else if (curTool === 'bulldoze') {
          drawDiamond(ctx, hx, hy, 'rgba(239, 68, 68, 0.34)', '#dc2626', 2);
        } else {
          drawDiamond(ctx, hx, hy, 'rgba(255, 255, 255, 0.28)', '#0f172a', 1.4);
        }
      }

      // PASS 5: Particles
      particlesRef.current = particlesRef.current.filter((p) => {
        p.life += dt;
        if (p.life >= p.maxLife) return false;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 85 * dt;
        const alpha = 1 - p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        return true;
      });

      // PASS 6: Floating cost / event texts
      for (const fb of feedbacksRef.current) {
        fb.age += dt;
        if (fb.age > 1.6) continue;
        const [fx, fy] = tileToWorld(fb.tileX, fb.tileY);
        const rise = fb.age * 26;
        const alpha = Math.max(0, 1 - fb.age / 1.6);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = 'bold 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeText(fb.text, fx, fy - 22 - rise);
        ctx.fillStyle = fb.color;
        ctx.fillText(fb.text, fx, fy - 22 - rise);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Screen -> Tile helper
  const getTileFromClientPos = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    const wx = (sx - rect.width / 2) / cam.zoom - cam.x;
    const wy = (sy - rect.height / 2) / cam.zoom - cam.y;
    const [gx, gy] = worldToTile(wx, wy);
    if (inBounds(gx, gy)) return { x: gx, y: gy };
    return null;
  };

  // Mouse handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState.phase !== 'PLAYING') return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cameraRef.current.x,
      camStartY: cameraRef.current.y,
      pinchDist: 0,
      pinchZoom: cameraRef.current.zoom,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState.phase !== 'PLAYING') return;
    const drag = dragRef.current;
    if (drag.active) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 6) {
        drag.moved = true;
      }
      if (drag.moved) {
        const [cx, cy] = clampCameraPosition(
          drag.camStartX + dx / cameraRef.current.zoom,
          drag.camStartY + dy / cameraRef.current.zoom
        );
        cameraRef.current.x = cx;
        cameraRef.current.y = cy;
      }
    }
    const t = getTileFromClientPos(e.clientX, e.clientY);
    hoverRef.current = t;
    onTileHover?.(t);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState.phase !== 'PLAYING') return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved) {
      const t = getTileFromClientPos(e.clientX, e.clientY);
      if (t) onTileClick(t.x, t.y);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (gameState.phase !== 'PLAYING') return;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    cameraRef.current.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cameraRef.current.zoom * factor));
  };

  // Touch handlers (pan + pinch zoom + tap)
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState.phase !== 'PLAYING') return;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      dragRef.current = {
        active: true,
        moved: false,
        startX: t.clientX,
        startY: t.clientY,
        camStartX: cameraRef.current.x,
        camStartY: cameraRef.current.y,
        pinchDist: 0,
        pinchZoom: cameraRef.current.zoom,
      };
    } else if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      dragRef.current.pinchDist = dist;
      dragRef.current.pinchZoom = cameraRef.current.zoom;
      dragRef.current.moved = true;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState.phase !== 'PLAYING') return;
    const drag = dragRef.current;
    if (e.touches.length === 1 && drag.active) {
      const t = e.touches[0];
      const dx = t.clientX - drag.startX;
      const dy = t.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 8) drag.moved = true;
      if (drag.moved) {
        const [cx, cy] = clampCameraPosition(
          drag.camStartX + dx / cameraRef.current.zoom,
          drag.camStartY + dy / cameraRef.current.zoom
        );
        cameraRef.current.x = cx;
        cameraRef.current.y = cy;
      }
    } else if (e.touches.length === 2 && drag.pinchDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const scale = dist / drag.pinchDist;
      cameraRef.current.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, drag.pinchZoom * scale));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState.phase !== 'PLAYING') return;
    if (!dragRef.current.moved && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      const tile = getTileFromClientPos(t.clientX, t.clientY);
      if (tile) onTileClick(tile.x, tile.y);
    }
    dragRef.current.active = false;
    dragRef.current.pinchDist = 0;
  };

  return (
    <canvas
      ref={canvasRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        dragRef.current.active = false;
        hoverRef.current = null;
        onTileHover?.(null);
      }}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="block h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
    />
  );
};
