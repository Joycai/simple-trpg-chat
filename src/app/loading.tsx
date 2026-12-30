import { getTranslations } from "next-intl/server";

const bar = "rounded-theme bg-surface-alt motion-safe:animate-pulse";

export default async function LobbyLoading() {
  const t = await getTranslations("common");

  return (
    <div className="min-h-dvh bg-bg flex flex-col" role="status" aria-busy="true">
      <span className="sr-only">{t("loading")}</span>
      <header
        aria-hidden="true"
        className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-header-bg border-b border-header-border shadow-sm"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex justify-between items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`${bar} size-9 shrink-0`} />
            <div className={`${bar} h-5 w-32 sm:w-48`} />
          </div>
          <div className={`${bar} h-9 w-32 sm:w-64 shrink-0`} />
        </div>
      </header>

      <main aria-hidden="true" className="flex-1 px-4 py-5 sm:px-6 sm:py-8">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className={`${bar} h-8 sm:h-9 w-36 max-w-full`} />
              <div className={`${bar} mt-1 h-4 sm:h-5 w-52 max-w-full`} />
            </div>
            <div className={`${bar} h-11 w-28 sm:w-32 shrink-0`} />
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-border">
            <div className="flex items-center justify-around h-11 w-full lg:w-[340px]">
              {[1, 2, 3].map((tab) => (
                <div key={tab} className={`${bar} h-5 w-1/4`} />
              ))}
            </div>
            <div className={`${bar} h-10 w-full lg:w-72 lg:mb-1.5`} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((card) => (
              <div
                key={card}
                className="bg-surface border border-border rounded-theme p-5 h-[196px] flex flex-col gap-3"
              >
                <div className={`${bar} h-6 w-2/3`} />
                <div className={`${bar} h-4 w-1/2`} />
                <div className={`${bar} h-4 w-1/3`} />
                <div className={`${bar} mt-auto h-10`} />
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
