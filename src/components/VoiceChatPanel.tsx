import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Headphones,
  HeadphoneOff,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
} from 'lucide-react';
import { ChatMessage, RoomMemberInfo } from '../shared/gameTypes';
import { VoiceStatus } from '../game/voiceManager';
import { SKIN_PORTRAITS } from '../game/skinAssets';

interface VoiceChatPanelProps {
  roomCode: string;
  playerId: string;
  members: RoomMemberInfo[];
  chat: ChatMessage[];
  voice: VoiceStatus;
  onJoinRoom: (code: string) => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onTogglePtt: () => void;
  onPeerVolume: (peerId: string, volume: number) => void;
  onSendChat: (text: string) => void;
}

export const VoiceChatPanel: React.FC<VoiceChatPanelProps> = ({
  roomCode,
  playerId,
  members,
  chat,
  voice,
  onJoinRoom,
  onJoinVoice,
  onLeaveVoice,
  onToggleMute,
  onToggleDeafen,
  onTogglePtt,
  onPeerVolume,
  onSendChat,
}) => {
  const [roomInput, setRoomInput] = useState(roomCode);
  const [chatInput, setChatInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [peerVols, setPeerVols] = useState<Record<string, number>>({});
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRoomInput(roomCode);
  }, [roomCode]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.length]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatInput('');
  };

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = roomInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
    if (clean) onJoinRoom(clean);
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Squad Voice &amp; Comms
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time peer-to-peer WebRTC voice chat and squad messaging linked directly to your active match room.
          </p>
        </div>

        <form onSubmit={handleRoomSubmit} className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
            maxLength={10}
            aria-label="Squad room code"
            className="w-32 px-3 py-2 text-sm font-mono uppercase rounded-md bg-[#0d1117] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            Switch Room
          </button>
          <button
            type="button"
            onClick={handleCopy}
            title="Copy room code"
            className="px-3 py-2 text-sm bg-[#141a23] border border-slate-700 hover:border-slate-500 text-slate-200 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </form>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 mt-8 items-stretch">
        {/* Left: Voice Controls + Active Squad Members */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Voice Connection Control Block */}
          <div className="rounded-lg border border-slate-800 bg-[#141a23] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-100">
                  Voice Channel · <span className="font-mono text-amber-400">{roomCode}</span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  {voice.inVoice
                    ? `Connected · ${voice.connectedPeers.length} peer${voice.connectedPeers.length === 1 ? '' : 's'}`
                    : 'Not connected to microphone'}
                </div>
              </div>

              {!voice.inVoice ? (
                <button
                  onClick={onJoinVoice}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                  Join Voice
                </button>
              ) : (
                <button
                  onClick={onLeaveVoice}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-500 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  Leave
                </button>
              )}
            </div>

            {voice.error && (
              <div className="text-xs text-red-300 bg-red-950/50 border border-red-900 rounded-md px-3 py-2">
                {voice.error}
              </div>
            )}

            {/* Live Mic Level Bar */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span>Microphone Input Level</span>
                <span className="font-mono tabular-nums">
                  {voice.inVoice
                    ? voice.muted
                      ? 'Muted'
                      : voice.pushToTalk && !voice.pttActive
                      ? 'Hold V to speak'
                      : voice.speaking
                      ? 'Transmitting'
                      : 'Listening'
                    : 'Idle'}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-sm bg-[#0d1117] border border-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    voice.speaking ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.round(voice.micLevel * 100)}%` }}
                />
              </div>
            </div>

            {/* Mic / Deafen / Push-to-Talk buttons */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                onClick={onToggleMute}
                disabled={!voice.inVoice}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  voice.muted
                    ? 'bg-red-950/60 border-red-800 text-red-200'
                    : 'bg-[#0d1117] border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {voice.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {voice.muted ? 'Unmute' : 'Mute'}
              </button>

              <button
                onClick={onToggleDeafen}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  voice.deafened
                    ? 'bg-red-950/60 border-red-800 text-red-200'
                    : 'bg-[#0d1117] border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {voice.deafened ? (
                  <HeadphoneOff className="w-3.5 h-3.5" />
                ) : (
                  <Headphones className="w-3.5 h-3.5" />
                )}
                {voice.deafened ? 'Deafened' : 'Deafen'}
              </button>

              <button
                onClick={onTogglePtt}
                className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  voice.pushToTalk
                    ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                    : 'bg-[#0d1117] border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {voice.pushToTalk ? 'PTT: V' : 'Open Mic'}
              </button>
            </div>
          </div>

          {/* Connected Squad Roster */}
          <div className="rounded-lg border border-slate-800 bg-[#141a23] p-5 flex-1">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400 mb-3">
              <span>Squad Members</span>
              <span className="tabular-nums">{members.length} online</span>
            </div>
            <div className="space-y-3">
              {members.map((m) => {
                const isSelf = m.id === playerId;
                const vol = peerVols[m.id] ?? 100;
                const portrait = SKIN_PORTRAITS[m.skin.presetId];
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-md border transition-colors ${
                      m.speaking
                        ? 'border-emerald-500/70 bg-emerald-950/20'
                        : 'border-slate-800 bg-[#0d1117]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={portrait}
                        alt={m.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-md object-cover object-top bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 truncate">
                          <span className="truncate">{m.name}</span>
                          {isSelf && <span className="text-xs font-normal text-slate-400">(You)</span>}
                          {m.isHost && <span className="text-xs font-normal text-amber-400">· Host</span>}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                          {m.inVoice ? (
                            m.muted ? (
                              <>
                                <MicOff className="w-3 h-3 text-red-400" />
                                <span>Mic muted</span>
                              </>
                            ) : m.speaking ? (
                              <>
                                <Mic className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-300">Speaking</span>
                              </>
                            ) : (
                              <>
                                <Mic className="w-3 h-3 text-slate-400" />
                                <span>In voice</span>
                              </>
                            )
                          ) : (
                            <span>Voice off</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isSelf && m.inVoice && (
                      <div className="flex items-center gap-2 mt-3 pt-2 border-t border-slate-800/80">
                        <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={vol}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            setPeerVols((prev) => ({ ...prev, [m.id]: next }));
                            onPeerVolume(m.id, next / 100);
                          }}
                          className="w-full accent-amber-500 h-1.5 cursor-pointer"
                          aria-label={`Volume for ${m.name}`}
                        />
                        <span className="text-[11px] font-mono text-slate-400 w-9 text-right tabular-nums">
                          {vol}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Real-Time Squad Text Chat */}
        <div className="lg:col-span-7 flex flex-col rounded-lg border border-slate-800 bg-[#141a23] overflow-hidden min-h-[460px]">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
            <span className="text-sm font-semibold text-slate-100">Squad Text Channel</span>
            <span className="text-xs text-slate-400">Live room sync</span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[460px]">
            {chat.map((msg) => {
              const isSelf = msg.senderId === playerId;
              if (msg.system) {
                return (
                  <div key={msg.id} className="text-xs text-slate-400 py-1 border-b border-slate-800/60">
                    <span className="text-amber-400 font-medium">{msg.senderName}</span>
                    <span className="mx-1.5">·</span>
                    <span>{msg.text}</span>
                  </div>
                );
              }
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                    <span className="font-medium text-slate-300">{msg.senderName}</span>
                    <span className="font-mono tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div
                    className={`px-3.5 py-2 rounded-md text-sm max-w-[85%] ${
                      isSelf
                        ? 'bg-amber-500 text-slate-950 font-medium'
                        : 'bg-[#0d1117] border border-slate-800 text-slate-200'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleChatSubmit} className="p-4 border-t border-slate-800 flex items-center gap-2 bg-[#11161d]">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              maxLength={220}
              placeholder="Send a callout to your squad..."
              className="flex-1 px-3.5 py-2.5 text-sm rounded-md bg-[#0d1117] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
