import { describe, expect, it } from "vitest";
import { createInitialGameState } from "./engine";
import { SnapshotBuffer } from "./interpolation";

describe("SnapshotBuffer", () => {
  it("interpolates moving values between snapshots", () => {
    const buffer = new SnapshotBuffer();
    const first = {
      ...createInitialGameState(),
      phase: "playing" as const,
      ballX: 100,
    };
    const second = { ...first, tick: 10, ballX: 200 };

    buffer.add(1, first, 1_000);
    buffer.add(2, second, 1_100);

    expect(buffer.sample(1_050)?.ballX).toBe(150);
  });

  it("ignores stale and duplicate sequence numbers", () => {
    const buffer = new SnapshotBuffer();
    const state = createInitialGameState();

    expect(buffer.add(4, state, 1_000)).toBe(true);
    expect(buffer.add(4, state, 1_100)).toBe(false);
    expect(buffer.add(3, state, 1_200)).toBe(false);
  });

  it("does not blend across score changes", () => {
    const buffer = new SnapshotBuffer();
    const first = createInitialGameState();
    const second = { ...first, leftScore: 1 };

    buffer.add(1, first, 1_000);
    buffer.add(2, second, 1_100);

    expect(buffer.sample(1_050)?.leftScore).toBe(1);
  });
});

