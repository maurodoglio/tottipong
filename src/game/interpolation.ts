import type { GameState } from "./types";

interface BufferedSnapshot {
  sequence: number;
  receivedAt: number;
  state: GameState;
}

const lerp = (start: number, end: number, amount: number) =>
  start + (end - start) * amount;

const copyState = (state: GameState): GameState => ({ ...state });

export class SnapshotBuffer {
  private readonly snapshots: BufferedSnapshot[] = [];
  private latestSequence = -1;

  constructor(private readonly maximumSize = 30) {}

  add(sequence: number, state: GameState, receivedAt: number) {
    if (
      !Number.isSafeInteger(sequence) ||
      sequence <= this.latestSequence ||
      !Number.isFinite(receivedAt)
    ) {
      return false;
    }

    this.latestSequence = sequence;
    this.snapshots.push({
      sequence,
      receivedAt,
      state: copyState(state),
    });

    if (this.snapshots.length > this.maximumSize) {
      this.snapshots.splice(0, this.snapshots.length - this.maximumSize);
    }

    return true;
  }

  sample(targetTime: number): GameState | null {
    if (this.snapshots.length === 0) {
      return null;
    }

    const first = this.snapshots[0];
    const last = this.snapshots[this.snapshots.length - 1];

    if (targetTime <= first.receivedAt) {
      return copyState(first.state);
    }

    if (targetTime >= last.receivedAt) {
      return copyState(last.state);
    }

    for (let index = 1; index < this.snapshots.length; index += 1) {
      const next = this.snapshots[index];
      if (next.receivedAt < targetTime) {
        continue;
      }

      const previous = this.snapshots[index - 1];
      if (
        previous.state.phase !== next.state.phase ||
        previous.state.leftScore !== next.state.leftScore ||
        previous.state.rightScore !== next.state.rightScore ||
        previous.state.winner !== next.state.winner
      ) {
        return copyState(next.state);
      }

      const duration = next.receivedAt - previous.receivedAt;
      const amount =
        duration === 0 ? 1 : (targetTime - previous.receivedAt) / duration;

      return {
        ...next.state,
        countdown: lerp(
          previous.state.countdown,
          next.state.countdown,
          amount,
        ),
        leftPaddleY: lerp(
          previous.state.leftPaddleY,
          next.state.leftPaddleY,
          amount,
        ),
        rightPaddleY: lerp(
          previous.state.rightPaddleY,
          next.state.rightPaddleY,
          amount,
        ),
        ballX: lerp(previous.state.ballX, next.state.ballX, amount),
        ballY: lerp(previous.state.ballY, next.state.ballY, amount),
      };
    }

    return copyState(last.state);
  }

  clear() {
    this.snapshots.length = 0;
    this.latestSequence = -1;
  }
}

