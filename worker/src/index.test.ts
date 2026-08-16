import { describe, expect, it, vi } from "vitest";
import { handleRequest, type WorkerEnvironment } from "./index";

const allowedOrigin = "https://maurodoglio.com";

const createEnvironment = (
  rateLimitSuccess = true,
): WorkerEnvironment => ({
  ALLOWED_ORIGINS: allowedOrigin,
  REALTIME_TURN_TOKEN_ID: "token-id",
  REALTIME_TURN_TOKEN_SECRET: "token-secret",
  TURN_CREDENTIAL_RATE_LIMITER: {
    limit: async () => ({ success: rateLimitSuccess }),
  },
});

const createRequest = (method = "GET", origin = allowedOrigin) =>
  new Request("https://turn.example.test/turn-credentials", {
    method,
    headers: {
      Origin: origin,
      "CF-Connecting-IP": "192.0.2.1",
    },
  });

describe("TURN credential Worker", () => {
  it("rejects requests from other origins", async () => {
    const response = await handleRequest(
      createRequest("GET", "https://attacker.example"),
      createEnvironment(),
    );

    expect(response.status).toBe(403);
  });

  it("returns CORS headers for preflight requests", async () => {
    const response = await handleRequest(
      createRequest("OPTIONS"),
      createEnvironment(),
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      allowedOrigin,
    );
  });

  it("rate limits credential requests before calling Cloudflare", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const response = await handleRequest(
      createRequest(),
      createEnvironment(false),
      fetcher,
    );

    expect(response.status).toBe(429);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns one-hour credentials without browser-blocked port 53 URLs", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          iceServers: [
            {
              urls: [
                "stun:stun.cloudflare.com:3478",
                "stun:stun.cloudflare.com:53",
              ],
            },
            {
              urls: [
                "turn:turn.cloudflare.com:3478?transport=udp",
                "turn:turn.cloudflare.com:53?transport=udp",
                "turns:turn.cloudflare.com:443?transport=tcp",
              ],
              username: "short-lived-user",
              credential: "short-lived-credential",
            },
          ],
        },
        { status: 201 },
      ),
    );

    const response = await handleRequest(
      createRequest(),
      createEnvironment(),
      fetcher,
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(JSON.stringify(body)).not.toContain(".cloudflare.com:53");
    expect(fetcher).toHaveBeenCalledWith(
      "https://rtc.live.cloudflare.com/v1/turn/keys/token-id/credentials/generate-ice-servers",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ ttl: 3_600 }),
      }),
    );
  });
});

