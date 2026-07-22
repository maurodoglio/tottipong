import {
  BALL_MAX_SPEED,
  PADDLE_HEIGHT,
  ROUND_COUNTDOWN_SECONDS,
  WINNING_SCORE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "../game/engine";
import type { Direction, GamePhase, GameState, PlayerSide } from "../game/types";

export const PROTOCOL_VERSION = 1;

export type ProtocolMessage =
  | {
      type: "welcome";
      version: typeof PROTOCOL_VERSION;
    }
  | {
      type: "input";
      version: typeof PROTOCOL_VERSION;
      direction: Direction;
    }
  | {
      type: "ready";
      version: typeof PROTOCOL_VERSION;
      ready: boolean;
    }
  | {
      type: "lobby";
      version: typeof PROTOCOL_VERSION;
      hostReady: boolean;
      guestReady: boolean;
    }
  | {
      type: "snapshot";
      version: typeof PROTOCOL_VERSION;
      sequence: number;
      state: GameState;
    }
  | {
      type: "reject";
      version: typeof PROTOCOL_VERSION;
      reason: "roomFull";
    }
  | {
      type: "ping";
      version: typeof PROTOCOL_VERSION;
      nonce: string;
      sentAt: number;
    }
  | {
      type: "pong";
      version: typeof PROTOCOL_VERSION;
      nonce: string;
      sentAt: number;
    };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isDirection = (value: unknown): value is Direction =>
  value === -1 || value === 0 || value === 1;

const isPhase = (value: unknown): value is GamePhase =>
  value === "waiting" ||
  value === "countdown" ||
  value === "playing" ||
  value === "gameOver";

const isPlayerSide = (value: unknown): value is PlayerSide | null =>
  value === null || value === "left" || value === "right";

export const isGameState = (value: unknown): value is GameState => {
  if (!isRecord(value)) {
    return false;
  }

  return (
    Number.isSafeInteger(value.tick) &&
    (value.tick as number) >= 0 &&
    isPhase(value.phase) &&
    isFiniteNumber(value.countdown) &&
    value.countdown >= 0 &&
    value.countdown <= ROUND_COUNTDOWN_SECONDS &&
    isFiniteNumber(value.leftPaddleY) &&
    value.leftPaddleY >= 0 &&
    value.leftPaddleY <= WORLD_HEIGHT - PADDLE_HEIGHT &&
    isFiniteNumber(value.rightPaddleY) &&
    value.rightPaddleY >= 0 &&
    value.rightPaddleY <= WORLD_HEIGHT - PADDLE_HEIGHT &&
    isFiniteNumber(value.ballX) &&
    value.ballX >= -WORLD_WIDTH &&
    value.ballX <= WORLD_WIDTH * 2 &&
    isFiniteNumber(value.ballY) &&
    value.ballY >= -WORLD_HEIGHT &&
    value.ballY <= WORLD_HEIGHT * 2 &&
    isFiniteNumber(value.ballVX) &&
    Math.abs(value.ballVX) <= BALL_MAX_SPEED * 1.1 &&
    isFiniteNumber(value.ballVY) &&
    Math.abs(value.ballVY) <= BALL_MAX_SPEED * 1.1 &&
    Number.isSafeInteger(value.leftScore) &&
    (value.leftScore as number) >= 0 &&
    (value.leftScore as number) <= WINNING_SCORE &&
    Number.isSafeInteger(value.rightScore) &&
    (value.rightScore as number) >= 0 &&
    (value.rightScore as number) <= WINNING_SCORE &&
    isPlayerSide(value.winner) &&
    (value.serveDirection === -1 || value.serveDirection === 1)
  );
};

export const isProtocolMessage = (value: unknown): value is ProtocolMessage => {
  if (
    !isRecord(value) ||
    value.version !== PROTOCOL_VERSION ||
    typeof value.type !== "string"
  ) {
    return false;
  }

  switch (value.type) {
    case "welcome":
      return true;
    case "input":
      return isDirection(value.direction);
    case "ready":
      return typeof value.ready === "boolean";
    case "lobby":
      return (
        typeof value.hostReady === "boolean" &&
        typeof value.guestReady === "boolean"
      );
    case "snapshot":
      return (
        Number.isSafeInteger(value.sequence) &&
        (value.sequence as number) >= 0 &&
        isGameState(value.state)
      );
    case "reject":
      return value.reason === "roomFull";
    case "ping":
    case "pong":
      return (
        typeof value.nonce === "string" &&
        value.nonce.length > 0 &&
        value.nonce.length <= 64 &&
        isFiniteNumber(value.sentAt) &&
        value.sentAt >= 0
      );
    default:
      return false;
  }
};

