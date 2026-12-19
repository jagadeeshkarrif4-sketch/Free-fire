import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Radio, Shield, Users } from 'lucide-react';
import {
  BulletEvent,
  CharacterSkin,
  ChatMessage,
  ClientInput,
  DamageEvent,
  DEFAULT_SKIN,
  MatchPhase,
  RoomMemberInfo,
  ServerMessage,
  SKIN_PRESETS,
  WeaponId,
  WorldSnapshot,
} from './shared/gameTypes';
import { HERO_ISLAND_IMAGE, SKIN_PORTRAITS } from './game/skinAssets';
import { VoiceManager, VoiceStatus } from './game/voiceManager';
import { SkinStudio } from './components/SkinStudio';
import { VoiceChatPanel } from './components/VoiceChatPanel';
import { IslandMapPreview } from './components/IslandMapPreview';
import { BattleRoyaleArena } from './components/BattleRoyaleArena';

type ActiveTab = 'lobby' | 'skins' | 'voice' | 'map';

const SKIN_STORAGE_KEY = 'blazedrop_skin_v1';

function loadSavedSkin(): CharacterSkin {
  try {
    const raw = localStorage.getItem(SKIN_STORAGE_KEY);
    if (!raw) return DEFAULT_SKIN;
    const parsed = JSON.parse(raw) as Partial<CharacterSkin>;
    return { ...DEFAULT_SKIN, ...parsed };
  } catch {
    return DEFAULT_SKIN;
  }
}

export default function App() {
  const [tab, setTab] = useState<ActiveTab>('lobby');
  const [skin, setSkin] = useState<CharacterSkin>(() => loadSavedSkin());
  const [playerId, setPlayerId] = useState('');
  const [roomCode, setRoomCode] = useState('ALPHA');
  const [roomDraft, setRoomDraft] = useState('ALPHA');
  const [members, setMembers] = useState<RoomMemberInfo[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [phase, setPhase] = useState<MatchPhase>('lobby');
  const [inMatchView, setInMatchView] = useState(false);
  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null);
  const [bullets, setBullets] = useState<BulletEvent[]>([]);
  const [damages, setDamages] = useState<DamageEvent[]>([]);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [voice, setVoice] = useState<VoiceStatus>({
    inVoice: false,
    muted: false,
    deafened: false,
    pushToTalk: false,
    pttActive: false,
    micLevel: 0,
    speaking: false,
    error: null,
    connectedPeers: [],
  });

  const wsRef = useRef<WebSocket | null>(null);
  const voiceRef = useRef<VoiceManager | null>(null);
  const skinRef = useRef<CharacterSkin>(skin);
  skinRef.current = skin;
  const roomCodeRef = useRef<string>(roomCode);
  roomCodeRef.current = roomCode;

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // Initialize WebSocket + WebRTC VoiceManager with auto-reconnect
  useEffect(() => {
    const vm = new VoiceManager(sendWs, (next) => setVoice(next));
    voiceRef.current = vm;

    let closedByEffect = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: roomCodeRef.current || 'ALPHA',
            skin: skinRef.current,
          })
        );
      };

      ws.onmessage = (evt) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(evt.data) as ServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'welcome':
            setPlayerId(msg.playerId);
            setRoomCode(msg.roomCode);
            setRoomDraft(msg.roomCode);
            setMembers(msg.members);
            setChat(msg.chat);
            setPhase(msg.phase);
            break;
          case 'room:update':
            setRoomCode(msg.roomCode);
            setMembers(msg.members);
            setPhase(msg.phase);
            if (msg.phase === 'dropping') {
              setInMatchView(true);
            }
            break;
          case 'match:snapshot':
            setSnapshot(msg.snapshot);
            setPhase(msg.snapshot.phase);
            if (msg.bullets.length > 0) setBullets(msg.bullets);
            if (msg.damages.length > 0) setDamages(msg.damages);
            break;
          case 'chat:message':
            setChat((prev) => (prev.some((m) => m.id === msg.message.id) ? prev : [...prev, msg.message]));
            break;
          case 'voice:peers':
            vm.connectToPeers(msg.peerIds);
            break;
          case 'webrtc:offer':
            vm.handleOffer(msg.fromId, msg.sdp);
            break;
          case 'webrtc:answer':
            vm.handleAnswer(msg.fromId, msg.sdp);
            break;
          case 'webrtc:ice':
            vm.handleIce(msg.fromId, msg.candidate);
            break;
          case 'voice:state':
            setMembers((prev) =>
              prev.map((m) =>
                m.id === msg.playerId
                  ? { ...m, inVoice: msg.inVoice, muted: msg.muted, speaking: msg.speaking }
                  : m
              )
            );
            break;
        }
      };

      ws.onclose = () => {
        if (!closedByEffect) {
          reconnectTimer = window.setTimeout(connect, 1800);
        }
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      vm.destroy();
      wsRef.current?.close();
    };
  }, [sendWs]);

  // Global Push-to-Talk key (V)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key.toLowerCase() === 'v') voiceRef.current?.setPttActive(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'v') voiceRef.current?.setPttActive(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const handleSkinChange = (next: CharacterSkin) => {
    setSkin(next);
    try {
      localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
    sendWs({ type: 'player:skin', skin: next });
  };

  const handleJoinRoom = (code: string) => {
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) || 'ALPHA';
    setRoomCode(clean);
    setRoomDraft(clean);
    sendWs({ type: 'room:join', roomCode: clean, skin: skinRef.current });
  };

  const handleStartMatch = () => {
    setInMatchView(true);
    setSnapshot(null);
    sendWs({ type: 'match:start' });
  };

  const handleExitLobby = () => {
    setInMatchView(false);
    sendWs({ type: 'match:returnLobby' });
  };

  const handleSendInput = useCallback(
    (input: ClientInput) => {
      sendWs({ type: 'match:input', input });
    },
    [sendWs]
  );

  const handleJump = useCallback(() => sendWs({ type: 'match:jump' }), [sendWs]);
  const handleSwitchWeapon = useCallback((weapon: WeaponId) => sendWs({ type: 'match:switchWeapon', weapon }), [sendWs]);
  const handleReload = useCallback(() => sendWs({ type: 'match:reload' }), [sendWs]);
  const handleGloo = useCallback(() => sendWs({ type: 'match:gloo' }), [sendWs]);
  const handleMedkit = useCallback(() => sendWs({ type: 'match:medkit' }), [sendWs]);
  const handlePickup = useCallback(() => sendWs({ type: 'match:pickup' }), [sendWs]);

  if (inMatchView) {
    return (
      <BattleRoyaleArena
        playerId={playerId}
        snapshot={snapshot}
        incomingBullets={bullets}
        incomingDamages={damages}
        voice={voice}
        members={members}
        onSendInput={handleSendInput}
        onJump={handleJump}
        onSwitchWeapon={handleSwitchWeapon}
        onReload={handleReload}
        onGloo={handleGloo}
        onMedkit={handleMedkit}
        onPickup={handlePickup}
        onPlayAgain={handleStartMatch}
        onExitLobby={handleExitLobby}
        onJoinVoice={() => voiceRef.current?.join()}
        onLeaveVoice={() => voiceRef.current?.leave()}
        onToggleMute={() => voiceRef.current?.setMuted(!voice.muted)}
        onToggleDeafen={() => voiceRef.current?.setDeafened(!voice.deafened)}
      />
    );
  }

  const presetInfo = SKIN_PRESETS[skin.presetId];
  const portraitSrc = SKIN_PORTRAITS[skin.presetId];

  return (
    <div className="min-h-screen flex flex-col bg-[#0d1117] text-[#f0f4f8]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 px-6 py-3.5 bg-[#0d1117]/95 backdrop-blur border-b border-slate-800/90">
        <button
          onClick={() => setTab('lobby')}
          className="text-xl font-extrabold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Blaze Drop
        </button>

        <nav className="flex items-center gap-6 text-sm font-medium">
          {(
            [
              { id: 'lobby', label: 'Lobby' },
              { id: 'skins', label: 'Skins' },
              { id: 'voice', label: 'Voice' },
              { id: 'map', label: 'Map' },
            ] as { id: ActiveTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 cursor-pointer ${
                tab === item.id
                  ? 'text-amber-400 border-amber-400'
                  : 'text-slate-400 hover:text-slate-100 border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          onClick={handleStartMatch}
          className="px-5 py-2 text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Start Match
        </button>
      </header>

      <main className="flex-1">
        {tab === 'lobby' && (
          <div className="max-w-6xl mx-auto px-6 py-8 space-y-10">
            {/* Hero Key Art Banner */}
            <section className="relative rounded-xl overflow-hidden border border-slate-800 min-h-[380px] flex items-end bg-[#141a23]">
              {!heroImgFailed ? (
                <img
                  src={HERO_ISLAND_IMAGE}
                  alt="Blaze Drop tropical battle royale island"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-amber-950" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0d1117] via-[#0d1117]/55 to-transparent" />
              <div className="relative z-10 w-full p-8 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="max-w-xl">
                  <div className="text-xs font-medium text-amber-400 mb-2">
                    Room <span className="font-mono">{roomCode}</span> · {members.length} in squad · 14 combatants per drop
                  </div>
                  <h1
                    className="text-4xl sm:text-6xl font-extrabold leading-[1.02] tracking-tight text-white text-balance"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Drop Fast. Build Cover. Own The Circle.
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 mt-3 max-w-lg leading-relaxed">
                    Jump from the flight plane onto a sun-lit tactical island, deploy curved gloo walls under fire, equip custom operator skins, and talk live with your squad.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 mt-6">
                    <button
                      onClick={handleStartMatch}
                      className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {phase === 'active' || phase === 'dropping' ? 'Join Active Match' : 'Drop Into Match'}
                    </button>
                    <button
                      onClick={() => setTab('skins')}
                      className="px-5 py-3 bg-[#141a23]/90 hover:bg-slate-800 border border-slate-600 text-slate-100 font-medium text-sm rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Customize Skin
                    </button>
                  </div>
                </div>

                {/* Equipped Operator Mini Card */}
                <div className="bg-[#0d1117]/88 backdrop-blur-sm border border-slate-700/80 rounded-lg p-3.5 flex items-center gap-3.5 w-full lg:w-[290px] shrink-0">
                  <img
                    src={portraitSrc}
                    alt={presetInfo.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-md object-cover object-top bg-slate-800 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-100 truncate">
                      {skin.callsign}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 truncate">
                      {presetInfo.name} · {presetInfo.role}
                    </div>
                    <button
                      onClick={() => setTab('skins')}
                      className="text-xs font-medium text-amber-400 hover:text-amber-300 mt-2 cursor-pointer"
                    >
                      Open Skin Studio
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Quick Squad Room & Voice Controls Row */}
            <section className="grid md:grid-cols-2 gap-6 items-stretch">
              <div className="rounded-lg border border-slate-800 bg-[#141a23] p-6 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    <Users className="w-4 h-4 text-amber-400" />
                    Squad Lobby
                  </div>
                  <p className="text-sm text-slate-400 mt-1">
                    Share your room code with friends to drop in the same match and voice channel.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleJoinRoom(roomDraft);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={roomDraft}
                    onChange={(e) => setRoomDraft(e.target.value.toUpperCase())}
                    maxLength={10}
                    aria-label="Room code"
                    className="flex-1 max-w-[180px] px-3 py-2 text-sm font-mono uppercase rounded-md bg-[#0d1117] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Join Room
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800 text-xs text-slate-400">
                  {members.map((m) => (
                    <span key={m.id} className="text-slate-200 font-medium">
                      {m.name}
                      {m.id === playerId ? ' (You)' : ''}
                    </span>
                  ))}
                  {members.length === 0 && <span>Connecting to squad room...</span>}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#141a23] p-6 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    <Radio className="w-4 h-4 text-amber-400" />
                    Squad Voice Chat
                  </div>
                  <p className="text-sm text-slate-400 mt-1">
                    {voice.inVoice
                      ? `Microphone live in room ${roomCode}. Hold V when Push-to-Talk is enabled.`
                      : 'Connect your microphone for real-time peer-to-peer squad callouts during combat.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {!voice.inVoice ? (
                    <button
                      onClick={() => voiceRef.current?.join()}
                      className="px-4 py-2 text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Mic className="w-4 h-4" />
                      Join Voice
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => voiceRef.current?.setMuted(!voice.muted)}
                        className={`px-4 py-2 text-sm font-medium rounded-md flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          voice.muted
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                        }`}
                      >
                        {voice.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        {voice.muted ? 'Unmute Mic' : 'Mute Mic'}
                      </button>
                      <button
                        onClick={() => voiceRef.current?.leave()}
                        className="px-4 py-2 text-sm font-medium bg-[#0d1117] border border-slate-700 hover:border-slate-500 text-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        Leave Voice
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setTab('voice')}
                    className="px-4 py-2 text-sm font-medium text-amber-400 hover:text-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    Open Full Comms
                  </button>
                </div>

                {voice.error && <div className="text-xs text-red-300">{voice.error}</div>}
              </div>
            </section>

            {/* Controls Quick Reference */}
            <section className="pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
              <div>
                <div className="font-mono text-amber-400">WASD / Shift</div>
                <div className="text-slate-400 mt-0.5">Move &amp; Sprint</div>
              </div>
              <div>
                <div className="font-mono text-amber-400">Mouse / Click</div>
                <div className="text-slate-400 mt-0.5">Aim &amp; Fire</div>
              </div>
              <div>
                <div className="font-mono text-amber-400">1 – 4 / R</div>
                <div className="text-slate-400 mt-0.5">Weapons &amp; Reload</div>
              </div>
              <div>
                <div className="font-mono text-amber-400">Q / G</div>
                <div className="text-slate-400 mt-0.5">Deploy Gloo Wall</div>
              </div>
              <div>
                <div className="font-mono text-amber-400">E / F</div>
                <div className="text-slate-400 mt-0.5">Medkit &amp; Pickup</div>
              </div>
              <div>
                <div className="font-mono text-amber-400">Space / V</div>
                <div className="text-slate-400 mt-0.5">Jump &amp; Push-to-Talk</div>
              </div>
            </section>
          </div>
        )}

        {tab === 'skins' && (
          <SkinStudio skin={skin} onChange={handleSkinChange} onStartMatch={handleStartMatch} />
        )}

        {tab === 'voice' && (
          <VoiceChatPanel
            roomCode={roomCode}
            playerId={playerId}
            members={members}
            chat={chat}
            voice={voice}
            onJoinRoom={handleJoinRoom}
            onJoinVoice={() => voiceRef.current?.join()}
            onLeaveVoice={() => voiceRef.current?.leave()}
            onToggleMute={() => voiceRef.current?.setMuted(!voice.muted)}
            onToggleDeafen={() => voiceRef.current?.setDeafened(!voice.deafened)}
            onTogglePtt={() => voiceRef.current?.setPushToTalk(!voice.pushToTalk)}
            onPeerVolume={(id, v) => voiceRef.current?.setPeerVolume(id, v)}
            onSendChat={(text) => sendWs({ type: 'chat:send', text })}
          />
        )}

        {tab === 'map' && <IslandMapPreview onStartMatch={handleStartMatch} />}
      </main>

      <footer className="border-t border-slate-800/80 px-6 py-4 text-xs text-slate-500 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-slate-600" />
          <span>Blaze Drop · Battle Royale &amp; Squad Voice</span>
        </div>
        <div className="font-mono tabular-nums">Room {roomCode}</div>
      </footer>
    </div>
  );
}
