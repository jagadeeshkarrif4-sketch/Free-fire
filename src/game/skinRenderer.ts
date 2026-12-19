import { CharacterSkin, WEAPON_WRAP_COLORS, WeaponId } from '../shared/gameTypes';

export interface DrawOperatorOptions {
  x: number;
  y: number;
  angle: number;
  skin: CharacterSkin;
  weapon: WeaponId;
  scale?: number;
  hitFlash?: number;
  dropping?: boolean;
  altitude?: number;
  isLocal?: boolean;
  speaking?: boolean;
  healing?: boolean;
  reloading?: boolean;
}

export function drawOperator(ctx: CanvasRenderingContext2D, opts: DrawOperatorOptions) {
  const {
    x,
    y,
    angle,
    skin,
    weapon,
    scale = 1,
    hitFlash = 0,
    dropping = false,
    altitude = 0,
    isLocal = false,
    speaking = false,
    healing = false,
    reloading = false,
  } = opts;

  ctx.save();
  ctx.translate(x, y);

  // Drop altitude visual scaling
  const altScale = dropping ? 1 + altitude * 0.8 : 1;
  ctx.scale(scale * altScale, scale * altScale);

  // Contact shadow
  ctx.save();
  const shadowOffset = dropping ? 16 + altitude * 28 : 4;
  ctx.fillStyle = dropping ? 'rgba(15, 23, 42, 0.22)' : 'rgba(15, 23, 42, 0.34)';
  ctx.beginPath();
  ctx.ellipse(shadowOffset * 0.5, shadowOffset, 15, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle local player ring or speaking ring
  if (isLocal || speaking) {
    ctx.save();
    ctx.strokeStyle = speaking ? '#22c55e' : 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = speaking ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, speaking ? 23 : 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Healing aura ring
  if (healing) {
    ctx.save();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.rotate(angle);

  // Backpack (behind shoulders)
  if (skin.backpack === 'wings') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.lineTo(-22, -20);
    ctx.lineTo(-16, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, 14);
    ctx.lineTo(-22, 20);
    ctx.lineTo(-16, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (skin.backpack === 'recon') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-18, -9, 10, 18, 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(-15, -9);
    ctx.lineTo(-18, -19);
    ctx.stroke();
  } else if (skin.backpack === 'rig') {
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.roundRect(-16, -11, 8, 9, 2);
    ctx.roundRect(-16, 2, 8, 9, 2);
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-15, -8, 2, 3);
    ctx.fillRect(-15, 5, 2, 3);
  } else {
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.roundRect(-16, -8.5, 9, 17, 3);
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-14, -5, 2, 10);
  }

  // Shoulders / Tactical Jacket torso
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : skin.primaryColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-1, 0, 11.5, 15.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Armor shoulder trim
  ctx.fillStyle = skin.accentColor;
  ctx.beginPath();
  ctx.roundRect(-6, -14.5, 8, 4.5, 2);
  ctx.roundRect(-6, 10, 8, 4.5, 2);
  ctx.fill();

  // Arms holding weapon
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : skin.primaryColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(2, -13, 12, 5.5, 2.5);
  ctx.roundRect(2, 6, 14, 5.5, 2.5);
  ctx.fill();
  ctx.stroke();

  // Hands
  ctx.fillStyle = skin.skinTone;
  ctx.beginPath();
  ctx.arc(14, -7.5, 3, 0, Math.PI * 2);
  ctx.arc(16, 8, 3, 0, Math.PI * 2);
  ctx.fill();

  // Weapon (skinned!)
  const wrap = WEAPON_WRAP_COLORS[skin.weaponWrap] || WEAPON_WRAP_COLORS.steel;
  ctx.save();
  ctx.translate(10, 4);
  if (reloading) {
    ctx.rotate(-0.35);
  }
  const gunLen = weapon === 'sniper' ? 28 : weapon === 'ar' ? 21 : weapon === 'shotgun' ? 18 : 14;
  const gunWidth = weapon === 'shotgun' ? 4.8 : weapon === 'sniper' ? 3.4 : 4;
  ctx.fillStyle = wrap.body;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-2, -gunWidth / 2, gunLen, gunWidth, 1);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = wrap.trim;
  ctx.fillRect(3, -gunWidth / 2 + 0.6, gunLen * 0.45, gunWidth * 0.42);
  if (weapon === 'sniper') {
    // Scope
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(4, -3.2, 8, 2.2);
  }
  ctx.restore();

  // Head
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : skin.skinTone;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(1, 0, 9.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Headgear style
  if (skin.headgear === 'helmet') {
    ctx.fillStyle = '#272f3b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 9.8, 0.75 * Math.PI, -0.75 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Visor goggles
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.roundRect(6.5, -5.8, 4.2, 11.6, 2);
    ctx.fill();
  } else if (skin.headgear === 'hood') {
    ctx.fillStyle = skin.primaryColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-1.5, 0, 10.6, Math.PI * 0.35, Math.PI * 1.65);
    ctx.lineTo(5, -6.5);
    ctx.lineTo(5, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(5.5, -5, 3, 10);
  } else if (skin.headgear === 'visor') {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(-1, 0, 9, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.roundRect(5.8, -6.5, 4.5, 13, 2);
    ctx.fill();
  } else if (skin.headgear === 'bandana') {
    ctx.fillStyle = skin.primaryColor;
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tails
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.lineTo(-17, -7);
    ctx.lineTo(-13, 0);
    ctx.lineTo(-16, 6);
    ctx.lineTo(-8, 2);
    ctx.closePath();
    ctx.fill();
  } else if (skin.headgear === 'boonie') {
    ctx.fillStyle = '#4d5d38';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Clean tactical hair tuft
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(-1, 0, 8.8, Math.PI * 0.55, Math.PI * 1.45);
    ctx.fill();
  }

  // Parachute canopy rendered above operator while dropping
  if (dropping && altitude < 0.99 && altitude > 0.02) {
    ctx.save();
    ctx.rotate(-angle); // Keep canopy horizontal visually
    const canopyScale = 0.85 + altitude * 0.55;
    ctx.scale(canopyScale, canopyScale);
    ctx.fillStyle = skin.parachuteColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-34, -22, 68, 26, 12);
    ctx.fill();
    ctx.stroke();
    // Accent stripes
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-16, -21, 10, 24);
    ctx.fillRect(6, -21, 10, 24);
    // Rigging cords
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-26, 4);
    ctx.lineTo(-4, 0);
    ctx.moveTo(26, 4);
    ctx.lineTo(4, 0);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
