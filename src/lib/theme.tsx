import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark';
const Ctx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'light', toggle: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'));
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('theme', theme); } catch { /* ignore */ }
  }, [theme]);
  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);

/** "#4f46e5" -> "79 70 229" and a derived soft / strong shade so an enterprise's brand colour themes the whole UI */
export function applyBrand(hex?: string) {
  const root = document.documentElement.style;
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) { ['--brand', '--brand-soft', '--brand-strong', '--brand-fg'].forEach((k) => root.removeProperty(k)); return; }
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (c: number, w: number, t: number) => Math.round(c * (1 - t) + w * t);
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  root.setProperty('--brand', `${r} ${g} ${b}`);
  root.setProperty('--brand-soft', dark ? `${mix(r, 18, 0.82)} ${mix(g, 21, 0.82)} ${mix(b, 30, 0.82)}` : `${mix(r, 255, 0.9)} ${mix(g, 255, 0.9)} ${mix(b, 255, 0.9)}`);
  root.setProperty('--brand-strong', dark ? `${mix(r, 255, 0.4)} ${mix(g, 255, 0.4)} ${mix(b, 255, 0.4)}` : `${mix(r, 0, 0.35)} ${mix(g, 0, 0.35)} ${mix(b, 0, 0.35)}`);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  root.setProperty('--brand-fg', lum > 0.62 ? '15 23 42' : '255 255 255');
}
