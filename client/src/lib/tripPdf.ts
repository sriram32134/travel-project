import { jsPDF } from "jspdf";
import { calculateProjectedBudget } from "./travelBudget";
import type { Trip } from "@/types/trip";
import type {
  FlightOption,
  HotelOption,
  TripTravelSelections,
} from "@/types/travel";

function pdfMoney(amount: number | null | undefined, currency?: string | null): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "Unavailable";
  }
  const cur = currency?.toUpperCase() || "INR";
  return `${cur} ${Math.round(amount).toLocaleString("en-IN")}`;
}

function pdfTime(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatFlightSummaryLines(
  label: string,
  flight: FlightOption | null
): string[] {
  if (!flight) {
    return [`${label}: Not selected`];
  }
  const flightNumber = flight.segments[0]?.legs[0]?.flightNumber ?? "-";
  const stopsText =
    flight.stops === 0
      ? "Non-stop"
      : flight.stops !== null
        ? `${flight.stops} stop(s)`
        : "Stops unknown";
  const layovers = (flight.segments[0]?.legs ?? [])
    .slice(0, -1)
    .map((l) => l.toCode)
    .filter(Boolean)
    .join(", ");

  return [
    `${label}: ${flight.airline || "Airline"} (${flightNumber})${flight.brandedFare ? ` - ${flight.brandedFare}` : ""}`,
    `  Route: ${flight.departureAirport || "-"} (${pdfTime(flight.departureTime)}) -> ${flight.arrivalAirport || "-"} (${pdfTime(flight.arrivalTime)})`,
    `  Duration: ${flight.durationText || "-"} | ${stopsText}${layovers ? ` via ${layovers}` : ""}`,
    `  Fare: ${pdfMoney(flight.price.amount, flight.price.currency)} (${flight.price.passengerCount} passenger(s)) | Status: Live search quote`,
    ...(flight.bookingUrl ? [`  Booking Ref URL: ${flight.bookingUrl}`] : []),
  ];
}

function formatHotelSummaryLines(
  hotel: HotelOption | null,
  nights: number,
  checkIn: string,
  checkOut: string
): string[] {
  if (!hotel) {
    return ["Selected Hotel: Not selected"];
  }
  const stayCost =
    hotel.price.amount !== null
      ? hotel.price.basis === "per_night"
        ? hotel.price.amount * nights
        : hotel.price.amount
      : null;

  return [
    `Selected Hotel: ${hotel.name}${hotel.stars ? ` (${hotel.stars}-star)` : ""}`,
    `  Location: ${[hotel.location.area, hotel.location.place].filter(Boolean).join(", ") || "-"}`,
    `  Check-in: ${checkIn} | Check-out: ${checkOut} (${nights} night(s))`,
    `  Rate: ${pdfMoney(hotel.price.amount, hotel.price.currency)} (${hotel.price.basis === "per_night" ? "per night" : "total stay"}) | Stay Total: ${pdfMoney(stayCost, hotel.price.currency)}`,
    ...(hotel.rating.score !== null
      ? [`  Rating: ${hotel.rating.score}${hotel.rating.label ? ` (${hotel.rating.label})` : ""}`]
      : []),
    ...(hotel.bookingUrl ? [`  Booking URL: ${hotel.bookingUrl}`] : []),
  ];
}

/**
 * Generates and downloads a single comprehensive PDF containing the Trip Pass,
 * selected Flight & Hotel tickets, complete Budget breakdown, and full Day-by-Day Itinerary.
 */
export function downloadCompleteTripPdf(params: {
  trip: Trip;
  selections?: TripTravelSelections | null;
}): void {
  const { trip, selections } = params;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  let y = 44;

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageHeight - 44) {
      doc.addPage();
      y = 44;
    }
  };

  const addSectionHeader = (title: string) => {
    ensureSpace(34);
    y += 8;
    doc.setFillColor(239, 246, 255);
    doc.rect(margin, y - 14, contentWidth, 22, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(29, 78, 216);
    doc.text(title, margin + 8, y + 1);
    doc.setTextColor(15, 23, 42);
    y += 18;
  };

  const addWrappedLines = (
    lines: string[],
    opts: { fontSize?: number; bold?: boolean; indent?: number; color?: [number, number, number] } = {}
  ) => {
    const fontSize = opts.fontSize ?? 10;
    const indent = opts.indent ?? 0;
    doc.setFont("helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(fontSize);
    if (opts.color) {
      doc.setTextColor(...opts.color);
    } else {
      doc.setTextColor(30, 41, 59);
    }
    for (const rawLine of lines) {
      const wrapped = doc.splitTextToSize(rawLine, contentWidth - indent) as string[];
      for (const line of wrapped) {
        ensureSpace(fontSize + 5);
        doc.text(line, margin + indent, y);
        y += fontSize + 4;
      }
    }
  };

  const activeVariant = trip.variants?.find(
    (v) => v.id === (trip.activeVariantId ?? "balanced")
  );
  const budgetSummary = calculateProjectedBudget(trip, selections);
  const nights = selections?.hotels.nights ?? Math.max(1, trip.nights);

  const selectedOutbound =
    selections?.outbound.options.find(
      (o) => o.id === selections.selectedOutboundId
    ) ?? null;
  const selectedReturn =
    selections?.returnFlight.options.find(
      (o) => o.id === selections.selectedReturnId
    ) ?? null;
  const selectedHotel =
    selections?.hotels.options.find(
      (h) => h.id === selections.selectedHotelId
    ) ?? null;

  // Header Banner
  doc.setFillColor(37, 99, 235);
  doc.rect(margin, y - 16, contentWidth, 74, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(trip.title || `${trip.origin} to ${trip.destination}`, margin + 12, y + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `${trip.origin} -> ${trip.destination} | ${trip.startDate} to ${trip.endDate} (${trip.days}D / ${trip.nights}N) | ${trip.travellers} Traveller(s)`,
    margin + 12,
    y + 26
  );
  doc.text(
    `Pass ID: ${trip.id} | Plan Type: ${activeVariant?.label || trip.style || "Standard"} | Generated: ${new Date().toLocaleDateString("en-IN")}`,
    margin + 12,
    y + 42
  );
  y += 74;

  if (trip.rescheduleInfo) {
    addWrappedLines(
      [
        `Rescheduled on ${new Date(trip.rescheduleInfo.rescheduledAt).toLocaleString("en-IN")}: ${trip.rescheduleInfo.reason}`,
      ],
      { fontSize: 9, bold: true, color: [180, 83, 9] }
    );
    y += 4;
  }

  // 1. Flight & Transport Tickets
  addSectionHeader("1. Flight & Transport Tickets");
  addWrappedLines(formatFlightSummaryLines("Outbound Flight", selectedOutbound));
  y += 4;
  addWrappedLines(formatFlightSummaryLines("Return Flight", selectedReturn));

  if (
    !selectedOutbound &&
    selections?.outbound.alternatives &&
    selections.outbound.alternatives.length > 0
  ) {
    y += 4;
    addWrappedLines(["AI-Suggested Alternative Transport (Outbound):"], { bold: true });
    for (const alt of selections.outbound.alternatives) {
      addWrappedLines(
        [
          `• ${alt.title} (${alt.route}) - ${pdfMoney(alt.estimatedTotalCostInr)} | ${alt.durationText}`,
          `  ${alt.notes}`,
        ],
        { indent: 8, fontSize: 9 }
      );
    }
  }

  // 2. Hotel & Stay Voucher
  addSectionHeader("2. Hotel & Accommodation Voucher");
  addWrappedLines(
    formatHotelSummaryLines(selectedHotel, nights, trip.startDate, trip.endDate)
  );

  // 3. Complete Budget Summary
  addSectionHeader("3. Complete Budget Summary");
  addWrappedLines([
    `Allocated User Budget: ${pdfMoney(budgetSummary.originalBudget)}`,
    `Projected Total (with selected tickets): ${pdfMoney(budgetSummary.projectedTotal)} (${budgetSummary.withinBudget ? "Within Budget" : `Over budget by ${pdfMoney(-budgetSummary.remaining)}`})`,
    `Remaining Balance: ${pdfMoney(budgetSummary.remaining)} | Per Person: ${pdfMoney(budgetSummary.perPerson)}`,
  ], { bold: true });
  y += 4;
  addWrappedLines(
    budgetSummary.projectedBreakdown.map(
      (item) => `• ${item.name}: ${pdfMoney(item.value)}`
    ),
    { indent: 8 }
  );

  // 4. Day-by-Day Itinerary
  addSectionHeader("4. Day-by-Day Itinerary");
  for (const day of trip.itinerary) {
    ensureSpace(46);
    addWrappedLines(
      [
        `Day ${day.day} (${day.date}): ${day.title} | Est. ${pdfMoney(day.estimatedCost)} | ${day.transport}`,
      ],
      { fontSize: 11, bold: true, color: [29, 78, 216] }
    );
    for (const act of day.activities) {
      addWrappedLines(
        [
          `• ${act.time} - ${act.placeName} (${act.duration}, Est. ${pdfMoney(act.estimatedCost)})`,
          `  ${act.description}`,
        ],
        { indent: 10, fontSize: 9.5 }
      );
    }
    y += 4;
  }

  // 5. Travel Tips
  if (trip.tips.length > 0) {
    addSectionHeader("5. Travel Tips");
    addWrappedLines(
      trip.tips.map((t) => `• ${t}`),
      { indent: 8, fontSize: 9.5 }
    );
  }

  const safeSlug = (trip.destination || "trip")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  doc.save(`TrippAI-${safeSlug || "trip"}-ticket-itinerary.pdf`);
}
