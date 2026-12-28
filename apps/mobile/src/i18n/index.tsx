import { LanguageCode } from '@daybook/domain';
import React, { createContext, useContext, useMemo, useState } from 'react';
import { FontWeightName, getFontFamily } from '../theme/tokens';
import { en } from './en';
import { te } from './te';

const dictionaries = { en, te } as const;

type Dict = typeof en | typeof te;

interface I18nContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: Dict;
  font: (weight?: FontWeightName) => string;
  interpolate: (template: string, params: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function interpolate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : '',
  );
}

export function I18nProvider({
  children,
  initialLanguage = 'en',
}: {
  children: React.ReactNode;
  initialLanguage?: LanguageCode;
}) {
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      setLanguage,
      t: dictionaries[language],
      font: (weight = 'regular') => getFontFamily(language, weight),
      interpolate,
    }),
    [language],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
