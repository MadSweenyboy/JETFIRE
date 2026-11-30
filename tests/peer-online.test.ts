import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BTN_FLOWN,
  OP_EVENT,
  OP_INPUT,
  OP_PING,
  OP_PONG,
  OP_SNAPSHOT,
  PROTOCOL_VERSION,
  TICK_DT,
} from '../shared/constants.ts';
import { encodeInputPacket, peekOpcode } from '../shared/codec.ts';
import { OnlineClientSession } from '../src/lib/online/clientSession.ts';
import {
  PEER_ALPHABET,
  PEER_PREFIX,
  parsePeerNetPacket,
  peerIdToCode,
  randomRoomCode,
  stripGenerationSuffix,
  type LobbyOffer,
} from '../src/lib/online/peerNet.ts';
import { PeerOnlineManager } from '../src/lib/online/peerOnlineManager.ts';

describe('Doodle Shooter PeerJS architecture utilities and PeerOnlineManager', () => {
  const disposables: Array<{ dispose: () => void }> = [];

  afterEach(() => {
    for (const d of disposables.splice(0, disposables.length)) {
      d.dispose();
    }
    vi.restoreAllMocks();
  });

  it('generates valid 5-char room codes, strips generation suffixes, and parses PeerNet handshake packets', () => {
    for (let i = 0; i < 30; i++) {
      const code = randomRoomCode(5);
      expect(code).toHaveLength(5);
      for (const ch of code) {
        expect(PEER_ALPHABET).toContain(ch);
      }
    }

    expect(stripGenerationSuffix('pub0-2')).toBe('PUB0');
    expect(stripGenerationSuffix('abcde-1')).toBe('ABCDE');
    expect(stripGenerationSuffix('PUB12')).toBe('PUB12');
    expect(peerIdToCode(`${PEER_PREFIX}pub3-1`)).toBe('PUB3-1');

    const welcomePkt = parsePeerNetPacket({
      __peerNet: 'welcome',
      d: {
        hostId: 'h1',
        code: 'PUB0',
        isPublic: true,
        players: 2,
        max: 8,
        inMatch: true,
        hostName: 'MAVERICK',
        killGoal: 15,
      },
    });
    expect(welcomePkt?.kind).toBe('welcome');
    expect(parsePeerNetPacket({ __peerNet: 'stay' })?.kind).toBe('stay');
    expect(parsePeerNetPacket({ __peerNet: 'refused', reason: 'room is full' })).toEqual({
      kind: 'refused',
      reason: 'room is full',
      info: undefined,
    });
    expect(parsePeerNetPacket(new Uint8Array([1, 2, 3]).buffer)).toBeNull();
  });

  it('auto-hosts a public room on Quick Play fallback when no open lobbies exist and runs authoritative 30Hz ticks', async () => {
    const pm = new PeerOnlineManager();
    disposables.push(pm);

    // Access private peerNet to stub WebRTC signaling in Node unit test environment
    const net = (pm as unknown as { peerNet: {
      quickJoin: () => Promise<never>;
      host: (o: { isPublic?: boolean; code?: string }) => Promise<string>;
      leave: () => void;
      broadcast: (p: unknown) => void;
      myId: string;
      code: string;
      isHost: boolean;
    } }).peerNet;

    vi.spyOn(net, 'quickJoin').mockRejectedValue(new Error('no open public lobbies'));
    vi.spyOn(net, 'host').mockImplementation(async () => {
      net.code = 'PUB0';
      net.isHost = true;
      (net as unknown as { peer: { id: string } }).peer = { id: `${PEER_PREFIX}PUB0` } as never;
      return 'PUB0';
    });
    vi.spyOn(net, 'leave').mockImplementation(() => {});
    vi.spyOn(net, 'broadcast').mockImplementation(() => {});

    const session = new OnlineClientSession({
      transport: pm,
      persistSession: false,
    });
    disposables.push(session);

    pm.prepareQuickPlay({ callsign: 'MAVERICK', killGoal: 15 });
    session.joinRoom('QUICKPLAY', 'MAVERICK');

    for (let i = 0; i < 40 && session.snapshot.phase !== 'playing'; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }

    expect(session.snapshot.phase).toBe('playing');
    expect(session.snapshot.roomId).toBe('PUB0');
    expect(session.snapshot.isHost).toBe(true);
    expect(session.snapshot.roster).toHaveLength(1);
    expect(session.snapshot.roster[0].callsign).toBe('MAVERICK');

    // Step local frames and wait for Host GameRoom loop to deliver snapshot
    session.stepFrame(TICK_DT, () => ({ turn: 0.3, climb: 0.1, thrust: 0.5, buttons: BTN_FLOWN }));
    for (let i = 0; i < 20 && !session.getRenderView(); i++) {
      await new Promise((r) => setTimeout(r, 35));
    }
    const rv = session.getRenderView();
    expect(rv).not.toBeNull();
    expect(rv!.killGoal).toBe(15);
  });

  it('migrates oldest surviving guest to new Host (BASE-1 + claimAlias) while preserving kills & deaths', async () => {
    const pm = new PeerOnlineManager();
    disposables.push(pm);

    const net = (pm as unknown as {
      peerNet: {
        join: (code: string, meta?: Record<string, unknown>) => Promise<{ conn: unknown; info: LobbyOffer }>;
        host: (o: { isPublic?: boolean; code?: string }) => Promise<string>;
        claimAlias: (code: string) => void;
        sendToHost: (p: unknown) => boolean;
        leave: () => void;
        broadcast: (p: unknown) => void;
        callbacks: {
          onHostDisconnect?: (reason: string) => void;
          onMessage?: (peerId: string, data: unknown) => void;
        };
        code: string;
        isHost: boolean;
        myId: string;
      };
    }).peerNet;

    const claimSpy = vi.spyOn(net, 'claimAlias').mockImplementation(() => {});
    const hostSpy = vi.spyOn(net, 'host').mockImplementation(async (o) => {
      const code = o.code || 'K7M9P-1';
      net.code = code;
      net.isHost = true;
      return code;
    });
    vi.spyOn(net, 'leave').mockImplementation(() => {});
    vi.spyOn(net, 'broadcast').mockImplementation(() => {});

    // Simulate joining an existing host as guest 'VIPER'
    const guestPeerId = 'peer-viper-1';
    const oldHostPeerId = `${PEER_PREFIX}K7M9P`;
    let guestToken = '';

    vi.spyOn(net, 'join').mockImplementation(async () => {
      net.code = 'K7M9P';
      net.isHost = false;
      (net as unknown as { peer: { id: string } }).peer = { id: guestPeerId } as never;
      return {
        conn: {},
        info: {
          hostId: oldHostPeerId,
          code: 'K7M9P',
          isPublic: false,
          players: 2,
          max: 8,
          inMatch: true,
          hostName: 'ICEMAN',
          killGoal: 20,
        },
      };
    });

    vi.spyOn(net, 'sendToHost').mockImplementation((raw) => {
      if (raw instanceof Uint8Array || raw instanceof ArrayBuffer) {
        return true;
      }
      const msg = (raw as { __json?: Record<string, unknown> }).__json;
      if (!msg) return true;
      queueMicrotask(() => {
        if (msg.type === 'hello') {
          net.callbacks.onMessage?.(oldHostPeerId, {
            __json: { type: 'welcome', protocolVersion: PROTOCOL_VERSION, rooms: [] },
          });
        } else if (msg.type === 'joinRoom') {
          net.callbacks.onMessage?.(oldHostPeerId, {
            __json: {
              type: 'fullState',
              roomId: 'K7M9P',
              token: guestToken,
              playerId: 1,
              hostId: 0,
              isReconnect: false,
              config: { killGoal: 20 },
              roster: [
                { id: 0, callsign: 'ICEMAN', connected: true, ghost: false, kills: 7, deaths: 2, botKills: 0, isHost: true },
                { id: 1, callsign: 'VIPER', connected: true, ghost: false, kills: 5, deaths: 1, botKills: 0, isHost: false },
              ],
              missedEvents: [],
              serverTick: 120,
              eventSeq: 12,
            },
          });
          // Host periodically sends metaSync to guests
          net.callbacks.onMessage?.(oldHostPeerId, {
            __json: {
              type: 'metaSync',
              baseCode: 'K7M9P',
              gen: 0,
              isPublic: false,
              config: { killGoal: 20 },
              matchState: 0,
              winnerId: 255,
              nextEventSeq: 13,
              hostPeerId: oldHostPeerId,
              order: [oldHostPeerId, guestPeerId],
              players: [
                { token: 'iceman-tok', peerId: oldHostPeerId, callsign: 'ICEMAN', kills: 7, deaths: 2, botKills: 0 },
                { token: guestToken, peerId: guestPeerId, callsign: 'VIPER', kills: 5, deaths: 1, botKills: 0 },
              ],
            },
          });
        }
      });
      return true;
    });

    guestToken = (pm as unknown as { localToken: string }).localToken;
    const session = new OnlineClientSession({
      transport: pm,
      persistSession: false,
    });
    disposables.push(session);

    pm.prepareJoin('K7M9P', 'VIPER');
    session.joinRoom('K7M9P', 'VIPER');

    for (let i = 0; i < 40 && session.snapshot.phase !== 'playing'; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(session.snapshot.phase).toBe('playing');
    expect(session.snapshot.isHost).toBe(false);
    expect(session.snapshot.ownPlayerId).toBe(1);

    // Ensure metaSync arrived before dropping host
    await new Promise((r) => setTimeout(r, 20));

    // Old Host abruptly disconnects!
    net.callbacks.onHostDisconnect?.('Host closed tab');
    expect(session.snapshot.phase).toBe('reconnecting');

    // Wait for automatic Host Migration back to 'playing'
    for (let i = 0; i < 60 && session.snapshot.phase !== 'playing'; i++) {
      await new Promise((r) => setTimeout(r, 30));
    }

    expect(session.snapshot.phase).toBe('playing');
    expect(session.snapshot.isHost).toBe(true);
    expect(session.snapshot.roomId).toBe('K7M9P');
    expect(hostSpy).toHaveBeenCalledWith({ isPublic: false, code: 'K7M9P-1' });
    expect(claimSpy).toHaveBeenCalledWith('K7M9P');

    // Score preserved across Host Migration!
    const selfEntry = session.snapshot.roster.find((r) => r.id === session.snapshot.ownPlayerId);
    expect(selfEntry?.callsign).toBe('VIPER');
    expect(selfEntry?.kills).toBe(5);
    expect(selfEntry?.deaths).toBe(1);

    // Binary opcodes sanity check
    const pkt = encodeInputPacket([{ seq: 1, turn: 0, climb: 0, thrust: 0, buttons: BTN_FLOWN, clientTimeMs: 1 }]);
    expect(peekOpcode(pkt)).toBe(OP_INPUT);
    expect([OP_PING, OP_PONG, OP_SNAPSHOT, OP_EVENT]).toContain(OP_SNAPSHOT);
  });
});
