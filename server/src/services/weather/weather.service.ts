const OPEN_METEO_GEOCODE_URL =
  "https://geocoding-api.open-meteo.com/v1/search";
const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const WEATHER_TIMEOUT_MS = 10_000;

export type WeatherSeverity = "clear" | "cloudy" | "rain" | "storm";

export interface WeatherDayForecast {
  date: string;
  condition: string;
  severity: WeatherSeverity;
  weatherCode: number;
  tempMinC: number | null;
  tempMaxC: number | null;
  precipitationProb: number | null;
  precipitationMm: number | null;
  windMaxKmh: number | null;
  isForecasted: boolean;
}

export interface TripWeatherReport {
  destination: string;
  resolvedLocation: string;
  latitude: number | null;
  longitude: number | null;
  current: {
    temperatureC: number | null;
    condition: string;
    windKmh: number | null;
    precipitationMm: number | null;
    observedAt: string | null;
  };
  days: WeatherDayForecast[];
  hasWeatherDisruption: boolean;
  disruptedDates: string[];
  note: string | null;
}

export function interpretWmoCode(code: number): {
  condition: string;
  severity: WeatherSeverity;
} {
  if (code === 0) return { condition: "Clear sky", severity: "clear" };
  if (code <= 2) return { condition: "Partly cloudy", severity: "clear" };
  if (code === 3) return { condition: "Overcast", severity: "cloudy" };
  if (code === 45 || code === 48) return { condition: "Foggy", severity: "cloudy" };
  if (code >= 51 && code <= 57) return { condition: "Drizzle", severity: "rain" };
  if (code >= 61 && code <= 67) return { condition: "Rain", severity: "rain" };
  if (code >= 71 && code <= 77) return { condition: "Snow", severity: "rain" };
  if (code >= 80 && code <= 82) return { condition: "Rain showers", severity: "rain" };
  if (code >= 85 && code <= 86) return { condition: "Snow showers", severity: "storm" };
  if (code >= 95) return { condition: "Thunderstorm", severity: "storm" };
  return { condition: "Variable weather", severity: "cloudy" };
}

function enumerateDates(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < 30) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

async function resolveCoordinates(
  destination: string,
  fallbackCoords?: { lat: number; lng: number } | null
): Promise<{ lat: number; lng: number; label: string } | null> {
  const cleanQuery = destination.split(",")[0]?.trim() || destination.trim();
  try {
    const url = new URL(OPEN_METEO_GEOCODE_URL);
    url.searchParams.set("name", cleanQuery);
    url.searchParams.set("count", "3");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");

    const res = await fetch(url, {
      signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        results?: Array<{
          name?: string;
          admin1?: string;
          country?: string;
          latitude?: number;
          longitude?: number;
        }>;
      };
      const first = data.results?.[0];
      if (
        first &&
        typeof first.latitude === "number" &&
        typeof first.longitude === "number"
      ) {
        const label = [first.name, first.admin1, first.country]
          .filter(Boolean)
          .join(", ");
        return {
          lat: first.latitude,
          lng: first.longitude,
          label: label || destination,
        };
      }
    }
  } catch {
    // Fall through to itinerary coordinates if available
  }

  if (fallbackCoords) {
    return {
      lat: fallbackCoords.lat,
      lng: fallbackCoords.lng,
      label: destination,
    };
  }

  return null;
}

export async function getTripWeatherReport(params: {
  destination: string;
  startDate: string;
  endDate: string;
  fallbackCoords?: { lat: number; lng: number } | null;
}): Promise<TripWeatherReport> {
  const tripDates = enumerateDates(params.startDate, params.endDate);
  const resolved = await resolveCoordinates(
    params.destination,
    params.fallbackCoords
  );

  if (!resolved) {
    return {
      destination: params.destination,
      resolvedLocation: params.destination,
      latitude: null,
      longitude: null,
      current: {
        temperatureC: null,
        condition: "Unavailable",
        windKmh: null,
        precipitationMm: null,
        observedAt: null,
      },
      days: tripDates.map((date) => ({
        date,
        condition: "Forecast unavailable",
        severity: "cloudy",
        weatherCode: -1,
        tempMinC: null,
        tempMaxC: null,
        precipitationProb: null,
        precipitationMm: null,
        windMaxKmh: null,
        isForecasted: false,
      })),
      hasWeatherDisruption: false,
      disruptedDates: [],
      note: `Could not resolve coordinates for "${params.destination}" to fetch live weather.`,
    };
  }

  const forecastUrl = new URL(OPEN_METEO_FORECAST_URL);
  forecastUrl.searchParams.set("latitude", String(resolved.lat));
  forecastUrl.searchParams.set("longitude", String(resolved.lng));
  forecastUrl.searchParams.set(
    "current",
    "temperature_2m,precipitation,weather_code,wind_speed_10m"
  );
  forecastUrl.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max"
  );
  forecastUrl.searchParams.set("forecast_days", "16");
  forecastUrl.searchParams.set("timezone", "auto");

  const res = await fetch(forecastUrl, {
    signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Open-Meteo weather request failed (${res.status})`);
  }

  const payload = (await res.json()) as {
    current?: {
      time?: string;
      temperature_2m?: number;
      precipitation?: number;
      weather_code?: number;
      wind_speed_10m?: number;
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_sum?: number[];
      precipitation_probability_max?: number[];
      wind_speed_10m_max?: number[];
    };
  };

  const currentCode = payload.current?.weather_code ?? 0;
  const currentInterp = interpretWmoCode(currentCode);

  const dailyByDate = new Map<string, WeatherDayForecast>();
  const times = payload.daily?.time ?? [];
  for (let i = 0; i < times.length; i += 1) {
    const date = times[i]!;
    const code = payload.daily?.weather_code?.[i] ?? 0;
    const interp = interpretWmoCode(code);
    const precipProb = payload.daily?.precipitation_probability_max?.[i] ?? null;
    const precipMm = payload.daily?.precipitation_sum?.[i] ?? null;
    const windMax = payload.daily?.wind_speed_10m_max?.[i] ?? null;

    let severity = interp.severity;
    if (
      (precipMm !== null && precipMm >= 15) ||
      (windMax !== null && windMax >= 50)
    ) {
      severity = "storm";
    } else if (
      severity !== "storm" &&
      ((precipProb !== null && precipProb >= 60) ||
        (precipMm !== null && precipMm >= 3))
    ) {
      severity = "rain";
    }

    dailyByDate.set(date, {
      date,
      condition: interp.condition,
      severity,
      weatherCode: code,
      tempMinC: payload.daily?.temperature_2m_min?.[i] ?? null,
      tempMaxC: payload.daily?.temperature_2m_max?.[i] ?? null,
      precipitationProb: precipProb,
      precipitationMm: precipMm,
      windMaxKmh: windMax,
      isForecasted: true,
    });
  }

  const days: WeatherDayForecast[] = tripDates.map((date) => {
    const found = dailyByDate.get(date);
    if (found) return found;
    return {
      date,
      condition: `Outside 16-day forecast (current: ${currentInterp.condition})`,
      severity: currentInterp.severity,
      weatherCode: currentCode,
      tempMinC: null,
      tempMaxC: null,
      precipitationProb: null,
      precipitationMm: null,
      windMaxKmh: payload.current?.wind_speed_10m ?? null,
      isForecasted: false,
    };
  });

  const disruptedDates = days
    .filter((d) => d.severity === "rain" || d.severity === "storm")
    .map((d) => d.date);

  const anyOutsideWindow = days.some((d) => !d.isForecasted);
  const note = anyOutsideWindow
    ? "Live Open-Meteo 16-day forecast covers upcoming dates; dates further out mirror current destination conditions."
    : null;

  return {
    destination: params.destination,
    resolvedLocation: resolved.label,
    latitude: resolved.lat,
    longitude: resolved.lng,
    current: {
      temperatureC: payload.current?.temperature_2m ?? null,
      condition: currentInterp.condition,
      windKmh: payload.current?.wind_speed_10m ?? null,
      precipitationMm: payload.current?.precipitation ?? null,
      observedAt: payload.current?.time ?? null,
    },
    days,
    hasWeatherDisruption: disruptedDates.length > 0,
    disruptedDates,
    note,
  };
}
