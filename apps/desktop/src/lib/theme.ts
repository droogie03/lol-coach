export interface AccentTheme {
  id: string;
  label: string;
  color: string;
  preview: string; // tailwind bg class for the swatch
}

export const ACCENT_THEMES: AccentTheme[] = [
  { id: 'gold',   label: 'Dorado',  color: '#F59E0B', preview: 'bg-yellow-500' },
  { id: 'violet', label: 'Violeta', color: '#8B5CF6', preview: 'bg-violet-500' },
  { id: 'blue',   label: 'Azul',    color: '#3B82F6', preview: 'bg-blue-500'   },
  { id: 'green',  label: 'Verde',   color: '#22C55E', preview: 'bg-green-500'  },
  { id: 'red',    label: 'Rojo',    color: '#EF4444', preview: 'bg-red-500'    },
  { id: 'cyan',   label: 'Cian',    color: '#06B6D4', preview: 'bg-cyan-500'   },
];

const LS_KEY = 'accent-theme';

export function applyTheme(id: string): void {
  const theme = ACCENT_THEMES.find((t) => t.id === id) ?? ACCENT_THEMES[0]!;
  document.documentElement.style.setProperty('--color-accent', theme.color);
  localStorage.setItem(LS_KEY, id);
}

export function initTheme(): void {
  const saved = localStorage.getItem(LS_KEY) ?? 'gold';
  applyTheme(saved);
}

export function getCurrentThemeId(): string {
  return localStorage.getItem(LS_KEY) ?? 'gold';
}
