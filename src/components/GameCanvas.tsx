import { useEffect, useRef } from "react";
import { WORLD_HEIGHT, WORLD_WIDTH } from "../game/engine";
import { drawGame } from "../game/renderer";
import type { GameState } from "../game/types";

interface GameCanvasProps {
  state: GameState;
}

export function GameCanvas({ state }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (canvasRef.current) {
      drawGame(canvasRef.current, state);
    }
  }, [state]);

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      width={WORLD_WIDTH}
      height={WORLD_HEIGHT}
      role="img"
      aria-label={`Pong court. Host ${state.leftScore}, guest ${state.rightScore}.`}
    />
  );
}

