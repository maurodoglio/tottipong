import { joinRoom } from "trystero";
import type { ProtocolMessage } from "./protocol";
import { loadTurnServers } from "./turn";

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

export const publicConnectionError = (error: string) => {
  const normalized = error.toLowerCase();
  if (
    normalized.includes("exchanging sdp") ||
    normalized.includes("ice") ||
    normalized.includes("turn")
  ) {
    return "The network blocked the peer connection and the relay could not be reached. Check your connection and try again.";
  }

  return "Could not establish the peer-to-peer connection. Try again shortly.";
};

const subscribe = <T>(handlers: Set<T>, handler: T) => {
  handlers.add(handler);
  return () => handlers.delete(handler);
};

export const createTrysteroTransport = (
  roomId: string,
): Promise<MultiplayerTransport> => {
  return createTransport(roomId);
};

const createTransport = async (
  roomId: string,
): Promise<MultiplayerTransport> => {
  const messageHandlers = new Set<MessageHandler>();
  const joinHandlers = new Set<PeerHandler>();
  const leaveHandlers = new Set<PeerHandler>();
  const errorHandlers = new Set<ErrorHandler>();
  const turnConfig = await loadTurnServers();

  const room = joinRoom(
    {
      appId: APP_ID,
      password: roomId,
      relayConfig: {
        warnOnRelayFailure: false,
      },
      ...(turnConfig.length > 0 ? { turnConfig } : {}),
    },
    roomId,
    {
      onJoinError: ({ error }) => {
        const message = publicConnectionError(error);
        errorHandlers.forEach((handler) => handler(message));
      },
    },
  );

  const action = room.makeAction<string>("game");

  action.onMessage = (payload, { peerId }) => {
    try {
      const message: unknown = JSON.parse(payload);
      messageHandlers.forEach((handler) => handler(message, peerId));
    } catch {
      messageHandlers.forEach((handler) => handler(payload, peerId));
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
