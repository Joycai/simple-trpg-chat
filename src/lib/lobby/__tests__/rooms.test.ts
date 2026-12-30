import { describe, expect, it } from "vitest";
import {
  buildLobbyRooms,
  filterLobbyRooms,
  getLobbyCounts,
  normalizeThemeId,
  partitionLobbyRooms,
  type LobbyRoom,
  type RawLobbyRoomRow,
} from "../rooms";

function row(id: number, overrides: Partial<RawLobbyRoomRow> = {}): RawLobbyRoomRow {
  return {
    id,
    name: "Moon Harbor",
    hostId: 2,
    hostName: "Alice",
    secretKey: `private-key-${id}`,
    theme: "shrine",
    ruleTemplate: "coc7th",
    frozen: false,
    createdAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const context = { userId: 1, joinedRoomIds: [123], memberCounts: { 123: 4 } };
const rooms = buildLobbyRooms([
  row(42, { hostId: 1, hostName: "Bob", createdAt: "2026-01-03T00:00:00Z" }),
  row(123, { name: "The Tower", createdAt: "2026-01-02T00:00:00Z" }),
  row(9, { name: "Forest", hostName: null, ruleTemplate: "basic" }),
  row(8, { createdAt: "2026-01-04T00:00:00Z", ruleTemplate: "dnd5e" }),
], context);

function ids(list: LobbyRoom[]) {
  return list.map((room) => room.id);
}

describe("buildLobbyRooms", () => {
  it("keeps only the owner's key, even when other rooms have memberships", () => {
    const rows = [row(42, { hostId: 1 }), row(123), row(9)];
    const result = buildLobbyRooms(rows, { ...context, joinedRoomIds: new Set([123]) });
    expect(result).toMatchObject([
      { id: 123, secretKey: null, isOwner: false, isJoined: true, memberCount: 4 },
      { id: 42, secretKey: "private-key-42", isOwner: true, isJoined: true, memberCount: 0 },
      { id: 9, secretKey: null, isOwner: false, isJoined: false, memberCount: 0 },
    ]);
    expect(JSON.stringify(result)).not.toContain("private-key-123");
    expect(JSON.stringify(result)).not.toContain("private-key-9");
    expect(rows.map((r) => r.secretKey)).toEqual(["private-key-42", "private-key-123", "private-key-9"]);
  });

  it("normalizes missing rules and unknown themes while keeping valid values", () => {
    const result = buildLobbyRooms([
      row(3, { theme: "unknown", ruleTemplate: null, frozen: true }),
      row(2, { theme: null, ruleTemplate: "" }),
      row(1),
    ], context);
    expect(result[0]).toMatchObject({ theme: "default", ruleTemplate: "basic", frozen: true });
    expect(result[1]).toMatchObject({ theme: "default", ruleTemplate: "basic" });
    expect(result[2]).toMatchObject({ theme: "shrine", ruleTemplate: "coc7th", frozen: false });
  });

  it.each([undefined, "", "__proto__", "constructor", "toString"])(
    "rejects an unregistered theme %s",
    (theme) => expect(normalizeThemeId(theme)).toBe("default"),
  );

  it("sorts by instant then descending id, treating invalid dates as epoch zero", () => {
    const result = buildLobbyRooms([
      row(1, { createdAt: new Date("2026-01-01T01:00:00Z") }),
      row(2, { createdAt: "2026-01-01T09:00:00+08:00" }),
      row(3),
      row(4, { createdAt: "invalid" }),
      row(5, { createdAt: new Date(0) }),
      row(6, { createdAt: new Date(NaN) }),
      row(7, { createdAt: "1969-12-31T23:59:59Z" }),
    ], context);
    expect(ids(result)).toEqual([2, 1, 3, 6, 5, 4, 7]);
    expect(result[1].createdAt).toBe("2026-01-01T01:00:00.000Z");
  });
});

describe("filterLobbyRooms", () => {
  const all = { filter: "all", query: "", ruleFilter: "all" } as const;

  it("separates rooms I own from rooms I joined", () => {
    expect(ids(filterLobbyRooms(rooms, all))).toEqual([8, 42, 123, 9]);
    expect(ids(filterLobbyRooms(rooms, { ...all, filter: "mine" }))).toEqual([42]);
    expect(ids(filterLobbyRooms(rooms, { ...all, filter: "joined" }))).toEqual([123]);
  });

  it.each([
    { query: "  ", expected: [8, 42, 123, 9] },
    { query: "  HARbor ", expected: [8, 42] },
    { query: " aLiCe ", expected: [8, 123] },
    { query: "#123", expected: [123] },
    { query: "42", expected: [42] },
    { query: "#23", expected: [123] },
    { query: "2", expected: [42, 123] },
    { query: "private-key", expected: [] },
  ])("matches the search '$query'", ({ query, expected }) => {
    expect(ids(filterLobbyRooms(rooms, { ...all, query }))).toEqual(expected);
  });

  it("combines rule, membership and search with AND", () => {
    const opts = { ...all, ruleFilter: "coc7th" };
    expect(ids(filterLobbyRooms(rooms, opts))).toEqual([42, 123]);
    expect(ids(filterLobbyRooms(rooms, { ...opts, query: "moon" }))).toEqual([42]);
    expect(filterLobbyRooms(rooms, { ...opts, filter: "joined", query: "moon" })).toEqual([]);
  });
});

describe("partitionLobbyRooms", () => {
  it("keeps newest-first order in both sections", () => {
    const { myRooms, discoverRooms } = partitionLobbyRooms(rooms);
    expect(ids(myRooms)).toEqual([42, 123]);
    expect(ids(discoverRooms)).toEqual([8, 9]);
  });
});

describe("getLobbyCounts", () => {
  it("counts owners once even though they are also joined", () => {
    expect(getLobbyCounts(rooms)).toEqual({ all: 4, mine: 1, joined: 1, myTotal: 2 });
  });

  it("returns zero for every count in an empty lobby", () => {
    expect(getLobbyCounts([])).toEqual({ all: 0, mine: 0, joined: 0, myTotal: 0 });
  });
});
