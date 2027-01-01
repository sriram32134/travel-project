import { useState } from "react";
import type { ReactNode } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, Sparkles, Navigation, MapPin, CalendarDays, Users, Wallet, Briefcase, LayoutGrid, PenLine,
  Minus, Plus, PiggyBank, Star, Gem, Umbrella, Mountain, Compass, Leaf, Utensils, ShoppingBag, Landmark,
  Palette, Flower2, Moon, Plane, TriangleAlert, CheckCircle2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { RootState } from "../redux/store";
import axios from "axios";
import api from "@/lib/axios";
import type { Trip } from "@/types/trip";

import PageLayout from "@/components/PageLayout";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { glass, money, formatDate } from "@/lib/helpers";
import GenerationLoading from "@/components/GenerationLoading";
import type { TravelSearchProgress } from "@/components/GenerationLoading";
import {
  saveTripTravelSelections,
  searchAllTravelOptions,
} from "@/lib/travelApi";
import {
  allocateTravelBudget,
  assessStartingBudget,
  type TravelStyle,
} from "@/lib/travelBudget";
import type { TripTravelSelections } from "@/types/travel";

function toLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysToToday(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return toLocalDateInput(d);
}

const styles: { name: string; icon: LucideIcon }[] = [
  { name: "Budget", icon: PiggyBank },
  { name: "Comfortable", icon: Star },
  { name: "Luxury", icon: Gem },
];

const interestList: { name: string; icon: LucideIcon }[] = [
  { name: "Beaches", icon: Umbrella },
  { name: "Mountains", icon: Mountain },
  { name: "Adventure", icon: Compass },
  { name: "Nature", icon: Leaf },
  { name: "Food", icon: Utensils },
  { name: "Shopping", icon: ShoppingBag },
  { name: "History", icon: Landmark },
  { name: "Culture", icon: Palette },
  { name: "Relaxation", icon: Flower2 },
  { name: "Nightlife", icon: Moon },
];

// Small helper so every form section looks the same
function Section({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Icon className="h-5 w-5 text-blue-600" /> {title}
      </h2>
      {children}
    </div>
  );
}

export default function PlanTrip() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefillDestination = searchParams.get("destination")?.trim() || "";
const { user } = useSelector(
  (state: RootState) => state.auth
);

  const today = addDaysToToday(0);

  // all form values live in one state object
  // When arriving from a destination card (?destination=City), prefill ONLY
  // destination and leave departure (origin) empty while preserving other defaults.
  const [form, setForm] = useState({
    origin: prefillDestination ? "" : "Delhi",
    destination: prefillDestination || "Goa",
    startDate: addDaysToToday(7),
    endDate: addDaysToToday(11),
    travellers: 4,
    budget: 40000,
    style: "Comfortable",
    interests: ["Beaches", "Nature", "Food"],
    notes: "",
  });
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [travelSearch, setTravelSearch] = useState<TravelSearchProgress>({
    status: "pending",
  });

  const update = (key: string, value: string | number | string[]) => {
    if (key === "startDate" && typeof value === "string" && form.endDate < value) {
      setForm({ ...form, startDate: value, endDate: value });
      return;
    }
    setForm({ ...form, [key]: value });
  };

  const toggleInterest = (name: string) =>
    update("interests", form.interests.includes(name) ? form.interests.filter((i) => i !== name) : [...form.interests, name]);

  // nights = difference between dates, days = nights + 1
  const nights = Math.round((new Date(form.endDate).getTime() - new Date(form.startDate).getTime()) / 86400000);
  const days = nights + 1;
  const perPerson = form.travellers > 0 ? Math.round(form.budget / form.travellers) : 0;

  const budgetCheck = assessStartingBudget({
    origin: form.origin,
    destination: form.destination,
    nights: isNaN(nights) ? 0 : Math.max(0, nights),
    days: isNaN(days) ? 1 : Math.max(1, days),
    travellers: form.travellers,
    budget: form.budget,
    style: form.style as TravelStyle,
  });

  const budgetAllocation = allocateTravelBudget({
    budget: form.budget,
    nights: isNaN(nights) ? 0 : Math.max(0, nights),
    hasReturnFlight: !isNaN(nights) && nights > 0,
    style: form.style as TravelStyle,
  });

  const handleGenerate = async () => {
  if (generating) return;

  if (!user) {
    return setError("Please login first.");
  }

  if (!form.origin.trim() || !form.destination.trim()) {
    return setError("Please enter origin and destination.");
  }

  if (!form.startDate || form.startDate < today) {
    return setError("Start date cannot be in the past. Please choose today or a future date.");
  }

  if (isNaN(nights) || nights < 0) {
    return setError("End date cannot be before start date.");
  }

  if (form.travellers < 1) {
    return setError("Travellers must be at least 1.");
  }

  if (form.budget <= 0) {
    return setError("Budget must be more than 0.");
  }

  try {
    setError("");
    setGenerating(true);
    setTravelSearch({ status: "running", detail: "Checking live options concurrently..." });

    // Start flight & hotel searches concurrently without blocking or interfering with AI generation.
    let latestSelections: TripTravelSelections | null = null;
    const travelSearchPromise = searchAllTravelOptions({
      origin: form.origin,
      destination: form.destination,
      startDate: form.startDate,
      endDate: form.endDate,
      travellers: form.travellers,
      budget: form.budget,
      style: form.style as "Budget" | "Comfortable" | "Luxury",
    })
      .then((selections) => {
        latestSelections = selections;
        const statuses = [
          selections.outbound.status,
          selections.returnFlight.status,
          selections.hotels.status,
        ];
        const allFailed = statuses.every((s) => s === "failed");
        const someFailed = statuses.some((s) => s === "failed");
        const foundCount =
          selections.outbound.options.length +
          selections.returnFlight.options.length +
          selections.hotels.options.length;

        if (allFailed) {
          setTravelSearch({
            status: "failed",
            detail: "Providers unavailable. Trip generation will continue.",
          });
        } else if (someFailed) {
          setTravelSearch({
            status: "completed",
            detail: `Loaded ${foundCount} option(s); some searches failed.`,
          });
        } else if (foundCount === 0) {
          setTravelSearch({
            status: "completed",
            detail: "No live flight or hotel options returned.",
          });
        } else {
          setTravelSearch({
            status: "completed",
            detail: `Found ${selections.outbound.options.length} outbound, ${selections.returnFlight.options.length} return, ${selections.hotels.options.length} hotel option(s).`,
          });
        }
        return selections;
      })
      .catch(() => {
        setTravelSearch({
          status: "failed",
          detail: "Flight and hotel search failed. Trip generation will continue.",
        });
        return null;
      });

    // Existing 5-agent LangGraph trip generation request (unchanged)
    const response = await api.post<{
      success: boolean;
      message: string;
      trip: Trip;
    }>("/api/trips/generate", form);

    const generatedTrip = response.data.trip;

    // Wait for concurrent flight/hotel search to settle before saving snapshot
    const resolvedSelections = (await travelSearchPromise) ?? latestSelections;
    if (resolvedSelections) {
      try {
        await saveTripTravelSelections(generatedTrip.id, resolvedSelections);
      } catch (saveError) {
        console.error("Failed to persist initial flight/hotel options:", saveError);
      }
    }

    // Navigate to generated trip
    navigate(`/trip/${generatedTrip.id}`);

  } catch (error) {
    console.error("Trip generation failed:", error);

    if (axios.isAxiosError(error)) {
      setError(
        error.response?.data?.message ||
        "Failed to generate trip. Please try again."
      );
    } else {
      setError("Something went wrong.");
    }

  } finally {
    setGenerating(false);
  }
};

  if (generating) {
  return <GenerationLoading travelSearch={travelSearch} />;
}

  return (
    <PageLayout>
      <button onClick={() => navigate("/home")} className="flex items-center gap-1 text-sm text-blue-700 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to Home
      </button>

      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/70 px-3 py-1 text-xs font-medium text-blue-700">
        <Sparkles className="h-3.5 w-3.5" /> AI-Powered Travel Planning
      </span>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Let's plan your next adventure.</h1>
      <p className="mt-2 text-slate-600">Tell us a little about your trip and we'll take care of the planning.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_22rem]">
        {/* ---------- Form ---------- */}
        <div className={`space-y-8 rounded-3xl p-5 sm:p-8 ${glass}`}>
          <Section icon={Navigation} title="1. Where are you going?">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="origin">Origin city</Label>
                <div className="relative">
                  <Plane className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input id="origin" className="bg-white/70 pl-9" value={form.origin} onChange={(e) => update("origin", e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="destination">Destination</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input id="destination" className="bg-white/70 pl-9" value={form.destination} onChange={(e) => update("destination", e.target.value)} />
                </div>
              </div>
            </div>
          </Section>

          <Section icon={CalendarDays} title="2. When are you travelling?">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="start">Start date</Label>
                <Input id="start" type="date" min={today} className="bg-white/70" value={form.startDate} onChange={(e) => update("startDate", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end">End date</Label>
                <Input id="end" type="date" min={form.startDate || today} className="bg-white/70" value={form.endDate} onChange={(e) => update("endDate", e.target.value)} />
              </div>
              <div className="flex flex-col justify-center rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2 text-sm text-blue-700">
                <span className="text-xs">Duration</span>
                <span className="font-semibold">{nights >= 0 ? `${days} Days / ${nights} Nights` : "Check dates"}</span>
              </div>
            </div>
          </Section>

          <Section icon={Users} title="3. Who is travelling?">
            <div className="flex items-center justify-between rounded-xl border bg-white/70 p-4">
              <div>
                <p className="font-medium">Travellers</p>
                <p className="text-sm text-slate-500">Adults & children combined</p>
              </div>
              <div className="flex items-center gap-4">
                <Button variant="outline" size="icon" className="rounded-full" onClick={() => update("travellers", Math.max(1, form.travellers - 1))}>
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-6 text-center font-semibold">{form.travellers}</span>
                <Button variant="outline" size="icon" className="rounded-full" onClick={() => update("travellers", form.travellers + 1)}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Section>

          <Section icon={Wallet} title="4. What's your budget?">
            <div className="relative">
              <span className="absolute left-3 top-2 text-slate-500">₹</span>
              <Input type="number" className="bg-white/70 pl-7" value={form.budget} onChange={(e) => update("budget", Number(e.target.value))} />
              <span className="absolute right-3 top-2 text-sm text-slate-500">INR total</span>
            </div>
            <Slider min={5000} max={200000} step={1000} value={[form.budget]} onValueChange={(v) => update("budget", typeof v === "number" ? v : v[0])} />
            <p className="text-xs text-slate-500">Estimated per person: {money(perPerson)}</p>

            {/* Real-time upfront budget sufficiency check */}
            <div
              role={budgetCheck.status === "insufficient" ? "alert" : "status"}
              className={`rounded-2xl border p-3.5 text-xs ${
                budgetCheck.status === "insufficient"
                  ? "border-red-200 bg-red-50/90 text-red-900"
                  : budgetCheck.status === "tight"
                    ? "border-amber-200 bg-amber-50/90 text-amber-900"
                    : "border-emerald-200 bg-emerald-50/80 text-emerald-900"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {budgetCheck.status === "sufficient" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <TriangleAlert
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        budgetCheck.status === "insufficient"
                          ? "text-red-600"
                          : "text-amber-600"
                      }`}
                    />
                  )}
                  <div className="space-y-1">
                    <p className="font-semibold">{budgetCheck.headline}</p>
                    <p className="leading-relaxed opacity-90">{budgetCheck.detail}</p>
                    <p className="text-[11px] font-medium opacity-80">
                      Allocation for {money(form.budget)}: Flights/Transport{" "}
                      {money(budgetAllocation.flightsTotal)} ({Math.round(budgetAllocation.flightShare * 100)}%) ·
                      Stay {money(budgetAllocation.hotelTotal)} ({Math.round(budgetAllocation.hotelShare * 100)}%) ·
                      Food &amp; Activities {money(budgetAllocation.foodAndActivitiesTotal)}
                    </p>
                  </div>
                </div>

                {budgetCheck.status !== "sufficient" && (
                  <div className="flex flex-wrap gap-1.5">
                    {budgetCheck.status === "tight" && form.style !== "Budget" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => update("style", "Budget")}
                        className="h-7 bg-white/90 text-xs"
                      >
                        Switch to Budget style
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => update("budget", budgetCheck.recommendedMinBudget)}
                      className="h-7 bg-blue-600 text-xs text-white hover:bg-blue-700"
                    >
                      Set to {money(budgetCheck.recommendedMinBudget)}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </Section>

          <Section icon={Briefcase} title="5. Travel style">
            <div className="grid grid-cols-3 gap-3">
              {styles.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  onClick={() => update("style", name)}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 p-4 text-sm transition ${
                    form.style === name ? "border-blue-600 bg-blue-50 font-semibold text-blue-700" : "border-slate-200 bg-white/70 hover:border-blue-300"
                  }`}
                >
                  <Icon className="h-5 w-5" /> {name}
                </button>
              ))}
            </div>
          </Section>

          <Section icon={LayoutGrid} title="6. Interests">
            <div className="flex flex-wrap gap-2">
              {interestList.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  onClick={() => toggleInterest(name)}
                  className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition ${
                    form.interests.includes(name) ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white/70 hover:border-blue-300"
                  }`}
                >
                  <Icon className="h-4 w-4" /> {name}
                </button>
              ))}
            </div>
          </Section>

          <Section icon={PenLine} title="7. Additional preferences">
            <Textarea
              rows={4}
              className="bg-white/70"
              placeholder="Tell us about special requirements, places you want to visit or things you'd like to avoid."
              value={form.notes}
              onChange={(e) => update("notes", e.target.value)}
            />
          </Section>
        </div>

        {/* ---------- Summary ---------- */}
        <aside className={`h-fit space-y-5 rounded-3xl p-5 lg:sticky lg:top-24 ${glass}`}>
          <div className="relative flex h-36 items-end overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 p-4 text-white">
            <Plane className="absolute right-4 top-4 h-12 w-12 rotate-45 opacity-30" />
            <div>
              <p className="text-xs uppercase tracking-wide text-blue-100">Destination preview</p>
              <p className="text-2xl font-bold">{form.destination || "Your destination"}</p>
            </div>
          </div>

          <dl className="space-y-2.5 text-sm">
            {[
              ["Route", `${form.origin || "-"} → ${form.destination || "-"}`],
              ["Dates", nights >= 0 ? `${formatDate(form.startDate)} - ${formatDate(form.endDate)}` : "-"],
              ["Duration", nights >= 0 ? `${days}D / ${nights}N` : "-"],
              ["Travellers", String(form.travellers)],
              ["Total budget", money(form.budget)],
              ["Per person", money(perPerson)],
              ["Travel style", form.style],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-slate-500">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          {budgetCheck.status !== "sufficient" && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                budgetCheck.status === "insufficient"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <p className="font-semibold">{budgetCheck.headline}</p>
              <p className="mt-0.5">
                Recommended min: {money(budgetCheck.recommendedMinBudget)} ({form.style}) · Budget tier min: {money(budgetCheck.budgetStyleMinBudget)}.
              </p>
            </div>
          )}

          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

          <Button onClick={handleGenerate} className="h-12 w-full gap-2 rounded-xl bg-blue-600 text-base text-white shadow-lg shadow-blue-600/25 hover:bg-blue-700">
            <Sparkles className="h-4 w-4" /> Generate My Trip
          </Button>
          <p className="text-center text-xs text-slate-500">Takes about 60-120 seconds.</p>
        </aside>
      </div>
    </PageLayout>
  );
}