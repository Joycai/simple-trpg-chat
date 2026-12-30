import { auth, signOut } from "@/auth";
import { redirect } from "next/navigation";
import { getSiteTheme } from "@/app/actions/theme";
import type { ThemeId } from "@/themes/types";
import { AdminThemeSetter } from "@/components/theme/AdminThemeSetter";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { FilingFooter } from "@/components/shared/FilingFooter";
import {
  getCachedSiteTitle,
  getCachedSiteIcp,
  getCachedSiteIcpUrl,
  getCachedSitePoliceIcon,
  getCachedSitePoliceHtml,
} from "@/lib/server/site-config";
import { APP_VERSION } from "@/lib/version";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session || session.user.role !== "admin") {
    redirect("/");
  }

  const [siteTheme, siteName, icp, icpUrl, policeIcon, policeHtml] = await Promise.all([
    getSiteTheme(),
    getCachedSiteTitle(),
    getCachedSiteIcp(),
    getCachedSiteIcpUrl(),
    getCachedSitePoliceIcon(),
    getCachedSitePoliceHtml(),
  ]);
  const hasFiling = Boolean(icp || policeIcon || policeHtml);

  const handleLogout = async () => {
    "use server";
    await signOut({ redirectTo: "/login" });
  };

  return (
    <>
      <AdminThemeSetter theme={siteTheme as ThemeId} />
      <div className="flex flex-col md:flex-row h-[100dvh] bg-bg overflow-hidden">
        <AdminSidebar
          onLogout={handleLogout}
          siteName={siteName}
          version={APP_VERSION}
          userName={session.user.name || session.user.username}
        />
        <main className="flex-1 min-w-0 overflow-y-auto overscroll-contain bg-bg flex flex-col scroll-pb-24 md:scroll-pb-6">
          <div className="flex-1 flex flex-col pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0">
            <div className="flex-1">{children}</div>
            {hasFiling && (
              <footer className="py-3 px-4 border-t border-border">
                <FilingFooter icp={icp} icpUrl={icpUrl} policeIcon={policeIcon} policeHtml={policeHtml} />
              </footer>
            )}
          </div>
        </main>
      </div>
    </>
  );
}
