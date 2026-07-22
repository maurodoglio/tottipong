import { joinRoom } from "trystero";
import type { ProtocolMessage } from "./protocol";

type PeerHandler = (peerId: string) => void;
type MessageHandler = (message: unknown, peerId: string) => void;
type ErrorHandler = (message: string) => void;

export interface MultiplayerTransport {
  send(message: ProtocolMessage, target?: string): Promise<void>;
  onMessage(handler: MessageHandler): () => void;
  onPeerJoin(handler: PeerHandler): () => void;
  onPeerLeave(handler: PeerHandler): () => void;
  onError(handler: ErrorHandler): () => void;
  close(): Promise<void>;
}

const APP_ID = "dev.maurodoglio.tottipong.v1";

const subscribe = <T>(handlers: Set<T>, handler: T) => {
  handlers.add(handler);
  return () => handlers.delete(handler);
};

export const createTrysteroTransport = (
  roomId: string,
): MultiplayerTransport => {
  const messageHandlers = new Set<MessageHandler>();
  const joinHandlers = new Set<PeerHandler>();
  const leaveHandlers = new Set<PeerHandler>();
  const errorHandlers = new Set<ErrorHandler>();

  const room = joinRoom(
    {
      appId: APP_ID,
      password: roomId,
      relayConfig: {
        warnOnRelayFailure: false,
      },
    },
    roomId,
    {
      onJoinError: ({ error }) => {
        errorHandlers.forEach((handler) => handler(error));
      },
    },
  );

  const action = room.makeAction<string>("game");

  action.onMessage = (payload, { peerId }) => {
    try {
      const message: unknown = JSON.parse(payload);
      messageHandlers.forEach((handler) => handler(message, peerId));
    } catch {
      errorHandlers.forEach((handler) =>
        handler("Received an invalid message from the peer."),
      );
    }
  };
  room.onPeerJoin = (peerId) => {
    joinHandlers.forEach((handler) => handler(peerId));
  };
  room.onPeerLeave = (peerId) => {
    leaveHandlers.forEach((handler) => handler(peerId));
  };

  return {
    send: (message, target) =>
      action.send(JSON.stringify(message), target ? { target } : undefined),
    onMessage: (handler) => subscribe(messageHandlers, handler),
    onPeerJoin: (handler) => subscribe(joinHandlers, handler),
    onPeerLeave: (handler) => subscribe(leaveHandlers, handler),
    onError: (handler) => subscribe(errorHandlers, handler),
    close: async () => {
      action.onMessage = null;
      room.onPeerJoin = null;
      room.onPeerLeave = null;
      messageHandlers.clear();
      joinHandlers.clear();
      leaveHandlers.clear();
      errorHandlers.clear();
      await room.leave();
    },
  };
};
