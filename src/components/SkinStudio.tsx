import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCw, Shield } from 'lucide-react';
import {
  BackpackStyle,
  BasePresetId,
  CharacterSkin,
  HeadgearStyle,
  SKIN_PRESETS,
  WEAPON_WRAP_COLORS,
  WeaponId,
  WeaponWrapStyle,
} from '../shared/gameTypes';
import { drawOperator } from '../game/skinRenderer';
import { SKIN_PORTRAITS } from '../game/skinAssets';

interface SkinStudioProps {
  skin: CharacterSkin;
  onChange: (next: CharacterSkin) => void;
  onStartMatch: () => void;
}

const PRIMARY_SWATCHES = [
  '#b59d78',
  '#b91c1c',
  '#e2e8f0',
  '#5c6b3f',
  '#1f2937',
  '#1d4ed8',
  '#7c2d12',
  '#0f766e',
];

const ACCENT_SWATCHES = [
  '#f59e0b',
  '#f97316',
  '#38bdf8',
  '#ca8a04',
  '#ef4444',
  '#22c55e',
  '#e2e8f0',
  '#06b6d4',
];

const PARACHUTE_SWATCHES = [
  '#f59e0b',
  '#dc2626',
  '#94a3b8',
  '#65a30d',
  '#0284c7',
  '#ea580c',
];

const HEADGEAR_OPTIONS: { id: HeadgearStyle; label: string }[] = [
  { id: 'helmet', label: 'Tactical Helmet' },
  { id: 'visor', label: 'Visor Mask' },
  { id: 'hood', label: 'Arctic Hood' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'boonie', label: 'Boonie Hat' },
  { id: 'none', label: 'None' },
];

const BACKPACK_OPTIONS: { id: BackpackStyle; label: string }[] = [
  { id: 'standard', label: 'Standard Pack' },
  { id: 'rig', label: 'Compact Rig' },
  { id: 'wings', label: 'Winged Pack' },
  { id: 'recon', label: 'Recon Case' },
];

const WEAPON_PREVIEW_LIST: { id: WeaponId; label: string }[] = [
  { id: 'ar', label: 'SCAR-L' },
  { id: 'smg', label: 'MP40' },
  { id: 'shotgun', label: 'M1887' },
  { id: 'sniper', label: 'AWM' },
];

export const SkinStudio: React.FC<SkinStudioProps> = ({ skin, onChange, onStartMatch }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewWeapon, setPreviewWeapon] = useState<WeaponId>('ar');
  const [previewPose, setPreviewPose] = useState<'combat' | 'parachute'>('combat');
  const [autoSpin, setAutoSpin] = useState(true);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const angleRef = useRef(-0.45);
  const savedNoticeRef = useRef<number | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const update = (patch: Partial<CharacterSkin>) => {
    const next = { ...skin, ...patch };
    onChange(next);
    setSavedToast(true);
    if (savedNoticeRef.current) window.clearTimeout(savedNoticeRef.current);
    savedNoticeRef.current = window.setTimeout(() => setSavedToast(false), 1400);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (autoSpin) {
        angleRef.current += dt * 0.55;
      }

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;

      // Clean tactical hangar grid background
      ctx.fillStyle = '#11161d';
      ctx.fillRect(0, 0, w, h);

      // Subtle concentric radar floor rings
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1;
      [60, 108, 156].forEach((r) => {
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Crosshairs
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();

      // Render exact in-game operator preview scaled up
      drawOperator(ctx, {
        x: w / 2,
        y: h / 2 + (previewPose === 'parachute' ? 14 : 0),
        angle: previewPose === 'parachute' ? 0 : angleRef.current,
        skin,
        weapon: previewWeapon,
        scale: previewPose === 'parachute' ? 2.1 : 3.25,
        dropping: previewPose === 'parachute',
        altitude: previewPose === 'parachute' ? 0.52 : 0,
        isLocal: true,
      });

      // Grounded callsign caption inside preview
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(skin.callsign || 'Striker', w / 2, h - 22);

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [skin, previewWeapon, previewPose, autoSpin]);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Character Skin Studio
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Customize your operator outfit, gear, weapon wrap, and parachute canopy. Changes sync live to every player in your match.
          </p>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          {savedToast && (
            <span className="flex items-center gap-1.5 text-xs text-amber-400 font-medium whitespace-nowrap">
              <Check className="w-3.5 h-3.5" /> Saved
            </span>
          )}
          <button
            onClick={onStartMatch}
            className="px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Drop With Skin
          </button>
        </div>
      </div>

      {/* Preset Operator Cards */}
      <div className="mt-7">
        <div className="text-xs font-medium text-slate-400 mb-3">Base Operator Presets</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {(Object.keys(SKIN_PRESETS) as BasePresetId[]).map((pid) => {
            const preset = SKIN_PRESETS[pid];
            const active = skin.presetId === pid;
            const src = SKIN_PORTRAITS[pid];
            return (
              <button
                key={pid}
                onClick={() => update({ ...preset.defaults })}
                className={`group text-left rounded-lg overflow-hidden transition-all cursor-pointer border ${
                  active
                    ? 'border-amber-500 bg-[#1a222d]'
                    : 'border-slate-800 bg-[#141a23] hover:border-slate-600'
                }`}
              >
                <div className="aspect-square w-full bg-[#10151c] overflow-hidden relative">
                  {!imgErrors[pid] ? (
                    <img
                      src={src}
                      alt={preset.name}
                      referrerPolicy="no-referrer"
                      onError={() => setImgErrors((prev) => ({ ...prev, [pid]: true }))}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-500 gap-2">
                      <Shield className="w-8 h-8" />
                      <span className="text-xs">{preset.name}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#10151c] via-[#10151c]/60 to-transparent" />
                </div>
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100 truncate">
                      {preset.name}
                    </span>
                    {active && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{preset.role}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Live Canvas Preview + Customization Controls */}
      <div className="grid lg:grid-cols-12 gap-6 mt-8 items-stretch">
        {/* Live Preview */}
        <div className="lg:col-span-5 flex flex-col rounded-lg border border-slate-800 bg-[#11161d] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800">
            <span className="text-sm font-medium text-slate-200">In-Game Preview</span>
            <div className="flex items-center gap-1 p-0.5 bg-[#0d1117] rounded-md">
              <button
                onClick={() => setPreviewPose('combat')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  previewPose === 'combat'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Combat
              </button>
              <button
                onClick={() => setPreviewPose('parachute')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  previewPose === 'parachute'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Parachute
              </button>
            </div>
          </div>

          <div className="relative flex-1 min-h-[340px]">
            <canvas ref={canvasRef} className="w-full h-full block" />
          </div>

          <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-800 bg-[#141a23]">
            <div className="flex items-center gap-1">
              {WEAPON_PREVIEW_LIST.map((w) => (
                <button
                  key={w.id}
                  onClick={() => setPreviewWeapon(w.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    previewWeapon === w.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100 bg-slate-800/60'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setAutoSpin((s) => !s)}
              className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
            >
              <RotateCw className={`w-3.5 h-3.5 ${autoSpin ? 'text-amber-400' : 'text-slate-500'}`} />
              {autoSpin ? 'Spin On' : 'Spin Off'}
            </button>
          </div>
        </div>

        {/* Customization Controls */}
        <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#141a23] p-6 space-y-6">
          {/* Callsign */}
          <div>
            <label htmlFor="callsign-input" className="block text-xs font-medium text-slate-400 mb-2">
              Callsign
            </label>
            <input
              id="callsign-input"
              type="text"
              maxLength={18}
              value={skin.callsign}
              onChange={(e) => update({ callsign: e.target.value })}
              placeholder="Enter operator name"
              className="w-full max-w-xs px-3.5 py-2 rounded-md bg-[#0d1117] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Colors */}
          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <div className="text-xs font-medium text-slate-400 mb-2.5">Suit Primary Color</div>
              <div className="flex flex-wrap gap-2">
                {PRIMARY_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => update({ primaryColor: hex })}
                    aria-label={`Primary color ${hex}`}
                    className={`w-8 h-8 rounded-md border-2 transition-transform cursor-pointer ${
                      skin.primaryColor === hex ? 'border-amber-400 scale-110' : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-400 mb-2.5">Armor Trim &amp; Visor</div>
              <div className="flex flex-wrap gap-2">
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => update({ accentColor: hex })}
                    aria-label={`Accent color ${hex}`}
                    className={`w-8 h-8 rounded-md border-2 transition-transform cursor-pointer ${
                      skin.accentColor === hex ? 'border-white scale-110' : 'border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Headgear & Backpack */}
          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <div className="text-xs font-medium text-slate-400 mb-2.5">Headgear</div>
              <div className="grid grid-cols-2 gap-2">
                {HEADGEAR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => update({ headgear: opt.id })}
                    className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                      skin.headgear === opt.id
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                        : 'bg-[#0d1117] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-400 mb-2.5">Backpack</div>
              <div className="grid grid-cols-2 gap-2">
                {BACKPACK_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => update({ backpack: opt.id })}
                    className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                      skin.backpack === opt.id
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                        : 'bg-[#0d1117] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Weapon Wrap */}
          <div>
            <div className="text-xs font-medium text-slate-400 mb-2.5">Weapon Wrap</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(WEAPON_WRAP_COLORS) as WeaponWrapStyle[]).map((wrapKey) => {
                const wrap = WEAPON_WRAP_COLORS[wrapKey];
                const active = skin.weaponWrap === wrapKey;
                return (
                  <button
                    key={wrapKey}
                    onClick={() => update({ weaponWrap: wrapKey })}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                        : 'bg-[#0d1117] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-sm border border-slate-600 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${wrap.body} 55%, ${wrap.trim} 55%)`,
                      }}
                    />
                    <span className="truncate">{wrap.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Parachute Canopy */}
          <div>
            <div className="text-xs font-medium text-slate-400 mb-2.5">Parachute Canopy</div>
            <div className="flex flex-wrap gap-2">
              {PARACHUTE_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  onClick={() => update({ parachuteColor: hex })}
                  aria-label={`Parachute color ${hex}`}
                  className={`w-9 h-6 rounded-sm border-2 transition-transform cursor-pointer ${
                    skin.parachuteColor === hex ? 'border-white scale-110' : 'border-slate-700 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
