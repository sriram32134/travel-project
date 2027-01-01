import type {
  FlightSearchInput,
  FlightSearchResponse,
} from "../../schemas/flight.schema.js";
import { TravelProviderError } from "../../lib/http.js";
import {
  applyFlightBudgetAllocation,
  sortFlightsLowToHigh,
} from "../../lib/budget-allocator.js";
import {
  buildEmptyFlightResponse,
  normalizeFlightResponse,
} from "./flight.normalizer.js";
import {
  createApiShFlightProvider,
  type FlightProvider,
} from "./flight.provider.js";

/**
 * Direct city/destination -> commercial airport IATA mapping.
 * Prevents ambiguous city names (e.g. "Goa" -> Genoa "GOA" instead of "GOI")
 * from resolving to the wrong country's airport.
 */
const CITY_TO_AIRPORT_IATA: Record<string, string> = {
  // Major Indian commercial airports
  delhi: "DEL",
  "new delhi": "DEL",
  mumbai: "BOM",
  bombay: "BOM",
  goa: "GOI",
  "north goa": "GOX",
  "south goa": "GOI",
  panaji: "GOI",
  panjim: "GOI",
  bengaluru: "BLR",
  bangalore: "BLR",
  hyderabad: "HYD",
  chennai: "MAA",
  madras: "MAA",
  kolkata: "CCU",
  calcutta: "CCU",
  pune: "PNQ",
  jaipur: "JAI",
  udaipur: "UDR",
  jodhpur: "JDH",
  jaisalmer: "JSA",
  kochi: "COK",
  cochin: "COK",
  ernakulam: "COK",
  thiruvananthapuram: "TRV",
  trivandrum: "TRV",
  kozhikode: "CCJ",
  calicut: "CCJ",
  kannur: "CNN",
  varanasi: "VNS",
  banaras: "VNS",
  amritsar: "ATQ",
  srinagar: "SXR",
  kashmir: "SXR",
  leh: "IXL",
  ladakh: "IXL",
  guwahati: "GAU",
  bhubaneswar: "BBI",
  patna: "PAT",
  lucknow: "LKO",
  ahmedabad: "AMD",
  indore: "IDR",
  bhopal: "BHO",
  nagpur: "NAG",
  coimbatore: "CJB",
  madurai: "IXM",
  tiruchirappalli: "TRZ",
  trichy: "TRZ",
  visakhapatnam: "VTZ",
  vishakapatnam: "VTZ",
  vizag: "VTZ",
  mangalore: "IXE",
  mangaluru: "IXE",
  surat: "STV",
  vadodara: "BDQ",
  baroda: "BDQ",
  chandigarh: "IXC",
  dehradun: "DED",
  ranchi: "IXR",
  raipur: "RPR",
  bagdogra: "IXB",
  siliguri: "IXB",
  "port blair": "IXZ",
  andaman: "IXZ",
  havelock: "IXZ",
  agra: "AGR",
  aurangabad: "IXU",
  mysuru: "MYQ",
  mysore: "MYQ",
  tirupati: "TIR",
  vijayawada: "VGA",
  rajahmundry: "RJA",
  jammu: "IXJ",
  shirdi: "SAG",
  gaya: "GAY",
  imphal: "IMF",
  agartala: "IXA",
  dibrugarh: "DIB",
  silchar: "IXS",
  aizawl: "AJL",
  dimapur: "DMU",
  diu: "DIU",
  // Major global hubs
  dubai: "DXB",
  "abu dhabi": "AUH",
  singapore: "SIN",
  bangkok: "BKK",
  phuket: "HKT",
  krabi: "KBV",
  bali: "DPS",
  denpasar: "DPS",
  london: "LON",
  paris: "PAR",
  rome: "ROM",
  milan: "MIL",
  venice: "VCE",
  zurich: "ZRH",
  geneva: "GVA",
  tokyo: "TYO",
  osaka: "OSA",
  "new york": "NYC",
  "los angeles": "LAX",
  "kuala lumpur": "KUL",
  colombo: "CMB",
  kathmandu: "KTM",
  male: "MLE",
  maldives: "MLE",
  sydney: "SYD",
  melbourne: "MEL",
  toronto: "YYZ",
  istanbul: "IST",
  cairo: "CAI",
  seoul: "SEL",
  "hong kong": "HKG",
  hanoi: "HAN",
};

/**
 * Tourist towns/hill stations without commercial airports mapped to nearest airport IATA.
 */
const NEAREST_AIRPORT_MAP: Record<string, string> = {
  ooty: "CJB",
  udhagamandalam: "CJB",
  coonoor: "CJB",
  rishikesh: "DED",
  haridwar: "DED",
  mussoorie: "DED",
  nainital: "PGH",
  corbett: "PGH",
  "jim corbett": "PGH",
  munnar: "COK",
  alleppey: "COK",
  alappuzha: "COK",
  kumarakom: "COK",
  thekkady: "COK",
  coorg: "MYQ",
  kodagu: "MYQ",
  madikeri: "MYQ",
  darjeeling: "IXB",
  gangtok: "IXB",
  sikkim: "IXB",
  kalimpong: "IXB",
  pelling: "IXB",
  shimla: "IXC",
  kasauli: "IXC",
  manali: "KUU",
  kullu: "KUU",
  kasol: "KUU",
  spiti: "KUU",
  dharamshala: "DHM",
  "mcleod ganj": "DHM",
  dalhousie: "DHM",
  hampi: "BLR",
  "nandi hills": "BLR",
  chikmagalur: "IXE",
  gokarna: "GOI",
  kanyakumari: "TRV",
  kovalam: "TRV",
  varkala: "TRV",
  konark: "BBI",
  puri: "BBI",
  ajanta: "IXU",
  ellora: "IXU",
  lonavala: "PNQ",
  khandala: "PNQ",
  mahabaleshwar: "PNQ",
  panchgani: "PNQ",
  alibaug: "BOM",
  pondicherry: "MAA",
  puducherry: "MAA",
  mahabalipuram: "MAA",
  "mount abu": "UDR",
  pushkar: "KQH",
  kodaikanal: "IXM",
  rameswaram: "IXM",
  shillong: "GAU",
  cherrapunji: "GAU",
  kaziranga: "GAU",
  tawang: "GAU",
  gulmarg: "SXR",
  pahalgam: "SXR",
  sonamarg: "SXR",
  vrindavan: "AGR",
  mathura: "AGR",
};

function lookupDirectAirportIata(location: string): string | null {
  const trimmed = location.trim();
  if (!trimmed || /^[A-Z]{3}$/.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  if (CITY_TO_AIRPORT_IATA[lower]) {
    return CITY_TO_AIRPORT_IATA[lower]!;
  }

  const primary = trimmed.split(",")[0]?.trim().toLowerCase() ?? "";
  if (primary && CITY_TO_AIRPORT_IATA[primary]) {
    return CITY_TO_AIRPORT_IATA[primary]!;
  }

  return null;
}

export function resolveFlightLocationFallback(location: string): string | null {
  const direct = lookupDirectAirportIata(location);
  if (direct) return direct;

  const trimmed = location.trim();
  if (!trimmed || /^[A-Z]{3}$/.test(trimmed)) return null;

  const lower = trimmed.toLowerCase();
  if (NEAREST_AIRPORT_MAP[lower]) {
    return NEAREST_AIRPORT_MAP[lower]!;
  }

  const primary = trimmed.split(",")[0]?.trim() ?? "";
  if (primary && primary.toLowerCase() !== lower) {
    const mapped = NEAREST_AIRPORT_MAP[primary.toLowerCase()];
    return mapped ?? primary;
  }

  return null;
}

function finalizeFlightResponse(
  normalized: FlightSearchResponse,
  input: FlightSearchInput,
  extraWarnings: string[] = []
): FlightSearchResponse {
  if (input.maxBudget !== undefined) {
    const allocated = applyFlightBudgetAllocation(
      normalized.options,
      input.maxBudget
    );
    const warnings = [
      ...normalized.warnings,
      ...extraWarnings,
      ...(allocated.warning ? [allocated.warning] : []),
    ];
    return {
      ...normalized,
      options: allocated.options,
      warnings: Array.from(new Set(warnings)),
    };
  }

  const sortedOptions =
    input.sort === "CHEAPEST"
      ? sortFlightsLowToHigh(normalized.options)
      : normalized.options;

  if (extraWarnings.length === 0) {
    return {
      ...normalized,
      options: sortedOptions,
    };
  }

  return {
    ...normalized,
    options: sortedOptions,
    warnings: Array.from(new Set([...normalized.warnings, ...extraWarnings])),
  };
}

export class FlightService {
  private readonly provider: FlightProvider;

  constructor(provider: FlightProvider = createApiShFlightProvider()) {
    this.provider = provider;
  }

  async searchFlights(input: FlightSearchInput): Promise<FlightSearchResponse> {
    // Proactively resolve unambiguous city names (e.g. "Goa" -> "GOI", "Delhi" -> "DEL")
    // so Booking.com never confuses "Goa" with Genoa, Italy ("GOA").
    const preResolvedOrigin = lookupDirectAirportIata(input.origin) ?? input.origin;
    const preResolvedDestination =
      lookupDirectAirportIata(input.destination) ?? input.destination;

    const initialInput: FlightSearchInput =
      preResolvedOrigin !== input.origin ||
      preResolvedDestination !== input.destination
        ? {
            ...input,
            origin: preResolvedOrigin,
            destination: preResolvedDestination,
          }
        : input;

    const executeSearch = async (
      searchInput: FlightSearchInput,
      extraWarnings: string[] = []
    ): Promise<FlightSearchResponse> => {
      const result = await this.provider.search(searchInput);
      const normalized = normalizeFlightResponse({
        payload: result.payload,
        input,
        providerName: this.provider.name,
        requestId: result.requestId,
        durationMs: result.durationMs,
      });
      return finalizeFlightResponse(normalized, input, extraWarnings);
    };

    try {
      return await executeSearch(initialInput);
    } catch (error: unknown) {
      const isNoRouteMatch =
        error instanceof TravelProviderError &&
        (error.code === "NOT_FOUND" ||
          (error.code === "UPSTREAM_ERROR" &&
            /invalid flight search|no airport or city matches/i.test(error.message)));

      if (isNoRouteMatch) {
        const fallbackOrigin = resolveFlightLocationFallback(initialInput.origin);
        const fallbackDestination = resolveFlightLocationFallback(
          initialInput.destination
        );
        const nextOrigin = fallbackOrigin ?? initialInput.origin;
        const nextDestination = fallbackDestination ?? initialInput.destination;

        if (
          nextOrigin !== initialInput.origin ||
          nextDestination !== initialInput.destination
        ) {
          const fallbackNotes: string[] = [];
          if (nextOrigin !== initialInput.origin) {
            fallbackNotes.push(
              `No direct airport match for "${input.origin}"; showing flights from nearest airport (${nextOrigin}).`
            );
          }
          if (nextDestination !== initialInput.destination) {
            fallbackNotes.push(
              `No direct airport match for "${input.destination}"; showing flights to nearest airport (${nextDestination}).`
            );
          }

          try {
            return await executeSearch(
              {
                ...initialInput,
                origin: nextOrigin,
                destination: nextDestination,
              },
              fallbackNotes
            );
          } catch (retryError: unknown) {
            if (
              retryError instanceof TravelProviderError &&
              retryError.code === "NOT_FOUND"
            ) {
              return buildEmptyFlightResponse({
                input,
                providerName: this.provider.name,
                warning:
                  "No flights found for the requested route and dates (including nearest airport fallback).",
              });
            }
            throw retryError;
          }
        }
      }

      // API.SH returns 404 when a lookup ran cleanly and found no flights.
      if (error instanceof TravelProviderError && error.code === "NOT_FOUND") {
        return buildEmptyFlightResponse({
          input,
          providerName: this.provider.name,
          warning: "No flights found for the requested route and dates (API.SH HTTP 404).",
        });
      }

      throw error;
    }
  }
}

export const flightService = new FlightService();
