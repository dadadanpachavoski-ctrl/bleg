import {
  BODY_TYPE_META,
  BodyType,
  CameraState,
  SimulationState,
  SlingshotState,
} from './types';

function worldToScreen(
  wx: number,
  wy: number,
  cam: CameraState,
  width: number,
  height: number
) {
  return {
    x: (wx - cam.x) * cam.zoom + width * 0.5,
    y: (wy - cam.y) * cam.zoom + height * 0.5,
  };
}

function chooseGridSpacing(zoom: number): number {
  const targetPx = 110;
  const rawWorld = targetPx / Math.max(0.02, zoom);
  const exp = Math.pow(10, Math.floor(Math.log10(rawWorld)));
  const norm = rawWorld / exp;
  if (norm < 1.5) return exp;
  if (norm < 3.5) return 2 * exp;
  if (norm < 7.5) return 5 * exp;
  return 10 * exp;
}

export function renderOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: SimulationState,
  camera: CameraState,
  showTrails: boolean,
  showGrid: boolean,
  showLabels: boolean,
  selectedBodyId: number | null,
  slingshot: SlingshotState,
  launchType: BodyType,
  launchRadius: number,
  wallTimeSec: number
) {
  ctx.clearRect(0, 0, width, height);

  // 0. Adaptive Astronomical Coordinate Grid & Scale Bar
  if (showGrid) {
    const stepWorld = chooseGridSpacing(camera.zoom);
    const halfWWorld = (width * 0.5) / camera.zoom;
    const halfHWorld = (height * 0.5) / camera.zoom;
    const minX = Math.floor((camera.x - halfWWorld) / stepWorld) * stepWorld;
    const maxX = Math.ceil((camera.x + halfWWorld) / stepWorld) * stepWorld;
    const minY = Math.floor((camera.y - halfHWorld) / stepWorld) * stepWorld;
    const maxY = Math.ceil((camera.y + halfHWorld) / stepWorld) * stepWorld;

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let wx = minX; wx <= maxX; wx += stepWorld) {
      const sx = Math.round((wx - camera.x) * camera.zoom + width * 0.5) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let wy = minY; wy <= maxY; wy += stepWorld) {
      const sy = Math.round((wy - camera.y) * camera.zoom + height * 0.5) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();

    // Subtle coordinate intersection ticks
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
    ctx.beginPath();
    for (let wx = minX; wx <= maxX; wx += stepWorld) {
      const sx = (wx - camera.x) * camera.zoom + width * 0.5;
      for (let wy = minY; wy <= maxY; wy += stepWorld) {
        const sy = (wy - camera.y) * camera.zoom + height * 0.5;
        ctx.moveTo(sx - 3, sy);
        ctx.lineTo(sx + 3, sy);
        ctx.moveTo(sx, sy - 3);
        ctx.lineTo(sx, sy + 3);
      }
    }
    ctx.stroke();

    // Origin axes highlight if visible
    const ox = (0 - camera.x) * camera.zoom + width * 0.5;
    const oy = (0 - camera.y) * camera.zoom + height * 0.5;
    if (ox >= -20 && ox <= width + 20 && oy >= -20 && oy <= height + 20) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.beginPath();
      ctx.moveTo(ox - 10, oy);
      ctx.lineTo(ox + 10, oy);
      ctx.moveTo(ox, oy - 10);
      ctx.lineTo(ox, oy + 10);
      ctx.stroke();
    }

    // Bottom-center Scale Ruler (Desktop)
    if (width >= 768) {
      const barPx = stepWorld * camera.zoom;
      const bx = width * 0.5 - barPx * 0.5;
      const by = height - 22;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.52)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(bx, by - 4);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + barPx, by);
      ctx.lineTo(bx + barPx, by - 4);
      ctx.stroke();

      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
      ctx.textAlign = 'center';
      ctx.fillText(`${stepWorld >= 1 ? Math.round(stepWorld) : stepWorld.toFixed(1)} u`, width * 0.5, by - 6);
    }
    ctx.restore();
  }

  // 1. Orbital Trails (4-band batched paths, zero per-segment allocations)
  if (showTrails) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const zoom = camera.zoom;
    const camX = camera.x;
    const camY = camera.y;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const bands = 4;

    for (const b of state.bodies) {
      const len = b.trail.length;
      if (len < 2) continue;
      const meta = BODY_TYPE_META[b.type];
      const isSelected = b.id === selectedBodyId;
      const baseAlpha = isSelected ? 0.72 : b.isDebris ? 0.24 : 0.36;

      ctx.strokeStyle = meta.color;
      ctx.lineWidth = isSelected ? 2.0 : b.isDebris ? 0.9 : 1.3;

      const stride = len > 60 ? 2 : 1;
      for (let band = 0; band < bands; band++) {
        const startIdx = Math.max(stride, Math.floor((band * len) / bands));
        const endIdx = band === bands - 1 ? len : Math.floor(((band + 1) * len) / bands) + stride;
        if (startIdx >= endIdx) continue;

        ctx.globalAlpha = ((band + 0.7) / bands) * baseAlpha;
        ctx.beginPath();
        let hasSeg = false;
        for (let i = startIdx; i < endIdx && i < len; i += stride) {
          const prev = b.trail[i - stride];
          const curr = b.trail[i];
          const x0 = (prev.x - camX) * zoom + halfW;
          const y0 = (prev.y - camY) * zoom + halfH;
          const x1 = (curr.x - camX) * zoom + halfW;
          const y1 = (curr.y - camY) * zoom + halfH;
          if (
            (x0 < -50 && x1 < -50) ||
            (x0 > width + 50 && x1 > width + 50) ||
            (y0 < -50 && y1 < -50) ||
            (y0 > height + 50 && y1 > height + 50)
          ) {
            continue;
          }
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          hasSeg = true;
        }
        if (hasSeg) ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // 1B. Optional Crisp Off-Body Name Callouts (collision-deconflicted)
  if (showLabels) {
    ctx.save();
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    const placed: Array<{ x: number; y: number }> = [];
    for (const b of state.bodies) {
      if (b.isDebris || b.id === selectedBodyId) continue;
      const sp = worldToScreen(b.x, b.y, camera, width, height);
      const rPx = b.radius * camera.zoom;
      if (sp.x < -40 || sp.x > width + 40 || sp.y < -40 || sp.y > height + 40) continue;
      if (rPx < 2.2 && b.mass < 500) continue;

      const lx = sp.x + Math.max(8, rPx * 1.1 + 5);
      const ly = sp.y - Math.max(6, rPx * 0.75 + 2);
      let overlaps = false;
      for (let i = 0; i < placed.length; i++) {
        if (Math.abs(placed[i].x - lx) < 76 && Math.abs(placed[i].y - ly) < 16) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      placed.push({ x: lx, y: ly });

      const meta = BODY_TYPE_META[b.type];
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sp.x + rPx * 0.78, sp.y - rPx * 0.55);
      ctx.lineTo(lx - 3, ly - 3);
      ctx.stroke();

      ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
      ctx.fillText(b.name, lx, ly);
      ctx.fillStyle = meta.color;
      ctx.fillRect(lx - 3, ly - 7, 1.5, 7);
    }
    ctx.restore();
  }

  // 2. Selected Body Precision Observatory Reticle, Velocity & Gravity Vectors
  if (selectedBodyId !== null) {
    const sel = state.bodies.find((b) => b.id === selectedBodyId);
    if (sel) {
      const sp = worldToScreen(sel.x, sel.y, camera, width, height);
      const rScreen = Math.max(14, sel.radius * camera.zoom * 1.34 + 7);

      ctx.save();
      // Rotating segmented precision ring
      const rotAngle = wallTimeSec * 0.35;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.25;
      for (let seg = 0; seg < 4; seg++) {
        const a0 = rotAngle + seg * (Math.PI * 0.5) + 0.14;
        const a1 = rotAngle + (seg + 1) * (Math.PI * 0.5) - 0.14;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, rScreen, a0, a1);
        ctx.stroke();
      }

      // Inner hairline ring
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, rScreen - 4, 0, Math.PI * 2);
      ctx.stroke();

      // 4 precision corner brackets
      const tick = 8;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.75;
      const dirs = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ];
      for (const [dx, dy] of dirs) {
        const cx = sp.x + dx * (rScreen + 3);
        const cy = sp.y + dy * (rScreen + 3);
        ctx.beginPath();
        ctx.moveTo(cx - dx * tick, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy - dy * tick);
        ctx.stroke();
      }

      // Gravitational Acceleration vector (subtle amber dashed indicator)
      const accMag = Math.hypot(sel.ax, sel.ay);
      if (accMag > 2) {
        const accLen = Math.min(48, Math.max(12, Math.sqrt(accMag) * 2.2));
        const axu = sel.ax / accMag;
        const ayu = sel.ay / accMag;
        const sx = sp.x + axu * (sel.radius * camera.zoom + 3);
        const sy = sp.y + ayu * (sel.radius * camera.zoom + 3);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + axu * accLen, sy + ayu * accLen);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Velocity vector arrow
      const speed = Math.hypot(sel.vx, sel.vy);
      if (speed > 4) {
        const vecLen = Math.min(78, Math.max(18, speed * 0.28 * camera.zoom));
        const ux = sel.vx / speed;
        const uy = sel.vy / speed;
        const sx = sp.x + ux * (sel.radius * camera.zoom + 4);
        const sy = sp.y + uy * (sel.radius * camera.zoom + 4);
        const ex = sx + ux * vecLen;
        const ey = sy + uy * vecLen;

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        const head = 6.5;
        const ang = Math.atan2(uy, ux);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - head * Math.cos(ang - 0.45), ey - head * Math.sin(ang - 0.45));
        ctx.lineTo(ex - head * Math.cos(ang + 0.45), ey - head * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
      }

      // Clean floating label with crisp shadow contrast
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(5, 7, 13, 0.85)';
      ctx.fillText(sel.name, sp.x + 1, sp.y - rScreen - 10);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(sel.name, sp.x, sp.y - rScreen - 11);
      ctx.restore();
    }
  }

  // 3. Slingshot Aiming, Orbit Preview & Predicted Gravitational Trajectory
  if (slingshot.active) {
    const startScr = worldToScreen(
      slingshot.startWorldX,
      slingshot.startWorldY,
      camera,
      width,
      height
    );
    const currScr = worldToScreen(
      slingshot.currWorldX,
      slingshot.currWorldY,
      camera,
      width,
      height
    );
    const ghostR = Math.max(4, launchRadius * camera.zoom);
    const meta = BODY_TYPE_META[launchType];

    ctx.save();

    if (slingshot.orbitPreview) {
      const oc = worldToScreen(
        slingshot.orbitPreview.cx,
        slingshot.orbitPreview.cy,
        camera,
        width,
        height
      );
      const rPx = slingshot.orbitPreview.r * camera.zoom;
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.48)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(oc.x, oc.y, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Orbit tangent vector arrow
      const ang = Math.atan2(slingshot.startWorldY - slingshot.orbitPreview.cy, slingshot.startWorldX - slingshot.orbitPreview.cx);
      const tx = -Math.sin(ang);
      const ty = Math.cos(ang);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(startScr.x, startScr.y);
      ctx.lineTo(startScr.x + tx * 34, startScr.y + ty * 34);
      ctx.stroke();

      ctx.fillStyle = `${meta.color}40`;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.arc(startScr.x, startScr.y, ghostR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#6ee7b7';
      ctx.textAlign = 'left';
      ctx.fillText(
        `ORBIT · ${slingshot.orbitPreview.targetName}`,
        startScr.x + ghostR + 10,
        startScr.y - 6
      );

      ctx.restore();
      return;
    }

    // Predicted future gravitational trajectory arc + step tick markers
    if (slingshot.predictedPath.length > 1) {
      ctx.lineWidth = 1.85;
      for (let i = 1; i < slingshot.predictedPath.length; i++) {
        const p0 = worldToScreen(
          slingshot.predictedPath[i - 1].x,
          slingshot.predictedPath[i - 1].y,
          camera,
          width,
          height
        );
        const p1 = worldToScreen(
          slingshot.predictedPath[i].x,
          slingshot.predictedPath[i].y,
          camera,
          width,
          height
        );
        const alpha = (1 - i / slingshot.predictedPath.length) * 0.84;
        ctx.strokeStyle = slingshot.impactPoint
          ? `rgba(251, 146, 60, ${alpha})`
          : `rgba(56, 189, 248, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        if (i % 10 === 0) {
          ctx.fillStyle = slingshot.impactPoint
            ? `rgba(253, 186, 116, ${alpha})`
            : `rgba(125, 211, 252, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p1.x, p1.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Impact warning marker with pulsing outer ring
    if (slingshot.impactPoint) {
      const impScr = worldToScreen(
        slingshot.impactPoint.x,
        slingshot.impactPoint.y,
        camera,
        width,
        height
      );
      const pulse = 1 + 0.22 * Math.sin(wallTimeSec * 8.0);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(impScr.x, impScr.y, 13 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(impScr.x, impScr.y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(impScr.x - 4.5, impScr.y - 4.5);
      ctx.lineTo(impScr.x + 4.5, impScr.y + 4.5);
      ctx.moveTo(impScr.x + 4.5, impScr.y - 4.5);
      ctx.lineTo(impScr.x - 4.5, impScr.y + 4.5);
      ctx.stroke();
    }

    // Pullback cord
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(startScr.x, startScr.y);
    ctx.lineTo(currScr.x, currScr.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost planet at spawn location
    ctx.fillStyle = `${meta.color}38`;
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.arc(startScr.x, startScr.y, ghostR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Launch delta-v readout
    const dragScale = 1.35 * Math.max(1.0, Math.sqrt(camera.zoom));
    const vx = (slingshot.startWorldX - slingshot.currWorldX) * dragScale;
    const vy = (slingshot.startWorldY - slingshot.currWorldY) * dragScale;
    const launchSpeed = Math.hypot(vx, vy);
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = slingshot.impactPoint ? '#fdba74' : '#bae6fd';
    ctx.textAlign = 'left';
    ctx.fillText(
      `Δv ${launchSpeed.toFixed(0)} u/s${slingshot.impactPoint ? ' · IMPACT' : ''}`,
      startScr.x + ghostR + 10,
      startScr.y - 6
    );

    ctx.restore();
  }
}
