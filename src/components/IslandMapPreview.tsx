import React, { useEffect, useRef } from 'react';
import {
  CIRCLE_OBSTACLES,
  getIslandRadiusAtAngle,
  ISLAND_CENTER,
  ISLAND_POIS,
  ISLAND_ROADS,
  RECT_OBSTACLES,
  WORLD_SIZE,
} from '../shared/islandMap';

interface IslandMapPreviewProps {
  onStartMatch: () => void;
}

export const IslandMapPreview: React.FC<IslandMapPreviewProps> = ({ onStartMatch }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 560;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const s = size / WORLD_SIZE;

    // Ocean backdrop
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, size, size);

    // Shallow coast ring
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const ang = (Math.PI * 2 * i) / 96;
      const r = getIslandRadiusAtAngle(ang) + 28;
      const px = (ISLAND_CENTER + Math.cos(ang) * r) * s;
      const py = (ISLAND_CENTER + Math.sin(ang) * r) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#0e7490';
    ctx.fill();

    // Sand beach
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const ang = (Math.PI * 2 * i) / 96;
      const r = getIslandRadiusAtAngle(ang);
      const px = (ISLAND_CENTER + Math.cos(ang) * r) * s;
      const py = (ISLAND_CENTER + Math.sin(ang) * r) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#d6be8a';
    ctx.fill();

    // Grassland interior
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const ang = (Math.PI * 2 * i) / 96;
      const r = getIslandRadiusAtAngle(ang) - 45;
      const px = (ISLAND_CENTER + Math.cos(ang) * r) * s;
      const py = (ISLAND_CENTER + Math.sin(ang) * r) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#536f41';
    ctx.fill();

    // Roads
    ctx.strokeStyle = '#a38d6d';
    ctx.lineCap = 'round';
    for (const road of ISLAND_ROADS) {
      ctx.lineWidth = road.width * s;
      ctx.beginPath();
      ctx.moveTo(road.x1 * s, road.y1 * s);
      ctx.lineTo(road.x2 * s, road.y2 * s);
      ctx.stroke();
    }

    // Trees & Rocks
    for (const c of CIRCLE_OBSTACLES) {
      ctx.fillStyle = c.kind === 'rock' ? '#78716c' : c.kind === 'palm' ? '#4d7c0f' : '#365314';
      ctx.beginPath();
      ctx.arc(c.x * s, c.y * s, (c.canopyR || c.r) * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Buildings
    for (const r of RECT_OBSTACLES) {
      ctx.fillStyle = r.roofColor;
      ctx.fillRect(r.x * s, r.y * s, r.w * s, r.h * s);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s);
    }

    // Grid overlay
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let g = 1; g < 6; g++) {
      const pos = (size / 6) * g;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }

    // POI Labels
    ctx.font = '700 13px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    for (const poi of ISLAND_POIS) {
      ctx.fillStyle = 'rgba(13, 17, 23, 0.72)';
      ctx.fillText(poi.name.toUpperCase(), poi.x * s + 1, poi.y * s + 1);
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(poi.name.toUpperCase(), poi.x * s, poi.y * s);
    }
  }, []);

  const poiNotes: Record<string, string> = {
    'clock-tower': 'High-density central compound with long sightlines and frequent fights.',
    peak: 'Elevated hilltop fortress overlooking eastern roads and Shipyard approaches.',
    factory: 'Shipping containers and warehouse cover ideal for MP40 and M1887 duels.',
    mill: 'Compact southwest timber yard suited for quick looting before rotating north.',
    shipyard: 'Coastal dock crates with flank lanes and late-game armor drops.',
    pochinok: 'Quiet northeast cluster with reliable medkits and sniper perches.',
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Tactical Island Briefing
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Six named drop zones connected by dirt supply roads. Study cover lanes before jumping.
          </p>
        </div>
        <button
          onClick={onStartMatch}
          className="px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          Start Match
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 mt-8 items-start">
        <div className="lg:col-span-7 rounded-lg border border-slate-800 overflow-hidden bg-[#0c4a6e]">
          <canvas ref={canvasRef} className="w-full h-auto block aspect-square" />
        </div>

        <div className="lg:col-span-5 space-y-3">
          {ISLAND_POIS.map((poi, idx) => (
            <div key={poi.id} className="p-4 rounded-lg border border-slate-800 bg-[#141a23]">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-100">
                  0{idx + 1}. {poi.name}
                </h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {Math.round(poi.x / 10)}, {Math.round(poi.y / 10)}
                </span>
              </div>
              <p className="text-sm text-slate-400 mt-1">{poiNotes[poi.id]}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
