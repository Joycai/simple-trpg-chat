import { auth } from "@/auth";
import { db } from "@/db";
import { rooms, roomMembers, users } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { Dices, Shield } from "lucide-react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import {
  getCachedSiteTitle,
  getCachedSiteIcp,
  getCachedSiteIcpUrl,
  getCachedSitePoliceIcon,
  getCachedSitePoliceHtml,
} from "@/lib/server/site-config";
import { buildLobbyRooms } from "@/lib/lobby/rooms";
import { APP_VERSION } from "@/lib/version";
import { FilingFooter } from "@/components/shared/FilingFooter";
import { LocaleToggle } from "@/components/shared/LocaleToggle";
import { LobbyClient } from "@/components/lobby/LobbyClient";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { ThemeModeSwitcher } from "@/components/theme/ThemeModeSwitcher";
import { UserDropdown } from "@/components/lobby/UserDropdown";

export default async function HomePage() {
  const t = await getTranslations("nav");
  const session = await auth();
  if (!session) redirect("/login");

  const user = session.user;
  const userId = parseInt(user.id) || 0;
  const isHost = user.role === "host";
  const isAdmin = user.role === "admin";

  const [
    siteTitle,
    icp,
    icpUrl,
    policeIcon,
    policeHtml,
    rawRooms,
    memberships,
    counts,
  ] = await Promise.all([
    getCachedSiteTitle(),
    getCachedSiteIcp(),
    getCachedSiteIcpUrl(),
    getCachedSitePoliceIcon(),
    getCachedSitePoliceHtml(),
    db
      .select({
        id: rooms.id,
        name: rooms.name,
        hostId: rooms.hostId,
        hostName: users.displayName,
        secretKey: rooms.secretKey,
        theme: rooms.theme,
        ruleTemplate: rooms.ruleTemplate,
        frozen: rooms.frozen,
        createdAt: rooms.createdAt,
      })
      .from(rooms)
      .leftJoin(users, eq(rooms.hostId, users.id))
      .where(eq(rooms.status, "active"))
      .orderBy(desc(rooms.createdAt), desc(rooms.id)),
    db
      .select({ roomId: roomMembers.roomId })
      .from(roomMembers)
      .where(eq(roomMembers.userId, userId)),
    db
      .select({ roomId: roomMembers.roomId, count: sql<number>`count(*)::int` })
      .from(roomMembers)
      .groupBy(roomMembers.roomId),
  ]);

  const joinedRoomIds = memberships.map((m) => m.roomId);
  const memberCounts: Record<number, number> = Object.fromEntries(
    counts.map((c) => [c.roomId, c.count]),
  );
  // Redact non-owner keys before rooms cross the server/client boundary.
  const lobbyRooms = buildLobbyRooms(rawRooms, {
    userId,
    joinedRoomIds,
    memberCounts,
  });

  return (
    <div className="flex flex-col min-h-dvh bg-bg">
      <header className="sticky top-0 z-40 bg-header-bg border-b border-header-border text-text shadow-sm pt-[env(safe-area-inset-top)] overflow-visible">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex justify-between items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex items-center justify-center w-9 h-9 rounded-theme border border-primary/40 bg-primary/10 text-primary shrink-0 shadow-[var(--theme-glow)]">
              <Dices className="w-5 h-5" aria-hidden="true" />
            </span>
            <h1 className="text-base sm:text-xl font-bold text-text truncate font-theme-display">
              {siteTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {isAdmin && (
              <Link
                href="/admin"
                className="hidden sm:inline-flex items-center gap-1.5 min-h-9 px-3 rounded-theme border border-border bg-surface-alt/80 text-xs font-medium text-text-muted hover:text-primary hover:border-primary/40 hover:bg-surface transition-[color,background-color,border-color,transform] active:scale-[0.97]"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                {t("admin")}
              </Link>
            )}
            <ThemeModeSwitcher />
            <ThemeSwitcher />
            <span className="hidden sm:contents">
              <LocaleToggle compact className="hidden sm:inline-flex" />
            </span>
            <UserDropdown
              userName={user.name || user.username}
              userRole={user.role}
              isAdmin={isAdmin}
            />
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-5 sm:px-6 sm:py-8">
        <div className="max-w-6xl mx-auto">
          <LobbyClient rooms={lobbyRooms} isHost={isHost} />
        </div>
      </main>

      <footer className="py-4 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center text-xs text-text-dim border-t border-border/70 space-y-1">
        <div>
          <a
            href="https://github.com/Joycai/simple-trpg-chat"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            {siteTitle}
          </a>
          <span className="mx-1.5 text-text-dim/50">·</span>
          <span className="font-theme-mono tabular-nums">v{APP_VERSION}</span>
        </div>
        <FilingFooter icp={icp} icpUrl={icpUrl} policeIcon={policeIcon} policeHtml={policeHtml} />
      </footer>
    </div>
  );
}
