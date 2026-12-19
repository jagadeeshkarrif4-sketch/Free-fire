import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  BulletEvent,
  CharacterSkin,
  ChatMessage,
  ClientInput,
  ClientMessage,
  DamageEvent,
  DEFAULT_SKIN,
  GlooWallSnapshot,
  KillFeedEntry,
  LootSnapshot,
  MatchPhase,
  PlayerSnapshot,
  RoomMemberInfo,
  SafeZoneState,
  ServerMessage,
  SKIN_PRESETS,
  BasePresetId,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
  WorldSnapshot,
} from './src/shared/gameTypes';
import {
  CIRCLE_OBSTACLES,
  clampToWalkableLand,
  findRandomLandPoint,
  ISLAND_CENTER,
  ISLAND_POIS,
  rayIntersectsCircle,
  rayIntersectsRect,
  RECT_OBSTACLES,
  WORLD_SIZE,
} from './src/shared/islandMap';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const TICK_MS = 50; // 20 Hz authoritative server tick
const TARGET_COMBATANTS = 14;
const PLAYER_RADIUS = 16;

interface ServerPlayer {
  id: string;
  name: string;
  isBot: boolean;
  ws?: WebSocket;
  ready: boolean;
  inVoice: boolean;
  muted: boolean;
  speaking: boolean;
  skin: CharacterSkin;

  // Match state
  alive: boolean;
  dropping: boolean;
  altitude: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  kills: number;
  damageDealt: number;
  weapon: WeaponId;
  ownedWeapons: WeaponId[];
  ammo: Record<WeaponId, number>;
  fireCooldown: number;
  reloadTimer: number;
  healTimer: number;
  glooWalls: number;
  medkits: number;
  hitFlash: number;
  shotsInBurst: number;
  burstResetTimer: number;
  input: ClientInput;

  // Bot AI internals
  botStateTimer: number;
  botTargetX: number;
  botTargetY: number;
  botStrafeDir: number;
  botSkill: number;
}

interface ServerGloo extends GlooWallSnapshot {}

interface RoomState {
  code: string;
  phase: MatchPhase;
  tick: number;
  elapsedSec: number;
  hostId: string | null;
  members: Map<string, ServerPlayer>;
  bots: ServerPlayer[];
  loot: LootSnapshot[];
  glooWalls: ServerGloo[];
  killFeed: KillFeedEntry[];
  chat: ChatMessage[];
  pendingBullets: BulletEvent[];
  pendingDamages: DamageEvent[];
  zone: SafeZoneState;
  plane: {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    progress: number;
    x: number;
    y: number;
    angle: number;
    active: boolean;
  };
  airDropTimer: number;
  winnerId?: string;
  winnerName?: string;
}

const rooms = new Map<string, RoomState>();

const BOT_NAMES = [
  'Kestrel',
  'Valkyr',
  'Sable',
  'Orion',
  'Cinder',
  'Rook',
  'Maverick',
  'Drifter',
  'Bram',
  'Talon',
  'Echo',
  'Flint',
  'Soren',
  'Asher',
  'Nyx',
  'Calder',
];

let nextId = 1;
function uid(prefix: string): string {
  nextId += 1;
  return `${prefix}-${Date.now().toString(36)}-${nextId.toString(36)}`;
}

function sanitizeRoomCode(raw: string | undefined): string {
  const cleaned = (raw || 'ALPHA')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 10);
  return cleaned || 'ALPHA';
}

function sanitizeSkin(input: Partial<CharacterSkin> | undefined, fallbackName: string): CharacterSkin {
  const presetKeys: BasePresetId[] = ['vanguard', 'crimson', 'arctic', 'jungle'];
  const presetId: BasePresetId =
    input?.presetId && presetKeys.includes(input.presetId) ? input.presetId : 'vanguard';
  const base = SKIN_PRESETS[presetId].defaults;
  const safeHex = (v: unknown, fb: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb;
  const safeName =
    typeof input?.callsign === 'string'
      ? input.callsign.trim().replace(/[<>&]/g, '').slice(0, 18) || fallbackName
      : fallbackName;

  const headgearOpts = ['none', 'helmet', 'bandana', 'boonie', 'visor', 'hood'] as const;
  const backpackOpts = ['standard', 'rig', 'wings', 'recon'] as const;
  const wrapOpts = ['steel', 'desert', 'blaze', 'gold', 'arctic', 'emerald'] as const;

  return {
    presetId,
    callsign: safeName,
    primaryColor: safeHex(input?.primaryColor, base.primaryColor),
    accentColor: safeHex(input?.accentColor, base.accentColor),
    skinTone: safeHex(input?.skinTone, base.skinTone),
    headgear: headgearOpts.includes(input?.headgear as (typeof headgearOpts)[number])
      ? (input!.headgear as CharacterSkin['headgear'])
      : base.headgear,
    backpack: backpackOpts.includes(input?.backpack as (typeof backpackOpts)[number])
      ? (input!.backpack as CharacterSkin['backpack'])
      : base.backpack,
    weaponWrap: wrapOpts.includes(input?.weaponWrap as (typeof wrapOpts)[number])
      ? (input!.weaponWrap as CharacterSkin['weaponWrap'])
      : base.weaponWrap,
    parachuteColor: safeHex(input?.parachuteColor, base.parachuteColor),
  };
}

function createInitialZone(): SafeZoneState {
  const target = {
    x: ISLAND_CENTER + (Math.random() - 0.5) * 380,
    y: ISLAND_CENTER + (Math.random() - 0.5) * 380,
  };
  return {
    phase: 1,
    x: ISLAND_CENTER,
    y: ISLAND_CENTER,
    radius: 1180,
    targetX: target.x,
    targetY: target.y,
    targetRadius: 720,
    shrinking: false,
    timer: 18,
    damagePerSec: 2.5,
  };
}

function getOrCreateRoom(code: string): RoomState {
  const clean = sanitizeRoomCode(code);
  let room = rooms.get(clean);
  if (!room) {
    room = {
      code: clean,
      phase: 'lobby',
      tick: 0,
      elapsedSec: 0,
      hostId: null,
      members: new Map(),
      bots: [],
      loot: [],
      glooWalls: [],
      killFeed: [],
      chat: [
        {
          id: uid('sys'),
          senderId: 'system',
          senderName: 'Command',
          text: `Squad room ${clean} is open. Invite friends with this code or drop immediately.`,
          timestamp: Date.now(),
          system: true,
        },
      ],
      pendingBullets: [],
      pendingDamages: [],
      zone: createInitialZone(),
      plane: {
        startX: 180,
        startY: 500,
        endX: 2220,
        endY: 1900,
        progress: 0,
        x: 180,
        y: 500,
        angle: 0,
        active: false,
      },
      airDropTimer: 26,
    };
    rooms.set(clean, room);
  }
  return room;
}

function sendJson(ws: WebSocket | undefined, payload: ServerMessage) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: RoomState, payload: ServerMessage, excludeId?: string) {
  const str = JSON.stringify(payload);
  for (const p of room.members.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(str);
    }
  }
}

function buildMemberList(room: RoomState): RoomMemberInfo[] {
  return Array.from(room.members.values()).map((m) => ({
    id: m.id,
    name: m.name,
    skin: m.skin,
    ready: m.ready,
    isHost: m.id === room.hostId,
    inVoice: m.inVoice,
    muted: m.muted,
    speaking: m.speaking,
  }));
}

function pushSystemChat(room: RoomState, text: string) {
  const msg: ChatMessage = {
    id: uid('sys'),
    senderId: 'system',
    senderName: 'Command',
    text,
    timestamp: Date.now(),
    system: true,
  };
  room.chat.push(msg);
  if (room.chat.length > 60) room.chat.shift();
  broadcastRoom(room, { type: 'chat:message', message: msg });
}

function resetPlayerForMatch(p: ServerPlayer, x: number, y: number, dropping: boolean) {
  p.alive = true;
  p.dropping = dropping;
  p.altitude = dropping ? 1 : 0;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.angle = 0;
  p.hp = 100;
  p.maxHp = 100;
  p.armor = 35;
  p.maxArmor = 100;
  p.kills = 0;
  p.damageDealt = 0;
  p.weapon = 'ar';
  p.ownedWeapons = ['ar', 'smg'];
  p.ammo = {
    ar: WEAPONS.ar.magSize,
    smg: WEAPONS.smg.magSize,
    shotgun: WEAPONS.shotgun.magSize,
    sniper: WEAPONS.sniper.magSize,
  };
  p.fireCooldown = 0;
  p.reloadTimer = 0;
  p.healTimer = 0;
  p.glooWalls = 3;
  p.medkits = 2;
  p.hitFlash = 0;
  p.shotsInBurst = 0;
  p.burstResetTimer = 0;
  p.input = { mx: 0, my: 0, angle: 0, firing: false, sprint: false };
}

function spawnLootForMatch(): LootSnapshot[] {
  const items: LootSnapshot[] = [];

  // Scatter guaranteed goodies around each POI
  for (const poi of ISLAND_POIS) {
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.4;
      const dist = 60 + Math.random() * (poi.radius - 45);
      const safe = clampToWalkableLand(
        poi.x + Math.cos(ang) * dist,
        poi.y + Math.sin(ang) * dist,
        14
      );
      const roll = Math.random();
      if (roll < 0.34) {
        const wPool: WeaponId[] = ['smg', 'shotgun', 'sniper', 'ar'];
        const wid = wPool[Math.floor(Math.random() * wPool.length)];
        items.push({ id: uid('loot'), x: safe.x, y: safe.y, kind: 'weapon', weaponId: wid, amount: 1 });
      } else if (roll < 0.58) {
        items.push({ id: uid('loot'), x: safe.x, y: safe.y, kind: 'gloo', amount: 2 });
      } else if (roll < 0.8) {
        items.push({ id: uid('loot'), x: safe.x, y: safe.y, kind: 'medkit', amount: 1 });
      } else {
        items.push({ id: uid('loot'), x: safe.x, y: safe.y, kind: 'armor', amount: 45 });
      }
    }
  }

  // Extra scattered island loot
  for (let i = 0; i < 24; i++) {
    const pt = findRandomLandPoint(110);
    const roll = Math.random();
    if (roll < 0.3) {
      items.push({ id: uid('loot'), x: pt.x, y: pt.y, kind: 'gloo', amount: 2 });
    } else if (roll < 0.6) {
      items.push({ id: uid('loot'), x: pt.x, y: pt.y, kind: 'medkit', amount: 1 });
    } else if (roll < 0.82) {
      items.push({ id: uid('loot'), x: pt.x, y: pt.y, kind: 'armor', amount: 40 });
    } else {
      const wid: WeaponId = Math.random() < 0.4 ? 'sniper' : 'shotgun';
      items.push({ id: uid('loot'), x: pt.x, y: pt.y, kind: 'weapon', weaponId: wid, amount: 1 });
    }
  }
  return items;
}

function createBot(index: number, x: number, y: number): ServerPlayer {
  const presets: BasePresetId[] = ['vanguard', 'crimson', 'arctic', 'jungle'];
  const presetId = presets[index % presets.length];
  const base = SKIN_PRESETS[presetId].defaults;
  const botName = BOT_NAMES[index % BOT_NAMES.length];
  const skin: CharacterSkin = {
    ...base,
    callsign: botName,
  };
  const bot: ServerPlayer = {
    id: `bot-${index}-${uid('b')}`,
    name: botName,
    isBot: true,
    ready: true,
    inVoice: false,
    muted: true,
    speaking: false,
    skin,
    alive: true,
    dropping: true,
    altitude: 1,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    hp: 100,
    maxHp: 100,
    armor: 25,
    maxArmor: 100,
    kills: 0,
    damageDealt: 0,
    weapon: 'ar',
    ownedWeapons: ['ar', 'smg', 'shotgun'],
    ammo: {
      ar: WEAPONS.ar.magSize,
      smg: WEAPONS.smg.magSize,
      shotgun: WEAPONS.shotgun.magSize,
      sniper: WEAPONS.sniper.magSize,
    },
    fireCooldown: 0,
    reloadTimer: 0,
    healTimer: 0,
    glooWalls: 2,
    medkits: 2,
    hitFlash: 0,
    shotsInBurst: 0,
    burstResetTimer: 0,
    input: { mx: 0, my: 0, angle: 0, firing: false, sprint: false },
    botStateTimer: 0.5 + Math.random() * 1.5,
    botTargetX: ISLAND_CENTER,
    botTargetY: ISLAND_CENTER,
    botStrafeDir: Math.random() < 0.5 ? -1 : 1,
    botSkill: 0.42 + Math.random() * 0.35,
  };
  resetPlayerForMatch(bot, x, y, true);
  bot.ownedWeapons = Math.random() < 0.4 ? ['ar', 'shotgun'] : ['ar', 'smg'];
  bot.weapon = bot.ownedWeapons[Math.floor(Math.random() * bot.ownedWeapons.length)];
  bot.armor = 20 + Math.floor(Math.random() * 25);
  return bot;
}

function startMatch(room: RoomState) {
  // Choose random flight path across island
  const startAngle = Math.random() * Math.PI * 2;
  const endAngle = startAngle + Math.PI + (Math.random() - 0.5) * 0.45;
  const r = 1220;
  const startX = ISLAND_CENTER + Math.cos(startAngle) * r;
  const startY = ISLAND_CENTER + Math.sin(startAngle) * r;
  const endX = ISLAND_CENTER + Math.cos(endAngle) * r;
  const endY = ISLAND_CENTER + Math.sin(endAngle) * r;

  room.plane = {
    startX,
    startY,
    endX,
    endY,
    progress: 0,
    x: startX,
    y: startY,
    angle: Math.atan2(endY - startY, endX - startX),
    active: true,
  };

  room.phase = 'dropping';
  room.tick = 0;
  room.elapsedSec = 0;
  room.glooWalls = [];
  room.killFeed = [];
  room.pendingBullets = [];
  room.pendingDamages = [];
  room.zone = createInitialZone();
  room.loot = spawnLootForMatch();
  room.airDropTimer = 24;
  room.winnerId = undefined;
  room.winnerName = undefined;

  for (const p of room.members.values()) {
    resetPlayerForMatch(p, startX, startY, true);
  }

  room.bots = [];
  const botCount = Math.max(0, TARGET_COMBATANTS - room.members.size);
  for (let i = 0; i < botCount; i++) {
    const bot = createBot(i, startX, startY);
    bot.botStateTimer = 1.4 + Math.random() * 5.8; // Staggered bot plane jump time
    room.bots.push(bot);
  }

  pushSystemChat(room, 'Drop plane airborne. Press Space or Jump to deploy your parachute.');
  broadcastRoom(room, {
    type: 'room:update',
    roomCode: room.code,
    members: buildMemberList(room),
    phase: room.phase,
  });
}

function getAllCombatants(room: RoomState): ServerPlayer[] {
  return [...room.members.values(), ...room.bots];
}

function deployGlooWall(room: RoomState, p: ServerPlayer) {
  if (!p.alive || p.dropping || p.glooWalls <= 0) return;
  p.glooWalls -= 1;
  const dist = 56;
  const gx = p.x + Math.cos(p.angle) * dist;
  const gy = p.y + Math.sin(p.angle) * dist;
  room.glooWalls.push({
    id: uid('gloo'),
    x: p.x,
    y: p.y,
    angle: p.angle,
    radius: 56,
    arc: 1.45,
    hp: 260,
    maxHp: 260,
    ownerId: p.id,
  });
  // Slight safety check: keep player pushed back cleanly from wall center
  const clamped = clampToWalkableLand(p.x - Math.cos(p.angle) * 4, p.y - Math.sin(p.angle) * 4, PLAYER_RADIUS);
  p.x = clamped.x;
  p.y = clamped.y;
  // Unused gx/gy kept semantic
  void gx;
  void gy;
}

function applyDamage(
  room: RoomState,
  target: ServerPlayer,
  amount: number,
  attacker: ServerPlayer | null,
  weapon: WeaponId | 'zone',
  headshot: boolean
) {
  if (!target.alive) return;

  let remaining = amount;
  if (weapon !== 'zone' && target.armor > 0) {
    const absorbed = Math.min(target.armor, Math.round(remaining * 0.45));
    target.armor = Math.max(0, target.armor - absorbed);
    remaining -= absorbed;
  }

  target.hp = Math.max(0, target.hp - remaining);
  target.hitFlash = 0.16;

  if (attacker && attacker.id !== target.id) {
    attacker.damageDealt += Math.round(amount);
  }

  room.pendingDamages.push({
    id: uid('dmg'),
    x: target.x + (Math.random() - 0.5) * 14,
    y: target.y - 18,
    amount: Math.round(amount),
    headshot,
    targetId: target.id,
    attackerId: attacker?.id || 'zone',
  });

  if (target.hp <= 0) {
    target.alive = false;
    target.input.firing = false;
    if (attacker && attacker.id !== target.id) {
      attacker.kills += 1;
      // Drop a loot box on elimination
      room.loot.push({
        id: uid('drop'),
        x: target.x,
        y: target.y,
        kind: 'medkit',
        amount: 1,
      });
      room.loot.push({
        id: uid('drop'),
        x: target.x + 18,
        y: target.y - 10,
        kind: 'gloo',
        amount: 2,
      });
    }
    room.killFeed.unshift({
      id: uid('kill'),
      killerName: attacker ? attacker.name : 'Safe Zone',
      victimName: target.name,
      weapon,
      headshot,
      timestamp: Date.now(),
    });
    if (room.killFeed.length > 6) room.killFeed.pop();
  }
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function fireWeapon(room: RoomState, p: ServerPlayer) {
  const def = WEAPONS[p.weapon];
  if (p.fireCooldown > 0 || p.reloadTimer > 0 || p.dropping) return;
  if (p.ammo[p.weapon] <= 0) {
    p.reloadTimer = def.reloadTime;
    return;
  }

  p.healTimer = 0; // Firing cancels medkit
  p.ammo[p.weapon] -= 1;
  p.fireCooldown = def.fireRate;
  p.shotsInBurst += 1;
  p.burstResetTimer = 0.45;

  const combatants = getAllCombatants(room);

  for (let i = 0; i < def.pellets; i++) {
    const spreadFactor = p.isBot ? 1.55 : 1 + Math.min(0.65, (p.shotsInBurst - 1) * 0.08);
    const shotAngle = p.angle + (Math.random() - 0.5) * def.spread * spreadFactor;
    const x1 = p.x + Math.cos(p.angle) * 20;
    const y1 = p.y + Math.sin(p.angle) * 20;
    const endX = x1 + Math.cos(shotAngle) * def.range;
    const endY = y1 + Math.sin(shotAngle) * def.range;

    let closestT = 1;
    let hitTarget: ServerPlayer | null = null;
    let hitGlooWall: ServerGloo | null = null;

    // Static rect obstacles
    for (const r of RECT_OBSTACLES) {
      const t = rayIntersectsRect(x1, y1, endX, endY, r);
      if (t !== null && t < closestT) {
        closestT = t;
        hitTarget = null;
        hitGlooWall = null;
      }
    }

    // Static circle obstacles
    for (const c of CIRCLE_OBSTACLES) {
      const t = rayIntersectsCircle(x1, y1, endX, endY, c.x, c.y, c.r);
      if (t !== null && t < closestT) {
        closestT = t;
        hitTarget = null;
        hitGlooWall = null;
      }
    }

    // Gloo walls (arc check)
    for (const g of room.glooWalls) {
      if (g.hp <= 0) continue;
      // Ignore own gloo wall immediately behind barrel
      if (g.ownerId === p.id && Math.hypot(p.x - g.x, p.y - g.y) < 35) continue;
      const t = rayIntersectsCircle(x1, y1, endX, endY, g.x, g.y, g.radius);
      if (t !== null && t < closestT) {
        const hx = x1 + (endX - x1) * t;
        const hy = y1 + (endY - y1) * t;
        const hAng = Math.atan2(hy - g.y, hx - g.x);
        if (Math.abs(angleDiff(hAng, g.angle)) <= g.arc * 0.55) {
          closestT = t;
          hitGlooWall = g;
          hitTarget = null;
        }
      }
    }

    // Combatants
    for (const other of combatants) {
      if (!other.alive || other.dropping || other.id === p.id) continue;
      const t = rayIntersectsCircle(x1, y1, endX, endY, other.x, other.y, PLAYER_RADIUS + 4);
      if (t !== null && t < closestT) {
        closestT = t;
        hitTarget = other;
        hitGlooWall = null;
      }
    }

    const hx = x1 + (endX - x1) * closestT;
    const hy = y1 + (endY - y1) * closestT;
    let isHeadshot = false;

    if (hitGlooWall) {
      hitGlooWall.hp -= def.damage * 1.15;
    } else if (hitTarget) {
      // Tactical headshot reward: accurate first shots & sniper precision
      const hsChance =
        p.weapon === 'sniper' ? 0.36 : p.shotsInBurst <= 2 ? 0.2 : 0.1;
      isHeadshot = !p.isBot ? Math.random() < hsChance : Math.random() < 0.08;
      const dmg = isHeadshot ? def.damage * def.headshotMult : def.damage;
      applyDamage(room, hitTarget, dmg, p, p.weapon, isHeadshot);
    }

    room.pendingBullets.push({
      id: uid('b'),
      x1,
      y1,
      x2: hx,
      y2: hy,
      color: isHeadshot ? '#facc15' : def.color,
      ownerId: p.id,
      weapon: p.weapon,
      isHeadshot,
      hitGloo: Boolean(hitGlooWall),
    });
  }

  // Cleanup shattered gloo walls
  room.glooWalls = room.glooWalls.filter((g) => g.hp > 0);

  if (p.ammo[p.weapon] <= 0) {
    p.reloadTimer = def.reloadTime;
  }
}

function tryPickupLoot(room: RoomState, p: ServerPlayer, forceAuto = false) {
  if (!p.alive || p.dropping) return;
  const pickupRadius = forceAuto ? 30 : 48;
  for (let i = room.loot.length - 1; i >= 0; i--) {
    const item = room.loot[i];
    if (Math.hypot(p.x - item.x, p.y - item.y) > pickupRadius) continue;

    let picked = false;
    if (item.kind === 'medkit' && p.medkits < 5) {
      p.medkits += item.amount;
      picked = true;
    } else if (item.kind === 'gloo' && p.glooWalls < 6) {
      p.glooWalls = Math.min(6, p.glooWalls + item.amount);
      picked = true;
    } else if (item.kind === 'armor' && p.armor < p.maxArmor) {
      p.armor = Math.min(p.maxArmor, p.armor + item.amount);
      picked = true;
    } else if (item.kind === 'weapon' && item.weaponId) {
      if (!p.ownedWeapons.includes(item.weaponId)) {
        p.ownedWeapons.push(item.weaponId);
        p.ammo[item.weaponId] = WEAPONS[item.weaponId].magSize;
        if (!forceAuto) {
          p.weapon = item.weaponId;
        }
        picked = true;
      } else if (!forceAuto) {
        p.weapon = item.weaponId;
        p.ammo[item.weaponId] = WEAPONS[item.weaponId].magSize;
        picked = true;
      }
    }

    if (picked) {
      room.loot.splice(i, 1);
      if (!forceAuto) break;
    }
  }
}

function updateBotAI(room: RoomState, bot: ServerPlayer, dt: number, all: ServerPlayer[]) {
  if (!bot.alive) return;

  if (bot.dropping) {
    if (bot.altitude >= 1) {
      // Waiting in plane
      bot.botStateTimer -= dt;
      if (bot.botStateTimer <= 0 || room.plane.progress > 0.85) {
        bot.altitude = 0.99;
        const poi = ISLAND_POIS[Math.floor(Math.random() * ISLAND_POIS.length)];
        bot.botTargetX = poi.x + (Math.random() - 0.5) * 180;
        bot.botTargetY = poi.y + (Math.random() - 0.5) * 180;
      }
    } else {
      // Glide toward POI
      const ang = Math.atan2(bot.botTargetY - bot.y, bot.botTargetX - bot.x);
      bot.input.mx = Math.cos(ang);
      bot.input.my = Math.sin(ang);
      bot.angle = ang;
    }
    return;
  }

  // Heal if wounded and safe
  if (bot.hp < 52 && bot.medkits > 0 && bot.healTimer <= 0 && Math.random() < 0.04) {
    bot.healTimer = 1.2;
  }

  // Find nearest visible enemy
  let nearest: ServerPlayer | null = null;
  let nearestDist = 470;
  for (const other of all) {
    if (!other.alive || other.dropping || other.id === bot.id) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = other;
    }
  }

  // Safe zone urgency
  const distToZone = Math.hypot(bot.x - room.zone.targetX, bot.y - room.zone.targetY);
  const outsideTarget = distToZone > room.zone.targetRadius * 0.88;

  bot.botStateTimer -= dt;
  if (bot.botStateTimer <= 0) {
    bot.botStateTimer = 0.7 + Math.random() * 1.1;
    bot.botStrafeDir = Math.random() < 0.5 ? -1 : 1;
    if (outsideTarget) {
      bot.botTargetX = room.zone.targetX + (Math.random() - 0.5) * room.zone.targetRadius * 0.6;
      bot.botTargetY = room.zone.targetY + (Math.random() - 0.5) * room.zone.targetRadius * 0.6;
    } else {
      const ang = Math.random() * Math.PI * 2;
      bot.botTargetX = bot.x + Math.cos(ang) * 260;
      bot.botTargetY = bot.y + Math.sin(ang) * 260;
    }
  }

  if (nearest && !outsideTarget) {
    const aimAngle = Math.atan2(nearest.y - bot.y, nearest.x - bot.x);
    bot.angle = aimAngle + (Math.random() - 0.5) * (0.28 - bot.botSkill * 0.16);
    bot.input.angle = bot.angle;

    // Pick right weapon for distance
    if (nearestDist < 150 && bot.ownedWeapons.includes('shotgun')) {
      bot.weapon = 'shotgun';
    } else if (nearestDist < 260 && bot.ownedWeapons.includes('smg')) {
      bot.weapon = 'smg';
    } else {
      bot.weapon = 'ar';
    }

    // Occasional Gloo Wall when hit hard
    if (bot.hitFlash > 0 && bot.hp < 65 && bot.glooWalls > 0 && Math.random() < 0.14) {
      deployGlooWall(room, bot);
    }

    // Strafe around target
    const strafeAngle = aimAngle + (Math.PI / 2) * bot.botStrafeDir;
    const approach = nearestDist > 260 ? 0.55 : nearestDist < 120 ? -0.45 : 0;
    bot.input.mx = Math.cos(strafeAngle) * 0.8 + Math.cos(aimAngle) * approach;
    bot.input.my = Math.sin(strafeAngle) * 0.8 + Math.sin(aimAngle) * approach;
    bot.input.firing = nearestDist < WEAPONS[bot.weapon].range * 0.88 && bot.healTimer <= 0;
    bot.input.sprint = false;
  } else {
    const moveAngle = Math.atan2(bot.botTargetY - bot.y, bot.botTargetX - bot.x);
    bot.angle = moveAngle;
    bot.input.angle = moveAngle;
    bot.input.mx = Math.cos(moveAngle);
    bot.input.my = Math.sin(moveAngle);
    bot.input.firing = Boolean(nearest && nearestDist < 360);
    if (nearest) {
      bot.angle = Math.atan2(nearest.y - bot.y, nearest.x - bot.x);
      bot.input.angle = bot.angle;
    }
    bot.input.sprint = outsideTarget;
  }
}

function updateZone(room: RoomState, dt: number) {
  const z = room.zone;
  z.timer -= dt;
  if (!z.shrinking) {
    if (z.timer <= 0) {
      z.shrinking = true;
      z.timer = z.phase >= 4 ? 14 : 20;
    }
  } else {
    const rate = Math.max(0.05, dt / Math.max(0.1, z.timer + dt));
    z.x += (z.targetX - z.x) * rate;
    z.y += (z.targetY - z.y) * rate;
    z.radius += (z.targetRadius - z.radius) * rate;

    if (z.timer <= 0) {
      z.x = z.targetX;
      z.y = z.targetY;
      z.radius = z.targetRadius;
      z.shrinking = false;
      z.phase += 1;
      const nextRadii = [1180, 720, 440, 230, 95, 0];
      const nextDmg = [2.5, 4, 7, 11, 16, 22];
      z.targetRadius = nextRadii[Math.min(z.phase, nextRadii.length - 1)];
      z.damagePerSec = nextDmg[Math.min(z.phase - 1, nextDmg.length - 1)];
      const maxOffset = Math.max(0, (z.radius - z.targetRadius) * 0.65);
      const ang = Math.random() * Math.PI * 2;
      z.targetX = z.x + Math.cos(ang) * maxOffset * Math.random();
      z.targetY = z.y + Math.sin(ang) * maxOffset * Math.random();
      z.timer = z.phase >= 5 ? 8 : 16;
      pushSystemChat(room, `Safe zone Phase ${z.phase} marked. Move inside the circle.`);
    }
  }
}

function tickRoom(room: RoomState, dt: number) {
  if (room.phase !== 'dropping' && room.phase !== 'active') return;

  room.tick += 1;
  room.elapsedSec += dt;

  const all = getAllCombatants(room);

  // Update drop plane
  if (room.plane.active) {
    room.plane.progress += dt / 12.5;
    if (room.plane.progress >= 1) {
      room.plane.progress = 1;
      room.plane.active = false;
      // Auto-eject remaining riders
      for (const p of all) {
        if (p.alive && p.dropping && p.altitude >= 1) {
          p.altitude = 0.99;
        }
      }
      room.phase = 'active';
      broadcastRoom(room, {
        type: 'room:update',
        roomCode: room.code,
        members: buildMemberList(room),
        phase: room.phase,
      });
    } else {
      room.plane.x = room.plane.startX + (room.plane.endX - room.plane.startX) * room.plane.progress;
      room.plane.y = room.plane.startY + (room.plane.endY - room.plane.startY) * room.plane.progress;
    }
  }

  // Air drop event
  room.airDropTimer -= dt;
  if (room.airDropTimer <= 0 && room.phase === 'active') {
    room.airDropTimer = 30;
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * Math.max(40, room.zone.radius * 0.55);
    const pt = clampToWalkableLand(
      room.zone.x + Math.cos(ang) * dist,
      room.zone.y + Math.sin(ang) * dist,
      20
    );
    room.loot.push({
      id: uid('air'),
      x: pt.x,
      y: pt.y,
      kind: 'weapon',
      weaponId: 'sniper',
      amount: 1,
      isAirDrop: true,
    });
    room.loot.push({
      id: uid('air'),
      x: pt.x + 22,
      y: pt.y + 8,
      kind: 'armor',
      amount: 90,
      isAirDrop: true,
    });
    room.loot.push({
      id: uid('air'),
      x: pt.x - 20,
      y: pt.y + 10,
      kind: 'gloo',
      amount: 3,
      isAirDrop: true,
    });
    pushSystemChat(room, 'Supply airdrop landed inside the safe zone.');
  }

  updateZone(room, dt);

  // Move bots & players
  for (const p of all) {
    if (!p.alive) continue;

    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.burstResetTimer > 0) {
      p.burstResetTimer -= dt;
      if (p.burstResetTimer <= 0) p.shotsInBurst = 0;
    }

    if (p.isBot) {
      updateBotAI(room, p, dt, all);
    }

    if (p.dropping) {
      if (p.altitude >= 1 && room.plane.active) {
        p.x = room.plane.x;
        p.y = room.plane.y;
        p.angle = room.plane.angle;
      } else {
        p.altitude = Math.max(0, p.altitude - dt * 0.44);
        const len = Math.hypot(p.input.mx, p.input.my);
        const speed = 285;
        if (len > 0.05) {
          p.x += (p.input.mx / Math.max(1, len)) * speed * dt;
          p.y += (p.input.my / Math.max(1, len)) * speed * dt;
          p.angle = Math.atan2(p.input.my, p.input.mx);
        }
        p.x = Math.max(80, Math.min(WORLD_SIZE - 80, p.x));
        p.y = Math.max(80, Math.min(WORLD_SIZE - 80, p.y));
        if (p.altitude <= 0) {
          p.dropping = false;
          const safe = clampToWalkableLand(p.x, p.y, PLAYER_RADIUS);
          p.x = safe.x;
          p.y = safe.y;
          if (!p.isBot) {
            // Check if all human players landed so phase becomes active cleanly
            if (Array.from(room.members.values()).every((m) => !m.dropping)) {
              room.phase = 'active';
            }
          }
        }
      }
      continue;
    }

    // Active combat state
    p.angle = p.input.angle;

    if (p.reloadTimer > 0) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        p.reloadTimer = 0;
        p.ammo[p.weapon] = WEAPONS[p.weapon].magSize;
      }
    }

    if (p.healTimer > 0) {
      p.healTimer -= dt;
      if (p.healTimer <= 0) {
        p.healTimer = 0;
        if (p.medkits > 0) {
          p.medkits -= 1;
          p.hp = Math.min(p.maxHp, p.hp + 65);
        }
      }
    }

    const baseSpeed = p.input.sprint ? 268 : 220;
    const healMult = p.healTimer > 0 ? 0.52 : 1;
    const speed = baseSpeed * WEAPONS[p.weapon].moveSpeedMult * healMult;
    const len = Math.hypot(p.input.mx, p.input.my);
    if (len > 0.05) {
      const nx = p.x + (p.input.mx / Math.max(1, len)) * speed * dt;
      const ny = p.y + (p.input.my / Math.max(1, len)) * speed * dt;
      const clamped = clampToWalkableLand(nx, ny, PLAYER_RADIUS);
      p.x = clamped.x;
      p.y = clamped.y;
    }

    if (p.input.firing) {
      fireWeapon(room, p);
    }

    // Auto pickup essentials when walking right over them
    tryPickupLoot(room, p, true);

    // Safe zone damage tick
    const distFromSafe = Math.hypot(p.x - room.zone.x, p.y - room.zone.y);
    if (distFromSafe > room.zone.radius) {
      applyDamage(room, p, room.zone.damagePerSec * dt, null, 'zone', false);
    }
  }

  // Victory condition
  const aliveList = all.filter((p) => p.alive);
  if (aliveList.length <= 1 && all.length > 1) {
    room.phase = 'ended';
    room.plane.active = false;
    const winner = aliveList[0];
    room.winnerId = winner?.id;
    room.winnerName = winner?.name || 'No Survivor';
    pushSystemChat(room, `Match ended. Winner: ${room.winnerName}.`);
    broadcastRoom(room, {
      type: 'room:update',
      roomCode: room.code,
      members: buildMemberList(room),
      phase: room.phase,
    });
  }

  // Build snapshot
  const snapshot: WorldSnapshot = {
    roomCode: room.code,
    phase: room.phase,
    tick: room.tick,
    aliveCount: aliveList.length,
    totalCount: all.length,
    zone: room.zone,
    plane: room.plane.active
      ? { x: room.plane.x, y: room.plane.y, angle: room.plane.angle, active: true }
      : undefined,
    players: all.map((p): PlayerSnapshot => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      alive: p.alive,
      dropping: p.dropping,
      altitude: p.altitude,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      angle: Math.round(p.angle * 1000) / 1000,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      armor: Math.round(p.armor),
      maxArmor: p.maxArmor,
      kills: p.kills,
      damageDealt: Math.round(p.damageDealt),
      weapon: p.weapon,
      ownedWeapons: p.ownedWeapons,
      ammo: p.ammo,
      reloading: p.reloadTimer > 0,
      healing: p.healTimer > 0,
      glooWalls: p.glooWalls,
      medkits: p.medkits,
      skin: p.skin,
      hitFlash: p.hitFlash,
      speaking: p.speaking,
      muted: p.muted,
    })),
    loot: room.loot,
    glooWalls: room.glooWalls,
    killFeed: room.killFeed,
    winnerId: room.winnerId,
    winnerName: room.winnerName,
    elapsedSec: Math.round(room.elapsedSec),
  };

  broadcastRoom(room, {
    type: 'match:snapshot',
    snapshot,
    bullets: room.pendingBullets,
    damages: room.pendingDamages,
  });

  room.pendingBullets = [];
  room.pendingDamages = [];
}

setInterval(() => {
  for (const room of rooms.values()) {
    if (room.members.size === 0 && room.phase === 'lobby') continue;
    tickRoom(room, TICK_MS / 1000);
  }
}, TICK_MS);

async function startServer() {
  const app = express();
  app.use(express.json());

  // Health & room summary endpoint
  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => r.members.size > 0)
      .map((r) => ({
        code: r.code,
        players: r.members.size,
        phase: r.phase,
      }));
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = uid('p');
    let currentRoom: RoomState = getOrCreateRoom('ALPHA');

    const player: ServerPlayer = {
      id: playerId,
      name: DEFAULT_SKIN.callsign,
      isBot: false,
      ws,
      ready: true,
      inVoice: false,
      muted: false,
      speaking: false,
      skin: { ...DEFAULT_SKIN },
      alive: false,
      dropping: false,
      altitude: 0,
      x: ISLAND_CENTER,
      y: ISLAND_CENTER,
      vx: 0,
      vy: 0,
      angle: 0,
      hp: 100,
      maxHp: 100,
      armor: 35,
      maxArmor: 100,
      kills: 0,
      damageDealt: 0,
      weapon: 'ar',
      ownedWeapons: ['ar', 'smg'],
      ammo: {
        ar: WEAPONS.ar.magSize,
        smg: WEAPONS.smg.magSize,
        shotgun: WEAPONS.shotgun.magSize,
        sniper: WEAPONS.sniper.magSize,
      },
      fireCooldown: 0,
      reloadTimer: 0,
      healTimer: 0,
      glooWalls: 3,
      medkits: 2,
      hitFlash: 0,
      shotsInBurst: 0,
      burstResetTimer: 0,
      input: { mx: 0, my: 0, angle: 0, firing: false, sprint: false },
      botStateTimer: 0,
      botTargetX: ISLAND_CENTER,
      botTargetY: ISLAND_CENTER,
      botStrafeDir: 1,
      botSkill: 0.5,
    };

    const joinRoom = (code: string, skin?: Partial<CharacterSkin>) => {
      // Remove from previous room
      if (currentRoom.members.has(playerId)) {
        currentRoom.members.delete(playerId);
        if (currentRoom.hostId === playerId) {
          const next = currentRoom.members.keys().next().value || null;
          currentRoom.hostId = next;
        }
        broadcastRoom(currentRoom, {
          type: 'room:update',
          roomCode: currentRoom.code,
          members: buildMemberList(currentRoom),
          phase: currentRoom.phase,
        });
      }

      currentRoom = getOrCreateRoom(code);
      if (skin) {
        player.skin = sanitizeSkin(skin, player.name);
        player.name = player.skin.callsign;
      }
      currentRoom.members.set(playerId, player);
      if (!currentRoom.hostId) {
        currentRoom.hostId = playerId;
      }

      sendJson(ws, {
        type: 'welcome',
        playerId,
        roomCode: currentRoom.code,
        members: buildMemberList(currentRoom),
        chat: currentRoom.chat,
        phase: currentRoom.phase,
      });

      broadcastRoom(currentRoom, {
        type: 'room:update',
        roomCode: currentRoom.code,
        members: buildMemberList(currentRoom),
        phase: currentRoom.phase,
      });

      // Notify voice peers if someone is in voice
      const voicePeerIds = Array.from(currentRoom.members.values())
        .filter((m) => m.id !== playerId && m.inVoice)
        .map((m) => m.id);
      if (voicePeerIds.length > 0) {
        sendJson(ws, { type: 'voice:peers', peerIds: voicePeerIds });
      }
    };

    joinRoom('ALPHA');

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'room:join': {
          joinRoom(msg.roomCode, msg.skin);
          break;
        }
        case 'player:skin': {
          player.skin = sanitizeSkin(msg.skin, player.name);
          player.name = player.skin.callsign;
          broadcastRoom(currentRoom, {
            type: 'room:update',
            roomCode: currentRoom.code,
            members: buildMemberList(currentRoom),
            phase: currentRoom.phase,
          });
          break;
        }
        case 'player:ready': {
          player.ready = Boolean(msg.ready);
          broadcastRoom(currentRoom, {
            type: 'room:update',
            roomCode: currentRoom.code,
            members: buildMemberList(currentRoom),
            phase: currentRoom.phase,
          });
          break;
        }
        case 'match:start': {
          startMatch(currentRoom);
          break;
        }
        case 'match:returnLobby': {
          currentRoom.phase = 'lobby';
          currentRoom.bots = [];
          currentRoom.plane.active = false;
          broadcastRoom(currentRoom, {
            type: 'room:update',
            roomCode: currentRoom.code,
            members: buildMemberList(currentRoom),
            phase: currentRoom.phase,
          });
          break;
        }
        case 'match:jump': {
          if (player.alive && player.dropping && player.altitude >= 1) {
            player.altitude = 0.99;
          }
          break;
        }
        case 'match:input': {
          const inp = msg.input;
          if (!inp) break;
          player.input = {
            mx: Math.max(-1, Math.min(1, Number(inp.mx) || 0)),
            my: Math.max(-1, Math.min(1, Number(inp.my) || 0)),
            angle: Number(inp.angle) || 0,
            firing: Boolean(inp.firing),
            sprint: Boolean(inp.sprint),
          };
          break;
        }
        case 'match:switchWeapon': {
          if (WEAPON_ORDER.includes(msg.weapon) && player.ownedWeapons.includes(msg.weapon)) {
            player.weapon = msg.weapon;
            player.reloadTimer = 0;
          }
          break;
        }
        case 'match:reload': {
          if (player.alive && !player.dropping) {
            const def = WEAPONS[player.weapon];
            if (player.ammo[player.weapon] < def.magSize && player.reloadTimer <= 0) {
              player.reloadTimer = def.reloadTime;
            }
          }
          break;
        }
        case 'match:gloo': {
          deployGlooWall(currentRoom, player);
          break;
        }
        case 'match:medkit': {
          if (player.alive && !player.dropping && player.medkits > 0 && player.hp < player.maxHp && player.healTimer <= 0) {
            player.healTimer = 1.2;
          }
          break;
        }
        case 'match:pickup': {
          tryPickupLoot(currentRoom, player, false);
          break;
        }
        case 'chat:send': {
          const text = String(msg.text || '').trim().slice(0, 220);
          if (!text) break;
          const chatMsg: ChatMessage = {
            id: uid('chat'),
            senderId: player.id,
            senderName: player.name,
            text,
            timestamp: Date.now(),
          };
          currentRoom.chat.push(chatMsg);
          if (currentRoom.chat.length > 60) currentRoom.chat.shift();
          broadcastRoom(currentRoom, { type: 'chat:message', message: chatMsg });
          break;
        }
        case 'voice:state': {
          const wasInVoice = player.inVoice;
          player.inVoice = Boolean(msg.inVoice);
          player.muted = Boolean(msg.muted);
          player.speaking = Boolean(msg.speaking) && !player.muted && player.inVoice;

          broadcastRoom(currentRoom, {
            type: 'voice:state',
            playerId: player.id,
            inVoice: player.inVoice,
            muted: player.muted,
            speaking: player.speaking,
          });

          if (player.inVoice && !wasInVoice) {
            const peerIds = Array.from(currentRoom.members.values())
              .filter((m) => m.id !== player.id && m.inVoice)
              .map((m) => m.id);
            sendJson(ws, { type: 'voice:peers', peerIds });
          }
          break;
        }
        case 'webrtc:offer': {
          const target = currentRoom.members.get(msg.targetId);
          sendJson(target?.ws, { type: 'webrtc:offer', fromId: player.id, sdp: msg.sdp });
          break;
        }
        case 'webrtc:answer': {
          const target = currentRoom.members.get(msg.targetId);
          sendJson(target?.ws, { type: 'webrtc:answer', fromId: player.id, sdp: msg.sdp });
          break;
        }
        case 'webrtc:ice': {
          const target = currentRoom.members.get(msg.targetId);
          sendJson(target?.ws, { type: 'webrtc:ice', fromId: player.id, candidate: msg.candidate });
          break;
        }
      }
    });

    ws.on('close', () => {
      currentRoom.members.delete(playerId);
      if (currentRoom.hostId === playerId) {
        currentRoom.hostId = currentRoom.members.keys().next().value || null;
      }
      broadcastRoom(currentRoom, {
        type: 'room:update',
        roomCode: currentRoom.code,
        members: buildMemberList(currentRoom),
        phase: currentRoom.phase,
      });
      if (currentRoom.members.size === 0 && currentRoom.code !== 'ALPHA') {
        rooms.delete(currentRoom.code);
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Blaze Drop server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
