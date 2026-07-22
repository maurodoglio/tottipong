import {
  advanceGame,
  createInitialGameState,
  FIXED_STEP_SECONDS,
  startMatch,
} from "../game/engine";
import { SnapshotBuffer } from "../game/interpolation";
import type { Direction, GameState } from "../game/types";
import {
  isProtocolMessage,
  PROTOCOL_VERSION,
  type ProtocolMessage,
} from "./protocol";
import type { RoomRole } from "./room";
import type { MultiplayerTransport } from "./transport";

export type ConnectionState =
  | "waiting"
  | "connecting"
  | "connected"
  | "peerLeft"
  | "roomFull"
  | "error";

export interface SessionView {
  role: RoomRole;
  connection: ConnectionState;
  game: GameState;
  hostReady: boolean;
  guestReady: boolean;
  latencyMs: number | null;
  error: string | null;
}

type ViewListener = (view: SessionView) => void;

const SNAPSHOT_INTERVAL_MS = 50;
const INTERPOLATION_DELAY_MS = 100;
const PING_INTERVAL_MS = 2_000;

export class GameSession {
  private view: SessionView;
  private readonly listeners = new Set<ViewListener>();
  private readonly unsubscribe: Array<() => void> = [];
  private readonly snapshotBuffer = new SnapshotBuffer();
  private acceptedPeerId: string | null = null;
  private hostPeerId: string | null = null;
  private localInput: Direction = 0;
  private remoteInput: Direction = 0;
  private accumulator = 0;
  private snapshotSequence = 0;
  private lastSnapshotAt = 0;
  private lastPingAt = 0;
  private pingSequence = 0;
  private closed = false;

  constructor(
    private readonly role: RoomRole,
    private readonly transport: MultiplayerTransport,
    private readonly now: () => number = () => performance.now(),
    private readonly random: () => number = Math.random,
  ) {
    this.view = {
      role,
      connection: role === "host" ? "waiting" : "connecting",
      game: createInitialGameState(),
      hostReady: false,
      guestReady: false,
      latencyMs: null,
      error: null,
    };

    this.unsubscribe.push(
      transport.onMessage((message, peerId) =>
        this.handleMessage(message, peerId),
      ),
      transport.onPeerJoin((peerId) => this.handlePeerJoin(peerId)),
      transport.onPeerLeave((peerId) => this.handlePeerLeave(peerId)),
      transport.onError((message) => this.setError(message)),
    );
  }

  getView() {
    return this.view;
  }

  subscribe(listener: ViewListener) {
    this.listeners.add(listener);
    listener(this.view);
    return () => this.listeners.delete(listener);
  }

  setInput(direction: Direction) {
    if (direction === this.localInput) {
      return;
    }

    this.localInput = direction;
    if (this.role === "guest" && this.hostPeerId) {
      this.send(
        {
          type: "input",
          version: PROTOCOL_VERSION,
          direction,
        },
        this.hostPeerId,
      );
    }
  }

  setReady(ready: boolean) {
    if (this.view.connection !== "connected") {
      return;
    }

    if (this.role === "host") {
      this.view = { ...this.view, hostReady: ready };
      this.broadcastLobby();
      this.tryStartMatch();
      this.emit();
      return;
    }

    this.view = { ...this.view, guestReady: ready };
    if (this.hostPeerId) {
      this.send(
        {
          type: "ready",
          version: PROTOCOL_VERSION,
          ready,
        },
        this.hostPeerId,
      );
    }
    this.emit();
  }

  advance(deltaSeconds: number, currentTime = this.now()) {
    if (this.closed) {
      return;
    }

    if (this.role === "host") {
      this.advanceHost(deltaSeconds, currentTime);
    } else {
      this.advanceGuest(currentTime);
    }
  }

  async close() {
    if (this.closed) {
      return;
    }

    this.closed = true;
    this.unsubscribe.forEach((unsubscribe) => unsubscribe());
    this.unsubscribe.length = 0;
    this.listeners.clear();
    await this.transport.close();
  }

  private handlePeerJoin(peerId: string) {
    if (this.role === "guest") {
      return;
    }

    if (this.acceptedPeerId && this.acceptedPeerId !== peerId) {
      this.send(
        {
          type: "reject",
          version: PROTOCOL_VERSION,
          reason: "roomFull",
        },
        peerId,
      );
      return;
    }

    this.acceptedPeerId = peerId;
    this.view = {
      ...this.view,
      connection: "connected",
      error: null,
      game:
        this.view.connection === "peerLeft"
          ? createInitialGameState()
          : this.view.game,
    };

    this.send(
      {
        type: "welcome",
        version: PROTOCOL_VERSION,
      },
      peerId,
    );
    this.broadcastLobby();
    this.broadcastSnapshot(peerId);
    this.emit();
  }

  private handlePeerLeave(peerId: string) {
    if (
      (this.role === "host" && peerId !== this.acceptedPeerId) ||
      (this.role === "guest" && peerId !== this.hostPeerId)
    ) {
      return;
    }

    this.acceptedPeerId = null;
    this.hostPeerId = null;
    this.localInput = 0;
    this.remoteInput = 0;
    this.snapshotBuffer.clear();
    this.view = {
      ...this.view,
      connection: "peerLeft",
      game: createInitialGameState(),
      hostReady: false,
      guestReady: false,
      latencyMs: null,
    };
    this.emit();
  }

  private handleMessage(message: unknown, peerId: string) {
    if (!isProtocolMessage(message)) {
      return;
    }

    if (this.role === "host") {
      this.handleHostMessage(message, peerId);
    } else {
      this.handleGuestMessage(message, peerId);
    }
  }

  private handleHostMessage(message: ProtocolMessage, peerId: string) {
    if (peerId !== this.acceptedPeerId) {
      return;
    }

    switch (message.type) {
      case "input":
        this.remoteInput = message.direction;
        break;
      case "ready":
        this.view = { ...this.view, guestReady: message.ready };
        this.broadcastLobby();
        this.tryStartMatch();
        this.emit();
        break;
      case "ping":
        this.send(
          {
            type: "pong",
            version: PROTOCOL_VERSION,
            nonce: message.nonce,
            sentAt: message.sentAt,
          },
          peerId,
        );
        break;
      default:
        break;
    }
  }

  private handleGuestMessage(message: ProtocolMessage, peerId: string) {
    if (message.type === "reject") {
      this.view = {
        ...this.view,
        connection: "roomFull",
        error: "This room already has two players.",
      };
      this.emit();
      return;
    }

    if (message.type === "welcome") {
      if (this.hostPeerId && this.hostPeerId !== peerId) {
        return;
      }

      this.hostPeerId = peerId;
      this.view = {
        ...this.view,
        connection: "connected",
        error: null,
      };
      this.send(
        {
          type: "input",
          version: PROTOCOL_VERSION,
          direction: this.localInput,
        },
        peerId,
      );
      this.emit();
      return;
    }

    if (peerId !== this.hostPeerId) {
      return;
    }

    switch (message.type) {
      case "lobby":
        this.view = {
          ...this.view,
          hostReady: message.hostReady,
          guestReady: message.guestReady,
        };
        this.emit();
        break;
      case "snapshot":
        if (
          this.snapshotBuffer.add(
            message.sequence,
            message.state,
            this.now(),
          )
        ) {
          this.view = { ...this.view, game: message.state };
          this.emit();
        }
        break;
      case "pong":
        this.view = {
          ...this.view,
          latencyMs: Math.max(0, Math.round(this.now() - message.sentAt)),
        };
        this.emit();
        break;
      default:
        break;
    }
  }

  private advanceHost(deltaSeconds: number, currentTime: number) {
    this.accumulator += Math.min(Math.max(deltaSeconds, 0), 0.1);
    let changed = false;

    while (this.accumulator >= FIXED_STEP_SECONDS) {
      this.view = {
        ...this.view,
        game: advanceGame(
          this.view.game,
          { left: this.localInput, right: this.remoteInput },
          FIXED_STEP_SECONDS,
          this.random,
        ),
      };
      this.accumulator -= FIXED_STEP_SECONDS;
      changed = true;
    }

    if (
      this.acceptedPeerId &&
      currentTime - this.lastSnapshotAt >= SNAPSHOT_INTERVAL_MS
    ) {
      this.lastSnapshotAt = currentTime;
      this.broadcastSnapshot(this.acceptedPeerId);
    }

    if (changed) {
      this.emit();
    }
  }

  private advanceGuest(currentTime: number) {
    const sampled = this.snapshotBuffer.sample(
      currentTime - INTERPOLATION_DELAY_MS,
    );
    if (sampled) {
      this.view = { ...this.view, game: sampled };
      this.emit();
    }

    if (
      this.hostPeerId &&
      currentTime - this.lastPingAt >= PING_INTERVAL_MS
    ) {
      this.lastPingAt = currentTime;
      this.pingSequence += 1;
      this.send(
        {
          type: "ping",
          version: PROTOCOL_VERSION,
          nonce: String(this.pingSequence),
          sentAt: currentTime,
        },
        this.hostPeerId,
      );
    }
  }

  private tryStartMatch() {
    if (
      this.role !== "host" ||
      this.view.connection !== "connected" ||
      !this.view.hostReady ||
      !this.view.guestReady ||
      (this.view.game.phase !== "waiting" &&
        this.view.game.phase !== "gameOver")
    ) {
      return;
    }

    this.view = {
      ...this.view,
      game: startMatch(this.random),
      hostReady: false,
      guestReady: false,
    };
    this.snapshotBuffer.clear();
    this.broadcastLobby();
    if (this.acceptedPeerId) {
      this.broadcastSnapshot(this.acceptedPeerId);
    }
  }

  private broadcastLobby() {
    if (!this.acceptedPeerId) {
      return;
    }

    this.send(
      {
        type: "lobby",
        version: PROTOCOL_VERSION,
        hostReady: this.view.hostReady,
        guestReady: this.view.guestReady,
      },
      this.acceptedPeerId,
    );
  }

  private broadcastSnapshot(target: string) {
    this.snapshotSequence += 1;
    this.send(
      {
        type: "snapshot",
        version: PROTOCOL_VERSION,
        sequence: this.snapshotSequence,
        state: this.view.game,
      },
      target,
    );
  }

  private send(message: ProtocolMessage, target?: string) {
    void this.transport.send(message, target).catch((error: unknown) => {
      const message =
        error instanceof Error ? error.message : "Peer connection failed.";
      this.setError(message);
    });
  }

  private setError(message: string) {
    this.view = {
      ...this.view,
      connection: "error",
      error: message || "Unable to establish a peer connection.",
    };
    this.emit();
  }

  private emit() {
    this.listeners.forEach((listener) => listener(this.view));
  }
}

