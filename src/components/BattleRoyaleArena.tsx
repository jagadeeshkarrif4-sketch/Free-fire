import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Headphones,
  HeadphoneOff,
  LogOut,
  Mic,
  MicOff,
  Radio,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BulletEvent,
  ClientInput,
  DamageEvent,
  RoomMemberInfo,
  WeaponId,
  WEAPONS,
  WorldSnapshot,
} from '../shared/gameTypes';
import {
  CIRCLE_OBSTACLES,
  getIslandRadiusAtAngle,
  ISLAND_CENTER,
  ISLAND_POIS,
  ISLAND_ROADS,
  RECT_OBSTACLES,
  WORLD_SIZE,
} from '../shared/islandMap';
import { drawOperator } from '../game/skinRenderer';
import { soundEngine } from '../game/soundEngine';
import { VoiceStatus } from '../game/voiceManager';

interface VisualBullet extends BulletEvent {
  life: number;
  maxLife: number;
}

interface VisualDamage extends DamageEvent {
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface BattleRoyaleArenaProps {
  playerId: string;
  snapshot: WorldSnapshot | null;
  incomingBullets: BulletEvent[];
  incomingDamages: DamageEvent[];
  voice: VoiceStatus;
  members: RoomMemberInfo[];
  onSendInput: (input: ClientInput) => void;
  onJump: () => void;
  onSwitchWeapon: (w: WeaponId) => void;
  onReload: () => void;
  onGloo: () => void;
  onMedkit: () => void;
  onPickup: () => void;
  onPlayAgain: () => void;
  onExitLobby: () => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
}

export const BattleRoyaleArena: React.FC<BattleRoyaleArenaProps> = ({
  playerId,
  snapshot,
  incomingBullets,
  incomingDamages,
  voice,
  members,
  onSendInput,
  onJump,
  onSwitchWeapon,
  onReload,
  onGloo,
  onMedkit,
  onPickup,
  onPlayAgain,
  onExitLobby,
  onJoinVoice,
  onLeaveVoice,
  onToggleMute,
  onToggleDeafen,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef<WorldSnapshot | null>(snapshot);
  const bulletsRef = useRef<VisualBullet[]>([]);
  const damagesRef = useRef<VisualDamage[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const interpRef = useRef<Map<string, { x: number; y: number; angle: number }>>(new Map());
  const keysRef = useRef<Set<string>>(new Set());
  const mouseRef = useRef<{ x: number; y: number; down: boolean }>({ x: 0, y: 0, down: false });
  const shakeRef = useRef(0);
  const hitMarkerRef = useRef<{ life: number; headshot: boolean }>({ life: 0, headshot: false });
  const hurtFlashRef = useRef(0);
  const victoryPlayedRef = useRef(false);
  const [sfxMuted, setSfxMuted] = useState(soundEngine.muted);

  useEffect(() => {
    snapshotRef.current = snapshot;
    if (snapshot?.phase === 'ended' && snapshot.winnerId === playerId && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      soundEngine.playVictory();
    }
    if (snapshot?.phase !== 'ended') {
      victoryPlayedRef.current = false;
    }
  }, [snapshot, playerId]);

  useEffect(() => {
    if (incomingBullets.length === 0) return;
    const snap = snapshotRef.current;
    const me = snap?.players.find((p) => p.id === playerId);
    for (const b of incomingBullets) {
      bulletsRef.current.push({ ...b, life: 0.14, maxLife: 0.14 });
      // Spawn impact sparks
      const sparkCount = b.hitGloo ? 6 : b.isHeadshot ? 8 : 4;
      for (let i = 0; i < sparkCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 140;
        particlesRef.current.push({
          x: b.x2,
          y: b.y2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: b.isHeadshot ? 3.2 : 2.2,
          color: b.hitGloo ? '#38bdf8' : b.isHeadshot ? '#facc15' : '#e2e8f0',
          life: 0.25,
          maxLife: 0.25,
        });
      }
      if (me) {
        const dist = Math.hypot(b.x1 - me.x, b.y1 - me.y);
        if (dist < 1100) {
          const atten = b.ownerId === playerId ? 1 : Math.max(0.08, 1 - dist / 1100);
          soundEngine.playShot(b.weapon, atten);
        }
        if (b.ownerId === playerId && (b.weapon === 'shotgun' || b.weapon === 'sniper')) {
          shakeRef.current = Math.max(shakeRef.current, b.weapon === 'sniper' ? 7 : 5);
        }
      }
    }
  }, [incomingBullets, playerId]);

  useEffect(() => {
    if (incomingDamages.length === 0) return;
    for (const d of incomingDamages) {
      damagesRef.current.push({ ...d, life: 0.85, maxLife: 0.85 });
      if (d.attackerId === playerId && d.targetId !== playerId) {
        hitMarkerRef.current = { life: 0.18, headshot: d.headshot };
        soundEngine.playHit(d.headshot);
      }
      if (d.targetId === playerId) {
        hurtFlashRef.current = Math.min(0.85, hurtFlashRef.current + 0.35);
        shakeRef.current = Math.max(shakeRef.current, 5.5);
      }
    }
  }, [incomingDamages, playerId]);

  // Keyboard & mouse listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const k = e.key.toLowerCase();
      keysRef.current.add(k);

      if (k === ' ') {
        e.preventDefault();
        const me = snapshotRef.current?.players.find((p) => p.id === playerId);
        if (me?.dropping && me.altitude >= 1) onJump();
      } else if (k === '1') onSwitchWeapon('ar');
      else if (k === '2') onSwitchWeapon('smg');
      else if (k === '3') onSwitchWeapon('shotgun');
      else if (k === '4') onSwitchWeapon('sniper');
      else if (k === 'r') onReload();
      else if (k === 'q' || k === 'g') {
        soundEngine.playGlooDeploy();
        onGloo();
      } else if (k === 'e' || k === 'h') {
        soundEngine.playHeal();
        onMedkit();
      } else if (k === 'f') {
        const me = snapshotRef.current?.players.find((p) => p.id === playerId);
        if (me?.dropping && me.altitude >= 1) onJump();
        else onPickup();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
      mouseRef.current.down = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [playerId, onJump, onSwitchWeapon, onReload, onGloo, onMedkit, onPickup]);

  // Input sender loop (20 Hz)
  useEffect(() => {
    const id = window.setInterval(() => {
      const snap = snapshotRef.current;
      const canvas = canvasRef.current;
      if (!snap || !canvas || snap.phase === 'ended') return;

      const keys = keysRef.current;
      let mx = 0;
      let my = 0;
      if (keys.has('w') || keys.has('arrowup')) my -= 1;
      if (keys.has('s') || keys.has('arrowdown')) my += 1;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;

      const rect = canvas.getBoundingClientRect();
      const angle = Math.atan2(mouseRef.current.y - rect.height / 2, mouseRef.current.x - rect.width / 2);

      onSendInput({
        mx,
        my,
        angle,
        firing: mouseRef.current.down,
        sprint: keys.has('shift'),
      });
    }, 50);
    return () => clearInterval(id);
  }, [onSendInput]);

  // Main 60 FPS Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const drawMinimap = (snap: WorldSnapshot, focusX: number, focusY: number) => {
      const mm = minimapRef.current;
      if (!mm) return;
      const mctx = mm.getContext('2d');
      if (!mctx) return;
      const size = 148;
      const dpr = window.devicePixelRatio || 1;
      if (mm.width !== size * dpr) {
        mm.width = size * dpr;
        mm.height = size * dpr;
      }
      mctx.save();
      mctx.scale(dpr, dpr);
      const s = size / WORLD_SIZE;

      mctx.clearRect(0, 0, size, size);
      mctx.beginPath();
      mctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
      mctx.clip();

      // Ocean
      mctx.fillStyle = '#0c4a6e';
      mctx.fillRect(0, 0, size, size);

      // Island land
      mctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const ang = (Math.PI * 2 * i) / 48;
        const r = getIslandRadiusAtAngle(ang);
        const px = (ISLAND_CENTER + Math.cos(ang) * r) * s;
        const py = (ISLAND_CENTER + Math.sin(ang) * r) * s;
        if (i === 0) mctx.moveTo(px, py);
        else mctx.lineTo(px, py);
      }
      mctx.closePath();
      mctx.fillStyle = '#536f41';
      mctx.fill();

      // Roads
      mctx.strokeStyle = 'rgba(214, 190, 138, 0.55)';
      mctx.lineWidth = 1.6;
      for (const road of ISLAND_ROADS) {
        mctx.beginPath();
        mctx.moveTo(road.x1 * s, road.y1 * s);
        mctx.lineTo(road.x2 * s, road.y2 * s);
        mctx.stroke();
      }

      // Buildings
      mctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
      for (const r of RECT_OBSTACLES) {
        mctx.fillRect(r.x * s, r.y * s, Math.max(1.5, r.w * s), Math.max(1.5, r.h * s));
      }

      // Target safe zone
      mctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      mctx.lineWidth = 1;
      mctx.setLineDash([3, 3]);
      mctx.beginPath();
      mctx.arc(snap.zone.targetX * s, snap.zone.targetY * s, Math.max(0, snap.zone.targetRadius * s), 0, Math.PI * 2);
      mctx.stroke();
      mctx.setLineDash([]);

      // Active storm circle
      mctx.strokeStyle = '#fb923c';
      mctx.lineWidth = 1.6;
      mctx.beginPath();
      mctx.arc(snap.zone.x * s, snap.zone.y * s, Math.max(0, snap.zone.radius * s), 0, Math.PI * 2);
      mctx.stroke();

      // Air drops
      for (const item of snap.loot) {
        if (!item.isAirDrop) continue;
        mctx.fillStyle = '#facc15';
        mctx.fillRect(item.x * s - 2.5, item.y * s - 2.5, 5, 5);
      }

      // Gunfire blips (brief reveal)
      for (const b of bulletsRef.current) {
        if (b.ownerId === playerId) continue;
        mctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
        mctx.beginPath();
        mctx.arc(b.x1 * s, b.y1 * s, 2.2, 0, Math.PI * 2);
        mctx.fill();
      }

      // Plane icon
      if (snap.plane?.active) {
        mctx.save();
        mctx.translate(snap.plane.x * s, snap.plane.y * s);
        mctx.rotate(snap.plane.angle);
        mctx.fillStyle = '#f8fafc';
        mctx.beginPath();
        mctx.moveTo(6, 0);
        mctx.lineTo(-4, -4);
        mctx.lineTo(-4, 4);
        mctx.closePath();
        mctx.fill();
        mctx.restore();
      }

      // Player dot
      mctx.fillStyle = '#f59e0b';
      mctx.strokeStyle = '#0f172a';
      mctx.lineWidth = 1.5;
      mctx.beginPath();
      mctx.arc(focusX * s, focusY * s, 4, 0, Math.PI * 2);
      mctx.fill();
      mctx.stroke();

      mctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const vw = rect.width;
      const vh = rect.height;

      const snap = snapshotRef.current;
      if (!snap) {
        ctx.fillStyle = '#0d1117';
        ctx.fillRect(0, 0, vw, vh);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 16px "DM Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Connecting to island server...', vw / 2, vh / 2);
        ctx.restore();
        rafId = requestAnimationFrame(render);
        return;
      }

      // Smooth player interpolation
      const smooth = Math.min(1, dt * 16);
      for (const p of snap.players) {
        const prev = interpRef.current.get(p.id);
        if (!prev) {
          interpRef.current.set(p.id, { x: p.x, y: p.y, angle: p.angle });
        } else {
          prev.x += (p.x - prev.x) * smooth;
          prev.y += (p.y - prev.y) * smooth;
          let da = p.angle - prev.angle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          prev.angle += da * smooth;
        }
      }

      // Camera target
      const me = snap.players.find((p) => p.id === playerId);
      const fallbackAlive = snap.players.find((p) => p.alive);
      const camEntity = me?.alive ? me : fallbackAlive || me;
      const camInterp = camEntity ? interpRef.current.get(camEntity.id) : null;
      const focusX = camInterp?.x ?? ISLAND_CENTER;
      const focusY = camInterp?.y ?? ISLAND_CENTER;

      // Subtle screen shake decay
      shakeRef.current = Math.max(0, shakeRef.current - dt * 24);
      const sx = (Math.random() - 0.5) * shakeRef.current * 2;
      const sy = (Math.random() - 0.5) * shakeRef.current * 2;

      const camX = focusX - vw / 2 + sx;
      const camY = focusY - vh / 2 + sy;

      // Ocean background
      ctx.fillStyle = '#0c5c7a';
      ctx.fillRect(0, 0, vw, vh);

      ctx.save();
      ctx.translate(-camX, -camY);

      // Animated subtle ocean ripple rings near coast
      const wavePulse = Math.sin(now * 0.0018) * 6;
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const ang = (Math.PI * 2 * i) / 96;
        const r = getIslandRadiusAtAngle(ang) + 46 + wavePulse;
        const px = ISLAND_CENTER + Math.cos(ang) * r;
        const py = ISLAND_CENTER + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#0e7fa0';
      ctx.fill();

      // White foam surf line
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const ang = (Math.PI * 2 * i) / 96;
        const r = getIslandRadiusAtAngle(ang) + 12 + wavePulse * 0.5;
        const px = ISLAND_CENTER + Math.cos(ang) * r;
        const py = ISLAND_CENTER + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.fill();

      // Sandy beach
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const ang = (Math.PI * 2 * i) / 96;
        const r = getIslandRadiusAtAngle(ang);
        const px = ISLAND_CENTER + Math.cos(ang) * r;
        const py = ISLAND_CENTER + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#dfd0a8';
      ctx.fill();

      // Lush tropical grass terrain
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const ang = (Math.PI * 2 * i) / 96;
        const r = getIslandRadiusAtAngle(ang) - 48;
        const px = ISLAND_CENTER + Math.cos(ang) * r;
        const py = ISLAND_CENTER + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#62824b';
      ctx.fill();

      // Subtle terrain grid texture lines (gives sense of speed & movement)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      const startX = Math.max(0, Math.floor(camX / 120) * 120);
      const endX = Math.min(WORLD_SIZE, camX + vw + 120);
      const startY = Math.max(0, Math.floor(camY / 120) * 120);
      const endY = Math.min(WORLD_SIZE, camY + vh + 120);
      for (let gx = startX; gx <= endX; gx += 120) {
        ctx.beginPath();
        ctx.moveTo(gx, startY);
        ctx.lineTo(gx, endY);
        ctx.stroke();
      }
      for (let gy = startY; gy <= endY; gy += 120) {
        ctx.beginPath();
        ctx.moveTo(startX, gy);
        ctx.lineTo(endX, gy);
        ctx.stroke();
      }

      // Dirt supply roads
      ctx.lineCap = 'round';
      for (const road of ISLAND_ROADS) {
        ctx.strokeStyle = '#927b5b';
        ctx.lineWidth = road.width + 6;
        ctx.beginPath();
        ctx.moveTo(road.x1, road.y1);
        ctx.lineTo(road.x2, road.y2);
        ctx.stroke();

        ctx.strokeStyle = '#b9a17f';
        ctx.lineWidth = road.width;
        ctx.beginPath();
        ctx.moveTo(road.x1, road.y1);
        ctx.lineTo(road.x2, road.y2);
        ctx.stroke();
      }

      // Subtle POI ground name plates
      ctx.font = '700 18px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      for (const poi of ISLAND_POIS) {
        ctx.fillText(poi.name.toUpperCase(), poi.x, poi.y);
      }

      // Loot items on ground
      for (const item of snap.loot) {
        if (item.x < camX - 40 || item.x > camX + vw + 40 || item.y < camY - 40 || item.y > camY + vh + 40) continue;
        ctx.save();
        ctx.translate(item.x, item.y);

        const glow = item.isAirDrop ? 'rgba(250, 204, 21, 0.35)' : 'rgba(255, 255, 255, 0.2)';
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, item.isAirDrop ? 20 : 14, 0, Math.PI * 2);
        ctx.fill();

        if (item.kind === 'medkit') {
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-9, -9, 18, 18, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-2.5, -6, 5, 12);
          ctx.fillRect(-6, -2.5, 12, 5);
        } else if (item.kind === 'gloo') {
          ctx.fillStyle = '#0ea5e9';
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 9, Math.PI * 0.9, Math.PI * 2.1);
          ctx.lineTo(0, 7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (item.kind === 'armor') {
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(9, -5);
          ctx.lineTo(7, 6);
          ctx.lineTo(0, 10);
          ctx.lineTo(-7, 6);
          ctx.lineTo(-9, -5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (item.kind === 'weapon' && item.weaponId) {
          const def = WEAPONS[item.weaponId];
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = def.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-13, -7, 26, 14, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 8px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(def.shortName.slice(0, 5), 0, 0.5);
        }
        ctx.restore();
      }

      // Rocks & tree trunks (collision layer)
      for (const c of CIRCLE_OBSTACLES) {
        if (c.x < camX - 80 || c.x > camX + vw + 80 || c.y < camY - 80 || c.y > camY + vh + 80) continue;
        if (c.kind === 'rock') {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
          ctx.beginPath();
          ctx.ellipse(c.x + 5, c.y + 7, c.r + 1, c.r * 0.9, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#78716c';
          ctx.strokeStyle = '#44403c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#a8a29e';
          ctx.beginPath();
          ctx.arc(c.x - c.r * 0.25, c.y - c.r * 0.25, c.r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#5c4033';
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Buildings, containers, walls
      for (const r of RECT_OBSTACLES) {
        if (r.x + r.w < camX - 40 || r.x > camX + vw + 40 || r.y + r.h < camY - 40 || r.y > camY + vh + 40) continue;

        // Building drop shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
        ctx.fillRect(r.x + 10, r.y + 12, r.w, r.h);

        // Walls & roof
        ctx.fillStyle = r.color;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = r.roofColor;
        ctx.fillRect(r.x + 5, r.y + 5, Math.max(0, r.w - 10), Math.max(0, r.h - 10));

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.lineWidth = 2;
        ctx.strokeRect(r.x, r.y, r.w, r.h);

        // Shipping container ridges
        if (r.kind === 'container') {
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.lineWidth = 2;
          if (r.w > r.h) {
            for (let rx = r.x + 10; rx < r.x + r.w - 6; rx += 10) {
              ctx.beginPath();
              ctx.moveTo(rx, r.y + 3);
              ctx.lineTo(rx, r.y + r.h - 3);
              ctx.stroke();
            }
          } else {
            for (let ry = r.y + 10; ry < r.y + r.h - 6; ry += 10) {
              ctx.beginPath();
              ctx.moveTo(r.x + 3, ry);
              ctx.lineTo(r.x + r.w - 3, ry);
              ctx.stroke();
            }
          }
        }
      }

      // Gloo Walls (signature tactical curved ice shield!)
      for (const g of snap.glooWalls) {
        const hpRatio = Math.max(0, g.hp / g.maxHp);
        ctx.save();
        ctx.translate(g.x, g.y);
        // Outer glow
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, g.radius, g.angle - g.arc / 2, g.angle + g.arc / 2);
        ctx.stroke();

        // Solid shield wall
        ctx.strokeStyle = hpRatio > 0.4 ? '#0284c7' : '#ef4444';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, g.radius, g.angle - g.arc / 2, g.angle + g.arc / 2);
        ctx.stroke();

        // Bright highlight ridge
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, g.radius + 1.5, g.angle - g.arc / 2, g.angle + g.arc / 2);
        ctx.stroke();
        ctx.restore();
      }

      // Bullet tracer lines
      for (let i = bulletsRef.current.length - 1; i >= 0; i--) {
        const b = bulletsRef.current[i];
        b.life -= dt;
        if (b.life <= 0) {
          bulletsRef.current.splice(i, 1);
          continue;
        }
        const alpha = b.life / b.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.weapon === 'sniper' ? 3.5 : b.weapon === 'shotgun' ? 2 : 2.3;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();

        // Muzzle flash
        if (alpha > 0.65) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(b.x1, b.y1, b.weapon === 'shotgun' ? 9 : 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Guide line toward safe zone if outside next circle
      if (me?.alive && !me.dropping) {
        const dTarget = Math.hypot(me.x - snap.zone.targetX, me.y - snap.zone.targetY);
        if (dTarget > snap.zone.targetRadius) {
          const ang = Math.atan2(snap.zone.targetY - me.y, snap.zone.targetX - me.x);
          const edgeX = snap.zone.targetX - Math.cos(ang) * snap.zone.targetRadius;
          const edgeY = snap.zone.targetY - Math.sin(ang) * snap.zone.targetRadius;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.moveTo(me.x, me.y);
          ctx.lineTo(edgeX, edgeY);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Combatants (grounded first, then dropping on top!)
      const grounded = snap.players.filter((p) => p.alive && !p.dropping);
      const airborne = snap.players.filter((p) => p.alive && p.dropping && p.altitude < 1);

      for (const p of [...grounded, ...airborne]) {
        const interp = interpRef.current.get(p.id) || { x: p.x, y: p.y, angle: p.angle };
        const isLocal = p.id === playerId;
        drawOperator(ctx, {
          x: interp.x,
          y: interp.y,
          angle: interp.angle,
          skin: p.skin,
          weapon: p.weapon,
          hitFlash: p.hitFlash,
          dropping: p.dropping,
          altitude: p.altitude,
          isLocal,
          speaking: p.speaking,
          healing: p.healing,
          reloading: p.reloading,
        });

        // Overhead callsign + compact enemy HP bar
        ctx.save();
        ctx.translate(interp.x, interp.y - (p.dropping ? 46 : 30));
        ctx.font = '600 11px "DM Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isLocal ? '#fde68a' : '#f8fafc';
        ctx.fillText(p.name, 0, -6);

        if (!isLocal && !p.dropping) {
          const bw = 34;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fillRect(-bw / 2, -2, bw, 4);
          ctx.fillStyle = p.hp > 40 ? '#ef4444' : '#f97316';
          ctx.fillRect(-bw / 2, -2, bw * Math.max(0, p.hp / p.maxHp), 4);
        }
        ctx.restore();
      }

      // Tree canopies rendered over players (semi-transparent when player is underneath)
      const sway = Math.sin(now * 0.0014) * 2.2;
      for (const c of CIRCLE_OBSTACLES) {
        if (!c.canopyR) continue;
        if (c.x < camX - 90 || c.x > camX + vw + 90 || c.y < camY - 90 || c.y > camY + vh + 90) continue;
        const under = me ? Math.hypot(me.x - c.x, me.y - c.y) < c.canopyR + 24 : false;
        ctx.save();
        ctx.globalAlpha = under ? 0.42 : 0.92;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.beginPath();
        ctx.arc(c.x + 8, c.y + 10, c.canopyR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = c.kind === 'palm' ? '#4d7c0f' : '#2d4c2b';
        ctx.beginPath();
        ctx.arc(c.x + sway, c.y, c.canopyR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = c.kind === 'palm' ? '#65a30d' : '#3f6a37';
        ctx.beginPath();
        ctx.arc(c.x - 5 + sway, c.y - 5, c.canopyR * 0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Drop plane overhead
      if (snap.plane?.active) {
        ctx.save();
        ctx.translate(snap.plane.x, snap.plane.y);
        ctx.rotate(snap.plane.angle);
        // Plane shadow
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.moveTo(46, 56);
        ctx.lineTo(-42, 22);
        ctx.lineTo(-42, 90);
        ctx.closePath();
        ctx.fill();

        // Fuselage
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-48, -11, 96, 22, 10);
        ctx.fill();
        ctx.stroke();

        // Wings
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(10, -10);
        ctx.lineTo(-16, -68);
        ctx.lineTo(-32, -68);
        ctx.lineTo(-18, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(10, 10);
        ctx.lineTo(-16, 68);
        ctx.lineTo(-32, 68);
        ctx.lineTo(-18, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Tailfin + stripe
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-38, -8, 10, 16);
        ctx.restore();
      }

      // Particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        ctx.save();
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating damage numbers
      for (let i = damagesRef.current.length - 1; i >= 0; i--) {
        const d = damagesRef.current[i];
        d.life -= dt;
        if (d.life <= 0) {
          damagesRef.current.splice(i, 1);
          continue;
        }
        const progress = 1 - d.life / d.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - progress * progress);
        ctx.font = d.headshot
          ? '800 19px "Barlow Condensed", sans-serif'
          : '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(String(d.amount), d.x + 1, d.y - progress * 34 + 1);
        ctx.fillStyle = d.headshot ? '#facc15' : d.targetId === playerId ? '#f87171' : '#ffffff';
        ctx.fillText(String(d.amount), d.x, d.y - progress * 34);
        ctx.restore();
      }

      // Safe zone wall (outer danger tint using even-odd fill)
      ctx.save();
      ctx.beginPath();
      ctx.rect(-1500, -1500, WORLD_SIZE + 3000, WORLD_SIZE + 3000);
      ctx.arc(snap.zone.x, snap.zone.y, Math.max(1, snap.zone.radius), 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(234, 88, 12, 0.24)';
      ctx.fill('evenodd');

      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(snap.zone.x, snap.zone.y, Math.max(1, snap.zone.radius), 0, Math.PI * 2);
      ctx.stroke();

      // Next safe zone white dashed circle
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(snap.zone.targetX, snap.zone.targetY, Math.max(0, snap.zone.targetRadius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // end camera transform

      // Hurt vignette flash
      if (hurtFlashRef.current > 0) {
        hurtFlashRef.current = Math.max(0, hurtFlashRef.current - dt * 1.6);
        const grad = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.28, vw / 2, vh / 2, Math.max(vw, vh) * 0.68);
        grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
        grad.addColorStop(1, `rgba(220, 38, 38, ${hurtFlashRef.current * 0.6})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, vw, vh);
      }

      // Dynamic hit marker on mouse crosshair
      if (hitMarkerRef.current.life > 0) {
        hitMarkerRef.current.life -= dt;
        ctx.save();
        ctx.translate(mouseRef.current.x, mouseRef.current.y);
        ctx.strokeStyle = hitMarkerRef.current.headshot ? '#facc15' : '#ffffff';
        ctx.lineWidth = 2.2;
        const o = 5;
        const l = 12;
        ctx.beginPath();
        ctx.moveTo(-l, -l); ctx.lineTo(-o, -o);
        ctx.moveTo(l, -l); ctx.lineTo(o, -o);
        ctx.moveTo(-l, l); ctx.lineTo(-o, o);
        ctx.moveTo(l, l); ctx.lineTo(o, o);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      drawMinimap(snap, focusX, focusY);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [playerId]);

  const me = snapshot?.players.find((p) => p.id === playerId);
  const myWeapon = me ? WEAPONS[me.weapon] : WEAPONS.ar;
  const activeVoiceMembers = members.filter((m) => m.inVoice);

  const toggleSfx = () => {
    soundEngine.muted = !soundEngine.muted;
    setSfxMuted(soundEngine.muted);
  };

  return (
    <div className="fixed inset-0 bg-[#0d1117] select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        className="w-full h-full block cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          mouseRef.current.x = e.clientX - rect.left;
          mouseRef.current.y = e.clientY - rect.top;
        }}
        onMouseDown={(e) => {
          if (e.button === 0) mouseRef.current.down = true;
        }}
        onMouseUp={() => {
          mouseRef.current.down = false;
        }}
        onMouseLeave={() => {
          mouseRef.current.down = false;
        }}
      />

      {/* Top-Left: Match Counters & Exit */}
      <div className="fixed top-4 left-4 flex items-center gap-3">
        <div className="bg-[#0d1117]/82 backdrop-blur-sm border border-slate-700/80 rounded-md px-3.5 py-2 flex items-center gap-4 text-xs">
          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-400">Alive</span>
            <span className="font-mono font-semibold text-base text-amber-400 tabular-nums">
              {snapshot?.aliveCount ?? 0}
            </span>
          </div>
          <span className="text-slate-700">/</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-400">Kills</span>
            <span className="font-mono font-semibold text-base text-slate-100 tabular-nums">
              {me?.kills ?? 0}
            </span>
          </div>
          <span className="text-slate-700">/</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-400">Zone {snapshot?.zone.phase ?? 1}</span>
            <span className="font-mono font-semibold text-sm text-orange-300 tabular-nums">
              {Math.max(0, Math.ceil(snapshot?.zone.timer ?? 0))}s
            </span>
          </div>
        </div>

        <button
          onClick={onExitLobby}
          className="px-3 py-2 bg-[#0d1117]/82 hover:bg-slate-800 border border-slate-700/80 rounded-md text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Lobby
        </button>
      </div>

      {/* Top-Right: Minimap & Kill Feed */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5 pointer-events-none">
        <div className="w-[152px] h-[152px] rounded-full border-2 border-slate-700/90 bg-[#0d1117] overflow-hidden shadow-xl">
          <canvas ref={minimapRef} className="w-[148px] h-[148px] block m-[0px]" />
        </div>

        {snapshot && snapshot.killFeed.length > 0 && (
          <div className="space-y-1 max-w-[240px]">
            {snapshot.killFeed.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className="bg-[#0d1117]/78 border border-slate-800 rounded px-2.5 py-1 text-[11px] text-slate-200 flex items-center justify-end gap-1.5"
              >
                <span className="font-semibold text-amber-300 truncate">{entry.killerName}</span>
                <span className="text-slate-500">
                  {entry.weapon === 'zone' ? 'zone' : WEAPONS[entry.weapon].shortName}
                </span>
                <span className="text-slate-300 truncate">{entry.victimName}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Drop Plane Prompt */}
      {me?.alive && me.dropping && me.altitude >= 1 && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2.5 bg-[#0d1117]/88 border border-amber-500/60 rounded-lg px-6 py-4">
          <div className="text-sm font-medium text-slate-100">
            Plane airborne over island · Press <span className="font-mono text-amber-400">Space</span> to drop
          </div>
          <button
            onClick={onJump}
            className="px-6 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-md transition-colors cursor-pointer"
          >
            Jump Now
          </button>
        </div>
      )}

      {/* Bottom-Left: Compact Voice Chat Dock */}
      <div className="fixed bottom-4 left-4 flex flex-col gap-1.5">
        {activeVoiceMembers.length > 0 && (
          <div className="flex flex-wrap gap-1.5 max-w-[260px]">
            {activeVoiceMembers.map((m) => (
              <div
                key={m.id}
                className={`px-2 py-0.5 rounded text-[11px] border ${
                  m.speaking
                    ? 'bg-emerald-950/85 border-emerald-500 text-emerald-200'
                    : 'bg-[#0d1117]/80 border-slate-700 text-slate-300'
                }`}
              >
                {m.name} {m.muted ? '(Muted)' : m.speaking ? '· Talking' : ''}
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1.5 bg-[#0d1117]/84 backdrop-blur-sm border border-slate-700/80 rounded-md p-1.5">
          {!voice.inVoice ? (
            <button
              onClick={onJoinVoice}
              className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" />
              Join Voice
            </button>
          ) : (
            <>
              <button
                onClick={onToggleMute}
                title={voice.muted ? 'Unmute Mic' : 'Mute Mic'}
                className={`px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1 cursor-pointer ${
                  voice.muted ? 'bg-red-600 text-white' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
              >
                {voice.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {voice.muted ? 'Muted' : 'Mic On'}
              </button>
              <button
                onClick={onLeaveVoice}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-red-900 text-slate-200 text-xs cursor-pointer"
              >
                Leave
              </button>
            </>
          )}
          <button
            onClick={onToggleDeafen}
            title="Toggle Deafen"
            className={`p-1.5 rounded cursor-pointer ${
              voice.deafened ? 'bg-red-700 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {voice.deafened ? <HeadphoneOff className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={toggleSfx}
            title="Toggle Game Audio"
            className="p-1.5 rounded bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Bottom-Center: Health, Armor, Weapons, Gloo Wall, Medkit */}
      {me && me.alive && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
          {/* Health & Armor Bars */}
          <div className="w-[300px] sm:w-[340px] bg-[#0d1117]/84 backdrop-blur-sm border border-slate-700/80 rounded-md px-3.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-sky-300 flex items-center gap-1">
                <Shield className="w-3 h-3" /> {me.armor}/{me.maxArmor}
              </span>
              <span className="text-slate-100 font-semibold">
                HP {me.hp}/{me.maxHp}
              </span>
              <span className="text-amber-300">
                {me.reloading ? 'Reloading...' : `${me.ammo[me.weapon]}/${myWeapon.magSize}`}
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${Math.max(0, (me.armor / me.maxArmor) * 100)}%` }}
              />
            </div>
            <div className="h-2.5 w-full bg-slate-800 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  me.hp > 40 ? 'bg-emerald-500' : 'bg-red-500'
                }`}
                style={{ width: `${Math.max(0, (me.hp / me.maxHp) * 100)}%` }}
              />
            </div>
          </div>

          {/* Weapon Slots + Gloo Wall + Medkit */}
          <div className="flex items-center gap-1.5">
            {(['ar', 'smg', 'shotgun', 'sniper'] as WeaponId[]).map((wid, idx) => {
              const owned = me.ownedWeapons.includes(wid);
              const active = me.weapon === wid;
              return (
                <button
                  key={wid}
                  disabled={!owned}
                  onClick={() => onSwitchWeapon(wid)}
                  className={`px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                      : 'bg-[#0d1117]/84 border-slate-700 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <span className="font-mono text-[10px] mr-1 opacity-75">{idx + 1}</span>
                  {WEAPONS[wid].shortName}
                </button>
              );
            })}

            <button
              onClick={() => {
                soundEngine.playGlooDeploy();
                onGloo();
              }}
              disabled={me.glooWalls <= 0}
              className="px-2.5 py-1.5 rounded-md border border-sky-700 bg-sky-950/80 hover:bg-sky-900 text-sky-200 text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-35"
            >
              <span className="font-mono text-[10px] mr-1">Q</span>Gloo {me.glooWalls}
            </button>

            <button
              onClick={() => {
                soundEngine.playHeal();
                onMedkit();
              }}
              disabled={me.medkits <= 0 || me.hp >= me.maxHp}
              className="px-2.5 py-1.5 rounded-md border border-emerald-700 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-35"
            >
              <span className="font-mono text-[10px] mr-1">E</span>Med {me.medkits}
            </button>
          </div>
        </div>
      )}

      {/* Eliminated / Spectating Banner */}
      {me && !me.alive && snapshot?.phase !== 'ended' && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#0d1117]/92 border border-red-700 rounded-lg px-6 py-4 flex items-center gap-5">
          <div>
            <div className="text-lg font-bold text-red-400" style={{ fontFamily: 'var(--font-display)' }}>
              Eliminated · Rank #{snapshot ? snapshot.aliveCount + 1 : 2}
            </div>
            <div className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
              Kills {me.kills} · Damage {me.damageDealt}
            </div>
          </div>
          <button
            onClick={onPlayAgain}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
          >
            New Match
          </button>
        </div>
      )}

      {/* Match Ended / Victory Screen */}
      {snapshot?.phase === 'ended' && (
        <div className="fixed inset-0 bg-[#0d1117]/78 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#141a23] p-8 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-500/15 text-amber-400 mb-3">
              <Crosshair className="w-6 h-6" />
            </div>
            <h2
              className={`text-4xl font-extrabold tracking-tight ${
                snapshot.winnerId === playerId ? 'text-amber-400' : 'text-slate-100'
              }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {snapshot.winnerId === playerId ? 'Victory Royale' : 'Match Complete'}
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Winner: <span className="text-slate-100 font-semibold">{snapshot.winnerName}</span>
            </p>

            <div className="grid grid-cols-3 gap-3 mt-6 py-4 border-y border-slate-800 font-mono tabular-nums">
              <div>
                <div className="text-xs text-slate-400">Kills</div>
                <div className="text-2xl font-bold text-slate-100 mt-0.5">{me?.kills ?? 0}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Damage</div>
                <div className="text-2xl font-bold text-amber-400 mt-0.5">{me?.damageDealt ?? 0}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Time</div>
                <div className="text-2xl font-bold text-slate-100 mt-0.5">{snapshot.elapsedSec}s</div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 mt-6">
              <button
                onClick={onPlayAgain}
                className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-md transition-colors cursor-pointer"
              >
                Play Again
              </button>
              <button
                onClick={onExitLobby}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm rounded-md transition-colors cursor-pointer"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
