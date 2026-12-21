import { readLocalStorage, useLocalStorage } from '../hooks/use-local-storage';
import { english } from './en';

export type Locale = 'zh-CN' | 'en-US';
export type Message = keyof typeof english;
type Values = Record<string, string | number | null | undefined>;
type Translator = (message: Message, values?: Values) => string;

const storageKey = 'bms:locale';
const normalize = (value: unknown): Locale => value === 'en-US' ? 'en-US' : 'zh-CN';

export function useLanguage() {
  const [locale, setLocale] = useLocalStorage<Locale>(storageKey, 'zh-CN');
  return [normalize(locale), setLocale] as const;
}

function translator(locale: Locale): Translator {
  return (message, values) => {
    const text = locale === 'en-US' ? english[message] : message;
    if (!values) return text;
    return text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
  };
}

const translators = { 'zh-CN': translator('zh-CN'), 'en-US': translator('en-US') };

export function useTranslation() {
  const [locale] = useLanguage();
  return translators[locale];
}

/** Non-React formatters and API error handlers use the same preference as the UI. */
export function getLocale(): Locale {
  return normalize(readLocalStorage(storageKey, 'zh-CN'));
}

export const translate: Translator = (message, values) => translators[getLocale()](message, values);
