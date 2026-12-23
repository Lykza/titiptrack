export default function DashboardLoading() {
  return (
    <div
      className="space-y-6 animate-pulse"
      role="status"
      aria-live="polite"
      aria-label="Memuat halaman"
    >
      {/* Header skeleton */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded-md bg-[#D7E8E5]" />
          <div className="h-7 w-56 rounded-lg bg-[#CBE1DD]" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-[#CBE1DD]" />
      </div>

      {/* KPI cards skeleton */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-[#D7E8E5] bg-white p-5 shadow-[0_4px_20px_rgba(15,118,110,0.05)] lg:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="h-4 w-28 rounded bg-[#E2EEEC]" />
              <div className="h-10 w-10 rounded-xl bg-[#E6F7F4]" />
            </div>
            <div className="mt-3 h-7 w-32 rounded-lg bg-[#D7E8E5]" />
            <div className="mt-3 h-3 w-24 rounded bg-[#EDF6F5]" />
          </div>
        ))}
      </div>

      {/* Content panels skeleton */}
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-[#D7E8E5] bg-white p-5 shadow-[0_4px_20px_rgba(15,118,110,0.05)]"
          >
            <div className="h-5 w-44 rounded bg-[#D7E8E5]" />
            <div className="mt-2 h-3.5 w-64 max-w-full rounded bg-[#EDF6F5]" />
            <div className="mt-5 space-y-3">
              <div className="h-11 w-full rounded-xl bg-[#F4FAF9]" />
              <div className="h-11 w-full rounded-xl bg-[#F4FAF9]" />
              <div className="h-11 w-full rounded-xl bg-[#F4FAF9]" />
            </div>
          </div>
        ))}
      </div>

      <span className="sr-only">Memuat data halaman...</span>
    </div>
  );
}
