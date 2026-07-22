import { useCallback, useEffect, useState } from "react";
import { createInitialGameState } from "../game/engine";
import type { Direction } from "../game/types";
import type { RoomDescriptor } from "../network/room";
import {
  GameSession,
  type SessionView,
} from "../network/session";
import { createTrysteroTransport } from "../network/transport";

const initialView = (room: RoomDescriptor): SessionView => ({
  role: room.role,
  connection: room.role === "host" ? "waiting" : "connecting",
  game: createInitialGameState(),
  hostReady: false,
  guestReady: false,
  latencyMs: null,
  error: null,
});

export function useGameSession(room: RoomDescriptor) {
  const [view, setView] = useState<SessionView>(() => initialView(room));
  const [session, setSession] = useState<GameSession | null>(null);

  useEffect(() => {
    let nextSession: GameSession;

    try {
      const transport = createTrysteroTransport(room.roomId);
      nextSession = new GameSession(room.role, transport);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "This browser cannot create a peer-to-peer connection.";
      setView({
        ...initialView(room),
        connection: "error",
        error: message,
      });
      return;
    }

    setSession(nextSession);
    const unsubscribe = nextSession.subscribe(setView);
    let previousTime = performance.now();
    let frameId = 0;

    const frame = (currentTime: number) => {
      nextSession.advance((currentTime - previousTime) / 1_000, currentTime);
      previousTime = currentTime;
      frameId = requestAnimationFrame(frame);
    };

    frameId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(frameId);
      unsubscribe();
      setSession(null);
      void nextSession.close();
    };
  }, [room.role, room.roomId]);

  const setInput = useCallback(
    (direction: Direction) => session?.setInput(direction),
    [session],
  );
  const setReady = useCallback(
    (ready: boolean) => session?.setReady(ready),
    [session],
  );

  return { view, setInput, setReady };
}

