// Combines PeerNet dual-channel WebRTC P2P topology with Jetfire's authoritative GameRoom
// simulation and OnlineClientSession prediction/reconciliation layer.

import {
  CLOSE_CODES,
  LINK_DEAD_MS,
  MAX_PLAYERS,
  OP_INPUT,
  OP_SNAPSHOT,
  PROTOCOL_VERSION,
  TICK_DT,
} from '../../../shared/constants.ts';
import {
  decodeInputPacket,
  decodePing,
  encodeEventBatch,
  encodePong,
  encodeSnapshot,
  peekOpcode,
  prepareSnapshotEntities,
} from '../../../shared/codec.ts';
import { GameRoom, sanitizeCallsign } from '../../../shared/room.ts';
import { sanitizeConfig } from '../../../shared/sim.ts';
import type { PublicRoomSummary, WorldConfig } from '../../../shared/types.ts';
import {
  PeerNet,
  parsePeerNetPacket,
  peerIdToCode,
  stripGenerationSuffix,
  type LobbyDecision,
  type LobbyOffer,
} from './peerNet.ts';
import type { Transport, TransportHandlers, TransportReadyState } from './transport.ts';

const LAST_ROOM_STORAGE_KEY = 'fje_last_online_room_v1';
const SILENCE_SWEEP_MS = LINK_DEAD_MS + 1500;

export interface OnlineUiStatus {
  statusText: string;
  isSearching: boolean;
  isMigrating: boolean;
  lastRoomCode: string;
}

interface MigrationPlayerRecord {
  token: string;
  peerId: string;
  callsign: string;
  kills: number;
  deaths: number;
  botKills: number;
}

interface MetaSyncPayload {
  type: 'metaSync';
  baseCode: string;
  gen: number;
  isPublic: boolean;
  config: WorldConfig;
  matchState: number;
  winnerId: number;
  nextEventSeq: number;
  hostPeerId: string;
  order: string[];
  players: MigrationPlayerRecord[];
}

type ConnectIntent =
  | {
      kind: 'host';
      callsign: string;
      isPublic: boolean;
      killGoal: number;
      config?: Partial<WorldConfig>;
    }
  | {
      kind: 'join';
      code: string;
      callsign: string;
    }
  | {
      kind: 'quick';
      callsign: string;
      killGoal: number;
      config?: Partial<WorldConfig>;
    };

function readLastRoomCode(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return (localStorage.getItem(LAST_ROOM_STORAGE_KEY) || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

function writeLastRoomCode(code: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const clean = stripGenerationSuffix(code);
    if (clean) localStorage.setItem(LAST_ROOM_STORAGE_KEY, clean);
  } catch {
    /* ignore storage errors */
  }
}

function randomToken(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return `tok-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

function extractGeneration(code: string): number {
  const m = /-(\d+)$/.exec(code.trim());
  return m ? Number(m[1]) || 0 : 0;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(
    v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      !(v instanceof ArrayBuffer) &&
      !ArrayBuffer.isView(v),
  );
}

function toArrayBuffer(data: unknown): ArrayBuffer | null {
  if (data instanceof ArrayBuffer) return data;
  if (ArrayBuffer.isView(data)) {
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  }
  return null;
}

function toUint8Copy(data: Uint8Array | ArrayBuffer): Uint8Array {
  const view =
    data instanceof ArrayBuffer
      ? new Uint8Array(data)
      : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return view.slice();
}

export class PeerOnlineManager implements Transport {
  private readonly peerNet = new PeerNet();
  private handlers: TransportHandlers = {};
  private state: TransportReadyState = 'closed';
  private opSeq = 0;

  private uiStatus: OnlineUiStatus = {
    statusText: '',
    isSearching: false,
    isMigrating: false,
    lastRoomCode: readLastRoomCode(),
  };
  private readonly statusListeners = new Set<(s: OnlineUiStatus) => void>();

  private intent: ConnectIntent | null = null;
  private readonly localToken: string = randomToken();
  private localCallsign = 'PILOT';

  // Host state
  private room: GameRoom | null = null;
  private hostBaseCode = '';
  private hostGen = 0;
  private localHostSlotId: number | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickMs = 0;
  private tickAccumSec = 0;
  private lastMetaSyncTick = 0;

  private readonly peerToSlot = new Map<string, number>();
  private readonly slotToPeer = new Map<number, string>();
  private readonly slotToToken = new Map<number, string>();
  private readonly peerLastSeen = new Map<string, number>();
  private readonly migrationSavedByToken = new Map<string, MigrationPlayerRecord>();
  private readonly migrationSavedByCallsign = new Map<string, MigrationPlayerRecord>();

  // Guest / Migration state
  private activeRole: 'none' | 'host' | 'guest' = 'none';
  private latestMeta: MetaSyncPayload | null = null;
  private myGuestPeerId = '';
  private migrationActive = false;

  constructor() {
    this.wirePeerCallbacks();
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.handleUnload);
    }
  }

  private readonly handleUnload = (): void => {
    this.leaveRoom();
  };

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.handleUnload);
    }
    this.leaveRoom();
    this.statusListeners.clear();
  }

  get readyState(): TransportReadyState {
    return this.state;
  }

  setHandlers(handlers: TransportHandlers): void {
    this.handlers = handlers;
  }

  subscribeStatus(cb: (s: OnlineUiStatus) => void): () => void {
    this.statusListeners.add(cb);
    cb({ ...this.uiStatus });
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  getStatus(): OnlineUiStatus {
    return { ...this.uiStatus };
  }

  private emitStatus(patch: Partial<OnlineUiStatus>): void {
    this.uiStatus = { ...this.uiStatus, ...patch };
    const snap = { ...this.uiStatus };
    for (const cb of this.statusListeners) {
      cb(snap);
    }
  }

  prepareHost(opts: {
    callsign: string;
    isPublic: boolean;
    killGoal: number;
    config?: Partial<WorldConfig>;
  }): void {
    this.resetSessionBeforeNewAction();
    this.localCallsign = sanitizeCallsign(opts.callsign, 'HOST');
    this.intent = {
      kind: 'host',
      callsign: this.localCallsign,
      isPublic: opts.isPublic,
      killGoal: opts.killGoal,
      config: opts.config,
    };
  }

  prepareJoin(code: string, callsign: string): void {
    this.resetSessionBeforeNewAction();
    this.localCallsign = sanitizeCallsign(callsign, 'WINGMAN');
    this.intent = {
      kind: 'join',
      code: code.trim().toUpperCase(),
      callsign: this.localCallsign,
    };
  }

  prepareQuickPlay(opts: {
    callsign: string;
    killGoal: number;
    config?: Partial<WorldConfig>;
  }): void {
    this.resetSessionBeforeNewAction();
    this.localCallsign = sanitizeCallsign(opts.callsign, 'PILOT');
    this.intent = {
      kind: 'quick',
      callsign: this.localCallsign,
      killGoal: opts.killGoal,
      config: opts.config,
    };
  }

  private resetSessionBeforeNewAction(): void {
    this.opSeq++;
    this.stopHostLoop();
    this.peerNet.leave();
    this.room = null;
    this.hostBaseCode = '';
    this.hostGen = 0;
    this.localHostSlotId = null;
    this.peerToSlot.clear();
    this.slotToPeer.clear();
    this.slotToToken.clear();
    this.peerLastSeen.clear();
    this.migrationSavedByToken.clear();
    this.migrationSavedByCallsign.clear();
    this.latestMeta = null;
    this.myGuestPeerId = '';
    this.migrationActive = false;
    this.activeRole = 'none';
    this.state = 'closed';
  }

  async listPublicRooms(): Promise<PublicRoomSummary[]> {
    const myOp = this.opSeq;
    this.emitStatus({ statusText: 'Scanning open public rooms...', isSearching: true });
    try {
      const offers: LobbyOffer[] = await this.peerNet.listLobbies(
        { callsign: this.localCallsign, protocolVersion: PROTOCOL_VERSION },
        (msg) => {
          if (myOp === this.opSeq) this.emitStatus({ statusText: msg });
        },
      );
      if (myOp === this.opSeq) {
        this.emitStatus({
          statusText:
            offers.length > 0
              ? `Found ${offers.length} open public ${offers.length === 1 ? 'room' : 'rooms'}`
              : 'No public rooms open yet',
          isSearching: false,
        });
      }
      return offers.map((o) => ({
        roomId: stripGenerationSuffix(o.code),
        hostCallsign: o.hostName || 'HOST',
        playerCount: o.players,
        maxPlayers: o.max || MAX_PLAYERS,
        killGoal: o.killGoal || 15,
        matchState: 0,
        createdAtMs: Date.now(),
      }));
    } catch {
      if (myOp === this.opSeq) {
        this.emitStatus({ statusText: '', isSearching: false });
      }
      return [];
    }
  }

  connect(): void {
    if (this.state === 'open' || this.state === 'connecting') return;
    const myOp = ++this.opSeq;
    this.state = 'connecting';

    if (this.migrationActive && this.latestMeta) {
      void this.runMigrationOrReconnect(myOp);
      return;
    }

    const intent = this.intent;
    if (!intent) {
      this.state = 'closed';
      this.handlers.onClose?.(1000, 'Select Create, Join, or Quick Play');
      return;
    }

    void this.runConnectIntent(intent, myOp);
  }

  private async runConnectIntent(intent: ConnectIntent, myOp: number): Promise<void> {
    try {
      if (intent.kind === 'host') {
        await this.startHostingFresh({
          callsign: intent.callsign,
          isPublic: intent.isPublic,
          killGoal: intent.killGoal,
          config: intent.config,
          myOp,
        });
        return;
      }

      if (intent.kind === 'join') {
        this.emitStatus({
          statusText: `Joining room ${intent.code}...`,
          isSearching: true,
          isMigrating: false,
        });
        const { info } = await this.peerNet.join(intent.code, {
          callsign: intent.callsign,
          token: this.localToken,
          protocolVersion: PROTOCOL_VERSION,
        });
        if (myOp !== this.opSeq) {
          this.peerNet.leave();
          return;
        }
        this.activeRole = 'guest';
        this.myGuestPeerId = this.peerNet.myId;
        const base = stripGenerationSuffix(info.code || this.peerNet.code);
        writeLastRoomCode(base);
        this.state = 'open';
        this.emitStatus({
          statusText: '',
          isSearching: false,
          isMigrating: false,
          lastRoomCode: base,
        });
        this.handlers.onOpen?.();
        return;
      }

      this.emitStatus({
        statusText: 'Searching open public lobbies...',
        isSearching: true,
        isMigrating: false,
      });
      try {
        const { info } = await this.peerNet.quickJoin(
          {
            callsign: intent.callsign,
            token: this.localToken,
            protocolVersion: PROTOCOL_VERSION,
          },
          (msg) => {
            if (myOp === this.opSeq) this.emitStatus({ statusText: msg });
          },
        );
        if (myOp !== this.opSeq) {
          this.peerNet.leave();
          return;
        }
        this.activeRole = 'guest';
        this.myGuestPeerId = this.peerNet.myId;
        const base = stripGenerationSuffix(info.code || this.peerNet.code);
        writeLastRoomCode(base);
        this.state = 'open';
        this.emitStatus({
          statusText: '',
          isSearching: false,
          isMigrating: false,
          lastRoomCode: base,
        });
        this.handlers.onOpen?.();
      } catch (err) {
        if (myOp !== this.opSeq) return;
        const msg = err instanceof Error ? err.message : '';
        if (/no open public lobbies/i.test(msg)) {
          this.emitStatus({
            statusText: 'No open rooms — creating public lobby...',
            isSearching: true,
          });
          await this.startHostingFresh({
            callsign: intent.callsign,
            isPublic: true,
            killGoal: intent.killGoal,
            config: intent.config,
            myOp,
          });
        } else {
          throw err;
        }
      }
    } catch (err) {
      if (myOp !== this.opSeq) return;
      const msg = err instanceof Error ? err.message : 'Unable to connect';
      this.state = 'closed';
      this.emitStatus({ statusText: '', isSearching: false, isMigrating: false });
      const closeCode = /room is full/i.test(msg)
        ? CLOSE_CODES.ROOM_FULL
        : /not found|refused|offline/i.test(msg)
          ? CLOSE_CODES.BAD_ROOM
          : 1006;
      this.handlers.onError?.(new Error(msg));
      this.handlers.onClose?.(closeCode, msg);
    }
  }

  private async startHostingFresh(opts: {
    callsign: string;
    isPublic: boolean;
    killGoal: number;
    config?: Partial<WorldConfig>;
    myOp: number;
  }): Promise<void> {
    this.emitStatus({ statusText: 'Allocating lobby slot...', isSearching: true, isMigrating: false });
    const rawCode = await this.peerNet.host({ isPublic: opts.isPublic });
    if (opts.myOp !== this.opSeq) {
      this.peerNet.leave();
      return;
    }

    const baseCode = stripGenerationSuffix(rawCode);
    const cfg = sanitizeConfig({ ...opts.config, killGoal: opts.killGoal });
    this.room = new GameRoom(baseCode, opts.isPublic, Date.now(), cfg);
    this.hostBaseCode = baseCode;
    this.hostGen = extractGeneration(rawCode);
    this.activeRole = 'host';
    this.localCallsign = sanitizeCallsign(opts.callsign, 'HOST');

    writeLastRoomCode(baseCode);
    this.startHostLoop();
    this.state = 'open';
    this.emitStatus({
      statusText: '',
      isSearching: false,
      isMigrating: false,
      lastRoomCode: baseCode,
    });
    this.handlers.onOpen?.();
  }

  private async runMigrationOrReconnect(myOp: number): Promise<void> {
    const meta = this.latestMeta;
    if (!meta) {
      this.state = 'closed';
      this.handlers.onClose?.(1006, 'Connection lost');
      return;
    }

    const surviving = meta.order.filter((id) => id !== meta.hostPeerId);
    const nextGen = meta.gen + 1;
    const nextCode = `${meta.baseCode}-${nextGen}`;
    const iAmSuccessor = surviving.length === 0 || surviving[0] === this.myGuestPeerId;

    this.emitStatus({
      statusText: iAmSuccessor
        ? 'Host left — promoting you to Host...'
        : 'Host left — migrating to new Host...',
      isMigrating: true,
      isSearching: false,
    });

    try {
      if (iAmSuccessor) {
        this.peerNet.leave();
        const rawCode = await this.peerNet.host({ isPublic: meta.isPublic, code: nextCode });
        if (myOp !== this.opSeq) {
          this.peerNet.leave();
          return;
        }
        const room = new GameRoom(meta.baseCode, meta.isPublic, Date.now(), meta.config);
        room.world.matchState = meta.matchState;
        room.world.winnerId = meta.winnerId;
        room.world.nextEventSeq = Math.max(1, (meta.nextEventSeq || 1) + 10);

        this.migrationSavedByToken.clear();
        this.migrationSavedByCallsign.clear();
        for (const rec of meta.players) {
          if (rec.token) this.migrationSavedByToken.set(rec.token, rec);
          if (rec.callsign) this.migrationSavedByCallsign.set(rec.callsign, rec);
        }

        this.room = room;
        this.hostBaseCode = meta.baseCode;
        this.hostGen = extractGeneration(rawCode);
        this.activeRole = 'host';
        this.localHostSlotId = null;
        this.peerToSlot.clear();
        this.slotToPeer.clear();
        this.slotToToken.clear();
        this.peerLastSeen.clear();
        this.migrationActive = false;
        this.latestMeta = null;

        this.peerNet.claimAlias(meta.baseCode);
        this.startHostLoop();
        this.state = 'open';
        this.emitStatus({ statusText: '', isMigrating: false });
        this.handlers.onOpen?.();
        return;
      }

      await new Promise<void>((r) => setTimeout(r, 950));
      if (myOp !== this.opSeq) return;

      const { info } = await this.peerNet.join(nextCode, {
        callsign: this.localCallsign,
        token: this.localToken,
        protocolVersion: PROTOCOL_VERSION,
      });
      if (myOp !== this.opSeq) {
        this.peerNet.leave();
        return;
      }

      this.activeRole = 'guest';
      this.myGuestPeerId = this.peerNet.myId;
      this.migrationActive = false;
      this.state = 'open';
      writeLastRoomCode(stripGenerationSuffix(info.code || nextCode));
      this.emitStatus({ statusText: '', isMigrating: false });
      this.handlers.onOpen?.();
    } catch (err) {
      if (myOp !== this.opSeq) return;
      if (surviving.length > 1 && surviving[0] !== this.myGuestPeerId && this.latestMeta) {
        this.latestMeta = {
          ...this.latestMeta,
          order: this.latestMeta.order.filter((id) => id !== surviving[0]),
        };
      }
      this.state = 'closed';
      const msg = err instanceof Error ? err.message : 'Host migration retry';
      this.handlers.onClose?.(1006, msg);
    }
  }

  sendJson(payload: Record<string, unknown>): boolean {
    if (this.state !== 'open') return false;

    if (payload.type === 'leave') {
      if (this.activeRole === 'guest') {
        this.peerNet.sendToHost({ __json: payload }, { unreliable: false });
      }
      setTimeout(() => this.leaveRoom(), 20);
      return true;
    }

    if (this.activeRole === 'host') {
      this.handleHostJson('local', payload);
      return true;
    }

    if (this.activeRole === 'guest') {
      const outgoing =
        payload.type === 'joinRoom'
          ? {
              ...payload,
              roomId:
                this.latestMeta?.baseCode || stripGenerationSuffix(this.peerNet.code) || payload.roomId,
            }
          : payload;
      return this.peerNet.sendToHost({ __json: outgoing }, { unreliable: false });
    }

    return false;
  }

  sendBinary(data: Uint8Array | ArrayBuffer): boolean {
    if (this.state !== 'open') return false;

    if (this.activeRole === 'host') {
      const ab = toArrayBuffer(data);
      if (ab) this.handleHostBinary('local', ab);
      return true;
    }

    if (this.activeRole === 'guest') {
      const bytes = toUint8Copy(data);
      const isHighFreqInput = bytes.byteLength > 0 && bytes[0] === OP_INPUT;
      return this.peerNet.sendToHost(bytes, { unreliable: isHighFreqInput });
    }

    return false;
  }

  close(code = 1000, reason = 'Closed'): void {
    this.opSeq++;
    const wasOpen = this.state !== 'closed';
    this.state = 'closed';

    if (code === 1000 || reason === 'Disposed') {
      this.leaveRoom();
      if (wasOpen) this.handlers.onClose?.(code, reason);
      return;
    }

    if (this.activeRole === 'guest' && this.latestMeta) {
      this.migrationActive = true;
    }
    this.stopHostLoop();
    this.peerNet.leave();
    if (wasOpen) {
      this.handlers.onClose?.(code, reason);
    }
  }

  leaveRoom(): void {
    this.opSeq++;
    this.migrationActive = false;
    this.latestMeta = null;
    this.intent = null;
    this.stopHostLoop();
    this.peerNet.leave();
    this.room = null;
    this.localHostSlotId = null;
    this.peerToSlot.clear();
    this.slotToPeer.clear();
    this.slotToToken.clear();
    this.peerLastSeen.clear();
    this.migrationSavedByToken.clear();
    this.migrationSavedByCallsign.clear();
    this.activeRole = 'none';
    this.state = 'closed';
    this.emitStatus({ statusText: '', isSearching: false, isMigrating: false });
  }

  // ── PeerNet Event Wiring

  private wirePeerCallbacks(): void {
    this.peerNet.setCallbacks({
      onLobbyOffer: () => this.buildLobbyDecision(),
      onPeerJoin: (conn) => {
        this.peerLastSeen.set(conn.peer, Date.now());
      },
      onPeerLeave: (peerId) => {
        this.handleRemotePeerLeft(peerId, false);
      },
      onHostDisconnect: (reason) => {
        if (this.activeRole !== 'guest' || this.state === 'closed') return;
        this.state = 'closed';
        if (this.latestMeta) {
          this.migrationActive = true;
        }
        this.handlers.onClose?.(1006, reason || 'Host disconnected');
      },
      onMessage: (peerId, data) => {
        if (parsePeerNetPacket(data)) return;

        if (this.activeRole === 'host') {
          this.peerLastSeen.set(peerId, Date.now());
          const bin = toArrayBuffer(data);
          if (bin) {
            this.handleHostBinary(peerId, bin);
            return;
          }
          if (isRecord(data) && isRecord(data.__json)) {
            this.handleHostJson(peerId, data.__json);
          }
          return;
        }

        if (this.activeRole === 'guest') {
          const bin = toArrayBuffer(data);
          if (bin) {
            this.handlers.onBinary?.(bin);
            return;
          }
          if (isRecord(data) && isRecord(data.__json)) {
            const msg = data.__json;
            if (msg.type === 'metaSync') {
              this.latestMeta = msg as unknown as MetaSyncPayload;
              return;
            }
            this.handlers.onJson?.(msg);
          }
        }
      },
    });
  }

  private buildLobbyDecision(): LobbyDecision {
    const room = this.room;
    if (!room) {
      return {
        accept: false,
        reason: 'Room offline',
        info: {
          hostId: this.peerNet.myId,
          code: this.hostBaseCode || 'ROOM',
          isPublic: true,
          players: 0,
          max: MAX_PLAYERS,
          inMatch: false,
          hostName: this.localCallsign,
          killGoal: 15,
        },
      };
    }
    const summary = room.getSummary();
    const isFull = room.playerCount >= MAX_PLAYERS;
    return {
      accept: !isFull,
      reason: isFull ? 'room is full' : undefined,
      info: {
        hostId: this.peerNet.myId,
        code: this.hostBaseCode || stripGenerationSuffix(this.peerNet.code),
        isPublic: room.isPublic,
        players: summary.playerCount,
        max: MAX_PLAYERS,
        inMatch: room.world.matchState === 0,
        hostName: summary.hostCallsign || this.localCallsign,
        killGoal: summary.killGoal,
      },
    };
  }

  // ── Host-Side Authoritative Message & Simulation Handlers

  private sendToEndpoint(endpointId: string, jsonPayload: Record<string, unknown>): void {
    if (endpointId === 'local') {
      if (this.state === 'open') {
        this.handlers.onJson?.(jsonPayload);
      }
      return;
    }
    this.peerNet.sendTo(endpointId, { __json: jsonPayload }, { unreliable: false });
  }

  private sendBinaryToEndpoint(endpointId: string, bytes: Uint8Array, unreliable = false): void {
    if (endpointId === 'local') {
      if (this.state === 'open') {
        const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        this.handlers.onBinary?.(ab);
      }
      return;
    }
    this.peerNet.sendTo(endpointId, bytes, { unreliable });
  }

  private sendToSlot(slotId: number, jsonPayload: Record<string, unknown>): void {
    if (slotId === this.localHostSlotId) {
      this.sendToEndpoint('local', jsonPayload);
      return;
    }
    const peerId = this.slotToPeer.get(slotId);
    if (peerId) this.sendToEndpoint(peerId, jsonPayload);
  }

  private sendBinaryToSlot(slotId: number, bytes: Uint8Array, unreliable = false): void {
    if (slotId === this.localHostSlotId) {
      this.sendBinaryToEndpoint('local', bytes, unreliable);
      return;
    }
    const peerId = this.slotToPeer.get(slotId);
    if (peerId) this.sendBinaryToEndpoint(peerId, bytes, unreliable);
  }

  private handleHostJson(endpointId: string, msg: Record<string, unknown>): void {
    const room = this.room;
    if (!room) return;
    const type = msg.type;

    if (type === 'hello') {
      const ver = Number(msg.protocolVersion ?? 0);
      if (ver !== PROTOCOL_VERSION) {
        if (endpointId !== 'local') {
          this.peerNet.sendTo(
            endpointId,
            { __json: { type: 'error', code: 'BAD_VERSION', message: 'Protocol mismatch' } },
            { unreliable: false },
          );
        }
        return;
      }

      this.sendToEndpoint(endpointId, {
        type: 'welcome',
        protocolVersion: PROTOCOL_VERSION,
        rooms: [room.getSummary()],
      });

      if (typeof msg.roomId === 'string' && typeof msg.token === 'string' && msg.token) {
        this.admitIntoRoom(
          endpointId,
          String(msg.callsign ?? 'PILOT'),
          String(msg.token),
          Number(msg.lastEventSeq ?? 0),
        );
      }
      return;
    }

    if (type === 'createRoom' || type === 'joinRoom') {
      const token =
        endpointId === 'local'
          ? this.localToken
          : typeof msg.token === 'string' && msg.token
            ? msg.token
            : `peer-${endpointId}`;
      const callsign = String(msg.callsign ?? (endpointId === 'local' ? this.localCallsign : 'PILOT'));
      this.admitIntoRoom(endpointId, callsign, token, Number(msg.lastEventSeq ?? 0));
      return;
    }

    if (type === 'rematch') {
      const slotId =
        endpointId === 'local' ? this.localHostSlotId : (this.peerToSlot.get(endpointId) ?? null);
      if (slotId !== null && room.rematch(slotId)) {
        this.broadcastRosterAndMetaSync();
      }
      return;
    }

    if (type === 'leave') {
      if (endpointId !== 'local') {
        this.handleRemotePeerLeft(endpointId, true);
      }
      return;
    }

    if (type === 'listRooms') {
      this.sendToEndpoint(endpointId, { type: 'rooms', rooms: [room.getSummary()] });
    }
  }

  private admitIntoRoom(
    endpointId: string,
    callsignRaw: string,
    token: string,
    lastEventSeq: number,
  ): void {
    const room = this.room;
    if (!room) return;

    const existingByToken = room.getPlayerIdByToken(token);
    const res =
      existingByToken !== null
        ? room.joinOrReconnect(callsignRaw, token, token)
        : room.joinOrReconnect(callsignRaw, token);

    if ('error' in res) {
      this.sendToEndpoint(endpointId, {
        type: 'error',
        code: res.error,
        message: res.error === 'FULL' ? 'Room is full (8/8 players).' : 'Unable to join room.',
      });
      return;
    }

    const player = room.getPlayer(res.playerId);
    if (!res.isReconnect && player) {
      const restored =
        this.migrationSavedByToken.get(token) ??
        this.migrationSavedByCallsign.get(sanitizeCallsign(callsignRaw, player.callsign));
      if (restored) {
        player.kills = restored.kills;
        player.deaths = restored.deaths;
        player.botKills = restored.botKills;
        this.migrationSavedByToken.delete(token);
        this.migrationSavedByCallsign.delete(restored.callsign);
      }
    }

    const oldEndpoint = this.slotToPeer.get(res.playerId);
    if (oldEndpoint && oldEndpoint !== endpointId) {
      this.peerToSlot.delete(oldEndpoint);
    }

    if (endpointId === 'local') {
      this.localHostSlotId = res.playerId;
      room.hostId = res.playerId;
    } else {
      this.peerToSlot.set(endpointId, res.playerId);
      this.slotToPeer.set(res.playerId, endpointId);
      this.peerLastSeen.set(endpointId, Date.now());
    }
    this.slotToToken.set(res.playerId, res.token);

    const missed = res.isReconnect ? room.getMissedEvents(lastEventSeq).missed : [];
    this.sendToSlot(res.playerId, {
      type: 'fullState',
      roomId: this.hostBaseCode || room.roomId,
      token: res.token,
      playerId: res.playerId,
      hostId: room.hostId,
      isReconnect: res.isReconnect,
      config: room.world.config,
      roster: room.getRoster(),
      missedEvents: missed,
      serverTick: room.world.tick,
      eventSeq: room.world.nextEventSeq - 1,
    });

    this.broadcastRosterAndMetaSync();
  }

  private handleHostBinary(endpointId: string, buf: ArrayBuffer): void {
    const room = this.room;
    if (!room) return;
    let op: number;
    try {
      op = peekOpcode(buf);
    } catch {
      return;
    }

    if (op === 2) {
      try {
        const p = decodePing(buf);
        const pong = encodePong(p.seq, p.clientSendMs, Date.now());
        this.sendBinaryToEndpoint(endpointId, pong, false);
      } catch {
        /* ignore malformed ping */
      }
      return;
    }

    if (op === OP_INPUT) {
      const slotId =
        endpointId === 'local' ? this.localHostSlotId : (this.peerToSlot.get(endpointId) ?? null);
      if (slotId === null) return;
      try {
        const frames = decodeInputPacket(buf);
        room.enqueueInputFrames(slotId, frames);
      } catch {
        /* ignore malformed input */
      }
    }
  }

  private handleRemotePeerLeft(peerId: string, explicitLeave: boolean): void {
    this.peerLastSeen.delete(peerId);
    const slotId = this.peerToSlot.get(peerId);
    if (slotId === undefined) return;
    this.peerToSlot.delete(peerId);
    this.slotToPeer.delete(slotId);

    const room = this.room;
    if (!room) return;
    if (explicitLeave) {
      this.slotToToken.delete(slotId);
      room.removePlayer(slotId);
    } else {
      room.markDisconnected(slotId);
    }
    this.broadcastRosterAndMetaSync();
  }

  private buildMetaSync(): MetaSyncPayload | null {
    const room = this.room;
    if (!room) return null;
    const myPeerId = this.peerNet.myId;
    const order: string[] = [];
    if (myPeerId) order.push(myPeerId);

    const roster = room.getRoster();
    for (const r of roster) {
      if (r.id === this.localHostSlotId) continue;
      const pid = this.slotToPeer.get(r.id);
      if (pid && !order.includes(pid)) order.push(pid);
    }

    const players: MigrationPlayerRecord[] = room.world.players.map((p) => ({
      token: this.slotToToken.get(p.id) ?? '',
      peerId: p.id === this.localHostSlotId ? myPeerId : (this.slotToPeer.get(p.id) ?? ''),
      callsign: p.callsign,
      kills: p.kills,
      deaths: p.deaths,
      botKills: p.botKills,
    }));

    return {
      type: 'metaSync',
      baseCode: this.hostBaseCode || stripGenerationSuffix(this.peerNet.code),
      gen: this.hostGen,
      isPublic: room.isPublic,
      config: room.world.config,
      matchState: room.world.matchState,
      winnerId: room.world.winnerId,
      nextEventSeq: room.world.nextEventSeq,
      hostPeerId: myPeerId,
      order,
      players,
    };
  }

  private broadcastRosterAndMetaSync(): void {
    const room = this.room;
    if (!room) return;
    const rosterMsg = {
      type: 'roster',
      roomId: this.hostBaseCode || room.roomId,
      hostId: room.hostId,
      roster: room.getRoster(),
    };
    this.sendToEndpoint('local', rosterMsg);
    this.peerNet.broadcast({ __json: rosterMsg }, { unreliable: false });

    const meta = this.buildMetaSync();
    if (meta) {
      this.peerNet.broadcast({ __json: meta }, { unreliable: false });
    }
  }

  private startHostLoop(): void {
    this.stopHostLoop();
    this.lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.tickAccumSec = 0;
    this.lastMetaSyncTick = 0;

    this.tickTimer = setInterval(() => {
      const room = this.room;
      if (!room || this.activeRole !== 'host') return;

      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsedSec = Math.min(0.15, Math.max(0, (nowPerf - this.lastTickMs) / 1000));
      this.lastTickMs = nowPerf;
      this.tickAccumSec += elapsedSec;

      const nowWall = Date.now();
      for (const [pid, seenAt] of this.peerLastSeen.entries()) {
        if (nowWall - seenAt > SILENCE_SWEEP_MS) {
          this.handleRemotePeerLeft(pid, false);
        }
      }

      let steps = 0;
      let anyMetaUpdate = false;
      while (this.tickAccumSec >= TICK_DT && steps < 3) {
        this.tickAccumSec -= TICK_DT;
        steps++;

        const { events, removedGhostIds } = room.step(TICK_DT);
        if (removedGhostIds.length > 0) {
          for (const gid of removedGhostIds) this.slotToToken.delete(gid);
          anyMetaUpdate = true;
        }

        if (events.length > 0) {
          const evtBytes = encodeEventBatch(events);
          if (this.localHostSlotId !== null) {
            this.sendBinaryToSlot(this.localHostSlotId, evtBytes, false);
          }
          for (const slotId of this.slotToPeer.keys()) {
            this.sendBinaryToSlot(slotId, evtBytes, false);
          }
        }

        const prepared = prepareSnapshotEntities(room.world);
        for (const p of room.world.players) {
          if (!p.connected || p.ghost) continue;
          const snapBytes = encodeSnapshot(room.world, p, nowWall, prepared);
          this.sendBinaryToSlot(p.id, snapBytes, snapBytes.byteLength > 0 && snapBytes[0] === OP_SNAPSHOT);
        }
      }

      if (anyMetaUpdate || room.world.tick - this.lastMetaSyncTick >= 30) {
        this.lastMetaSyncTick = room.world.tick;
        this.broadcastRosterAndMetaSync();
      }
    }, Math.round(TICK_DT * 1000));
  }

  private stopHostLoop(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }
}
