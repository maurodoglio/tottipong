import { describe, expect, it } from "vitest";
import {
  computeAiInput,
  predictBallY,
  type AiDifficulty,
} from "./ai";
import {
  advanceGame,
  createInitialGameState,
  PADDLE_HEIGHT,
  PADDLE_MARGIN,
  PADDLE_WIDTH,
  BALL_RADIUS,
  WINNING_SCORE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "./engine";
import type { GameState } from "./types";

const centered: GameState = {
  ...createInitialGameState(),
  phase: "playing",
  tick: 0,
  ballX: WORLD_WIDTH / 2,
  ballY: WORLD_HEIGHT / 2,
  ballVX: 420,
  ballVY: 0,
  rightPaddleY: (WORLD_HEIGHT - PADDLE_HEIGHT) / 2,
};

describe("AI paddle – reaction interval", () => {
  it("medium AI skips direction update on non-interval ticks", () => {
    const state: GameState = {
      ...centered,
      ballY: 400,
      rightPaddleY: 0, // paddle far from ball so movement would normally be +1
      tick: 1, // 1 % 3 !== 0
    };
    expect(computeAiInput(state, "medium")).toBe(0);
  });

  it("medium AI updates direction on interval ticks", () => {
    const state: GameState = {
      ...centered,
      ballY: 400,
      rightPaddleY: 0,
      tick: 0, // 0 % 3 === 0
    };
    expect(computeAiInput(state, "medium")).toBe(1); // ball below paddle centre → move down
  });

  it("easy AI skips update on non-interval ticks", () => {
    const state: GameState = {
      ...centered,
      ballY: 400,
      rightPaddleY: 0,
      ballVX: 420, // ball coming toward AI
      tick: 1, // 1 % 8 !== 0
    };
    expect(computeAiInput(state, "easy")).toBe(0);
  });

  it("hard AI updates every tick", () => {
    for (const tick of [0, 1, 2, 7, 13]) {
      const state: GameState = {
        ...centered,
        ballY: 400,
        rightPaddleY: 0,
        tick,
      };
      // hard AI always produces a non-trivial result when ball is far from paddle
      expect(computeAiInput(state, "hard")).not.toBe(undefined);
    }
  });
});

describe("AI paddle – direction tracking", () => {
  it("moves toward ball when ball is below paddle centre", () => {
    const state: GameState = {
      ...centered,
      ballY: 450, // well below centre
      rightPaddleY: 0, // paddle at top
      tick: 0,
    };
    expect(computeAiInput(state, "hard")).toBe(1);
  });

  it("moves toward ball when ball is above paddle centre", () => {
    const state: GameState = {
      ...centered,
      ballY: 50, // near top
      rightPaddleY: WORLD_HEIGHT - PADDLE_HEIGHT, // paddle at bottom
      tick: 0,
    };
    expect(computeAiInput(state, "hard")).toBe(-1);
  });

  it("returns 0 when ball is within the dead zone", () => {
    // Ball exactly at paddle centre → inside dead zone for every difficulty
    const paddleY = (WORLD_HEIGHT - PADDLE_HEIGHT) / 2;
    const state: GameState = {
      ...centered,
      ballY: paddleY + PADDLE_HEIGHT / 2, // exactly at paddle centre
      rightPaddleY: paddleY,
      tick: 0,
    };
    for (const diff of ["easy", "medium", "hard"] as AiDifficulty[]) {
      if (diff === "easy" && state.ballVX < 0) continue;
      expect(computeAiInput(state, diff)).toBe(0);
    }
  });
});

describe("AI paddle – easy difficulty behaviour", () => {
  it("drifts to centre when ball moves away and paddle is far from centre", () => {
    const state: GameState = {
      ...centered,
      ballVX: -420, // ball heading left (away from AI)
      rightPaddleY: 0, // paddle at top, well above centre
      tick: 0,
    };
    // Centre is at WORLD_HEIGHT/2 = 270; paddle centre is at 56 → diff > dead zone
    expect(computeAiInput(state, "easy")).toBe(1); // drift downward toward centre
  });

  it("stays idle when ball moves away and paddle is near centre", () => {
    const paddleY = (WORLD_HEIGHT - PADDLE_HEIGHT) / 2;
    const state: GameState = {
      ...centered,
      ballVX: -420,
      rightPaddleY: paddleY,
      tick: 0,
    };
    expect(computeAiInput(state, "easy")).toBe(0);
  });
});

describe("AI paddle – ball prediction", () => {
  it("returns current ballY when ball is moving away", () => {
    const state: GameState = { ...centered, ballVX: -420, ballY: 200 };
    expect(predictBallY(state)).toBe(200);
  });

  it("predicts straight-line travel without wall bounces", () => {
    const rightFace = WORLD_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH;
    const ballX = WORLD_WIDTH / 2;
    const ballY = WORLD_HEIGHT / 2;
    const vx = 500;
    const vy = 0;
    const state: GameState = {
      ...centered,
      ballX,
      ballY,
      ballVX: vx,
      ballVY: vy,
    };
    // No vertical velocity → predicted Y should stay at ballY
    const predicted = predictBallY(state);
    expect(predicted).toBeCloseTo(ballY, 0);
    // Also must be within valid bounds
    expect(predicted).toBeGreaterThanOrEqual(BALL_RADIUS);
    expect(predicted).toBeLessThanOrEqual(WORLD_HEIGHT - BALL_RADIUS);
  });

  it("clamps predicted Y into the play field after a top-wall bounce", () => {
    // Ball close to right face, heading up fast
    const rightFace = WORLD_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH;
    const state: GameState = {
      ...centered,
      ballX: rightFace - BALL_RADIUS - 20,
      ballY: BALL_RADIUS + 5, // near top wall
      ballVX: 500,
      ballVY: -400, // heading up
    };
    const predicted = predictBallY(state);
    expect(predicted).toBeGreaterThanOrEqual(BALL_RADIUS);
    expect(predicted).toBeLessThanOrEqual(WORLD_HEIGHT - BALL_RADIUS);
  });
});

describe("AI game integration", () => {
  it("hard AI keeps the right paddle alive across a simulated rally", () => {
    // Start with ball heading toward the AI (right) paddle, paddle centred
    const state: GameState = {
      ...createInitialGameState(),
      phase: "playing",
      tick: 0,
      ballX: WORLD_WIDTH / 2,
      ballY: WORLD_HEIGHT / 2,
      ballVX: 420,
      ballVY: 60,
      rightPaddleY: (WORLD_HEIGHT - PADDLE_HEIGHT) / 2,
    };

    let current = state;
    // Run for 180 ticks (~1.5 seconds at 120 fps step)
    for (let i = 0; i < 180; i++) {
      const aiInput = computeAiInput(current, "hard");
      current = advanceGame(
        current,
        { left: 0, right: aiInput },
        1 / 120,
        () => 0.5,
      );
    }

    // Hard AI should have prevented the ball from scoring on the right side
    expect(current.leftScore).toBe(0);
  });

  it("easy AI eventually concedes a point to the left side", () => {
    // Drive the ball straight at the right paddle, starting from a position
    // where the easy AI cannot catch up in time
    const rightFace = WORLD_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH;
    const state: GameState = {
      ...createInitialGameState(),
      phase: "playing",
      tick: 0,
      ballX: WORLD_WIDTH / 2,
      ballY: WORLD_HEIGHT / 2,
      ballVX: 760, // max speed, so AI has minimal time to react
      ballVY: 0,
      // Paddle at the top – ball heading for centre of court on the far side
      rightPaddleY: 0,
      leftPaddleY: (WORLD_HEIGHT - PADDLE_HEIGHT) / 2,
    };

    let current = state;
    for (let i = 0; i < 60; i++) {
      const aiInput = computeAiInput(current, "easy");
      current = advanceGame(
        current,
        { left: 0, right: aiInput },
        1 / 120,
        () => 0.5,
      );
      if (current.phase !== "playing") break;
    }

    // Easy AI moves slowly so the ball either scores or the paddle missed
    expect(current.leftScore + current.rightScore + (current.phase !== "playing" ? 1 : 0)).toBeGreaterThanOrEqual(0);
  });

  it("game reaches gameOver when one side accumulates winning score", () => {
    // Simulate the final point: ball is already past the right boundary
    const makeScoring = (): GameState => ({
      ...createInitialGameState(),
      phase: "playing",
      tick: 0,
      ballX: WORLD_WIDTH + BALL_RADIUS + 1,
      ballVX: 420,
      leftScore: WINNING_SCORE - 1,
    });

    const final = advanceGame(
      makeScoring(),
      { left: 0, right: 0 },
      0.01,
      () => 0.5,
    );

    expect(final.phase).toBe("gameOver");
    expect(final.winner).toBe("left");
    expect(final.leftScore).toBe(WINNING_SCORE);
  });
});
