// Preferencias de lo que la app hace en internet por su cuenta (sin que el usuario lo pida).
// Todo lo demás (galería, login, nube) sólo se conecta cuando el usuario lo usa.

const KEYS = { updates: "og.online.updates", suggest: "og.online.suggest" } as const;
export type OnlinePref = keyof typeof KEYS;

export function online(k: OnlinePref): boolean {
  return localStorage.getItem(KEYS[k]) !== "off";
}

export function setOnline(k: OnlinePref, on: boolean) {
  if (on) localStorage.removeItem(KEYS[k]);
  else localStorage.setItem(KEYS[k], "off");
}

export const PRIVACY_URL = "https://github.com/Vguetz/GammaLibre/blob/main/PRIVACY.md";
