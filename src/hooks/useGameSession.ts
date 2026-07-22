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
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let disposed = false;
    let nextSession: GameSession | null = null;
    let unsubscribe = () => {};
    let frameId = 0;

    setView(initialView(room));
    setSession(null);

    const connect = async () => {
      try {
        const transport = await createTrysteroTransport(room.roomId);
        if (disposed) {
          await transport.close();
          return;
        }

        nextSession = new GameSession(room.role, transport);
        setSession(nextSession);
        unsubscribe = nextSession.subscribe(setView);
        let previousTime = performance.now();

        const frame = (currentTime: number) => {
          if (!nextSession) {
            return;
          }
          nextSession.advance(
            (currentTime - previousTime) / 1_000,
            currentTime,
          );
          previousTime = currentTime;
          frameId = requestAnimationFrame(frame);
        };

        frameId = requestAnimationFrame(frame);
      } catch (error) {
        if (disposed) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : "This browser cannot create a peer-to-peer connection.";
        setView({
          ...initialView(room),
          connection: "error",
          error: message,
        });
      }
    };

    void connect();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      unsubscribe();
      if (nextSession) {
        void nextSession.close();
      }
    };
  }, [attempt, room.role, room.roomId]);

  const setInput = useCallback(
    (direction: Direction) => session?.setInput(direction),
    [session],
  );
  const setReady = useCallback(
    (ready: boolean) => session?.setReady(ready),
    [session],
  );
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  return { view, setInput, setReady, retry };
}
