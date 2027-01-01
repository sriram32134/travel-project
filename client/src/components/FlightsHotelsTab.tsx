import { useState } from "react";
import {
  PlaneTakeoff,
  PlaneLanding,
  Building2,
  Star,
  Clock,
  ExternalLink,
  Check,
  X,
  RefreshCw,
  Loader2,
  TriangleAlert,
  Info,
  FileDown,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDate, glass, money } from "@/lib/helpers";
import { allocateTravelBudget, calculateProjectedBudget } from "@/lib/travelBudget";
import { downloadCompleteTripPdf } from "@/lib/tripPdf";
import {
  saveTripTravelSelections,
  searchAllTravelOptions,
} from "@/lib/travelApi";
import type {
  FlightDirectionSnapshot,
  FlightOption,
  HotelOption,
  TripTravelSelections,
} from "@/types/travel";
import { createEmptyTravelSelections } from "@/types/travel";
import type { Trip } from "@/types/trip";

interface FlightsHotelsTabProps {
  trip: Trip;
  selections: TripTravelSelections;
  onChangeSelections: (next: TripTravelSelections) => void;
}

function formatPriceAmount(amount: number | null, currency: string | null): string {
  if (amount === null) return "Price unavailable";
  const cur = currency?.toUpperCase() || "INR";
  if (cur === "INR") {
    return "₹" + Math.round(amount).toLocaleString("en-IN");
  }
  return `${cur} ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatStops(stops: number | null): string {
  if (stops === null) return "Stops unknown";
  if (stops === 0) return "Non-stop";
  return `${stops} stop${stops === 1 ? "" : "s"}`;
}

function getPriceBasisText(flight: FlightOption): string {
  if (flight.price.amount === null) return "No live price quote";
  if (flight.price.basis === "total_all_passengers") {
    return `Total for ${flight.price.passengerCount} passenger${flight.price.passengerCount === 1 ? "" : "s"}`;
  }
  if (flight.price.basis === "per_passenger") {
    return "Per passenger";
  }
  return "Price basis unknown";
}

function getHotelBasisText(hotel: HotelOption, nights: number): string {
  if (hotel.price.amount === null) return "No price quote";
  if (hotel.price.basis === "per_night") {
    return `Per night (${nights} night${nights === 1 ? "" : "s"} stay)`;
  }
  if (hotel.price.basis === "total_stay") {
    return `Total stay (${nights} night${nights === 1 ? "" : "s"})`;
  }
  return "Price basis unknown";
}

function FlightCard({
  flight,
  selected,
  onSelect,
  onClear,
  disabled,
}: {
  flight: FlightOption;
  selected: boolean;
  onSelect: () => void;
  onClear: () => void;
  disabled: boolean;
}) {
  const firstLeg = flight.segments[0]?.legs[0];
  const flightNumber = firstLeg?.flightNumber;
  const layoverAirports = (flight.segments[0]?.legs ?? [])
    .slice(0, -1)
    .map((l) => l.toCode)
    .filter((code): code is string => Boolean(code));

  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
        selected
          ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-500/30"
          : "border-white/80 bg-white/70 hover:border-blue-200"
      }`}
    >
      <div className="space-y-3">
        {/* Header: Airline + Selected Badge + Price */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-900">
                {flight.airline || "Airline unavailable"}
              </p>
              {flightNumber && (
                <Badge variant="secondary" className="text-[11px]">
                  {flightNumber}
                </Badge>
              )}
              {selected && (
                <Badge className="gap-1 bg-blue-600 text-white">
                  <Check className="h-3 w-3" /> Selected
                </Badge>
              )}
            </div>
            {flight.brandedFare && (
              <p className="mt-0.5 text-xs text-slate-500">{flight.brandedFare}</p>
            )}
          </div>

          <div className="text-right">
            <p className="text-lg font-bold text-blue-700">
              {formatPriceAmount(flight.price.amount, flight.price.currency)}
            </p>
            <p className="text-[11px] font-medium text-slate-500">
              {getPriceBasisText(flight)}
            </p>
          </div>
        </div>

        {/* Route & Times */}
        <div className="grid grid-cols-3 items-center gap-2 rounded-xl bg-white/80 p-3 text-center">
          <div className="text-left">
            <p className="text-sm font-semibold text-slate-900">
              {formatTime(flight.departureTime)}
            </p>
            <p className="text-xs text-slate-500">
              {flight.departureAirport || "—"}
            </p>
          </div>

          <div>
            <p className="flex items-center justify-center gap-1 text-xs font-medium text-slate-600">
              <Clock className="h-3 w-3" />
              {flight.durationText || "—"}
            </p>
            <div className="my-1 h-px bg-slate-200" />
            <p className="text-[11px] text-slate-500">
              {formatStops(flight.stops)}
              {layoverAirports.length > 0 ? ` via ${layoverAirports.join(", ")}` : ""}
            </p>
          </div>

          <div className="text-right">
            <p className="text-sm font-semibold text-slate-900">
              {formatTime(flight.arrivalTime)}
            </p>
            <p className="text-xs text-slate-500">
              {flight.arrivalAirport || "—"}
            </p>
          </div>
        </div>

        {/* Verification note */}
        <p className="text-[11px] text-slate-500">
          Source: {flight.provider} ·{" "}
          {flight.verification === "live_search"
            ? "Live search quote (not booked)"
            : "External listing"}
        </p>
      </div>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
        {flight.bookingUrl ? (
          <a
            href={flight.bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            {flight.bookingUrlType === "direct_offer"
              ? "View booking link"
              : "Search on Booking.com"}
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span className="text-xs text-slate-400">No external link</span>
        )}

        <div className="flex gap-2">
          {selected ? (
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={onClear}
              className="gap-1"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={disabled}
              onClick={onSelect}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              Select Flight
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function HotelCard({
  hotel,
  nights,
  selected,
  onSelect,
  onClear,
  disabled,
}: {
  hotel: HotelOption;
  nights: number;
  selected: boolean;
  onSelect: () => void;
  onClear: () => void;
  disabled: boolean;
}) {
  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
        selected
          ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-500/30"
          : "border-white/80 bg-white/70 hover:border-blue-200"
      }`}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-900">{hotel.name}</p>
              {selected && (
                <Badge className="gap-1 bg-blue-600 text-white">
                  <Check className="h-3 w-3" /> Selected
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {[hotel.location.area, hotel.location.place]
                .filter(Boolean)
                .join(" · ") || "Location unavailable"}
            </p>
          </div>

          <div className="text-right">
            <p className="text-lg font-bold text-blue-700">
              {formatPriceAmount(hotel.price.amount, hotel.price.currency)}
            </p>
            <p className="text-[11px] font-medium text-slate-500">
              {getHotelBasisText(hotel, nights)}
            </p>
          </div>
        </div>

        {/* Rating & Stars */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          {hotel.rating.score !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 font-medium text-slate-800">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {hotel.rating.score}
              {hotel.rating.label ? ` · ${hotel.rating.label}` : ""}
              {hotel.rating.reviewCount !== null
                ? ` (${hotel.rating.reviewCount.toLocaleString("en-IN")})`
                : ""}
            </span>
          )}
          {hotel.stars !== null && hotel.stars > 0 && (
            <span className="rounded-full bg-white/80 px-2.5 py-1">
              {hotel.stars}-star property
            </span>
          )}
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-800">
            Unverified room availability
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-500">
          {hotel.availability.note}
        </p>

        {/* Partner links */}
        {hotel.offers.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {hotel.offers.slice(0, 3).map((offer, idx) =>
              offer.url ? (
                <a
                  key={`${offer.site}-${idx}`}
                  href={offer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white/80 px-2 py-1 text-[11px] text-slate-700 hover:border-blue-300 hover:text-blue-700"
                >
                  {offer.site}
                  {offer.price !== null
                    ? ` (${formatPriceAmount(offer.price, offer.currency)})`
                    : ""}
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              ) : null
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
        {hotel.bookingUrl ? (
          <a
            href={hotel.bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            View on Skyscanner
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span className="text-xs text-slate-400">No external link</span>
        )}

        <div className="flex gap-2">
          {selected ? (
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={onClear}
              className="gap-1"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={disabled}
              onClick={onSelect}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              Select Hotel
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function FlightSection({
  title,
  subtitle,
  icon: Icon,
  snapshot,
  selectedId,
  optionalLabel,
  onSelect,
  onClear,
  disabled,
}: {
  title: string;
  subtitle: string;
  icon: typeof PlaneTakeoff;
  snapshot: FlightDirectionSnapshot;
  selectedId: string | null;
  optionalLabel?: string;
  onSelect: (id: string) => void;
  onClear: () => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Icon className="h-4 w-4 text-blue-600" />
            {title}
            {optionalLabel && (
              <Badge variant="secondary" className="text-[11px] font-normal">
                {optionalLabel}
              </Badge>
            )}
          </h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        {selectedId && (
          <Button
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={onClear}
            className="text-xs text-slate-600 hover:text-red-600"
          >
            Clear selection
          </Button>
        )}
      </div>

      {snapshot.status === "failed" && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{snapshot.error || "Unable to fetch flight options right now."}</span>
        </div>
      )}

      {snapshot.warnings.length > 0 && (
        <div className="space-y-1.5">
          {snapshot.warnings.map((warning) => (
            <div
              key={warning}
              className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 p-2.5 text-xs text-amber-800"
            >
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}

      {snapshot.options.length === 0 &&
        (!snapshot.alternatives || snapshot.alternatives.length === 0) &&
        snapshot.status !== "failed" && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-5 text-center text-sm text-slate-500">
          {snapshot.status === "idle"
            ? "No search has been run yet. Click \"Refresh options\" to search live flights."
            : "No available flight options were returned for this route and date."}
        </div>
      )}

      {snapshot.options.length === 0 &&
        snapshot.alternatives &&
        snapshot.alternatives.length > 0 && (
          <div className="space-y-3 rounded-2xl border border-blue-200/80 bg-blue-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-blue-900">
                  AI-Suggested Alternative Transport (No Direct/Connecting Flights)
                </p>
                <p className="text-xs text-blue-700">
                  Recommended rail, bus, cab, or nearest-hub options ordered low to high within budget.
                </p>
              </div>
              <Badge variant="secondary" className="text-[11px]">
                AI Suggested
              </Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {snapshot.alternatives.map((alt) => (
                <div
                  key={alt.id}
                  className="rounded-xl border border-white bg-white/85 p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 text-sm">
                        {alt.title}
                      </p>
                      <p className="text-xs text-slate-500">{alt.route}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-blue-700 text-sm">
                        {money(alt.estimatedTotalCostInr)}
                      </p>
                      <Badge
                        variant="secondary"
                        className={`mt-0.5 text-[10px] ${
                          alt.withinBudget
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {alt.withinBudget ? "Within budget" : "Exceeds leg cap"}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">{alt.notes}</p>
                  <p className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" /> {alt.durationText} · Mode: {alt.mode.replace("_", " ")}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

      {snapshot.options.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {snapshot.options.map((flight) => (
            <FlightCard
              key={flight.id}
              flight={flight}
              selected={flight.id === selectedId}
              disabled={disabled}
              onSelect={() => onSelect(flight.id)}
              onClear={onClear}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function FlightsHotelsTab({
  trip,
  selections,
  onChangeSelections,
}: FlightsHotelsTabProps) {
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionError, setActionError] = useState("");

  const nights = selections.hotels.nights ?? Math.max(1, trip.nights);
  const todayStr = new Date().toISOString().slice(0, 10);
  const isPastTrip = trip.startDate < todayStr;
  const allocation = allocateTravelBudget({
    budget: trip.budget,
    nights: Math.max(0, trip.nights),
    hasReturnFlight: trip.endDate > trip.startDate,
    style: trip.style,
  });

  const persist = async (next: TripTravelSelections) => {
    const previous = selections;
    onChangeSelections(next);
    setSaving(true);
    setActionError("");
    try {
      await saveTripTravelSelections(trip.id, next);
    } catch {
      onChangeSelections(previous);
      setActionError("Could not save your selection. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshOptions = async () => {
    if (refreshing || saving) return;
    setRefreshing(true);
    setActionError("");
    try {
      const fresh = await searchAllTravelOptions({
        origin: trip.origin,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        travellers: trip.travellers,
        budget: trip.budget,
        style: trip.style,
      });

      // Preserve existing selection IDs only if those exact offers still exist
      const next: TripTravelSelections = {
        ...fresh,
        selectedOutboundId: fresh.outbound.options.some(
          (o) => o.id === selections.selectedOutboundId
        )
          ? selections.selectedOutboundId
          : null,
        selectedReturnId: fresh.returnFlight.options.some(
          (o) => o.id === selections.selectedReturnId
        )
          ? selections.selectedReturnId
          : null,
        selectedHotelId: fresh.hotels.options.some(
          (h) => h.id === selections.selectedHotelId
        )
          ? selections.selectedHotelId
          : null,
      };

      onChangeSelections(next);
      await saveTripTravelSelections(trip.id, next);
    } catch {
      setActionError("Failed to refresh flight and hotel options.");
    } finally {
      setRefreshing(false);
    }
  };

  const base = selections ?? createEmptyTravelSelections();

  return (
    <div className="space-y-6">
      {/* Header + Refresh control */}
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5 sm:p-6 ${glass}`}>
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Flights &amp; Hotels
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Select one outbound flight, an optional return flight, and one hotel
            listing. Selected quotes update your projected total in the Budget tab.
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          disabled={refreshing || saving}
          onClick={handleRefreshOptions}
          className="gap-1.5 bg-white/80"
        >
          {refreshing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          {refreshing ? "Searching..." : "Refresh options"}
        </Button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      {isPastTrip && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This trip&apos;s travel dates ({formatDate(trip.startDate)} – {formatDate(trip.endDate)}) are in the past, so live flight and hotel search quotes are unavailable. Plan a new trip with upcoming dates to view live fares.
          </span>
        </div>
      )}

      {/* Section A: Flights */}
      <section className={`space-y-6 rounded-3xl p-5 sm:p-8 ${glass}`}>
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/70 pb-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Flights</h2>
            <p className="text-xs text-slate-500">
              Sorted low to high · Allocated flight budget: {money(allocation.flightsTotal)} (
              {Math.round(allocation.flightShare * 100)}% of {money(trip.budget)}) for{" "}
              {trip.travellers} traveller{trip.travellers === 1 ? "" : "s"}.
            </p>
          </div>
          {saving && (
            <span className="inline-flex items-center gap-1 text-xs text-blue-700">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
            </span>
          )}
        </div>

        <FlightSection
          title="Outbound flight"
          subtitle={`${trip.origin} → ${trip.destination} · ${formatDate(trip.startDate)}`}
          icon={PlaneTakeoff}
          snapshot={base.outbound}
          selectedId={base.selectedOutboundId}
          disabled={saving || refreshing}
          onSelect={(id) => persist({ ...base, selectedOutboundId: id })}
          onClear={() => persist({ ...base, selectedOutboundId: null })}
        />

        <div className="border-t border-slate-200/70 pt-5">
          <FlightSection
            title="Return flight"
            subtitle={`${trip.destination} → ${trip.origin} · ${formatDate(trip.endDate)}`}
            icon={PlaneLanding}
            optionalLabel="Optional"
            snapshot={base.returnFlight}
            selectedId={base.selectedReturnId}
            disabled={saving || refreshing}
            onSelect={(id) => persist({ ...base, selectedReturnId: id })}
            onClear={() => persist({ ...base, selectedReturnId: null })}
          />
        </div>
      </section>

      {/* Section B: Hotels */}
      <section className={`space-y-5 rounded-3xl p-5 sm:p-8 ${glass}`}>
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/70 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Building2 className="h-5 w-5 text-blue-600" />
              Hotels
            </h2>
            <p className="text-xs text-slate-500">
              Sorted low to high · Allocated stay budget: {money(allocation.hotelTotal)} total (
              {money(allocation.hotelPerNightMax)}/night) · {trip.destination} · Check-in{" "}
              {formatDate(trip.startDate)} → Check-out {formatDate(trip.endDate)} ({nights}{" "}
              night{nights === 1 ? "" : "s"}) · {trip.travellers} guest
              {trip.travellers === 1 ? "" : "s"}, 1 room
            </p>
          </div>

          {base.selectedHotelId && (
            <Button
              size="sm"
              variant="ghost"
              disabled={saving || refreshing}
              onClick={() => persist({ ...base, selectedHotelId: null })}
              className="text-xs text-slate-600 hover:text-red-600"
            >
              Clear selection
            </Button>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 p-3 text-xs text-blue-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Hotel listings come from API.SH Skyscanner property search with
            indicative pricing. Room-level availability is not verified and
            selecting a hotel does not confirm or reserve a room.
          </span>
        </div>

        {base.hotels.status === "failed" && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{base.hotels.error || "Unable to fetch hotel listings right now."}</span>
          </div>
        )}

        {base.hotels.warnings.length > 0 && (
          <div className="space-y-1.5">
            {base.hotels.warnings.map((warning) => (
              <div
                key={warning}
                className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 p-2.5 text-xs text-amber-800"
              >
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{warning}</span>
              </div>
            ))}
          </div>
        )}

        {base.hotels.options.length === 0 && base.hotels.status !== "failed" && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-5 text-center text-sm text-slate-500">
            {base.hotels.status === "idle"
              ? "No hotel search has been run yet. Click \"Refresh options\" to search listings."
              : "No hotel listings were returned for this destination and dates."}
          </div>
        )}

        {base.hotels.options.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {base.hotels.options.map((hotel) => (
              <HotelCard
                key={hotel.id}
                hotel={hotel}
                nights={nights}
                selected={hotel.id === base.selectedHotelId}
                disabled={saving || refreshing}
                onSelect={() => persist({ ...base, selectedHotelId: hotel.id })}
                onClear={() => persist({ ...base, selectedHotelId: null })}
              />
            ))}
          </div>
        )}
      </section>

      {/* Complete Trip Ticket & Single PDF Download */}
      {(() => {
        const projected = calculateProjectedBudget(trip, base);
        const hasTickets =
          Boolean(base.selectedOutboundId) ||
          Boolean(base.selectedReturnId) ||
          Boolean(base.selectedHotelId);
        return (
          <section
            className={`rounded-3xl border p-5 sm:p-6 ${
              hasTickets
                ? "border-emerald-200 bg-emerald-50/75"
                : `${glass}`
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900">
                  {hasTickets
                    ? "Your Complete Trip Ticket & Itinerary Pass is Ready"
                    : "Download Complete Trip, Budget & Ticket PDF"}
                </h3>
                <p className="text-xs text-slate-600">
                  Generates a single PDF containing your{" "}
                  {projected.outboundFlight.selected ? "selected outbound flight, " : ""}
                  {projected.returnFlight.selected ? "return flight, " : ""}
                  {projected.hotel.selected ? "selected hotel voucher, " : ""}
                  complete budget breakdown ({money(projected.projectedTotal)}), and full day-by-day itinerary.
                </p>
              </div>

              <Button
                type="button"
                onClick={() => downloadCompleteTripPdf({ trip, selections: base })}
                className="gap-2 bg-blue-600 text-white hover:bg-blue-700"
              >
                <FileDown className="h-4 w-4" />
                Download Ticket &amp; Itinerary PDF
              </Button>
            </div>
          </section>
        );
      })()}
    </div>
  );
}
