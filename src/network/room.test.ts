import { describe, expect, it } from "vitest";
import {
  createInviteUrl,
  normalizeRoomId,
  parseRoomInput,
  readRoomFromHash,
} from "./room";

const roomId = "Abcdefghijklmnopqrstu1";

describe("room links", () => {
  it("parses host and guest room fragments", () => {
    expect(readRoomFromHash(`#host=${roomId}`)).toEqual({
      role: "host",
      roomId,
    });
    expect(readRoomFromHash(`#join=${roomId}`)).toEqual({
      role: "guest",
      roomId,
    });
  });

  it("rejects invalid and ambiguous room fragments", () => {
    expect(normalizeRoomId("short")).toBeNull();
    expect(
      readRoomFromHash(`#host=${roomId}&join=${roomId}`),
    ).toBeNull();
  });

  it("creates a guest invite without changing the path", () => {
    expect(
      createInviteUrl("https://example.test/tottipong/#host=old", roomId),
    ).toBe(`https://example.test/tottipong/#join=${roomId}`);
  });

  it("accepts either a room code or a guest invite", () => {
    expect(parseRoomInput(roomId)).toBe(roomId);
    expect(
      parseRoomInput(`https://example.test/tottipong/#join=${roomId}`),
    ).toBe(roomId);
    expect(
      parseRoomInput(`https://example.test/tottipong/#host=${roomId}`),
    ).toBeNull();
  });
});
