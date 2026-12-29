import { z } from "zod";

/** Lit la météo du jour d'une ville : une phrase prête à lire, ou `null` quand la ville est inconnue. */
export type WeatherReader = (city: string) => Promise<string | null>;

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

/** Le point du matin ne doit pas attendre une météo lente : sans elle, il part sans. */
const TIMEOUT_MS = 4_000;

const geocodingSchema = z.object({
  results: z
    .array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number() }))
    .optional(),
});

const forecastSchema = z.object({
  daily: z.object({
    weather_code: z.array(z.number()).min(1),
    temperature_2m_min: z.array(z.number()).min(1),
    temperature_2m_max: z.array(z.number()).min(1),
    precipitation_probability_max: z.array(z.number().nullable()).optional(),
  }),
});

/** Codes météo WMO, regroupés en une expression courte. */
export function weatherLabel(code: number): string {
  if (code === 0) return "ciel dégagé";
  if (code === 1) return "plutôt dégagé";
  if (code === 2) return "nuageux par moments";
  if (code === 3) return "couvert";
  if (code === 45 || code === 48) return "brouillard";
  if (code >= 51 && code <= 57) return "bruine";
  if (code >= 61 && code <= 67) return "pluie";
  if (code >= 71 && code <= 77) return "neige";
  if (code >= 80 && code <= 82) return "averses";
  if (code === 85 || code === 86) return "averses de neige";
  if (code >= 95) return "orage";
  return "temps variable";
}

/** « Météo à Lyon : couvert, de 4° à 9°, 70 % de risque de pluie. » */
export function describeWeather(
  place: string,
  day: { code: number; min: number; max: number; rainChance: number | null },
): string {
  const rain =
    day.rainChance !== null && day.rainChance >= 30
      ? `, ${Math.round(day.rainChance)} % de risque de précipitations`
      : "";
  return `Météo à ${place} : ${weatherLabel(day.code)}, de ${Math.round(day.min)}° à ${Math.round(day.max)}°${rain}.`;
}

/**
 * Open-Meteo : gratuit, sans clé. Seul le nom de la ville part chez eux — rien d'autre sur la
 * personne. La ville est cherchée d'abord (géocodage), puis la prévision du jour à ses coordonnées.
 */
export function createWeatherReader(fetchFn: typeof fetch = fetch): WeatherReader {
  async function getJson(url: URL): Promise<unknown> {
    const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Open-Meteo a répondu ${response.status}`);
    return response.json();
  }

  return async (city) => {
    const search = new URL(GEOCODING_URL);
    search.searchParams.set("name", city);
    search.searchParams.set("count", "1");
    search.searchParams.set("language", "fr");
    const place = geocodingSchema.parse(await getJson(search)).results?.[0];
    if (!place) return null;

    const forecast = new URL(FORECAST_URL);
    forecast.searchParams.set("latitude", String(place.latitude));
    forecast.searchParams.set("longitude", String(place.longitude));
    forecast.searchParams.set(
      "daily",
      "weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max",
    );
    forecast.searchParams.set("timezone", "auto");
    forecast.searchParams.set("forecast_days", "1");
    const { daily } = forecastSchema.parse(await getJson(forecast));

    const code = daily.weather_code[0];
    const min = daily.temperature_2m_min[0];
    const max = daily.temperature_2m_max[0];
    if (code === undefined || min === undefined || max === undefined) return null;
    return describeWeather(place.name, {
      code,
      min,
      max,
      rainChance: daily.precipitation_probability_max?.[0] ?? null,
    });
  };
}
