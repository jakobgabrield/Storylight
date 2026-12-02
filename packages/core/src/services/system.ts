import { prisma } from "@storylight/database";
import type { Scope } from "../auth";

const ALLOWED_SOURCES = ["weather", "events"] as const;

async function requireSettings(scope: Scope) {
  const settings = await prisma.settings.findUnique({
    where: { familyId: scope.familyId },
  });

  if (!settings) {
    throw new Error("Family settings were not found.");
  }

  return settings;
}

export async function getSettings(scope: Scope) {
  const settings = await requireSettings(scope);

  return {
    enabledContextSources: settings.enabledContextSources,
    locationLabel: settings.locationLabel,
    latitude: settings.latitude,
    longitude: settings.longitude,
  };
}

export async function updateSettings(
  scope: Scope,
  input: {
    enabledContextSources: string[];
    locationLabel?: string;
    latitude?: number;
    longitude?: number;
  },
) {
  const unknown = input.enabledContextSources.filter(
    (source) => !ALLOWED_SOURCES.includes(source as (typeof ALLOWED_SOURCES)[number]),
  );

  if (unknown.length > 0) {
    throw new Error(`Unknown context source: ${unknown.join(", ")}. Use weather or events.`);
  }

  const settings = await prisma.settings.update({
    where: { familyId: scope.familyId },
    data: {
      enabledContextSources: input.enabledContextSources,
      locationLabel: input.locationLabel,
      latitude: input.latitude,
      longitude: input.longitude,
    },
  });

  return {
    enabledContextSources: settings.enabledContextSources,
    locationLabel: settings.locationLabel,
    latitude: settings.latitude,
    longitude: settings.longitude,
  };
}

function weatherPhrase(code: number) {
  if (code === 0) return "The sky is clear tonight.";
  if (code <= 3) return "The sky is cloudy tonight.";
  if (code === 45 || code === 48) return "It is foggy tonight.";
  if (code >= 51 && code <= 67) return "It is a rainy evening.";
  if (code >= 71 && code <= 77) return "There is snow outside tonight.";
  if (code >= 80 && code <= 82) return "There are rain showers tonight.";
  if (code >= 95) return "A storm is far away tonight. Inside is quiet.";
  return "The evening weather is gentle.";
}

export async function getWeatherContext(scope: Scope) {
  const settings = await requireSettings(scope);

  if (!settings.enabledContextSources.includes("weather")) {
    return { enabled: false, summary: "" };
  }

  if (settings.latitude == null || settings.longitude == null) {
    return { enabled: true, summary: "Weather is on, and no home location is saved yet." };
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(settings.latitude));
  url.searchParams.set("longitude", String(settings.longitude));
  url.searchParams.set("current", "weather_code");
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Weather lookup failed.");
  }

  const data = (await response.json()) as { current?: { weather_code?: number } };
  const code = data.current?.weather_code;

  if (typeof code !== "number") {
    throw new Error("Weather lookup returned no condition.");
  }

  return { enabled: true, summary: weatherPhrase(code) };
}

export async function getCurrentEventsContext(scope: Scope) {
  const settings = await requireSettings(scope);

  if (!settings.enabledContextSources.includes("events")) {
    return { enabled: false, summary: "" };
  }

  return {
    enabled: true,
    summary: "Nothing from the news belongs in tonight's story. Home is enough.",
  };
}

export async function getTodayContext(scope: Scope) {
  const [weather, events] = await Promise.all([
    getWeatherContext(scope),
    getCurrentEventsContext(scope),
  ]);
  const parts = [weather.summary, events.summary].filter(Boolean);

  return {
    weather,
    events,
    summary: parts.join(" ") || "No extra world context is turned on.",
  };
}

export async function systemContextSummary(scope: Scope) {
  const today = await getTodayContext(scope);
  return today.summary;
}
