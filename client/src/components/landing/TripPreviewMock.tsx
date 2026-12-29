import { CalendarDays, MapPin, Wallet, Clock, CheckCircle2 } from "lucide-react";

const previewDays = [
  {
    day: 1,
    title: "Arrival & South Goa Coast",
    cost: "₹7,500",
    activities: [
      { time: "10:30 AM", name: "Check-in & coastal brunch", duration: "2 hrs" },
      { time: "04:00 PM", name: "Palolem Beach sunset walk", duration: "3 hrs" },
    ],
  },
  {
    day: 2,
    title: "Heritage & Spice Farms",
    cost: "₹8,000",
    activities: [
      { time: "09:00 AM", name: "Spice plantation guided tour", duration: "3 hrs" },
      { time: "06:30 PM", name: "Fontainhas Latin Quarter walk", duration: "2 hrs" },
    ],
  },
];

const previewBreakdown = [
  { label: "Stay", value: "₹12,000", pct: 32 },
  { label: "Transport", value: "₹10,500", pct: 28 },
  { label: "Food", value: "₹6,500", pct: 17 },
  { label: "Activities", value: "₹9,000", pct: 23 },
];

/**
 * Static editorial preview mimicking the actual Tripp.AI TripOverview workspace.
 * Reflects only implemented capabilities (day-wise itinerary, AI budget estimates, map pins).
 */
export default function TripPreviewMock() {
  return (
    <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_20px_60px_rgba(0,0,0,0.07)]">
      {/* Window chrome bar */}
      <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        </div>
        <span className="text-xs font-medium text-neutral-500">
          Tripp.AI — Trip Workspace Preview
        </span>
        <span className="hidden rounded bg-neutral-200/70 px-2 py-0.5 text-[10px] font-medium text-neutral-600 sm:inline">
          Sample Plan
        </span>
      </div>

      {/* Preview body */}
      <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[1.4fr_1fr]">
        {/* Left: Day-wise itinerary */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 pb-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-neutral-400">
                Delhi → Goa · 4 Travellers
              </p>
              <h3 className="mt-1 text-xl font-bold tracking-tight text-neutral-950">
                Goa Coastal Escape
              </h3>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-neutral-600">
              <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1">
                <CalendarDays className="h-3.5 w-3.5 text-neutral-500" />
                5 Days / 4 Nights
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1">
                <MapPin className="h-3.5 w-3.5 text-neutral-500" />
                8 Mapped Pins
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {previewDays.map((d) => (
              <div
                key={d.day}
                className="rounded-xl border border-neutral-200/80 bg-neutral-50/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-neutral-950 text-xs font-semibold text-white">
                      {d.day}
                    </span>
                    <p className="text-sm font-semibold text-neutral-900">
                      {d.title}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-neutral-500">
                    Est. {d.cost}
                  </span>
                </div>

                <ul className="mt-3 space-y-2 border-t border-neutral-200/70 pt-3">
                  {d.activities.map((a) => (
                    <li
                      key={a.name}
                      className="flex items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <span className="mr-2 font-medium text-neutral-400">
                          {a.time}
                        </span>
                        <span className="text-neutral-800">{a.name}</span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-neutral-400">
                        <Clock className="h-3 w-3" />
                        {a.duration}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Estimated budget snapshot */}
        <div className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-neutral-50/50 p-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                <Wallet className="h-4 w-4 text-neutral-600" />
                Budget Snapshot
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Within budget
              </span>
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <div>
                <p className="text-2xl font-bold tracking-tight text-neutral-950">
                  ₹38,000
                </p>
                <p className="text-xs text-neutral-500">
                  Estimated total of ₹40,000 budget
                </p>
              </div>
              <span className="text-xs font-medium text-neutral-600">95%</span>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-200">
              <div className="h-full w-[95%] rounded-full bg-neutral-900" />
            </div>

            <div className="mt-5 space-y-3">
              {previewBreakdown.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-600">{item.label}</span>
                    <span className="font-medium text-neutral-900">
                      {item.value}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-200/80">
                    <div
                      className="h-full rounded-full bg-neutral-700"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-5 border-t border-neutral-200/70 pt-3 text-[11px] leading-relaxed text-neutral-500">
            Example generated output. Expenses are AI estimates for planning, not confirmed booking prices.
          </p>
        </div>
      </div>
    </div>
  );
}
