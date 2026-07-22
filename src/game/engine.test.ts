import { describe, expect, it } from "vitest";
import {
  advanceGame,
  BALL_RADIUS,
  createInitialGameState,
  PADDLE_HEIGHT,
  PADDLE_MARGIN,
  PADDLE_WIDTH,
  ROUND_COUNTDOWN_SECONDS,
  startRound,
  WINNING_SCORE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "./engine";
import type { GameState } from "./types";

const idleInputs = { left: 0 as const, right: 0 as const };
const middleRandom = () => 0.5;

describe("Pong engine", () => {
  it("starts each round with a three-second countdown", () => {
    const state = startRound(createInitialGameState(), 1, middleRandom);

    expect(state.phase).toBe("countdown");
    expect(state.countdown).toBe(ROUND_COUNTDOWN_SECONDS);

    let playing = state;
    for (let step = 0; step < 61; step += 1) {
      playing = advanceGame(playing, idleInputs, 0.05, middleRandom);
    }
    expect(playing.phase).toBe("playing");
  });

  it("clamps paddles inside the play field", () => {
    const state = createInitialGameState();
    state.leftPaddleY = 1;
    state.rightPaddleY = WORLD_HEIGHT - PADDLE_HEIGHT - 1;

    const moved = advanceGame(
      state,
      { left: -1, right: 1 },
      0.05,
      middleRandom,
    );

    expect(moved.leftPaddleY).toBe(0);
    expect(moved.rightPaddleY).toBe(WORLD_HEIGHT - PADDLE_HEIGHT);
  });

  it("reflects the ball from a paddle", () => {
    const state: GameState = {
      ...createInitialGameState(),
      phase: "playing",
      ballX: PADDLE_MARGIN + PADDLE_WIDTH + BALL_RADIUS + 1,
      ballY: WORLD_HEIGHT / 2,
      ballVX: -420,
      ballVY: 0,
    };

    const bounced = advanceGame(state, idleInputs, 0.01, middleRandom);

    expect(bounced.ballVX).toBeGreaterThan(0);
  });

  it("awards a point and serves toward the player who conceded", () => {
    const state: GameState = {
      ...createInitialGameState(),
      phase: "playing",
      ballX: WORLD_WIDTH + BALL_RADIUS + 1,
      ballVX: 420,
    };

    const scored = advanceGame(state, idleInputs, 0.01, middleRandom);

    expect(scored.leftScore).toBe(1);
    expect(scored.phase).toBe("countdown");
    expect(scored.serveDirection).toBe(1);
  });

  it("ends the match when either player reaches seven points", () => {
    const state: GameState = {
      ...createInitialGameState(),
      phase: "playing",
      leftScore: WINNING_SCORE - 1,
      ballX: WORLD_WIDTH + BALL_RADIUS + 1,
      ballVX: 420,
    };

    const finished = advanceGame(state, idleInputs, 0.01, middleRandom);

    expect(finished.leftScore).toBe(WINNING_SCORE);
    expect(finished.phase).toBe("gameOver");
    expect(finished.winner).toBe("left");
    expect(finished.ballVX).toBe(0);
  });
});
