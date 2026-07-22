import {
  BALL_RADIUS,
  PADDLE_HEIGHT,
  PADDLE_MARGIN,
  PADDLE_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "./engine";
import type { GameState } from "./types";

const themeColor = (styles: CSSStyleDeclaration, variable: string) =>
  styles.getPropertyValue(variable).trim();

export const drawGame = (
  canvas: HTMLCanvasElement,
  state: GameState,
) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }

  const styles = getComputedStyle(document.documentElement);
  const background = themeColor(styles, "--cp-bg-elevated");
  const line = themeColor(styles, "--cp-border-strong");
  const hostPaddle = themeColor(styles, "--cp-text");
  const guestPaddle = themeColor(styles, "--cp-accent");

  context.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  context.fillStyle = background;
  context.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  context.strokeStyle = line;
  context.lineWidth = 3;
  context.setLineDash([12, 16]);
  context.beginPath();
  context.moveTo(WORLD_WIDTH / 2, 24);
  context.lineTo(WORLD_WIDTH / 2, WORLD_HEIGHT - 24);
  context.stroke();
  context.setLineDash([]);

  context.fillStyle = hostPaddle;
  context.fillRect(
    PADDLE_MARGIN,
    state.leftPaddleY,
    PADDLE_WIDTH,
    PADDLE_HEIGHT,
  );

  context.fillStyle = guestPaddle;
  context.fillRect(
    WORLD_WIDTH - PADDLE_MARGIN - PADDLE_WIDTH,
    state.rightPaddleY,
    PADDLE_WIDTH,
    PADDLE_HEIGHT,
  );

  context.fillStyle = state.serveDirection === 1 ? hostPaddle : guestPaddle;
  context.beginPath();
  context.arc(state.ballX, state.ballY, BALL_RADIUS, 0, Math.PI * 2);
  context.fill();
};

