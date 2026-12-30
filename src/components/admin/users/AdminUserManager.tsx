"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Key, Search, Plus, CircleDollarSign, Ticket, RotateCcw } from "lucide-react";
import { deleteUser, toggleBanUser, resetInviteQuotaAction } from "@/app/actions/admin";
import { getRandomColorForUser, getContrastColor } from "@/lib/ui/avatar-colors";
import { useRouter } from "next/navigation";
import { CreateUserModal } from "./CreateUserModal";
import { EditUserModal } from "./EditUserModal";
import { AiPointsModal } from "./AiPointsModal";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { LoginHistoryModal } from "./LoginHistoryModal";
import type { User, RoleFilter } from "./types";
import { PaneTransition } from "@/components/shared/PaneTransition";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Notice } from "@/components/shared/Notice";

interface AdminUserManagerProps {
  users: User[];
  lastLogins: Record<number, string>;
  /** Configured default invite quota (`invite_default_quota`) — the reset target. */
  inviteDefaultQuota: number;
}

/** The account action waiting on the admin's confirmation. */
type Pending =
  | { kind: "delete"; user: User }
  | { kind: "resetQuota"; user: User }
  | { kind: "ban"; user: User };

export function AdminUserManager({ users: allUsers, lastLogins, inviteDefaultQuota }: AdminUserManagerProps) {
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<RoleFilter>("all");
  // Captured once on mount so relative-time formatting stays pure across re-renders.
  const [now] = useState(() => Date.now());

  // Which modal is open (by target user id / boolean).
  const [editTarget, setEditTarget] = useState<number | null>(null);
  const [creditTarget, setCreditTarget] = useState<number | null>(null);
  const [historyUser, setHistoryUser] = useState<{ id: number; displayName: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showChangePwd, setShowChangePwd] = useState(false);

  const [pending, setPending] = useState<Pending | null>(null);
  /** The pending action whose request is in flight — the dialog can still be
   *  cancelled meanwhile, so busy and clean-up are keyed to this object. */
  const [running, setRunning] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const counts = useMemo(() => ({
    all: allUsers.length,
    admin: allUsers.filter(u => u.role === "admin").length,
    host: allUsers.filter(u => u.role === "host").length,
    player: allUsers.filter(u => u.role === "player").length,
    banned: allUsers.filter(u => u.isBanned).length,
  }), [allUsers]);

  const visibleUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter(u => {
      if (filter === "banned" ? !u.isBanned : filter !== "all" && u.role !== filter) return false;
      if (q && !u.username.toLowerCase().includes(q) && !u.displayName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allUsers, filter, search]);

  const formatRelative = (iso?: string) => {
    if (!iso) return t("loginNever");
    const then = new Date(iso).getTime();
    if (isNaN(then)) return t("loginNever");
    const diffMin = Math.floor((now - then) / 60000);
    if (diffMin < 1) return t("loginJustNow");
    if (diffMin < 60) return t("loginMinutesAgo", { count: diffMin });
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return t("loginHoursAgo", { count: diffHr });
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay === 1) return t("loginYesterday");
    if (diffDay < 30) return t("loginDaysAgo", { count: diffDay });
    return iso.slice(0, 10);
  };

  const handleDeleteUser = (user: User) => setPending({ kind: "delete", user });
  const handleResetInviteQuota = (user: User) => setPending({ kind: "resetQuota", user });
  const handleToggleBan = (user: User) => setPending({ kind: "ban", user });

  const runPending = async () => {
    if (!pending) return;
    const current = pending;
    setRunning(current);
    const { kind, user } = current;
    const res = await (
      kind === "delete" ? deleteUser(user.id)
      : kind === "resetQuota" ? resetInviteQuotaAction(user.id)
      : toggleBanUser(user.id)
    ).catch(() => ({ success: false as const, error: t("operationFailed") }));
    // The dialog can be cancelled mid-request and another opened, so only
    // clear state that still belongs to this request.
    setRunning((r) => (r === current ? null : r));
    setPending((p) => (p === current ? null : p));
    if (!res.success) {
      setNotice(res.error);
      return;
    }
    setNotice(null);
    router.refresh();
  };

  /** Dialog copy per pending action — the old `confirm()` text is the description. */
  const pendingCopy = (p: Pending): { title: string; description: string; confirmLabel: string; tone: "danger" | "primary" } => {
    const name = p.user.username;
    if (p.kind === "delete") {
      return { title: t("deleteUser"), description: t("deleteUserConfirm", { name }), confirmLabel: t("delete"), tone: "danger" };
    }
    if (p.kind === "resetQuota") {
      return {
        title: t("inviteQuotaReset"),
        description: t("inviteQuotaResetConfirm", { name, quota: inviteDefaultQuota }),
        confirmLabel: tCommon("confirm"),
        tone: "primary",
      };
    }
    return p.user.isBanned
      ? { title: t("confirmUnbanTitle"), description: t("confirmUnban", { username: name }), confirmLabel: t("unban"), tone: "primary" }
      : { title: t("confirmBanTitle"), description: t("confirmBan", { username: name }), confirmLabel: t("ban"), tone: "danger" };
  };

  // AI points display: ∞ for admins, tier-colored otherwise (depleted → dim, low → warning, healthy → ai)
  const pointsView = (user: User): { text: string; cls: string } => {
    if (user.role === "admin") return { text: "∞", cls: "text-text" };
    const p = user.aiPoints ?? 0;
    const text = p.toLocaleString(undefined, { maximumFractionDigits: 2 });
    if (p <= 0) return { text: "0", cls: "text-text-dim" };
    if (p < 100) return { text, cls: "text-warning" };
    return { text, cls: "text-ai" };
  };

  const roleLabel = (role: string): string => {
    const known: Record<string, string> = { admin: t("roleAdmin"), host: t("roleHost"), player: t("rolePlayer") };
    return known[role] ?? role;
  };

  const roleBadgeCls = (role: string) =>
    role === "admin" ? "border-danger/30 bg-danger/10 text-danger"
    : role === "host" ? "border-success/30 bg-success/10 text-success"
    : "border-primary/30 bg-primary/10 text-primary";

  const renderIdentity = (user: User) => {
    const color = getRandomColorForUser(user.id);
    return (
      <div className="flex items-center gap-3 min-w-0 md:max-w-56">
        <span
          className="w-10 h-10 md:w-9 md:h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
          style={{ backgroundColor: color, color: getContrastColor(color) }}
        >
          {user.displayName.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-bold text-text truncate">{user.displayName}</div>
          <div className="text-xs text-text-dim font-theme-mono truncate">@{user.username}</div>
        </div>
      </div>
    );
  };

  const renderRole = (role: string) => (
    <span className={`inline-block px-2.5 py-1 rounded-theme text-xs font-bold border ${roleBadgeCls(role)}`}>
      {roleLabel(role)}
    </span>
  );

  const renderStatus = (user: User) => (
    <span className={`inline-flex items-center gap-1.5 text-xs md:text-sm font-medium ${user.isBanned ? "text-danger" : "text-success"}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${user.isBanned ? "bg-danger" : "bg-success"}`} />
      {user.isBanned ? t("bannedBadge") : t("userStatusNormal")}
    </span>
  );

  const renderQuota = (user: User) => user.role === "host" ? (
    <span className="inline-flex items-center gap-1 md:gap-1.5 font-medium font-theme-mono tabular-nums">
      <Ticket className="hidden md:block w-4 h-4 opacity-80 text-success" />
      <span className={user.inviteQuota <= 0 ? "text-text-dim" : "text-text"}>
        {user.inviteQuota}<span className="text-text-dim">/{inviteDefaultQuota}</span>
      </span>
      <button
        onClick={() => handleResetInviteQuota(user)}
        className="grid place-items-center min-w-[28px] min-h-[28px] rounded-theme text-text-dim hover:text-primary hover:bg-primary/10 active:scale-[0.97] transition cursor-pointer"
        title={t("inviteQuotaReset")}
        aria-label={t("inviteQuotaReset")}
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
    </span>
  ) : (
    <span className="text-text-dim">—</span>
  );

  const renderActions = (user: User) => {
    const button = "min-h-[40px] md:min-h-0 md:px-3 md:py-1.5 rounded-theme text-xs font-medium flex items-center justify-center active:scale-[0.97] transition cursor-pointer";
    return (
      <div className="grid grid-cols-3 gap-2 md:flex md:items-center md:justify-end">
        {user.isBanned && user.username !== "admin" ? (
          <button
            onClick={() => handleToggleBan(user)}
            className={`${button} bg-success/15 text-success hover:bg-success/25`}
          >
            {t("unban")}
          </button>
        ) : (
          <button
            onClick={() => setEditTarget(user.id)}
            className={`${button} bg-primary/20 text-primary hover:bg-primary/30`}
          >
            {t("edit")}
          </button>
        )}
        <button
          onClick={() => setCreditTarget(user.id)}
          className={`${button} bg-ai/20 text-ai hover:bg-ai/30`}
        >
          {t("pointsShort")}
        </button>
        <button
          onClick={() => setHistoryUser({ id: user.id, displayName: user.displayName })}
          className={`${button} bg-border/50 text-text-muted hover:bg-border/80 hover:text-text`}
        >
          {t("historyShort")}
        </button>
      </div>
    );
  };

  const filterTabs: { key: RoleFilter; label: string; count: number; danger?: boolean }[] = [
    { key: "all", label: t("filterAll"), count: counts.all },
    { key: "admin", label: t("roleAdmin"), count: counts.admin },
    { key: "host", label: t("roleHost"), count: counts.host },
    { key: "player", label: t("rolePlayer"), count: counts.player },
    { key: "banned", label: t("bannedBadge"), count: counts.banned, danger: true },
  ];

  const editUser = editTarget !== null ? allUsers.find(u => u.id === editTarget) : undefined;
  const creditUser = creditTarget !== null ? allUsers.find(u => u.id === creditTarget) : undefined;

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text font-theme-display">{t("userManagement")}</h1>
          <p className="text-sm text-text-muted mt-1 tabular-nums">{t("userCount", { count: allUsers.length })}</p>
        </div>
        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:flex-none">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-dim pointer-events-none" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label={t("searchUser")}
              placeholder={t("searchUser")}
              className="w-full sm:w-64 pl-9 pr-3 py-2.5 min-h-[42px] bg-surface border border-border rounded-theme text-text text-base sm:text-sm placeholder:text-text-dim outline-none transition focus:ring-[3px] focus:ring-primary/[0.18] focus:border-primary"
            />
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 bg-gradient-to-b from-primary to-primary/85 hover:brightness-110 text-primary-foreground px-4 py-2.5 rounded-theme font-bold text-sm transition cursor-pointer shadow-[var(--theme-glow)] min-h-[42px] shrink-0 active:scale-[0.97] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t("createUser")}
          </button>
        </div>
      </div>

      {notice && (
        <Notice variant="error" onDismiss={() => setNotice(null)} dismissLabel={tCommon("close")}>
          {notice}
        </Notice>
      )}

      {/* Filter pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
        {filterTabs.map(tab => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              aria-pressed={active}
              onClick={() => setFilter(tab.key)}
              className={`shrink-0 whitespace-nowrap min-h-[36px] active:scale-[0.97] tabular-nums px-3.5 py-1.5 rounded-theme text-sm font-medium border transition cursor-pointer ${
                active
                  ? tab.danger
                    ? "bg-danger/15 border-danger/50 text-danger"
                    : "bg-primary/15 border-primary/50 text-primary shadow-[var(--theme-glow)]"
                  : tab.danger
                    ? "border-danger/30 text-danger/80 hover:bg-danger/10"
                    : "border-border text-text-muted hover:text-text hover:bg-surface-alt"
              }`}
            >
              {tab.label} {tab.count}
            </button>
          );
        })}
        <button
          onClick={() => setShowChangePwd(true)}
          className="ml-auto shrink-0 whitespace-nowrap min-h-[36px] active:scale-[0.97] inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-text transition cursor-pointer"
        >
          <Key className="w-3.5 h-3.5" />
          {t("changePassword")}
        </button>
      </div>

      {/* User table */}
      <div className="bg-surface theme-border border border-border rounded-theme shadow-lg overflow-hidden">
        {/* Keep both layouts keyed to the role filter so typing never replays the transition. */}
        <PaneTransition paneKey={filter}>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead>
                <tr className="bg-surface-alt/50 text-text-dim text-xs border-b border-border">
                  <th className="px-5 py-3 font-medium">{t("username")}</th>
                  <th className="px-5 py-3 font-medium">{t("role")}</th>
                  <th className="px-5 py-3 font-medium">{t("status")}</th>
                  <th className="px-5 py-3 font-medium">{t("aiPointsColumn")}</th>
                  <th className="px-5 py-3 font-medium">{t("inviteQuotaColumn")}</th>
                  <th className="px-5 py-3 font-medium">{t("lastLogin")}</th>
                  <th className="px-5 py-3 font-medium text-right">{t("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleUsers.length === 0 ? (
                  <tr><td colSpan={7} className="py-14 text-center text-text-dim text-sm">{t("noUsers")}</td></tr>
                ) : visibleUsers.map(user => {
                  const pv = pointsView(user);
                  return (
                    <tr key={user.id} className={`transition-colors hover:bg-surface-alt/50 ${user.isBanned ? "opacity-60" : ""}`}>
                      <td className="px-5 py-3.5">{renderIdentity(user)}</td>
                      <td className="px-5 py-3.5">{renderRole(user.role)}</td>
                      <td className="px-5 py-3.5">{renderStatus(user)}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 font-medium font-theme-mono tabular-nums ${pv.cls}`}>
                          <CircleDollarSign className="w-4 h-4 opacity-80" />
                          {pv.text}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">{renderQuota(user)}</td>
                      <td className="px-5 py-3.5 text-text-muted tabular-nums">{formatRelative(lastLogins[user.id])}</td>
                      <td className="px-5 py-3.5">{renderActions(user)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="md:hidden divide-y divide-border">
            {visibleUsers.length === 0 ? (
              <div className="py-14 text-center text-text-dim text-sm">{t("noUsers")}</div>
            ) : visibleUsers.map(user => {
              const pv = pointsView(user);
              return (
                <article key={user.id} className={`p-4 flex flex-col gap-3 ${user.isBanned ? "opacity-65" : ""}`}>
                  <div className="flex items-center justify-between gap-3">
                    {renderIdentity(user)}
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {renderRole(user.role)}
                      {renderStatus(user)}
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 rounded-theme bg-surface-alt/40 border border-border/60 p-2.5 text-xs">
                    <div>
                      <dt className="text-text-dim">{t("aiPointsColumn")}</dt>
                      <dd className={`flex items-center min-h-7 font-medium font-theme-mono tabular-nums wrap-anywhere ${pv.cls} ${pv.text.length > 9 ? "max-[360px]:text-[10px] tracking-tight" : ""}`}>
                        {pv.text}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-text-dim">{t("inviteQuotaColumn")}</dt>
                      <dd className="flex items-center min-h-7">{renderQuota(user)}</dd>
                    </div>
                    <div>
                      <dt className="text-text-dim">{t("lastLogin")}</dt>
                      <dd className="flex items-center min-h-7 text-text-muted tabular-nums">{formatRelative(lastLogins[user.id])}</dd>
                    </div>
                  </dl>
                  {renderActions(user)}
                </article>
              );
            })}
          </div>
        </PaneTransition>
      </div>

      {/* Modals */}
      {showCreate && <CreateUserModal onClose={() => setShowCreate(false)} />}
      {editUser && (
        <EditUserModal
          user={editUser}
          onClose={() => setEditTarget(null)}
          onToggleBan={handleToggleBan}
          onDelete={handleDeleteUser}
        />
      )}
      {creditUser && <AiPointsModal user={creditUser} onClose={() => setCreditTarget(null)} />}
      {showChangePwd && <ChangePasswordModal onClose={() => setShowChangePwd(false)} />}
      {historyUser && <LoginHistoryModal user={historyUser} onClose={() => setHistoryUser(null)} />}
      {pending && (() => {
        const copy = pendingCopy(pending);
        return (
          <ConfirmDialog
            title={copy.title}
            description={copy.description}
            confirmLabel={copy.confirmLabel}
            tone={copy.tone}
            busy={running === pending}
            onConfirm={runPending}
            onCancel={() => setPending(null)}
          />
        );
      })()}
    </div>
  );
}
