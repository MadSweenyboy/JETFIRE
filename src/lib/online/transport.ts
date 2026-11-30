// Transport abstraction for authoritative dedicated-server multiplayer.
// Provides production WebSocketTransport and deterministic in-process LoopbackTransport pair
// for latency/jitter/drop/stall/reconnect testing without DOM WebSocket dependency.

export type TransportReadyState = 'connecting' | 'open' | 'closed'

export interface TransportHandlers {
  onOpen?: () => void
  onJson?: (payload: Record<string, unknown>) => void
  onBinary?: (data: ArrayBuffer) => void
  onClose?: (code: number, reason: string) => void
  onError?: (err: Error) => void
}

export interface Transport {
  readonly readyState: TransportReadyState
  connect(): void
  sendJson(payload: Record<string, unknown>): boolean
  sendBinary(data: Uint8Array | ArrayBuffer): boolean
  close(code?: number, reason?: string): void
  setHandlers(handlers: TransportHandlers): void
}

export function defaultWsUrl(): string {
  if (typeof window === 'undefined') return 'ws://localhost:3000/ws'
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/ws`
}

export class WebSocketTransport implements Transport {
  private readonly url: string
  private ws: WebSocket | null = null
  private handlers: TransportHandlers = {}
  private state: TransportReadyState = 'closed'

  constructor(url: string = defaultWsUrl()) {
    this.url = url
  }

  get readyState(): TransportReadyState {
    return this.state
  }

  setHandlers(handlers: TransportHandlers): void {
    this.handlers = handlers
  }

  connect(): void {
    this.cleanupSocket()
    this.state = 'connecting'
    let socket: WebSocket
    try {
      socket = new WebSocket(this.url)
    } catch (err) {
      this.state = 'closed'
      const error = err instanceof Error ? err : new Error('Failed to construct WebSocket')
      this.handlers.onError?.(error)
      this.handlers.onClose?.(1006, error.message)
      return
    }

    socket.binaryType = 'arraybuffer'
    this.ws = socket

    socket.onopen = () => {
      if (this.ws !== socket) return
      this.state = 'open'
      this.handlers.onOpen?.()
    }

    socket.onmessage = (ev) => {
      if (this.ws !== socket) return
      if (typeof ev.data === 'string') {
        try {
          const parsed = JSON.parse(ev.data) as Record<string, unknown>
          this.handlers.onJson?.(parsed)
        } catch {
          // Malformed JSON ignored by client transport
        }
        return
      }
      if (ev.data instanceof ArrayBuffer) {
        this.handlers.onBinary?.(ev.data)
        return
      }
      if (ev.data instanceof Blob) {
        void ev.data.arrayBuffer().then((buf) => {
          if (this.ws === socket) {
            this.handlers.onBinary?.(buf)
          }
        })
      }
    }

    socket.onerror = () => {
      if (this.ws !== socket) return
      this.handlers.onError?.(new Error('WebSocket transport error'))
    }

    socket.onclose = (ev) => {
      if (this.ws !== socket) return
      this.ws = null
      this.state = 'closed'
      this.handlers.onClose?.(ev.code || 1006, ev.reason || '')
    }
  }

  sendJson(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false
    try {
      this.ws.send(JSON.stringify(payload))
      return true
    } catch {
      return false
    }
  }

  sendBinary(data: Uint8Array | ArrayBuffer): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false
    try {
      this.ws.send(data instanceof ArrayBuffer ? data : new Uint8Array(data))
      return true
    } catch {
      return false
    }
  }

  close(code = 1000, reason = 'Client closed'): void {
    const socket = this.ws
    this.ws = null
    this.state = 'closed'
    if (socket) {
      socket.onopen = null
      socket.onmessage = null
      socket.onerror = null
      socket.onclose = null
      try {
        socket.close(code, reason)
      } catch {
        /* ignore */
      }
    }
  }

  private cleanupSocket(): void {
    if (!this.ws) return
    this.ws.onopen = null
    this.ws.onmessage = null
    this.ws.onerror = null
    this.ws.onclose = null
    try {
      this.ws.close()
    } catch {
      /* ignore */
    }
    this.ws = null
  }
}

// ── In-Process Loopback Transport Pair (Testing & Simulation)

export interface LoopbackOptions {
  latencyMs?: number
  jitterMs?: number
  dropRate?: number // 0..1 on binary packets (or all if dropControl is true)
  duplicateRate?: number // 0..1
  stallMs?: number // if > 0, blackholes packets until expired or cleared
  dropControl?: boolean
  seed?: number
}

export interface LoopbackEndpoint extends Transport {
  setOptions(patch: Partial<LoopbackOptions>): void
  simulateAbnormalDrop(code?: number, reason?: string): void
}

export function createLoopbackPair(initialOpts: LoopbackOptions = {}): {
  client: LoopbackEndpoint
  server: LoopbackEndpoint
} {
  let opts: Required<LoopbackOptions> = {
    latencyMs: initialOpts.latencyMs ?? 0,
    jitterMs: initialOpts.jitterMs ?? 0,
    dropRate: initialOpts.dropRate ?? 0,
    duplicateRate: initialOpts.duplicateRate ?? 0,
    stallMs: initialOpts.stallMs ?? 0,
    dropControl: initialOpts.dropControl ?? false,
    seed: initialOpts.seed ?? 1337,
  }
  let prng = opts.seed | 0
  const rand = (): number => {
    prng = (prng + 0x6d2b79f5) | 0
    let t = Math.imul(prng ^ (prng >>> 15), 1 | prng)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  let stallUntilMs = opts.stallMs > 0 ? Date.now() + opts.stallMs : 0

  class Endpoint implements LoopbackEndpoint {
    peer!: Endpoint
    private handlers: TransportHandlers = {}
    private state: TransportReadyState = 'closed'
    private timers = new Set<ReturnType<typeof setTimeout>>()

    get readyState(): TransportReadyState {
      return this.state
    }

    setHandlers(handlers: TransportHandlers): void {
      this.handlers = handlers
    }

    setOptions(patch: Partial<LoopbackOptions>): void {
      opts = { ...opts, ...patch }
      if (typeof patch.stallMs === 'number') {
        stallUntilMs = patch.stallMs > 0 ? Date.now() + patch.stallMs : 0
      }
    }

    connect(): void {
      this.clearTimers()
      this.state = 'connecting'
      const delay = Math.max(1, Math.round(opts.latencyMs * 0.5))
      const timer = setTimeout(() => {
        this.timers.delete(timer)
        if (this.state !== 'connecting') return
        this.state = 'open'
        this.peer.state = 'open'
        this.peer.handlers.onOpen?.()
        this.handlers.onOpen?.()
      }, delay)
      this.timers.add(timer)
    }

    sendJson(payload: Record<string, unknown>): boolean {
      if (this.state !== 'open' || this.peer.state !== 'open') return false
      if (Date.now() < stallUntilMs) return true
      if (opts.dropControl && rand() < opts.dropRate) return true
      const serialized = JSON.stringify(payload)
      this.deliver(() => {
        if (this.peer.state !== 'open') return
        this.peer.handlers.onJson?.(JSON.parse(serialized) as Record<string, unknown>)
      })
      return true
    }

    sendBinary(data: Uint8Array | ArrayBuffer): boolean {
      if (this.state !== 'open' || this.peer.state !== 'open') return false
      if (Date.now() < stallUntilMs) return true
      if (rand() < opts.dropRate) return true

      const view = data instanceof ArrayBuffer ? new Uint8Array(data) : data
      const copy = view.slice()
      const emitOnce = () => {
        if (this.peer.state !== 'open') return
        const ab = copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength)
        this.peer.handlers.onBinary?.(ab)
      }
      this.deliver(emitOnce)
      if (opts.duplicateRate > 0 && rand() < opts.duplicateRate) {
        this.deliver(emitOnce, 5)
      }
      return true
    }

    close(code = 1000, reason = 'Closed'): void {
      this.clearTimers()
      const wasOpen = this.state !== 'closed'
      this.state = 'closed'
      if (wasOpen) {
        this.handlers.onClose?.(code, reason)
      }
      if (this.peer.state !== 'closed') {
        this.peer.clearTimers()
        this.peer.state = 'closed'
        this.peer.handlers.onClose?.(code, reason)
      }
    }

    simulateAbnormalDrop(code = 1006, reason = 'Abnormal closure'): void {
      this.clearTimers()
      this.state = 'closed'
      this.handlers.onClose?.(code, reason)
      if (this.peer.state !== 'closed') {
        this.peer.clearTimers()
        this.peer.state = 'closed'
        this.peer.handlers.onClose?.(code, reason)
      }
    }

    private deliver(fn: () => void, extraMs = 0): void {
      const jitter = opts.jitterMs > 0 ? (rand() * 2 - 1) * opts.jitterMs : 0
      const delay = Math.max(0, Math.round(opts.latencyMs + jitter + extraMs))
      if (delay === 0) {
        const timer = setTimeout(() => {
          this.timers.delete(timer)
          fn()
        }, 0)
        this.timers.add(timer)
      } else {
        const timer = setTimeout(() => {
          this.timers.delete(timer)
          fn()
        }, delay)
        this.timers.add(timer)
      }
    }

    private clearTimers(): void {
      for (const t of this.timers) clearTimeout(t)
      this.timers.clear()
    }
  }

  const client = new Endpoint()
  const server = new Endpoint()
  client.peer = server
  server.peer = client

  return { client, server }
}
