import type { TurnServerConfig } from "trystero";

const MAX_SERVERS = 8;
const MAX_URLS_PER_SERVER = 16;
const MAX_FIELD_LENGTH = 1_024;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isIceUrl = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= MAX_FIELD_LENGTH &&
  /^(stun|turn|turns):/.test(value);

const parseServer = (value: unknown): TurnServerConfig | null => {
  if (!isRecord(value)) {
    return null;
  }

  const urls = Array.isArray(value.urls)
    ? value.urls.filter(isIceUrl)
    : isIceUrl(value.urls)
      ? [value.urls]
      : [];
  if (urls.length === 0 || urls.length > MAX_URLS_PER_SERVER) {
    return null;
  }

  if (
    value.username !== undefined &&
    (typeof value.username !== "string" ||
      value.username.length > MAX_FIELD_LENGTH)
  ) {
    return null;
  }

  if (
    value.credential !== undefined &&
    (typeof value.credential !== "string" ||
      value.credential.length > MAX_FIELD_LENGTH)
  ) {
    return null;
  }

  return {
    urls,
    ...(typeof value.username === "string"
      ? { username: value.username }
      : {}),
    ...(typeof value.credential === "string"
      ? { credential: value.credential }
      : {}),
  };
};

export const parseTurnCredentialResponse = (
  value: unknown,
): TurnServerConfig[] | null => {
  if (!isRecord(value) || !Array.isArray(value.iceServers)) {
    return null;
  }

  const servers = value.iceServers.map(parseServer);
  if (
    servers.length === 0 ||
    servers.length > MAX_SERVERS ||
    servers.some((server) => server === null)
  ) {
    return null;
  }

  return servers.filter((server) => server !== null);
};

export const loadTurnServers = async (
  endpoint = import.meta.env.VITE_TURN_CREDENTIALS_URL,
) => {
  if (!endpoint) {
    return [];
  }

  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) {
    throw new Error("The relay service is temporarily unavailable.");
  }

  const payload: unknown = await response.json();
  const servers = parseTurnCredentialResponse(payload);
  if (!servers) {
    throw new Error("The relay service returned invalid credentials.");
  }

  return servers;
};

