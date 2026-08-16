import { describe, expect, it } from "vitest";
import { parseTurnCredentialResponse } from "./turn";

describe("TURN credential validation", () => {
  it("accepts Cloudflare ICE server responses", () => {
    const result = parseTurnCredentialResponse({
      iceServers: [
        { urls: ["stun:stun.cloudflare.com:3478"] },
        {
          urls: [
            "turn:turn.cloudflare.com:3478?transport=udp",
            "turns:turn.cloudflare.com:443?transport=tcp",
          ],
          username: "temporary-user",
          credential: "temporary-credential",
        },
      ],
    });

    expect(result).toHaveLength(2);
  });

  it("rejects malformed or non-ICE URLs", () => {
    expect(
      parseTurnCredentialResponse({
        iceServers: [{ urls: ["https://attacker.example"] }],
      }),
    ).toBeNull();
    expect(parseTurnCredentialResponse({ iceServers: [] })).toBeNull();
  });
});

