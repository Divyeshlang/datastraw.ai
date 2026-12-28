import { defaults, settings, type Settings } from "../shared/settings";
const key = "aura.voice.v1";
export function readSettings() {
  try {
    return settings(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return defaults;
  }
}
export function saveSettings(value: Settings) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
