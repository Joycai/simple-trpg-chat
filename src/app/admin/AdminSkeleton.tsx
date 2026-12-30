import { getTranslations } from "next-intl/server";

const card = "min-w-0 rounded-theme bg-surface theme-border border border-border shadow-lg p-5";
const bar = "rounded bg-border/60";

export async function AdminSkeleton() {
  const t = await getTranslations("common");
  return (
    <div role="status" aria-busy="true" className="p-4 md:p-8 max-w-6xl mx-auto">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="flex flex-col gap-5 sm:gap-6 motion-safe:animate-pulse">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2">
            <div className={`${bar} h-8 w-44`} />
            <div className={`${bar} h-4 w-64 max-w-full`} />
          </div>
          <div className={`${bar} h-10 w-24 self-end sm:self-center`} />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((id) => (
            <div key={id} className="rounded-theme bg-surface theme-border border border-border shadow-lg p-3 sm:p-4 space-y-2">
              <div className={`${bar} h-7 w-2/3`} />
              <div className={`${bar} h-9 w-1/3`} />
              <div className={`${bar} h-4 w-5/6`} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          <div className={`${card} lg:col-span-2 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={`${bar} h-5 w-32`} />
              <div className={`${bar} h-10 w-72 max-w-full`} />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {[1, 2, 3].map((id) => <div key={id} className={`${bar} h-16`} />)}
            </div>
            <div className="aspect-[5/2] flex flex-col justify-between pt-4">
              {[1, 2, 3, 4, 5].map((id) => <div key={id} className={`${bar} h-1`} />)}
            </div>
          </div>
          <div className={`${card} flex flex-col gap-4`}>
            <div className={`${bar} h-5 w-1/2`} />
            {[1, 2].map((id) => (
              <div key={id} className="space-y-2">
                <div className={`${bar} h-4 w-1/3`} />
                <div className={`${bar} h-2`} />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2.5 mt-auto pt-5">
              {[1, 2, 3, 4].map((id) => <div key={id} className={`${bar} h-16`} />)}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {["lg:col-span-5", "lg:col-span-7"].map((span) => (
            <div key={span} className={`${card} ${span} space-y-5`}>
              <div className={`${bar} h-5 w-1/2`} />
              <div className={`${bar} h-2.5`} />
              {[1, 2, 3].map((id) => <div key={id} className={`${bar} h-4`} />)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
