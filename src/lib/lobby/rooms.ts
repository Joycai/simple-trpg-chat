import { THEMES, type ThemeId } from "@/themes/types";

export type LobbyFilter = "all" | "mine" | "joined";

export interface LobbyRoom {
  id: number;
  name: string;
  hostId: number;
  hostName: string | null;
  secretKey: string | null;
  theme: ThemeId;
  ruleTemplate: string;
  frozen: boolean;
  createdAt: string;
  memberCount: number;
  isJoined: boolean;
  isOwner: boolean;
}

export interface RawLobbyRoomRow {
  id: number;
  name: string;
  hostId: number;
  hostName: string | null;
  secretKey: string;
  theme: string | null;
  ruleTemplate: string | null;
  frozen: boolean;
  createdAt: string | Date;
}

export function normalizeThemeId(theme: string | null | undefined): ThemeId {
  return theme && Object.prototype.hasOwnProperty.call(THEMES, theme)
    ? (theme as ThemeId)
    : "default";
}

export function toIsoString(value: string | Date): string {
  if (typeof value === "string") return value;
  return Number.isNaN(value.getTime()) ? "" : value.toISOString();
}

/** Apply on the server before passing rooms to the client. Never forward raw rows. */
export function buildLobbyRooms(
  rows: RawLobbyRoomRow[],
  context: {
    userId: number;
    joinedRoomIds: Iterable<number>;
    memberCounts: Record<number, number>;
  },
): LobbyRoom[] {
  const { userId, joinedRoomIds, memberCounts } = context;
  const joinedSet = new Set(joinedRoomIds);
  const rooms = rows.map((row) => {
    const isOwner = row.hostId === userId;
    return {
      id: row.id,
      name: row.name,
      hostId: row.hostId,
      hostName: row.hostName,
      secretKey: isOwner ? row.secretKey : null,
      theme: normalizeThemeId(row.theme),
      ruleTemplate: row.ruleTemplate || "basic",
      frozen: Boolean(row.frozen),
      createdAt: toIsoString(row.createdAt),
      memberCount: memberCounts[row.id] ?? 0,
      isJoined: joinedSet.has(row.id) || isOwner,
      isOwner,
    };
  });

  return rooms.sort((a, b) => {
    const timeA = Date.parse(a.createdAt) || 0;
    const timeB = Date.parse(b.createdAt) || 0;
    return timeB - timeA || b.id - a.id;
  });
}

export function filterLobbyRooms(
  rooms: LobbyRoom[],
  opts: { filter: LobbyFilter; query: string; ruleFilter: string },
): LobbyRoom[] {
  const { filter, query, ruleFilter } = opts;
  const q = query.trim().toLowerCase();
  const qNoHash = q.replace(/^#/, "");

  return rooms.filter((room) => {
    if (filter === "mine" && !room.isOwner) return false;
    if (filter === "joined" && (!room.isJoined || room.isOwner)) return false;
    if (ruleFilter !== "all" && room.ruleTemplate !== ruleFilter) return false;
    if (!q) return true;

    return (
      room.name.toLowerCase().includes(q) ||
      (room.hostName ?? "").toLowerCase().includes(q) ||
      ("#" + room.id).includes(q) ||
      (qNoHash.length > 0 && String(room.id).includes(qNoHash))
    );
  });
}

export function partitionLobbyRooms(rooms: LobbyRoom[]): {
  myRooms: LobbyRoom[];
  discoverRooms: LobbyRoom[];
} {
  const myRooms: LobbyRoom[] = [];
  const discoverRooms: LobbyRoom[] = [];
  for (const room of rooms) {
    if (room.isOwner || room.isJoined) myRooms.push(room);
    else discoverRooms.push(room);
  }
  return { myRooms, discoverRooms };
}

export function getLobbyCounts(rooms: LobbyRoom[]): {
  all: number;
  mine: number;
  joined: number;
  myTotal: number;
} {
  let mine = 0;
  let joined = 0;
  for (const room of rooms) {
    if (room.isOwner) mine++;
    else if (room.isJoined) joined++;
  }
  return { all: rooms.length, mine, joined, myTotal: mine + joined };
}
