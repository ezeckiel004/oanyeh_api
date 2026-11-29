import WebSocket from 'ws';

export interface ReceivedSocketEvent {
  event: string;
  payload: unknown;
}

/**
 * Lightweight Socket.IO v4 WebSocket client built on `ws` for testing `/realtime`
 * without adding `socket.io-client` to `package.json`.
 */
export class TestSocketIoClient {
  private ws: WebSocket | null = null;
  private nextAckId = 1;
  private readonly pendingAcks = new Map<number, (data: unknown) => void>();
  private readonly eventListeners = new Array<{
    event: string;
    resolve: (payload: unknown) => void;
  }>();
  readonly receivedEvents: ReceivedSocketEvent[] = [];
  readonly rawFrames: string[] = [];
  private disconnected = false;
  private readonly disconnectWaiters: Array<() => void> = [];
  private readonly namespace = '/realtime';

  static async connect(
    baseHttpUrl: string,
    options: { auth?: Record<string, unknown>; queryToken?: string },
  ): Promise<TestSocketIoClient> {
    const client = new TestSocketIoClient();
    await client.open(baseHttpUrl, options);
    return client;
  }

  private open(
    baseHttpUrl: string,
    options: { auth?: Record<string, unknown>; queryToken?: string },
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const wsBase = baseHttpUrl.replace(/^http/, 'ws');
      const queryPart = options.queryToken
        ? `&token=${encodeURIComponent(options.queryToken)}`
        : '';
      const url = `${wsBase}/socket.io/?EIO=4&transport=websocket${queryPart}`;

      const ws = new WebSocket(url);
      this.ws = ws;

      const timeout = setTimeout(() => {
        reject(new Error('Socket.IO handshake timeout'));
      }, 5000);

      ws.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });

      ws.on('close', () => {
        this.disconnected = true;
        clearTimeout(timeout);
        while (this.disconnectWaiters.length > 0) {
          const w = this.disconnectWaiters.shift()!;
          w();
        }
        resolve();
      });

      ws.on('message', (raw) => {
        const text = raw.toString('utf8');
        this.rawFrames.push(text);

        // Engine.IO ping -> pong
        if (text === '2') {
          ws.send('3');
          return;
        }

        // Engine.IO open packet -> send Socket.IO CONNECT to /realtime with auth payload
        if (text.startsWith('0')) {
          const authJson = options.auth ? JSON.stringify(options.auth) : '';
          ws.send(`40${this.namespace},${authJson}`);
          return;
        }

        // Socket.IO CONNECT ack for /realtime
        if (text.startsWith(`40${this.namespace}`)) {
          clearTimeout(timeout);
          resolve();
          return;
        }

        // Socket.IO DISCONNECT for /realtime
        if (text.startsWith(`41${this.namespace}`)) {
          this.disconnected = true;
          while (this.disconnectWaiters.length > 0) {
            const w = this.disconnectWaiters.shift()!;
            w();
          }
          return;
        }

        // Socket.IO EVENT packet: 42/realtime,["event", payload]
        const eventPrefix = `42${this.namespace},`;
        if (text.startsWith(eventPrefix)) {
          const body = text.slice(eventPrefix.length);
          const parsed = JSON.parse(body) as [string, unknown];
          const [event, payload] = parsed;
          this.receivedEvents.push({ event, payload });

          const idx = this.eventListeners.findIndex((l) => l.event === event);
          if (idx >= 0) {
            const [listener] = this.eventListeners.splice(idx, 1);
            listener.resolve(payload);
          }
          return;
        }

        // Socket.IO ACK packet: 43/realtime,<id>[response]
        const ackPrefix = `43${this.namespace},`;
        if (text.startsWith(ackPrefix)) {
          const rest = text.slice(ackPrefix.length);
          const bracketIndex = rest.indexOf('[');
          if (bracketIndex > 0) {
            const ackId = Number(rest.slice(0, bracketIndex));
            const args = JSON.parse(rest.slice(bracketIndex)) as unknown[];
            const resolver = this.pendingAcks.get(ackId);
            if (resolver) {
              this.pendingAcks.delete(ackId);
              resolver(args[0]);
            }
          }
        }
      });
    });
  }

  emitWithAck<T = unknown>(event: string, payload: unknown): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('WebSocket is not open'));
    }

    const ackId = this.nextAckId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingAcks.delete(ackId);
        reject(new Error(`Ack timeout for event ${event}`));
      }, 5000);

      this.pendingAcks.set(ackId, (data) => {
        clearTimeout(timer);
        resolve(data as T);
      });

      this.ws!.send(`42${this.namespace},${ackId}${JSON.stringify([event, payload])}`);
    });
  }

  waitForEvent<T = unknown>(event: string, timeoutMs = 4000): Promise<T> {
    const existing = this.receivedEvents.find((e) => e.event === event);
    if (existing) {
      return Promise.resolve(existing.payload as T);
    }

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.eventListeners.findIndex(
          (l) => l.event === event && l.resolve === wrapped,
        );
        if (idx >= 0) this.eventListeners.splice(idx, 1);
        reject(new Error(`Timed out waiting for WS event ${event}`));
      }, timeoutMs);

      const wrapped = (payload: unknown) => {
        clearTimeout(timer);
        resolve(payload as T);
      };
      this.eventListeners.push({ event, resolve: wrapped });
    });
  }

  waitForNextEvent<T = unknown>(event: string, afterIndex: number, timeoutMs = 4000): Promise<T> {
    const existing = this.receivedEvents.slice(afterIndex).find((e) => e.event === event);
    if (existing) {
      return Promise.resolve(existing.payload as T);
    }

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.eventListeners.findIndex(
          (l) => l.event === event && l.resolve === wrapped,
        );
        if (idx >= 0) this.eventListeners.splice(idx, 1);
        reject(new Error(`Timed out waiting for next WS event ${event}`));
      }, timeoutMs);

      const wrapped = (payload: unknown) => {
        clearTimeout(timer);
        resolve(payload as T);
      };
      this.eventListeners.push({ event, resolve: wrapped });
    });
  }

  waitForDisconnect(timeoutMs = 4000): Promise<void> {
    if (this.disconnected) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Disconnect timeout')), timeoutMs);
      this.disconnectWaiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  isDisconnected(): boolean {
    return this.disconnected;
  }

  close(): void {
    if (this.ws && this.ws.readyState !== WebSocket.CLOSED) {
      this.ws.terminate();
    }
  }
}
