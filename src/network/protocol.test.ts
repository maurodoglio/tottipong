import { describe, expect, it } from "vitest";
import { createInitialGameState } from "../game/engine";
import {
  isProtocolMessage,
  PROTOCOL_VERSION,
  type ProtocolMessage,
} from "./protocol";

describe("protocol validation", () => {
  it("accepts a valid game snapshot", () => {
    const message: ProtocolMessage = {
      type: "snapshot",
      version: PROTOCOL_VERSION,
      sequence: 4,
      state: createInitialGameState(),
    };

    expect(isProtocolMessage(message)).toBe(true);
  });

  it("rejects malformed and out-of-range input", () => {
    expect(
      isProtocolMessage({
        type: "input",
        version: PROTOCOL_VERSION,
        direction: 2,
      }),
    ).toBe(false);
    expect(isProtocolMessage(null)).toBe(false);
  });

  it("rejects snapshots with impossible scores", () => {
    expect(
      isProtocolMessage({
        type: "snapshot",
        version: PROTOCOL_VERSION,
        sequence: 1,
        state: { ...createInitialGameState(), leftScore: 99 },
      }),
    ).toBe(false);
  });
});

