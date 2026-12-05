import { useEffect, useState } from 'react';

export type Theme = 'light' | 'system' | 'dark';

const KEY = 'theme';
const media = matchMedia('(prefers-color-scheme: dark)');

const read = (): Theme => {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
};

const persist = (theme: Theme) => {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    return;
  }
};

const apply = (theme: Theme) =>
  document.documentElement.classList.toggle(
    'dark',
    theme === 'dark' || (theme === 'system' && media.matches),
  );

export function useTheme() {
  const [theme, setTheme] = useState(read);
  useEffect(() => {
    apply(theme);
    persist(theme);
    if (theme !== 'system') return;
    const onChange = () => apply('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);
  return [theme, setTheme] as const;
}
