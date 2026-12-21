import "server-only";
import { recordRun } from "@/lib/service-runs";

export type WeatherCondition = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm";

export type Weather = {
  location: string;
  fetchedAt: string;
  current: { temperature: number; feelsLike: number; humidity: number; wind: number; gusts: number; code: number; condition: WeatherCondition; label: string; isDay: boolean; uv: number | null; rainChance: number | null };
  today: { min: number; max: number; sunrise: string; sunset: string; daylightMinutes: number };
  hourly: Array<{ time: string; hour: string; temperature: number; rainChance: number; precipitation: number; code: number; condition: WeatherCondition; isDay: boolean }>;
  daily: Array<{ date: string; min: number; max: number; code: number; condition: WeatherCondition; label: string; rainChance: number; precipitation: number; uv: number }>;
};

/** Codes météo WMO utilisés par Open-Meteo. */
export function describeCode(code: number): { condition: WeatherCondition; label: string } {
  if (code === 0) return { condition: "clear", label: "Ciel dégagé" };
  if (code === 1) return { condition: "clear", label: "Peu nuageux" };
  if (code === 2) return { condition: "partly", label: "Partiellement nuageux" };
  if (code === 3) return { condition: "cloudy", label: "Couvert" };
  if (code === 45 || code === 48) return { condition: "fog", label: "Brouillard" };
  if (code >= 51 && code <= 57) return { condition: "rain", label: "Bruine" };
  if (code >= 61 && code <= 67) return { condition: "rain", label: code >= 65 ? "Forte pluie" : "Pluie" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { condition: "snow", label: "Neige" };
  if (code >= 80 && code <= 82) return { condition: "rain", label: "Averses" };
  if (code >= 95) return { condition: "storm", label: "Orage" };
  return { condition: "cloudy", label: "Variable" };
}

type Api = {
  current: Record<string, number | string>;
  hourly: Record<string, Array<number | string>>;
  daily: Record<string, Array<number | string>>;
};

let cache: { key: string; at: number; value: Weather } | null = null;
const TTL = 10 * 60_000;

export function weatherLocation() {
  return {
    name: process.env.DAILY_LOCATION_NAME || "Paris",
    lat: Number(process.env.DAILY_LOCATION_LAT || 48.8566),
    lon: Number(process.env.DAILY_LOCATION_LON || 2.3522),
  };
}

/** Prévisions Open-Meteo (gratuit, sans clé). Retourne null si le service est indisponible : jamais de valeur inventée. */
export async function getWeather(): Promise<Weather | null> {
  if (process.env.DAILY_DISABLE_LIVE === "1") return null;
  const loc = weatherLocation();
  const key = `${loc.lat},${loc.lon}`;
  if (cache && cache.key === key && Date.now() - cache.at < TTL) return cache.value;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_gusts_10m" +
    "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day,uv_index" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,daylight_duration" +
    "&timezone=Europe%2FParis&forecast_days=7";
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      void recordRun("weather", false, { error: `Open-Meteo a répondu ${res.status}` });
      return cache?.key === key ? cache.value : null;
    }
    const api = (await res.json()) as Api;
    const num = (v: unknown) => (typeof v === "number" ? v : Number(v));
    const nowKey = String(api.current.time).slice(0, 13);
    const start = Math.max(0, api.hourly.time.findIndex((t) => String(t).slice(0, 13) === nowKey));
    const hourly = api.hourly.time.slice(start, start + 24).map((t, i) => {
      const idx = start + i;
      const code = num(api.hourly.weather_code[idx]);
      return {
        time: String(t),
        hour: `${String(t).slice(11, 13)} h`,
        temperature: Math.round(num(api.hourly.temperature_2m[idx]) * 10) / 10,
        rainChance: num(api.hourly.precipitation_probability[idx]) || 0,
        precipitation: num(api.hourly.precipitation[idx]) || 0,
        code,
        condition: describeCode(code).condition,
        isDay: num(api.hourly.is_day[idx]) === 1,
      };
    });
    const daily = api.daily.time.map((d, i) => {
      const code = num(api.daily.weather_code[i]);
      return {
        date: String(d),
        min: Math.round(num(api.daily.temperature_2m_min[i])),
        max: Math.round(num(api.daily.temperature_2m_max[i])),
        code,
        ...describeCode(code),
        rainChance: num(api.daily.precipitation_probability_max[i]) || 0,
        precipitation: num(api.daily.precipitation_sum[i]) || 0,
        uv: num(api.daily.uv_index_max[i]) || 0,
      };
    });
    const code = num(api.current.weather_code);
    const value: Weather = {
      location: loc.name,
      fetchedAt: new Date().toISOString(),
      current: {
        temperature: Math.round(num(api.current.temperature_2m)),
        feelsLike: Math.round(num(api.current.apparent_temperature)),
        humidity: num(api.current.relative_humidity_2m),
        wind: Math.round(num(api.current.wind_speed_10m)),
        gusts: Math.round(num(api.current.wind_gusts_10m)),
        code,
        ...describeCode(code),
        isDay: num(api.current.is_day) === 1,
        uv: api.hourly.uv_index ? num(api.hourly.uv_index[start]) : null,
        rainChance: hourly[0]?.rainChance ?? null,
      },
      today: {
        min: daily[0].min,
        max: daily[0].max,
        sunrise: String(api.daily.sunrise[0]),
        sunset: String(api.daily.sunset[0]),
        daylightMinutes: Math.round(num(api.daily.daylight_duration[0]) / 60),
      },
      hourly,
      daily,
    };
    cache = { key, at: Date.now(), value };
    void recordRun("weather", true);
    return value;
  } catch (error) {
    void recordRun("weather", false, { error: error instanceof Error && error.name === "TimeoutError" ? "Open-Meteo ne répond pas (délai dépassé)" : error });
    return cache?.key === key ? cache.value : null;
  }
}
