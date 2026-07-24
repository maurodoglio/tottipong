import {
  BALL_RADIUS,
  PADDLE_HEIGHT,
  PADDLE_MARGIN,
  PADDLE_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "./engine";
import type { Direction, GameState } from "./types";

export type AiDifficulty = "easy" | "medium" | "hard";

// How many game ticks between AI direction updates per difficulty level.
// A higher interval makes the AI react less frequently, reducing its effective speed.
const REACTION_INTERVAL: Record<AiDifficulty, number> = {
  easy: 8,
  medium: 3,
  hard: 1,
};

/**
 * Predicts the ball's Y coordinate when it arrives at the right paddle face,
 * accounting for reflections off the top and bottom walls.
 */
export const predictBallY = (state: GameState): number => {
  const rightFace = WORLD_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH;
  if (state.ballVX <= 0) return state.ballY;

  const remainingX = rightFace - (state.ballX + BALL_RADIUS);
  if (remainingX <= 0) return state.ballY;

  const timeToReach = remainingX / state.ballVX;
  const rawY = state.ballY + state.ballVY * timeToReach;

  const minY = BALL_RADIUS;
  const maxY = WORLD_HEIGHT - BALL_RADIUS;
  const range = maxY - minY;

  let normalized = rawY - minY;
  normalized = normalized % (2 * range);
  if (normalized < 0) normalized += 2 * range;
  if (normalized > range) normalized = 2 * range - normalized;
  return normalized + minY;
};

/**
 * Computes the Direction input (-1 | 0 | 1) for the AI-controlled right paddle.
 *
 * Difficulty effects:
 *  - easy:   reacts only when the ball is heading toward the AI side; returns
 *            to centre otherwise; large dead zone; updates every 8 ticks.
 *  - medium: always tracks the ball's current Y; moderate dead zone; every 3 ticks.
 *  - hard:   predicts where the ball will arrive via wall reflections; small
 *            dead zone; updates every tick.
 */
export const computeAiInput = (
  state: GameState,
  difficulty: AiDifficulty,
): Direction => {
  const interval = REACTION_INTERVAL[difficulty];
  if (state.tick % interval !== 0) return 0;

  const paddleCenter = state.rightPaddleY + PADDLE_HEIGHT / 2;

  if (difficulty === "easy" && state.ballVX <= 0) {
    // Ball is moving away — drift back to vertical centre
    const centerY = WORLD_HEIGHT / 2;
    const diff = centerY - paddleCenter;
    const deadZone = PADDLE_HEIGHT * 0.4;
    if (Math.abs(diff) < deadZone) return 0;
    return diff > 0 ? 1 : -1;
  }

  const targetY =
    difficulty === "hard" ? predictBallY(state) : state.ballY;

  const deadZone =
    difficulty === "easy"
      ? PADDLE_HEIGHT * 0.35
      : difficulty === "medium"
        ? PADDLE_HEIGHT * 0.15
        : PADDLE_HEIGHT * 0.05;

  const diff = targetY - paddleCenter;
  if (Math.abs(diff) < deadZone) return 0;
  return diff > 0 ? 1 : -1;
};
