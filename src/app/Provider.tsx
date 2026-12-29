"use client";
import {
  createContext,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react";

export type CardSize = "small" | "medium" | "large";
export type GridDensity = "compact" | "comfortable" | "spacious";

export interface UserSettings {
  cardSize: CardSize;
  gridDensity: GridDensity;
  showAiringTime: boolean;
  showEpisodeProgress: boolean;
}

const defaultSettings: UserSettings = {
  cardSize: "medium",
  gridDensity: "comfortable",
  showAiringTime: true,
  showEpisodeProgress: true,
};

export const SettingsContext = createContext<{
  settings: UserSettings;
  updateSettings: (updates: Partial<UserSettings>) => void;
}>({
  settings: defaultSettings,
  updateSettings: () => {},
});

const SETTINGS_KEY = "animetrove-settings";
const SETTINGS_EVENT = "animetrove-settings-change";

// Settings live in localStorage; useSyncExternalStore reads them without a
// setState-in-effect, and the server snapshot (null) renders the defaults.
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SETTINGS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SETTINGS_EVENT, onChange);
  };
}

function parseSettings(raw: string | null): UserSettings {
  if (!raw) return defaultSettings;
  try {
    return { ...defaultSettings, ...JSON.parse(raw) };
  } catch {
    return defaultSettings;
  }
}

export default function Provider({ children }: { children: React.ReactNode }) {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(SETTINGS_KEY),
    () => null,
  );
  const settings = useMemo(() => parseSettings(raw), [raw]);

  const updateSettings = useCallback((updates: Partial<UserSettings>) => {
    const next = {
      ...parseSettings(localStorage.getItem(SETTINGS_KEY)),
      ...updates,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(SETTINGS_EVENT));
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}
