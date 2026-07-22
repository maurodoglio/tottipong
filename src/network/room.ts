export type RoomRole = "host" | "guest";

export interface RoomDescriptor {
  role: RoomRole;
  roomId: string;
}

const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export const normalizeRoomId = (value: string) => {
  const trimmed = value.trim();
  return ROOM_ID_PATTERN.test(trimmed) ? trimmed : null;
};

export const generateRoomId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
};

export const readRoomFromHash = (hash: string): RoomDescriptor | null => {
  const parameters = new URLSearchParams(hash.replace(/^#/, ""));
  const hostRoom = parameters.get("host");
  const guestRoom = parameters.get("join");

  if (hostRoom && !guestRoom) {
    const roomId = normalizeRoomId(hostRoom);
    return roomId ? { role: "host", roomId } : null;
  }

  if (guestRoom && !hostRoom) {
    const roomId = normalizeRoomId(guestRoom);
    return roomId ? { role: "guest", roomId } : null;
  }

  return null;
};

export const createInviteUrl = (currentUrl: string, roomId: string) => {
  const url = new URL(currentUrl);
  url.hash = new URLSearchParams({ join: roomId }).toString();
  return url.toString();
};

export const createRoomHash = (roomId: string, role: RoomRole) =>
  new URLSearchParams({ [role === "host" ? "host" : "join"]: roomId }).toString();

export const parseRoomInput = (value: string) => {
  const roomId = normalizeRoomId(value);
  if (roomId) {
    return roomId;
  }

  try {
    const url = new URL(value.trim());
    const room = readRoomFromHash(url.hash);
    return room?.role === "guest" ? room.roomId : null;
  } catch {
    return null;
  }
};
