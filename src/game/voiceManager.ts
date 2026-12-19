type SignalSender = (payload: Record<string, unknown>) => void;

export interface VoiceStatus {
  inVoice: boolean;
  muted: boolean;
  deafened: boolean;
  pushToTalk: boolean;
  pttActive: boolean;
  micLevel: number; // 0..1
  speaking: boolean;
  error: string | null;
  connectedPeers: string[];
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class VoiceManager {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private meterTimer: number | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioEls = new Map<string, HTMLAudioElement>();
  private peerVolumes = new Map<string, number>();
  private sendSignal: SignalSender;
  private onUpdate: (status: VoiceStatus) => void;

  public status: VoiceStatus = {
    inVoice: false,
    muted: false,
    deafened: false,
    pushToTalk: false,
    pttActive: false,
    micLevel: 0,
    speaking: false,
    error: null,
    connectedPeers: [],
  };

  private lastSentSpeaking = false;

  constructor(sendSignal: SignalSender, onUpdate: (status: VoiceStatus) => void) {
    this.sendSignal = sendSignal;
    this.onUpdate = onUpdate;
  }

  private emit() {
    this.status.connectedPeers = Array.from(this.peers.keys());
    this.onUpdate({ ...this.status });
  }

  private syncTracks() {
    if (!this.stream) return;
    const enabled =
      this.status.inVoice &&
      !this.status.muted &&
      (!this.status.pushToTalk || this.status.pttActive);
    for (const track of this.stream.getAudioTracks()) {
      track.enabled = enabled;
    }
  }

  private sendVoiceState() {
    this.sendSignal({
      type: 'voice:state',
      inVoice: this.status.inVoice,
      muted: this.status.muted,
      speaking: this.status.speaking,
    });
  }

  public async join(): Promise<void> {
    if (this.status.inVoice) return;
    this.status.error = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access is not supported in this browser.');
      }
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      this.status.inVoice = true;
      this.syncTracks();
      this.startMicMeter();
      this.sendVoiceState();
      this.emit();
    } catch (err) {
      this.status.error =
        err instanceof Error
          ? err.message
          : 'Microphone permission denied. Allow mic access to use squad voice chat.';
      this.status.inVoice = false;
      this.emit();
    }
  }

  public leave(): void {
    this.stopMicMeter();
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    for (const [id, pc] of this.peers.entries()) {
      pc.close();
      this.removeAudioEl(id);
    }
    this.peers.clear();
    this.status.inVoice = false;
    this.status.speaking = false;
    this.status.micLevel = 0;
    this.sendVoiceState();
    this.emit();
  }

  public setMuted(muted: boolean) {
    this.status.muted = muted;
    this.syncTracks();
    if (muted) {
      this.status.speaking = false;
      this.status.micLevel = 0;
    }
    this.sendVoiceState();
    this.emit();
  }

  public setDeafened(deafened: boolean) {
    this.status.deafened = deafened;
    for (const [id, el] of this.audioEls.entries()) {
      el.muted = deafened;
      el.volume = deafened ? 0 : this.peerVolumes.get(id) ?? 1;
    }
    this.emit();
  }

  public setPushToTalk(enabled: boolean) {
    this.status.pushToTalk = enabled;
    this.syncTracks();
    this.emit();
  }

  public setPttActive(active: boolean) {
    if (this.status.pttActive === active) return;
    this.status.pttActive = active;
    this.syncTracks();
    this.emit();
  }

  public setPeerVolume(peerId: string, volume: number) {
    const v = Math.max(0, Math.min(1, volume));
    this.peerVolumes.set(peerId, v);
    const el = this.audioEls.get(peerId);
    if (el) {
      el.volume = this.status.deafened ? 0 : v;
    }
  }

  private startMicMeter() {
    if (!this.stream) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
    const src = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;
    src.connect(this.analyser);

    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.meterTimer = window.setInterval(() => {
      if (!this.analyser) return;
      const canTransmit =
        this.status.inVoice &&
        !this.status.muted &&
        (!this.status.pushToTalk || this.status.pttActive);

      if (!canTransmit) {
        this.status.micLevel = 0;
        this.status.speaking = false;
      } else {
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length / 255;
        this.status.micLevel = Math.min(1, avg * 2.6);
        this.status.speaking = this.status.micLevel > 0.08;
      }

      if (this.status.speaking !== this.lastSentSpeaking) {
        this.lastSentSpeaking = this.status.speaking;
        this.sendVoiceState();
      }
      this.emit();
    }, 90);
  }

  private stopMicMeter() {
    if (this.meterTimer !== null) {
      clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
  }

  private removeAudioEl(peerId: string) {
    const el = this.audioEls.get(peerId);
    if (el) {
      el.srcObject = null;
      el.remove();
      this.audioEls.delete(peerId);
    }
  }

  private getOrCreatePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        pc.addTrack(track, this.stream);
      }
    }

    pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        this.sendSignal({
          type: 'webrtc:ice',
          targetId: peerId,
          candidate: evt.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (evt) => {
      const [remoteStream] = evt.streams;
      if (!remoteStream) return;
      let el = this.audioEls.get(peerId);
      if (!el) {
        el = document.createElement('audio');
        el.autoplay = true;
        el.setAttribute('playsinline', 'true');
        el.style.display = 'none';
        document.body.appendChild(el);
        this.audioEls.set(peerId, el);
      }
      el.srcObject = remoteStream;
      el.muted = this.status.deafened;
      el.volume = this.status.deafened ? 0 : this.peerVolumes.get(peerId) ?? 1;
      el.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        pc.close();
        this.peers.delete(peerId);
        this.removeAudioEl(peerId);
        this.emit();
      }
    };

    this.peers.set(peerId, pc);
    this.emit();
    return pc;
  }

  public async connectToPeers(peerIds: string[]) {
    if (!this.status.inVoice) return;
    for (const peerId of peerIds) {
      if (this.peers.has(peerId)) continue;
      try {
        const pc = this.getOrCreatePeer(peerId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.sendSignal({
          type: 'webrtc:offer',
          targetId: peerId,
          sdp: offer,
        });
      } catch {
        // Ignore transient WebRTC negotiation error
      }
    }
  }

  public async handleOffer(fromId: string, sdp: RTCSessionDescriptionInit) {
    if (!this.status.inVoice) return;
    try {
      const pc = this.getOrCreatePeer(fromId);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.sendSignal({
        type: 'webrtc:answer',
        targetId: fromId,
        sdp: answer,
      });
    } catch {
      // Ignore
    }
  }

  public async handleAnswer(fromId: string, sdp: RTCSessionDescriptionInit) {
    const pc = this.peers.get(fromId);
    if (!pc) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    } catch {
      // Ignore
    }
  }

  public async handleIce(fromId: string, candidate: RTCIceCandidateInit) {
    const pc = this.peers.get(fromId);
    if (!pc) return;
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore
    }
  }

  public destroy() {
    this.leave();
  }
}
