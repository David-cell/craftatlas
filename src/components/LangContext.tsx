'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';

type Lang = 'zh' | 'en';

interface LangContextType {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggle: () => void;
  t: (zh: string, en: string) => string;
}

const LangContext = createContext<LangContextType>({
  lang: 'zh',
  setLang: () => {},
  toggle: () => {},
  t: (zh) => zh,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('zh');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('craftatlas-lang') as Lang | null;
      if (stored === 'en' || stored === 'zh') {
        setLangState(stored);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem('craftatlas-lang', lang); } catch {}
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const toggle = useCallback(() => setLangState((prev) => (prev === 'zh' ? 'en' : 'zh')), []);
  const t = useCallback((zh: string, en: string) => (lang === 'zh' ? zh : en), [lang]);

  return (
    <LangContext.Provider value={{ lang, setLang, toggle, t }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
