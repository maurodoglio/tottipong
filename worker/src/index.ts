export interface WorkerEnvironment {
  ALLOWED_ORIGINS: string;
  REALTIME_TURN_TOKEN_ID: string;
  REALTIME_TURN_TOKEN_SECRET: string;
  TURN_CREDENTIAL_RATE_LIMITER: {
    limit(input: { key: string }): Promise<{ success: boolean }>;
  };
}

type Fetcher = typeof fetch;

const TURN_CREDENTIAL_TTL_SECONDS = 60 * 60;

const jsonResponse = (
  body: unknown,
  status: number,
  headers: HeadersInit = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...headers,
    },
  });

const corsHeaders = (origin: string): HeadersInit => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Accept",
  Vary: "Origin",
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sanitizeIceServers = (value: unknown) => {
  if (!isRecord(value) || !Array.isArray(value.iceServers)) {
    return null;
  }

  const iceServers = value.iceServers
    .filter(isRecord)
    .map((server) => {
      const urls = Array.isArray(server.urls)
        ? server.urls.filter((url): url is string => typeof url === "string")
        : typeof server.urls === "string"
          ? [server.urls]
          : [];
      const browserCompatibleUrls = urls.filter(
        (url) => !url.includes(".cloudflare.com:53"),
      );

      if (browserCompatibleUrls.length === 0) {
        return null;
      }

      return {
        urls: browserCompatibleUrls,
        ...(typeof server.username === "string"
          ? { username: server.username }
          : {}),
        ...(typeof server.credential === "string"
          ? { credential: server.credential }
          : {}),
      };
    })
    .filter((server) => server !== null);

  return iceServers.length > 0 ? { iceServers } : null;
};

export const handleRequest = async (
  request: Request,
  environment: WorkerEnvironment,
  fetcher: Fetcher = fetch,
) => {
  const url = new URL(request.url);
  if (url.pathname !== "/turn-credentials") {
    return jsonResponse({ error: "Not found." }, 404);
  }

  const origin = request.headers.get("Origin");
  const allowedOrigins = environment.ALLOWED_ORIGINS.split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (!origin || !allowedOrigins.includes(origin)) {
    return jsonResponse({ error: "Origin not allowed." }, 403);
  }

  const responseHeaders = corsHeaders(origin);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: responseHeaders });
  }

  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed." }, 405, responseHeaders);
  }

  const rateLimitKey =
    request.headers.get("CF-Connecting-IP") ?? `local:${origin}`;
  const rateLimit = await environment.TURN_CREDENTIAL_RATE_LIMITER.limit({
    key: rateLimitKey,
  });
  if (!rateLimit.success) {
    return jsonResponse(
      { error: "Too many credential requests." },
      429,
      responseHeaders,
    );
  }

  const credentialResponse = await fetcher(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${environment.REALTIME_TURN_TOKEN_ID}/credentials/generate-ice-servers`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${environment.REALTIME_TURN_TOKEN_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl: TURN_CREDENTIAL_TTL_SECONDS }),
    },
  );

  if (!credentialResponse.ok) {
    return jsonResponse(
      { error: "TURN credentials are temporarily unavailable." },
      502,
      responseHeaders,
    );
  }

  const payload: unknown = await credentialResponse.json();
  const credentials = sanitizeIceServers(payload);
  if (!credentials) {
    return jsonResponse(
      { error: "TURN provider returned an invalid response." },
      502,
      responseHeaders,
    );
  }

  return jsonResponse(credentials, 200, responseHeaders);
};

export default {
  fetch: (request, environment) => handleRequest(request, environment),
} satisfies ExportedHandler<WorkerEnvironment>;

