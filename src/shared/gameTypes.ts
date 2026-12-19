export type WeaponId = 'ar' | 'smg' | 'shotgun' | 'sniper';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  headshotMult: number;
  fireRate: number; // seconds between shots
  reloadTime: number; // seconds
  magSize: number;
  range: number;
  spread: number; // radians
  pellets: number;
  bulletSpeed: number;
  moveSpeedMult: number;
  color: string;
  tier: 'common' | 'rare' | 'epic';
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  ar: {
    id: 'ar',
    name: 'SCAR-L Assault',
    shortName: 'SCAR-L',
    damage: 22,
    headshotMult: 1.75,
    fireRate: 0.145,
    reloadTime: 1.5,
    magSize: 30,
    range: 760,
    spread: 0.045,
    pellets: 1,
    bulletSpeed: 1350,
    moveSpeedMult: 0.96,
    color: '#d97706',
    tier: 'common',
  },
  smg: {
    id: 'smg',
    name: 'MP40 Rapid SMG',
    shortName: 'MP40',
    damage: 15,
    headshotMult: 1.6,
    fireRate: 0.082,
    reloadTime: 1.25,
    magSize: 28,
    range: 460,
    spread: 0.095,
    pellets: 1,
    bulletSpeed: 1180,
    moveSpeedMult: 1.04,
    color: '#0ea5e9',
    tier: 'rare',
  },
  shotgun: {
    id: 'shotgun',
    name: 'M1887 Twin Shot',
    shortName: 'M1887',
    damage: 13,
    headshotMult: 1.5,
    fireRate: 0.42,
    reloadTime: 1.15,
    magSize: 2,
    range: 270,
    spread: 0.24,
    pellets: 6,
    bulletSpeed: 1080,
    moveSpeedMult: 1.0,
    color: '#ef4444',
    tier: 'rare',
  },
  sniper: {
    id: 'sniper',
    name: 'AWM Marksman',
    shortName: 'AWM',
    damage: 74,
    headshotMult: 1.95,
    fireRate: 0.98,
    reloadTime: 1.95,
    magSize: 5,
    range: 1080,
    spread: 0.008,
    pellets: 1,
    bulletSpeed: 1950,
    moveSpeedMult: 0.9,
    color: '#f59e0b',
    tier: 'epic',
  },
};

export const WEAPON_ORDER: WeaponId[] = ['ar', 'smg', 'shotgun', 'sniper'];

export type HeadgearStyle = 'none' | 'helmet' | 'bandana' | 'boonie' | 'visor' | 'hood';
export type BackpackStyle = 'standard' | 'rig' | 'wings' | 'recon';
export type WeaponWrapStyle = 'steel' | 'desert' | 'blaze' | 'gold' | 'arctic' | 'emerald';
export type BasePresetId = 'vanguard' | 'crimson' | 'arctic' | 'jungle';

export interface CharacterSkin {
  presetId: BasePresetId;
  callsign: string;
  primaryColor: string; // Jacket / suit main
  accentColor: string; // Trim / armor plates
  skinTone: string;
  headgear: HeadgearStyle;
  backpack: BackpackStyle;
  weaponWrap: WeaponWrapStyle;
  parachuteColor: string;
}

export const SKIN_PRESETS: Record<
  BasePresetId,
  {
    id: BasePresetId;
    name: string;
    role: string;
    defaults: Omit<CharacterSkin, 'callsign'>;
  }
> = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    role: 'Tactical Recon',
    defaults: {
      presetId: 'vanguard',
      primaryColor: '#b59d78',
      accentColor: '#f59e0b',
      skinTone: '#d49e72',
      headgear: 'helmet',
      backpack: 'standard',
      weaponWrap: 'desert',
      parachuteColor: '#f59e0b',
    },
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson Runner',
    role: 'Close Assault',
    defaults: {
      presetId: 'crimson',
      primaryColor: '#b91c1c',
      accentColor: '#f97316',
      skinTone: '#e0b090',
      headgear: 'visor',
      backpack: 'wings',
      weaponWrap: 'blaze',
      parachuteColor: '#dc2626',
    },
  },
  arctic: {
    id: 'arctic',
    name: 'Arctic Ghost',
    role: 'Long-Range Sniper',
    defaults: {
      presetId: 'arctic',
      primaryColor: '#e2e8f0',
      accentColor: '#38bdf8',
      skinTone: '#cbd5e1',
      headgear: 'hood',
      backpack: 'recon',
      weaponWrap: 'arctic',
      parachuteColor: '#94a3b8',
    },
  },
  jungle: {
    id: 'jungle',
    name: 'Jungle Commando',
    role: 'Squad Support',
    defaults: {
      presetId: 'jungle',
      primaryColor: '#5c6b3f',
      accentColor: '#ca8a04',
      skinTone: '#c68b59',
      headgear: 'bandana',
      backpack: 'rig',
      weaponWrap: 'emerald',
      parachuteColor: '#65a30d',
    },
  },
};

export const WEAPON_WRAP_COLORS: Record<WeaponWrapStyle, { label: string; body: string; trim: string }> = {
  steel: { label: 'Matte Steel', body: '#334155', trim: '#94a3b8' },
  desert: { label: 'Desert Tan', body: '#8f7452', trim: '#d6c3a5' },
  blaze: { label: 'Blaze Orange', body: '#1f2937', trim: '#f97316' },
  gold: { label: 'Gold Engraved', body: '#453418', trim: '#f59e0b' },
  arctic: { label: 'Arctic Camo', body: '#cbd5e1', trim: '#0ea5e9' },
  emerald: { label: 'Emerald Spec', body: '#1f3a2e', trim: '#22c55e' },
};

export const DEFAULT_SKIN: CharacterSkin = {
  callsign: 'Striker',
  ...SKIN_PRESETS.vanguard.defaults,
};

export type MatchPhase = 'lobby' | 'dropping' | 'active' | 'ended';

export interface PlayerSnapshot {
  id: string;
  name: string;
  isBot: boolean;
  alive: boolean;
  dropping: boolean;
  altitude: number; // 1 = in plane, 0 = landed
  x: number;
  y: number;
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
  reloading: boolean;
  healing: boolean;
  glooWalls: number;
  medkits: number;
  skin: CharacterSkin;
  hitFlash: number;
  speaking: boolean;
  muted: boolean;
}

export interface GlooWallSnapshot {
  id: string;
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  hp: number;
  maxHp: number;
  ownerId: string;
}

export type LootKind = 'medkit' | 'gloo' | 'armor' | 'weapon';

export interface LootSnapshot {
  id: string;
  x: number;
  y: number;
  kind: LootKind;
  weaponId?: WeaponId;
  amount: number;
  isAirDrop?: boolean;
}

export interface BulletEvent {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  ownerId: string;
  weapon: WeaponId;
  isHeadshot?: boolean;
  hitGloo?: boolean;
}

export interface DamageEvent {
  id: string;
  x: number;
  y: number;
  amount: number;
  headshot: boolean;
  targetId: string;
  attackerId: string;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  victimName: string;
  weapon: WeaponId | 'zone';
  headshot: boolean;
  timestamp: number;
}

export interface SafeZoneState {
  phase: number;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetRadius: number;
  shrinking: boolean;
  timer: number; // seconds until next shrink or end of shrink
  damagePerSec: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface RoomMemberInfo {
  id: string;
  name: string;
  skin: CharacterSkin;
  ready: boolean;
  isHost: boolean;
  inVoice: boolean;
  muted: boolean;
  speaking: boolean;
}

export interface WorldSnapshot {
  roomCode: string;
  phase: MatchPhase;
  tick: number;
  aliveCount: number;
  totalCount: number;
  zone: SafeZoneState;
  plane?: { x: number; y: number; angle: number; active: boolean };
  players: PlayerSnapshot[];
  loot: LootSnapshot[];
  glooWalls: GlooWallSnapshot[];
  killFeed: KillFeedEntry[];
  winnerId?: string;
  winnerName?: string;
  elapsedSec: number;
}

export interface ClientInput {
  mx: number; // -1..1
  my: number; // -1..1
  angle: number;
  firing: boolean;
  sprint: boolean;
}

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: string;
      roomCode: string;
      members: RoomMemberInfo[];
      chat: ChatMessage[];
      phase: MatchPhase;
    }
  | {
      type: 'room:update';
      roomCode: string;
      members: RoomMemberInfo[];
      phase: MatchPhase;
    }
  | {
      type: 'match:snapshot';
      snapshot: WorldSnapshot;
      bullets: BulletEvent[];
      damages: DamageEvent[];
    }
  | {
      type: 'chat:message';
      message: ChatMessage;
    }
  | {
      type: 'voice:peers';
      peerIds: string[];
    }
  | {
      type: 'webrtc:offer';
      fromId: string;
      sdp: RTCSessionDescriptionInit;
    }
  | {
      type: 'webrtc:answer';
      fromId: string;
      sdp: RTCSessionDescriptionInit;
    }
  | {
      type: 'webrtc:ice';
      fromId: string;
      candidate: RTCIceCandidateInit;
    }
  | {
      type: 'voice:state';
      playerId: string;
      inVoice: boolean;
      muted: boolean;
      speaking: boolean;
    }
  | {
      type: 'error';
      message: string;
    };

export type ClientMessage =
  | { type: 'room:join'; roomCode: string; skin: CharacterSkin }
  | { type: 'player:skin'; skin: CharacterSkin }
  | { type: 'player:ready'; ready: boolean }
  | { type: 'match:start' }
  | { type: 'match:returnLobby' }
  | { type: 'match:jump' }
  | { type: 'match:input'; input: ClientInput }
  | { type: 'match:switchWeapon'; weapon: WeaponId }
  | { type: 'match:reload' }
  | { type: 'match:gloo' }
  | { type: 'match:medkit' }
  | { type: 'match:pickup' }
  | { type: 'chat:send'; text: string }
  | { type: 'voice:state'; inVoice: boolean; muted: boolean; speaking: boolean }
  | { type: 'webrtc:offer'; targetId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'webrtc:answer'; targetId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'webrtc:ice'; targetId: string; candidate: RTCIceCandidateInit };
