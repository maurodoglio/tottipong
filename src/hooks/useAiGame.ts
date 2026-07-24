import { useCallback, useEffect, useRef, useState } from "react";
import { computeAiInput, type AiDifficulty } from "../game/ai";
import { advanceGame, createInitialGameState, startMatch } from "../game/engine";
import type { Direction, GameState } from "../game/types";

export interface AiGameView {
  game: GameState;
}

/**
 * Drives a single-player Pong game loop where the right paddle is controlled
 * by an AI at the requested difficulty level.
 *
 * The game starts in "waiting" phase; call startGame() to begin. After a
 * "gameOver" the caller can invoke startGame() again for a rematch.
 */
export function useAiGame(difficulty: AiDifficulty) {
  const [game, setGame] = useState<GameState>(createInitialGameState);

  // Keep a ref so the rAF callback always sees the latest state without
  // being listed as a dependency (which would cause the loop to restart).
  const gameRef = useRef<GameState>(game);
  const directionRef = useRef<Direction>(0);
  const difficultyRef = useRef<AiDifficulty>(difficulty);

  // Sync difficulty ref whenever the prop changes
  difficultyRef.current = difficulty;

  // Game loop – runs for the lifetime of the component
  useEffect(() => {
    let frameId: number;
    let previousTime = performance.now();

    const frame = (currentTime: number) => {
      const delta = (currentTime - previousTime) / 1_000;
      previousTime = currentTime;

      const current = gameRef.current;

      if (current.phase !== "waiting" && current.phase !== "gameOver") {
        const aiInput = computeAiInput(current, difficultyRef.current);
        const next = advanceGame(
          current,
          { left: directionRef.current, right: aiInput },
          delta,
        );
        gameRef.current = next;
        setGame(next);
      }

      frameId = requestAnimationFrame(frame);
    };

    frameId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(frameId);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Set the player's paddle direction (left paddle). */
  const setInput = useCallback((direction: Direction) => {
    directionRef.current = direction;
  }, []);

  /** Start (or restart) a match. Transitions from "waiting" or "gameOver". */
  const startGame = useCallback(() => {
    const next = startMatch();
    gameRef.current = next;
    setGame(next);
  }, []);

  return { game, setInput, startGame };
}
