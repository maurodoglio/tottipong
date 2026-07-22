import { describe, expect, it } from "vitest";
import type { ProtocolMessage } from "./protocol";
import { GameSession } from "./session";
import type { MultiplayerTransport } from "./transport";

type PeerHandler = (peerId: string) => void;
type MessageHandler = (message: unknown, peerId: string) => void;
type ErrorHandler = (message: string) => void;

class FakeTransport implements MultiplayerTransport {
  readonly peerJoinHandlers = new Set<PeerHandler>();
  readonly peerLeaveHandlers = new Set<PeerHandler>();
  readonly messageHandlers = new Set<MessageHandler>();
  readonly errorHandlers = new Set<ErrorHandler>();
  peer: FakeTransport | null = null;
  closed = false;

  constructor(readonly id: string) {}

  connect(peer: FakeTransport) {
    this.peer = peer;
    peer.peer = this;
    this.peerJoinHandlers.forEach((handler) => handler(peer.id));
    peer.peerJoinHandlers.forEach((handler) => handler(this.id));
  }

  async send(message: ProtocolMessage, target?: string) {
    if (!this.peer || (target && target !== this.peer.id)) {
      return;
    }
    this.peer.messageHandlers.forEach((handler) => handler(message, this.id));
  }

  onMessage(handler: MessageHandler) {
    this.messageHandlers.add(handler);
    return () => {
      this.messageHandlers.delete(handler);
    };
  }

  onPeerJoin(handler: PeerHandler) {
    this.peerJoinHandlers.add(handler);
    return () => {
      this.peerJoinHandlers.delete(handler);
    };
  }

  onPeerLeave(handler: PeerHandler) {
    this.peerLeaveHandlers.add(handler);
    return () => {
      this.peerLeaveHandlers.delete(handler);
    };
  }

  onError(handler: ErrorHandler) {
    this.errorHandlers.add(handler);
    return () => {
      this.errorHandlers.delete(handler);
    };
  }

  async close() {
    this.closed = true;
  }
}

describe("GameSession", () => {
  it("connects host and guest, synchronizes ready state, and starts a match", () => {
    let now = 1_000;
    const hostTransport = new FakeTransport("host-peer");
    const guestTransport = new FakeTransport("guest-peer");
    const host = new GameSession(
      "host",
      hostTransport,
      () => now,
      () => 0.5,
    );
    const guest = new GameSession(
      "guest",
      guestTransport,
      () => now,
      () => 0.5,
    );

    hostTransport.connect(guestTransport);

    expect(host.getView().connection).toBe("connected");
    expect(guest.getView().connection).toBe("connected");

    guest.setReady(true);
    host.setReady(true);

    expect(host.getView().game.phase).toBe("countdown");
    expect(guest.getView().game.phase).toBe("countdown");
    expect(host.getView().hostReady).toBe(false);
    expect(guest.getView().guestReady).toBe(false);

    now += 100;
    host.advance(0.1, now);
    guest.advance(0.1, now + 100);

    expect(guest.getView().game.tick).toBeGreaterThan(0);
  });

  it("forwards guest paddle input to the host", () => {
    const hostTransport = new FakeTransport("host-peer");
    const guestTransport = new FakeTransport("guest-peer");
    const host = new GameSession("host", hostTransport, () => 1_000, () => 0.5);
    const guest = new GameSession(
      "guest",
      guestTransport,
      () => 1_000,
      () => 0.5,
    );
    hostTransport.connect(guestTransport);
    guest.setReady(true);
    host.setReady(true);

    const before = host.getView().game.rightPaddleY;
    guest.setInput(1);
    host.advance(0.05, 1_050);

    expect(host.getView().game.rightPaddleY).toBeGreaterThan(before);
  });
});

