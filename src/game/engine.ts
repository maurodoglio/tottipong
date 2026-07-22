import type { GameInputs, GameState } from "./types";

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;
export const PADDLE_WIDTH = 18;
export const PADDLE_HEIGHT = 112;
export const PADDLE_MARGIN = 44;
export const PADDLE_SPEED = 500;
export const BALL_RADIUS = 10;
export const BALL_START_SPEED = 420;
export const BALL_MAX_SPEED = 760;
export const WINNING_SCORE = 7;
export const ROUND_COUNTDOWN_SECONDS = 3;
export const FIXED_STEP_SECONDS = 1 / 120;

const centerPaddleY = (WORLD_HEIGHT - PADDLE_HEIGHT) / 2;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const createServeVelocity = (direction: -1 | 1, random: () => number) => {
  const angle = (random() * 2 - 1) * Math.PI * 0.22;
  return {
    x: Math.cos(angle) * BALL_START_SPEED * direction,
    y: Math.sin(angle) * BALL_START_SPEED,
  };
};

export const createInitialGameState = (): GameState => ({
  tick: 0,
  phase: "waiting",
  countdown: 0,
  leftPaddleY: centerPaddleY,
  rightPaddleY: centerPaddleY,
  ballX: WORLD_WIDTH / 2,
  ballY: WORLD_HEIGHT / 2,
  ballVX: 0,
  ballVY: 0,
  leftScore: 0,
  rightScore: 0,
  winner: null,
  serveDirection: 1,
});

export const startRound = (
  state: GameState,
  direction: -1 | 1,
  random: () => number = Math.random,
): GameState => {
  const velocity = createServeVelocity(direction, random);

  return {
    ...state,
    phase: "countdown",
    countdown: ROUND_COUNTDOWN_SECONDS,
    ballX: WORLD_WIDTH / 2,
    ballY: WORLD_HEIGHT / 2,
    ballVX: velocity.x,
    ballVY: velocity.y,
    winner: null,
    serveDirection: direction,
  };
};

export const startMatch = (
  random: () => number = Math.random,
  direction: -1 | 1 = random() < 0.5 ? -1 : 1,
) => startRound(createInitialGameState(), direction, random);

const movePaddles = (
  state: GameState,
  inputs: GameInputs,
  deltaSeconds: number,
) => {
  const maxY = WORLD_HEIGHT - PADDLE_HEIGHT;
  state.leftPaddleY = clamp(
    state.leftPaddleY + inputs.left * PADDLE_SPEED * deltaSeconds,
    0,
    maxY,
  );
  state.rightPaddleY = clamp(
    state.rightPaddleY + inputs.right * PADDLE_SPEED * deltaSeconds,
    0,
    maxY,
  );
};

const bounceFromPaddle = (
  state: GameState,
  paddleY: number,
  direction: -1 | 1,
) => {
  const speed = Math.min(
    BALL_MAX_SPEED,
    Math.hypot(state.ballVX, state.ballVY) * 1.05,
  );
  const paddleCenter = paddleY + PADDLE_HEIGHT / 2;
  const offset = clamp(
    (state.ballY - paddleCenter) / (PADDLE_HEIGHT / 2),
    -1,
    1,
  );
  const angle = offset * Math.PI * 0.34;

  state.ballVX = Math.cos(angle) * speed * direction;
  state.ballVY = Math.sin(angle) * speed;
};

const awardPoint = (
  state: GameState,
  scorer: "left" | "right",
  random: () => number,
) => {
  if (scorer === "left") {
    state.leftScore += 1;
  } else {
    state.rightScore += 1;
  }

  if (
    state.leftScore >= WINNING_SCORE ||
    state.rightScore >= WINNING_SCORE
  ) {
    state.phase = "gameOver";
    state.countdown = 0;
    state.ballX = WORLD_WIDTH / 2;
    state.ballY = WORLD_HEIGHT / 2;
    state.ballVX = 0;
    state.ballVY = 0;
    state.winner = scorer;
    return state;
  }

  const direction = scorer === "left" ? 1 : -1;
  return startRound(state, direction, random);
};

export const advanceGame = (
  current: GameState,
  inputs: GameInputs,
  deltaSeconds: number,
  random: () => number = Math.random,
): GameState => {
  const state = { ...current, tick: current.tick + 1 };
  const safeDelta = clamp(deltaSeconds, 0, 0.05);

  movePaddles(state, inputs, safeDelta);

  if (state.phase === "countdown") {
    state.countdown = Math.max(0, state.countdown - safeDelta);
    if (state.countdown === 0) {
      state.phase = "playing";
    }
    return state;
  }

  if (state.phase !== "playing") {
    return state;
  }

  const previousX = state.ballX;
  state.ballX += state.ballVX * safeDelta;
  state.ballY += state.ballVY * safeDelta;

  if (state.ballY - BALL_RADIUS <= 0 && state.ballVY < 0) {
    state.ballY = BALL_RADIUS;
    state.ballVY *= -1;
  } else if (
    state.ballY + BALL_RADIUS >= WORLD_HEIGHT &&
    state.ballVY > 0
  ) {
    state.ballY = WORLD_HEIGHT - BALL_RADIUS;
    state.ballVY *= -1;
  }

  const leftFace = PADDLE_MARGIN + PADDLE_WIDTH;
  const crossedLeftPaddle =
    state.ballVX < 0 &&
    previousX - BALL_RADIUS >= leftFace &&
    state.ballX - BALL_RADIUS <= leftFace;
  const withinLeftPaddle =
    state.ballY + BALL_RADIUS >= state.leftPaddleY &&
    state.ballY - BALL_RADIUS <= state.leftPaddleY + PADDLE_HEIGHT;

  if (crossedLeftPaddle && withinLeftPaddle) {
    state.ballX = leftFace + BALL_RADIUS;
    bounceFromPaddle(state, state.leftPaddleY, 1);
  }

  const rightFace = WORLD_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH;
  const crossedRightPaddle =
    state.ballVX > 0 &&
    previousX + BALL_RADIUS <= rightFace &&
    state.ballX + BALL_RADIUS >= rightFace;
  const withinRightPaddle =
    state.ballY + BALL_RADIUS >= state.rightPaddleY &&
    state.ballY - BALL_RADIUS <= state.rightPaddleY + PADDLE_HEIGHT;

  if (crossedRightPaddle && withinRightPaddle) {
    state.ballX = rightFace - BALL_RADIUS;
    bounceFromPaddle(state, state.rightPaddleY, -1);
  }

  if (state.ballX + BALL_RADIUS < 0) {
    return awardPoint(state, "right", random);
  }

  if (state.ballX - BALL_RADIUS > WORLD_WIDTH) {
    return awardPoint(state, "left", random);
  }

  return state;
};

