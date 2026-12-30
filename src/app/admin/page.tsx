import { db, currentDialect } from "@/db";
import { users, systemConfig, rooms } from "@/db/schema";
import { count, eq, sql } from "drizzle-orm";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export default async function AdminPage() {
  const [[accounts], [roomStats], [aiConfig]] = await Promise.all([
    db.select({
      totalUsers: count(),
      adminCount: sql`count(*) filter (where ${users.role} = 'admin')`.mapWith(Number),
      hostCount: sql`count(*) filter (where ${users.role} = 'host')`.mapWith(Number),
      playerCount: sql`count(*) filter (where ${users.role} = 'player')`.mapWith(Number),
      botCount: sql`count(*) filter (where ${users.isBot})`.mapWith(Number),
    }).from(users),
    db.select({
      roomCount: count(),
      activeRoomCount: sql`count(*) filter (where ${rooms.status} = 'active')`.mapWith(Number),
    }).from(rooms),
    db.select({ value: systemConfig.value }).from(systemConfig).where(eq(systemConfig.key, "ai_enabled")),
  ]);

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto">
      <AdminDashboard
        dbType={currentDialect}
        {...accounts}
        roomCount={roomStats.roomCount}
        activeRoomCount={roomStats.activeRoomCount}
        aiEnabled={aiConfig?.value === "true"}
      />
    </div>
  );
}
