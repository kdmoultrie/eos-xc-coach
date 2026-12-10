'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

// Appearance preference only. It is a local display setting, never an authorization (CTP-006).
export const THEME_KEY = 'eef-theme';
export type ThemeChoice = 'system' | 'light' | 'dark';

/** Runs in <head> before first paint so a saved dark preference never flashes light. */
export const THEME_PREPAINT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}})();`;

function readChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

interface ThemeState {
  choice: ThemeChoice;
  dark: boolean;
  setChoice: (c: ThemeChoice) => void;
}
const ThemeContext = createContext<ThemeState>({ choice: 'system', dark: false, setChoice: () => {} });
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>('system');
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setChoiceState(readChoice());
  }, []);

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const d = choice === 'dark' || (choice === 'system' && media.matches);
      setDark(d);
      document.documentElement.dataset.theme = d ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [choice]);

  const setChoice = (c: ThemeChoice) => {
    setChoiceState(c);
    try {
      localStorage.setItem(THEME_KEY, c);
    } catch {
      // Storage unavailable (private mode or policy): the choice still applies for this visit.
    }
  };

  return <ThemeContext.Provider value={{ choice, dark, setChoice }}>{children}</ThemeContext.Provider>;
}

/** Chart colours that follow the active theme. */
export function useChartColors() {
  const { dark } = useTheme();
  return {
    dark,
    ink: dark ? '#9db2c3' : '#526575',
    line: dark ? '#22405a' : '#dce3ea',
    accent: dark ? '#47d5bd' : '#07746f',
    /** Boys, Girls series colours (graphics need 3:1 against the surface in each theme). */
    series: dark ? ['#38bdf8', '#a78bfa'] : ['#0369a1', '#6d28d9'],
  };
}
