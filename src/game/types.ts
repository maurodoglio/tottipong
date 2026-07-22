export type Direction = -1 | 0 | 1;

export type PlayerSide = "left" | "right";

export type GamePhase = "waiting" | "countdown" | "playing" | "gameOver";

export interface GameInputs {
  left: Direction;
  right: Direction;
}

export interface GameState {
  tick: number;
  phase: GamePhase;
  countdown: number;
  leftPaddleY: number;
  rightPaddleY: number;
  ballX: number;
  ballY: number;
  ballVX: number;
  ballVY: number;
  leftScore: number;
  rightScore: number;
  winner: PlayerSide | null;
  serveDirection: -1 | 1;
}

