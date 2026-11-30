// Zero-backend PeerJS WebRTC P2P networking layer with dual-channel support:
// - Reliable channel (default `reliable: true`) for control, handshake, and discrete game events
// - Fast unreliable channel (`reliable: false`) for high-frequency jet inputs & state snapshots

import Peer, { type DataConnection, type PeerOptions } from 'peerjs';

export const PEER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PUBLIC_SLOTS = 16;
export const GENERATIONS = ['', '-1', '-2', '-3'] as const;
export const JOIN_TIMEOUT_MS = 12000;
export const QUICK_TIMEOUT_MS = 9000;
export const SIGNAL_TIMEOUT_MS = 10000;

const IS_LOCALHOST =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const PEER_PREFIX = IS_LOCALHOST ? 'jetfiredev-' : 'jetfireonline-';

const PEER_OPTS: PeerOptions = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ],
  },
};

export interface LobbyOffer {
  hostId: string;
  code: string;
  isPublic: boolean;
  players: number;
  max: number;
  inMatch: boolean;
  hostName: string;
  killGoal: number;
  rawPeerId?: string;
}

export interface LobbyDecision {
  accept: boolean;
  reason?: string;
  info: LobbyOffer;
}

export interface PeerNetCallbacks {
  onLobbyOffer?: (meta: Record<string, unknown>) => LobbyDecision;
  onPeerJoin?: (conn: DataConnection, meta: Record<string, unknown>) => void;
  onPeerLeave?: (peerId: string) => void;
  onHostDisconnect?: (reason: string) => void;
  onMessage?: (peerId: string, data: unknown) => void;
}

interface PeerChannels {
  reliable: DataConnection;
  fast: DataConnection | null;
}

export function randomRoomCode(length = 5): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PEER_ALPHABET[Math.floor(Math.random() * PEER_ALPHABET.length)];
  }
  return out;
}

export function stripGenerationSuffix(codeOrId: string): string {
  return codeOrId.trim().toUpperCase().replace(/-\d+$/, '');
}

export function peerIdToCode(peerId: string): string {
  const clean = peerId.startsWith(PEER_PREFIX) ? peerId.slice(PEER_PREFIX.length) : peerId;
  return clean.toUpperCase();
}

export function parsePeerNetPacket(data: unknown):
  | { kind: 'welcome'; info: LobbyOffer }
  | { kind: 'refused'; reason: string; info?: LobbyOffer }
  | { kind: 'stay' }
  | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) return null;
  const rec = data as Record<string, unknown>;
  if (rec.__peerNet === 'welcome' && rec.d && typeof rec.d === 'object') {
    return { kind: 'welcome', info: rec.d as LobbyOffer };
  }
  if (rec.__peerNet === 'refused') {
    return {
      kind: 'refused',
      reason: typeof rec.reason === 'string' && rec.reason ? rec.reason : 'connection refused',
      info: rec.d && typeof rec.d === 'object' ? (rec.d as LobbyOffer) : undefined,
    };
  }
  if (rec.__peerNet === 'stay') {
    return { kind: 'stay' };
  }
  return null;
}

function isUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { type?: string; message?: string };
  return e.type === 'unavailable-id' || /is taken/i.test(e.message ?? '');
}

function buildPublicTargets(): string[] {
  const out: string[] = [];
  for (let slot = 0; slot < PUBLIC_SLOTS; slot++) {
    const base = `PUB${slot}`;
    for (const gen of GENERATIONS) {
      out.push(`${PEER_PREFIX}${base}${gen}`);
    }
  }
  return out;
}

function buildJoinTargets(rawCode: string): string[] {
  const clean = rawCode.trim().toUpperCase();
  const base = stripGenerationSuffix(clean);
  const seen = new Set<string>();
  const targets: string[] = [];
  const push = (c: string) => {
    const id = `${PEER_PREFIX}${c}`;
    if (!seen.has(id)) {
      seen.add(id);
      targets.push(id);
    }
  };
  if (clean && clean !== base) push(clean);
  for (const gen of GENERATIONS) {
    push(`${base}${gen}`);
  }
  return targets;
}

function closeConnQuiet(conn: DataConnection | null | undefined): void {
  if (!conn) return;
  try {
    conn.close();
  } catch {
    /* ignore */
  }
}

export class PeerNet {
  peer: Peer | null = null;
  aliasPeer: Peer | null = null;
  isHost = false;
  code = '';
  readonly conns = new Map<string, DataConnection>();
  hostConn: DataConnection | null = null;

  private readonly peerChannels = new Map<string, PeerChannels>();
  private hostFastConn: DataConnection | null = null;
  private callbacks: PeerNetCallbacks;
  private aliasTimer: ReturnType<typeof setTimeout> | null = null;
  private closing = false;

  constructor(callbacks: PeerNetCallbacks = {}) {
    this.callbacks = callbacks;
  }

  setCallbacks(callbacks: PeerNetCallbacks): void {
    this.callbacks = callbacks;
  }

  get myId(): string {
    return this.peer?.id ?? '';
  }

  get peerIds(): string[] {
    return Array.from(this.conns.keys());
  }

  private createPeer(id?: string): Promise<Peer> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = id ? new Peer(id, PEER_OPTS) : new Peer(PEER_OPTS);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          peer.destroy();
        } catch {
          /* ignore */
        }
        reject(new Error('Signaling timeout reaching PeerJS server'));
      }, SIGNAL_TIMEOUT_MS);

      peer.once('open', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(peer);
      });

      peer.once('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          peer.destroy();
        } catch {
          /* ignore */
        }
        reject(err instanceof Error ? err : new Error(String((err as { type?: string })?.type ?? err)));
      });
    });
  }

  private keepAlive(peer: Peer): void {
    peer.on('disconnected', () => {
      if (this.closing || peer.destroyed) return;
      try {
        peer.reconnect();
      } catch {
        /* ignore */
      }
    });
  }

  async host(opts: { isPublic?: boolean; code?: string } = {}): Promise<string> {
    const isPublic = opts.isPublic !== false;
    const requestedCode = opts.code?.trim().toUpperCase() ?? '';
    this.leave();
    this.closing = false;

    let peer: Peer | null = null;
    let claimedCode = '';

    if (requestedCode) {
      peer = await this.createPeer(`${PEER_PREFIX}${requestedCode}`);
      claimedCode = requestedCode;
    } else if (isPublic) {
      for (let slot = 0; slot < PUBLIC_SLOTS; slot++) {
        const candidate = `PUB${slot}`;
        try {
          peer = await this.createPeer(`${PEER_PREFIX}${candidate}`);
          claimedCode = candidate;
          break;
        } catch (err) {
          if (!isUnavailableError(err)) throw err;
        }
      }
      if (!peer) {
        throw new Error('All public lobby slots (16/16) are currently full');
      }
    } else {
      for (let attempt = 0; attempt < 25; attempt++) {
        const candidate = randomRoomCode(5);
        try {
          peer = await this.createPeer(`${PEER_PREFIX}${candidate}`);
          claimedCode = candidate;
          break;
        } catch (err) {
          if (!isUnavailableError(err)) throw err;
        }
      }
      if (!peer) {
        throw new Error('Could not allocate a unique private room code');
      }
    }

    this.peer = peer;
    this.isHost = true;
    this.code = claimedCode;
    this.keepAlive(peer);
    peer.on('connection', (conn) => this.handleIncoming(conn));
    peer.on('error', () => {
      /* Transient signaling errors handled via keepAlive */
    });
    return claimedCode;
  }

  claimAlias(baseCode: string): void {
    this.clearAliasTimer();
    if (this.aliasPeer) {
      try {
        this.aliasPeer.destroy();
      } catch {
        /* ignore */
      }
      this.aliasPeer = null;
    }

    const cleanBase = stripGenerationSuffix(baseCode);
    if (!cleanBase || cleanBase === this.code) return;

    let tries = 0;
    const step = async () => {
      this.aliasTimer = null;
      if (this.closing || !this.isHost || !this.peer || this.peer.destroyed) return;
      tries++;
      try {
        const alias = await this.createPeer(`${PEER_PREFIX}${cleanBase}`);
        if (this.closing || !this.isHost || !this.peer || this.peer.destroyed) {
          try {
            alias.destroy();
          } catch {
            /* ignore */
          }
          return;
        }
        this.aliasPeer = alias;
        this.keepAlive(alias);
        alias.on('connection', (conn) => this.handleIncoming(conn));
        alias.on('error', () => {
          /* ignore */
        });
      } catch {
        if (!this.closing && this.isHost && tries < 20) {
          this.aliasTimer = setTimeout(() => {
            void step();
          }, 5000);
        }
      }
    };

    this.aliasTimer = setTimeout(() => {
      void step();
    }, 5000);
  }

  private handleIncoming(conn: DataConnection): void {
    if (this.closing || !this.isHost) {
      closeConnQuiet(conn);
      return;
    }

    const onOpen = () => {
      const meta = (conn.metadata && typeof conn.metadata === 'object'
        ? conn.metadata
        : {}) as Record<string, unknown>;

      // Secondary fast unreliable channel opened by an already-seated guest
      if (meta.fastChannel && this.conns.has(conn.peer)) {
        const entry = this.peerChannels.get(conn.peer);
        if (entry) {
          closeConnQuiet(entry.fast);
          entry.fast = conn;
        }
        conn.on('data', (data) => {
          if (parsePeerNetPacket(data)) return;
          this.callbacks.onMessage?.(conn.peer, data);
        });
        conn.once('close', () => {
          const cur = this.peerChannels.get(conn.peer);
          if (cur?.fast === conn) cur.fast = null;
        });
        conn.once('error', () => closeConnQuiet(conn));
        return;
      }

      const decision: LobbyDecision = this.callbacks.onLobbyOffer?.(meta) ?? {
        accept: true,
        info: {
          hostId: this.myId,
          code: stripGenerationSuffix(this.code),
          isPublic: this.code.startsWith('PUB'),
          players: this.conns.size + 1,
          max: 8,
          inMatch: true,
          hostName: 'HOST',
          killGoal: 15,
        },
      };

      if (!decision.accept) {
        try {
          conn.send({
            __peerNet: 'refused',
            reason: decision.reason ?? 'room is full',
            d: decision.info,
          });
        } catch {
          /* ignore */
        }
        setTimeout(() => closeConnQuiet(conn), 300);
        return;
      }

      if (meta.probe) {
        let seated = false;
        const probeTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
          if (!seated) closeConnQuiet(conn);
        }, 4000);

        const cleanupProbe = () => {
          if (probeTimer !== null) clearTimeout(probeTimer);
        };

        const onProbeData = (data: unknown) => {
          const pkt = parsePeerNetPacket(data);
          if (pkt?.kind === 'stay') {
            seated = true;
            cleanupProbe();
            conn.off('data', onProbeData);
            conn.off('close', cleanupProbe);
            conn.off('error', cleanupProbe);
            this.seatHostConn(conn, meta);
          }
        };

        conn.on('data', onProbeData);
        conn.once('close', cleanupProbe);
        conn.once('error', cleanupProbe);
        try {
          conn.send({ __peerNet: 'welcome', d: decision.info });
        } catch {
          cleanupProbe();
          closeConnQuiet(conn);
        }
        return;
      }

      try {
        conn.send({ __peerNet: 'welcome', d: decision.info });
      } catch {
        closeConnQuiet(conn);
        return;
      }
      this.seatHostConn(conn, meta);
    };

    if (conn.open) {
      onOpen();
    } else {
      conn.once('open', onOpen);
      conn.once('error', () => closeConnQuiet(conn));
    }
  }

  private seatHostConn(conn: DataConnection, meta: Record<string, unknown>): void {
    const existing = this.peerChannels.get(conn.peer);
    if (existing) {
      if (existing.reliable !== conn) closeConnQuiet(existing.reliable);
      closeConnQuiet(existing.fast);
    }
    this.conns.set(conn.peer, conn);
    this.peerChannels.set(conn.peer, { reliable: conn, fast: null });

    conn.on('data', (data) => {
      const pkt = parsePeerNetPacket(data);
      if (pkt?.kind === 'stay') return;
      this.callbacks.onMessage?.(conn.peer, data);
    });
    conn.once('close', () => this.dropPeer(conn.peer, conn));
    conn.once('error', () => this.dropPeer(conn.peer, conn));

    this.callbacks.onPeerJoin?.(conn, meta);
  }

  private dropPeer(peerId: string, expectedConn?: DataConnection): void {
    const entry = this.peerChannels.get(peerId);
    if (!entry) return;
    if (expectedConn && entry.reliable !== expectedConn) return;
    this.peerChannels.delete(peerId);
    this.conns.delete(peerId);
    closeConnQuiet(entry.reliable);
    closeConnQuiet(entry.fast);
    this.callbacks.onPeerLeave?.(peerId);
  }

  private knockAny(
    peer: Peer,
    targets: string[],
    meta: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<{ conn: DataConnection; info: LobbyOffer }> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const conns: DataConnection[] = [];
      const markTargetDone = new Map<string, () => void>();
      let refuseReason: string | null = null;
      let resolvedCount = 0;

      const finishReject = (reason: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        peer.off('error', onPeerError);
        for (const c of conns) closeConnQuiet(c);
        reject(new Error(reason));
      };

      const maybeExhausted = () => {
        if (settled) return;
        if (resolvedCount >= targets.length) {
          finishReject(refuseReason || 'Room not found or offline');
        }
      };

      const timer = setTimeout(() => {
        finishReject(refuseReason || 'Connection to host timed out');
      }, timeoutMs);

      const onPeerError = (err: { type?: string; message?: string }) => {
        if (settled) return;
        if (err?.type === 'peer-unavailable') {
          const msg = err.message ?? '';
          const sortedTargets = Array.from(markTargetDone.keys()).sort((a, b) => b.length - a.length);
          for (const t of sortedTargets) {
            if (msg.endsWith(t) || msg.includes(` ${t}`)) {
              markTargetDone.get(t)?.();
              return;
            }
          }
        }
      };
      peer.on('error', onPeerError);

      for (const target of targets) {
        let done = false;
        const markDone = () => {
          if (done) return;
          done = true;
          resolvedCount++;
          maybeExhausted();
        };
        markTargetDone.set(target, markDone);

        let conn: DataConnection;
        try {
          conn = peer.connect(target, { metadata: meta, reliable: true });
        } catch {
          markDone();
          continue;
        }
        conns.push(conn);

        conn.on('data', (data) => {
          if (settled) return;
          const pkt = parsePeerNetPacket(data);
          if (!pkt) return;
          if (pkt.kind === 'welcome') {
            settled = true;
            clearTimeout(timer);
            peer.off('error', onPeerError);
            for (const c of conns) {
              if (c !== conn) closeConnQuiet(c);
            }
            resolve({ conn, info: pkt.info });
          } else if (pkt.kind === 'refused') {
            refuseReason = pkt.reason;
            closeConnQuiet(conn);
            markDone();
          }
        });
        conn.once('close', markDone);
        conn.once('error', markDone);
      }

      maybeExhausted();
    });
  }

  private probeAll(
    peer: Peer,
    targets: string[],
    meta: Record<string, unknown>,
    timeoutMs: number,
    waitAfterFirstMs: number,
    onStatus?: (msg: string) => void,
  ): Promise<{
    open: Array<{ conn: DataConnection; info: LobbyOffer }>;
    refused: Array<{ reason: string; info?: LobbyOffer }>;
    allConns: DataConnection[];
  }> {
    return new Promise((resolve) => {
      let settled = false;
      const open: Array<{ conn: DataConnection; info: LobbyOffer }> = [];
      const refused: Array<{ reason: string; info?: LobbyOffer }> = [];
      const allConns: DataConnection[] = [];
      const markTargetDone = new Map<string, () => void>();
      let firstGraceTimer: ReturnType<typeof setTimeout> | null = null;
      let doneCount = 0;

      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(hardTimer);
        if (firstGraceTimer !== null) clearTimeout(firstGraceTimer);
        peer.off('error', onPeerErr);
        resolve({ open, refused, allConns });
      };

      const checkDone = () => {
        if (!settled && doneCount >= targets.length) {
          finish();
        }
      };

      const hardTimer = setTimeout(finish, timeoutMs);
      const onPeerErr = (err: { type?: string; message?: string }) => {
        if (settled) return;
        if (err?.type === 'peer-unavailable') {
          const msg = err.message ?? '';
          const sortedTargets = Array.from(markTargetDone.keys()).sort((a, b) => b.length - a.length);
          for (const t of sortedTargets) {
            if (msg.endsWith(t) || msg.includes(` ${t}`)) {
              markTargetDone.get(t)?.();
              return;
            }
          }
        }
      };
      peer.on('error', onPeerErr);

      for (const target of targets) {
        let answered = false;
        const markAnswered = () => {
          if (answered) return;
          answered = true;
          doneCount++;
          checkDone();
        };
        markTargetDone.set(target, markAnswered);

        let conn: DataConnection;
        try {
          conn = peer.connect(target, { metadata: { ...meta, probe: true }, reliable: true });
        } catch {
          markAnswered();
          continue;
        }
        allConns.push(conn);

        conn.on('data', (data) => {
          if (settled) return;
          const pkt = parsePeerNetPacket(data);
          if (!pkt) return;
          if (pkt.kind === 'welcome') {
            open.push({ conn, info: { ...pkt.info, rawPeerId: conn.peer } });
            onStatus?.(`Found ${open.length} open public ${open.length === 1 ? 'room' : 'rooms'}...`);
            if (open.length === 1 && firstGraceTimer === null) {
              firstGraceTimer = setTimeout(finish, waitAfterFirstMs);
            }
            markAnswered();
          } else if (pkt.kind === 'refused') {
            refused.push({ reason: pkt.reason, info: pkt.info ? { ...pkt.info, rawPeerId: conn.peer } : undefined });
            closeConnQuiet(conn);
            markAnswered();
          }
        });

        conn.once('close', markAnswered);
        conn.once('error', markAnswered);
      }

      checkDone();
    });
  }

  async join(
    rawCode: string,
    meta: Record<string, unknown> = {},
  ): Promise<{ conn: DataConnection; info: LobbyOffer }> {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) throw new Error('Enter a room code to join');
    this.leave();
    this.closing = false;

    const peer = await this.createPeer();
    this.peer = peer;
    this.keepAlive(peer);

    const targets = buildJoinTargets(clean);
    try {
      const { conn, info } = await this.knockAny(peer, targets, { ...meta, probe: false }, JOIN_TIMEOUT_MS);
      this.wireGuestConnection(conn);
      return { conn, info };
    } catch (err) {
      this.leave();
      throw err;
    }
  }

  async quickJoin(
    meta: Record<string, unknown> = {},
    onStatus?: (msg: string) => void,
  ): Promise<{ conn: DataConnection; info: LobbyOffer }> {
    this.leave();
    this.closing = false;

    onStatus?.('Connecting to matchmaking network...');
    const peer = await this.createPeer();
    this.peer = peer;
    this.keepAlive(peer);

    onStatus?.('Scanning open public skies...');
    const targets = buildPublicTargets();
    const { open, allConns } = await this.probeAll(peer, targets, meta, QUICK_TIMEOUT_MS, 1200, onStatus);

    const joinable = open
      .filter((o) => o.info.players < o.info.max)
      .sort((a, b) => b.info.players - a.info.players);

    if (joinable.length === 0) {
      for (const c of allConns) closeConnQuiet(c);
      this.leave();
      throw new Error('no open public lobbies');
    }

    const winner = joinable[0];
    for (const c of allConns) {
      if (c !== winner.conn) closeConnQuiet(c);
    }

    try {
      winner.conn.send({ __peerNet: 'stay' });
    } catch {
      closeConnQuiet(winner.conn);
      this.leave();
      throw new Error('Host disconnected before seat confirmation');
    }

    this.wireGuestConnection(winner.conn);
    return winner;
  }

  async listLobbies(
    meta: Record<string, unknown> = {},
    onStatus?: (msg: string) => void,
  ): Promise<LobbyOffer[]> {
    onStatus?.('Scanning open public rooms...');
    const probePeer = await this.createPeer();
    try {
      const targets = buildPublicTargets();
      const { open, refused, allConns } = await this.probeAll(
        probePeer,
        targets,
        meta,
        QUICK_TIMEOUT_MS,
        1800,
        onStatus,
      );
      for (const c of allConns) closeConnQuiet(c);

      const byBase = new Map<string, LobbyOffer>();
      const consider = (offer?: LobbyOffer) => {
        if (!offer) return;
        const base = stripGenerationSuffix(offer.code);
        const normalized: LobbyOffer = { ...offer, code: base };
        const prev = byBase.get(base);
        if (!prev || normalized.players > prev.players) {
          byBase.set(base, normalized);
        }
      };

      for (const o of open) consider(o.info);
      for (const r of refused) consider(r.info);

      return Array.from(byBase.values()).sort((a, b) => b.players - a.players);
    } finally {
      try {
        probePeer.destroy();
      } catch {
        /* ignore */
      }
    }
  }

  private wireGuestConnection(conn: DataConnection): void {
    this.hostConn = conn;
    this.isHost = false;
    this.code = peerIdToCode(conn.peer);

    // Open a companion unreliable channel for high-rate inputs and state snapshots
    if (this.peer && !this.peer.destroyed) {
      try {
        const fast = this.peer.connect(conn.peer, {
          metadata: { fastChannel: true },
          reliable: false,
        });
        this.hostFastConn = fast;
        fast.on('data', (data) => {
          if (parsePeerNetPacket(data)) return;
          this.callbacks.onMessage?.(conn.peer, data);
        });
        fast.once('close', () => {
          if (this.hostFastConn === fast) this.hostFastConn = null;
        });
        fast.once('error', () => closeConnQuiet(fast));
      } catch {
        this.hostFastConn = null;
      }
    }

    conn.on('data', (data) => {
      if (parsePeerNetPacket(data)) return;
      this.callbacks.onMessage?.(conn.peer, data);
    });
    conn.once('close', () => {
      if (this.hostConn !== conn) return;
      this.hostConn = null;
      closeConnQuiet(this.hostFastConn);
      this.hostFastConn = null;
      if (!this.closing) {
        this.callbacks.onHostDisconnect?.('Connection to host closed');
      }
    });
    conn.once('error', () => {
      if (this.hostConn !== conn) return;
      this.hostConn = null;
      closeConnQuiet(this.hostFastConn);
      this.hostFastConn = null;
      if (!this.closing) {
        this.callbacks.onHostDisconnect?.('WebRTC connection error');
      }
    });
  }

  sendTo(peerId: string, payload: unknown, opts: { unreliable?: boolean } = {}): boolean {
    const entry = this.peerChannels.get(peerId);
    const targetConn =
      opts.unreliable && entry?.fast && entry.fast.open
        ? entry.fast
        : entry?.reliable ?? this.conns.get(peerId);
    if (!targetConn || !targetConn.open) return false;
    try {
      targetConn.send(payload);
      return true;
    } catch {
      return false;
    }
  }

  sendToHost(payload: unknown, opts: { unreliable?: boolean } = {}): boolean {
    const targetConn =
      opts.unreliable && this.hostFastConn && this.hostFastConn.open
        ? this.hostFastConn
        : this.hostConn;
    if (!targetConn || !targetConn.open) return false;
    try {
      targetConn.send(payload);
      return true;
    } catch {
      return false;
    }
  }

  broadcast(payload: unknown, opts: { unreliable?: boolean } = {}): void {
    for (const [peerId, entry] of this.peerChannels.entries()) {
      const conn =
        opts.unreliable && entry.fast && entry.fast.open
          ? entry.fast
          : entry.reliable ?? this.conns.get(peerId);
      if (!conn || !conn.open) continue;
      try {
        conn.send(payload);
      } catch {
        /* ignore single peer send failure */
      }
    }
  }

  private clearAliasTimer(): void {
    if (this.aliasTimer !== null) {
      clearTimeout(this.aliasTimer);
      this.aliasTimer = null;
    }
  }

  leave(): void {
    this.closing = true;
    this.clearAliasTimer();
    for (const entry of this.peerChannels.values()) {
      closeConnQuiet(entry.reliable);
      closeConnQuiet(entry.fast);
    }
    this.peerChannels.clear();
    this.conns.clear();
    closeConnQuiet(this.hostFastConn);
    this.hostFastConn = null;
    if (this.hostConn) {
      closeConnQuiet(this.hostConn);
      this.hostConn = null;
    }
    if (this.aliasPeer) {
      try {
        this.aliasPeer.destroy();
      } catch {
        /* ignore */
      }
      this.aliasPeer = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        /* ignore */
      }
      this.peer = null;
    }
    this.isHost = false;
    this.code = '';
  }
}
