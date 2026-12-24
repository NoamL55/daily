import { createElement } from "react";
import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import { ChartEngine } from "@/components/charts/ChartEngine";
import type { Chart } from "@/lib/schema/briefing";
import type { Weather, WeatherCondition } from "@/lib/services/weather";
import { formatDuration } from "@/lib/time";

export function weatherIcon(condition: WeatherCondition, isDay = true): LucideIcon {
  switch (condition) {
    case "clear": return isDay ? Sun : Moon;
    case "partly": return isDay ? CloudSun : CloudMoon;
    case "cloudy": return Cloud;
    case "fog": return CloudFog;
    case "rain": return CloudRain;
    case "snow": return CloudSnow;
    case "storm": return CloudLightning;
  }
}

/** Ambiance visuelle selon le temps qu'il fait : soleil, nuages, pluie, neige, nuit, orage. */
export function weatherBackdrop(condition: WeatherCondition, isDay: boolean): string {
  if (!isDay) return condition === "clear" || condition === "partly" ? "linear-gradient(165deg, #0b1445 0%, #1b1f6b 45%, #3a2a7a 100%)" : "linear-gradient(165deg, #10142c 0%, #232845 60%, #2d3350 100%)";
  switch (condition) {
    case "clear": return "linear-gradient(165deg, #1479ff 0%, #35a8ff 50%, #ffc857 130%)";
    case "partly": return "linear-gradient(165deg, #2a78d8 0%, #63a9e8 55%, #b8c9dc 110%)";
    case "cloudy": case "fog": return "linear-gradient(165deg, #48566b 0%, #6d7b90 55%, #9aa6b6 110%)";
    case "rain": return "linear-gradient(165deg, #1e3350 0%, #33557d 55%, #557a9e 110%)";
    case "snow": return "linear-gradient(165deg, #6f8fb4 0%, #a9c0da 55%, #e2ecf6 110%)";
    case "storm": return "linear-gradient(165deg, #1a1630 0%, #3a2f63 55%, #6a5a3a 120%)";
  }
}

export function WeatherIcon({ condition, isDay = true, size = 24, className }: { condition: WeatherCondition; isDay?: boolean; size?: number; className?: string }) {
  return createElement(weatherIcon(condition, isDay), { size, className, "aria-hidden": true });
}

const OPEN_METEO = { name: "Open-Meteo", url: "https://open-meteo.com/" };

export function hourlyTemperatureChart(w: Weather): Chart {
  return { id: "meteo-temp", type: "area", title: "Températures heure par heure", unit: "°C", xKey: "hour", series: [{ key: "temperature", label: "Température" }], data: w.hourly.map((h) => ({ hour: h.hour, temperature: h.temperature })), source: OPEN_METEO, asOf: new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(w.fetchedAt)) };
}
export function precipitationChart(w: Weather): Chart {
  return { id: "meteo-pluie", type: "bar", title: "Précipitations prévues", description: "Cumul horaire sur les 24 prochaines heures.", unit: "mm", xKey: "hour", series: [{ key: "precipitation", label: "Pluie", color: "var(--info)" }], data: w.hourly.map((h) => ({ hour: h.hour, precipitation: h.precipitation })), source: OPEN_METEO, asOf: w.daily[0].date };
}
export function minMaxChart(w: Weather): Chart {
  const day = (d: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  return { id: "meteo-minmax", type: "line", title: "Minimales et maximales sur sept jours", unit: "°C", xKey: "jour", series: [{ key: "max", label: "Maximale", color: "#ff8a4c" }, { key: "min", label: "Minimale", color: "var(--info)" }], data: w.daily.map((d) => ({ jour: day(d.date), max: d.max, min: d.min })), source: OPEN_METEO, asOf: w.daily[0].date };
}

export function WeatherCharts({ weather }: { weather: Weather }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <ChartEngine chart={hourlyTemperatureChart(weather)} />
      <ChartEngine chart={precipitationChart(weather)} />
      <div className="lg:col-span-2"><ChartEngine chart={minMaxChart(weather)} height={230} /></div>
    </div>
  );
}

/** Bandeau horaire défilant, à la manière d'une application météo. */
export function HourlyStrip({ weather, count = 24 }: { weather: Weather; count?: number }) {
  return (
    <ul className="scroll-x no-scrollbar -mx-1 flex gap-1 px-1" aria-label="Prévisions heure par heure">
      {weather.hourly.slice(0, count).map((h, i) => (
        <li key={h.time} className="flex w-[54px] flex-none flex-col items-center gap-1.5 rounded-2xl py-2 text-[13px]">
          <span className="text-fg2">{i === 0 ? "Maint." : h.hour}</span>
          <WeatherIcon condition={h.condition} isDay={h.isDay} size={20} />
          <span className="num text-[11.5px]" style={{ color: h.rainChance >= 30 ? "var(--info)" : "transparent" }} aria-hidden={h.rainChance < 30}>{h.rainChance} %</span>
          <span className="num font-semibold">{Math.round(h.temperature)}°</span>
        </li>
      ))}
    </ul>
  );
}

/** Prévisions sur sept jours avec la barre d'amplitude min–max. */
export function WeekForecast({ weather }: { weather: Weather }) {
  const lo = Math.min(...weather.daily.map((d) => d.min));
  const hi = Math.max(...weather.daily.map((d) => d.max));
  const span = Math.max(1, hi - lo);
  return (
    <ul className="divide-y divide-line">
      {weather.daily.map((d, i) => (
        <li key={d.date} className="flex items-center gap-3 py-2.5 text-[14.5px]">
          <span className="w-[72px] flex-none inline-block first-letter:uppercase">{i === 0 ? "Aujourd'hui" : new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${d.date}T12:00:00Z`))}</span>
          <span className="flex w-[52px] flex-none items-center gap-1"><WeatherIcon condition={d.condition} size={19} />{d.rainChance >= 30 ? <span className="num text-[11.5px] text-info">{d.rainChance}%</span> : null}</span>
          <span className="num w-7 flex-none text-right text-fg3">{d.min}°</span>
          <span className="relative h-[5px] flex-1 rounded-full bg-fill2" aria-hidden>
            <span className="absolute inset-y-0 rounded-full" style={{ left: `${((d.min - lo) / span) * 100}%`, right: `${((hi - d.max) / span) * 100}%`, background: "linear-gradient(90deg, #5ac8fa, #ffd60a, #ff9f0a)" }} />
          </span>
          <span className="num w-7 flex-none font-semibold">{d.max}°</span>
        </li>
      ))}
    </ul>
  );
}

/** Course du soleil : arc du lever au coucher, avec la position actuelle. */
export function DaylightArc({ weather }: { weather: Weather }) {
  const sunrise = Date.parse(`${weather.today.sunrise}:00+01:00`);
  const hhmm = (iso: string) => iso.slice(11, 16);
  const toMin = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
  const rise = toMin(weather.today.sunrise);
  const set = toMin(weather.today.sunset);
  const nowParts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":").map(Number);
  const now = (nowParts[0] % 24) * 60 + nowParts[1];
  const t = Math.min(1, Math.max(0, (now - rise) / Math.max(1, set - rise)));
  const up = now >= rise && now <= set && !Number.isNaN(sunrise);
  const angle = Math.PI * (1 - t);
  const cx = 150 + 120 * Math.cos(angle);
  const cy = 130 - 105 * Math.sin(angle);
  return (
    <figure>
      <svg viewBox="0 0 300 150" className="w-full" role="img" aria-label={`Durée du jour : ${formatDuration(weather.today.daylightMinutes)}. Lever à ${hhmm(weather.today.sunrise)}, coucher à ${hhmm(weather.today.sunset)}.`}>
        <defs><linearGradient id="arc" x1="0" x2="1"><stop offset="0" stopColor="#ff9f0a" /><stop offset=".5" stopColor="#ffd60a" /><stop offset="1" stopColor="#ff6b3d" /></linearGradient></defs>
        <path d="M30 130 A120 105 0 0 1 270 130" fill="none" stroke="var(--line)" strokeWidth="2" strokeDasharray="3 6" />
        <path d="M30 130 A120 105 0 0 1 270 130" fill="none" stroke="url(#arc)" strokeWidth="3" strokeLinecap="round" pathLength={1} strokeDasharray={`${t} 1`} />
        <line x1="10" y1="130" x2="290" y2="130" stroke="var(--line)" strokeWidth="1.5" />
        {up ? <><circle cx={cx} cy={cy} r="13" fill="#ffd60a" opacity=".25" /><circle cx={cx} cy={cy} r="7" fill="#ffd60a" /></> : null}
      </svg>
      <figcaption className="-mt-1 flex items-center justify-between text-[13px]">
        <span className="inline-flex items-center gap-1.5"><Sunrise size={15} className="text-fg3" aria-hidden /><span className="num font-semibold">{hhmm(weather.today.sunrise)}</span></span>
        <span className="text-fg2">{formatDuration(weather.today.daylightMinutes)} de jour</span>
        <span className="inline-flex items-center gap-1.5"><span className="num font-semibold">{hhmm(weather.today.sunset)}</span><Sunset size={15} className="text-fg3" aria-hidden /></span>
      </figcaption>
    </figure>
  );
}
