import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  AppLanguage,
  LanguageSettings,
  NameDisplayPreference,
  ReportLanguageMode,
  SocietySettings,
  TypingLanguageMode,
} from '../types/paccs';
import { useAuth } from './AuthContext';
import { translateKey } from '../i18n/translations';
import { formatBilingualName } from '../utils/tanglishTransliterator';

export const DEFAULT_LANGUAGE_SETTINGS: LanguageSettings = {
  defaultLanguage: 'en',
  defaultTypingLanguage: 'tanglish',
  defaultNameDisplayFormat: 'both',
  defaultReportLanguage: 'bilingual',
  enableTanglish: true,
  enableBilingualDropdowns: true,
};

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  typingMode: TypingLanguageMode;
  setTypingMode: (mode: TypingLanguageMode) => void;
  nameDisplay: NameDisplayPreference;
  setNameDisplay: (pref: NameDisplayPreference) => void;
  reportLanguage: ReportLanguageMode;
  setReportLanguage: (mode: ReportLanguageMode) => void;
  languageSettings: LanguageSettings;
  tanglishEnabled: boolean;
  bilingualEnabled: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  formatName: (en?: string | null, ta?: string | null) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  setLanguage: () => {},
  typingMode: 'tanglish',
  setTypingMode: () => {},
  nameDisplay: 'both',
  setNameDisplay: () => {},
  reportLanguage: 'bilingual',
  setReportLanguage: () => {},
  languageSettings: DEFAULT_LANGUAGE_SETTINGS,
  tanglishEnabled: true,
  bilingualEnabled: true,
  t: (key) => key,
  formatName: (en, ta) => en || ta || '—',
});

export function useLanguage() {
  return useContext(LanguageContext);
}

const STORAGE_KEY_LANG = 'paccs_ui_lang';
const STORAGE_KEY_TYPING = 'paccs_typing_mode';
const STORAGE_KEY_NAME_DISP = 'paccs_name_display';
const STORAGE_KEY_REPORT_LANG = 'paccs_report_lang';

function readStorage<T extends string>(key: string, allowed: readonly T[]): T | null {
  try {
    const val = localStorage.getItem(key) as T | null;
    if (val && allowed.includes(val)) return val;
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeStorage(key: string, val: string) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // Ignore storage write errors
  }
}

export function LanguageProvider({
  children,
  society,
}: {
  children: React.ReactNode;
  society: SocietySettings | null;
}) {
  const { profile } = useAuth();

  const languageSettings = useMemo<LanguageSettings>(
    () => ({
      ...DEFAULT_LANGUAGE_SETTINGS,
      ...(society?.languageSettings || {}),
    }),
    [society?.languageSettings]
  );

  const [language, setLanguageState] = useState<AppLanguage>(
    () => readStorage<AppLanguage>(STORAGE_KEY_LANG, ['en', 'ta', 'tanglish']) || 'en'
  );
  const [typingMode, setTypingModeState] = useState<TypingLanguageMode>(
    () => readStorage<TypingLanguageMode>(STORAGE_KEY_TYPING, ['en', 'ta', 'tanglish']) || 'tanglish'
  );
  const [nameDisplay, setNameDisplayState] = useState<NameDisplayPreference>(
    () => readStorage<NameDisplayPreference>(STORAGE_KEY_NAME_DISP, ['ta', 'en', 'both']) || 'both'
  );
  const [reportLanguage, setReportLanguageState] = useState<ReportLanguageMode>(
    () => readStorage<ReportLanguageMode>(STORAGE_KEY_REPORT_LANG, ['en', 'ta', 'bilingual']) || 'bilingual'
  );

  // Sync user's persisted profile preferences on sign-in or profile load,
  // falling back to society defaults if user has never chosen a preference.
  useEffect(() => {
    const userLangKey = profile?.uid ? `${STORAGE_KEY_LANG}_${profile.uid}` : STORAGE_KEY_LANG;
    const storedUserLang = readStorage<AppLanguage>(userLangKey, ['en', 'ta', 'tanglish']);

    if (profile?.preferredLanguage) {
      setLanguageState(profile.preferredLanguage);
      writeStorage(userLangKey, profile.preferredLanguage);
      writeStorage(STORAGE_KEY_LANG, profile.preferredLanguage);
    } else if (storedUserLang) {
      setLanguageState(storedUserLang);
    } else if (society?.languageSettings?.defaultLanguage) {
      setLanguageState(society.languageSettings.defaultLanguage);
    }

    if (profile?.preferredTypingMode) {
      setTypingModeState(profile.preferredTypingMode);
    } else if (society?.languageSettings?.defaultTypingLanguage) {
      setTypingModeState(society.languageSettings.defaultTypingLanguage);
    }

    if (profile?.preferredNameDisplay) {
      setNameDisplayState(profile.preferredNameDisplay);
    } else if (society?.languageSettings?.defaultNameDisplayFormat) {
      setNameDisplayState(society.languageSettings.defaultNameDisplayFormat);
    }

    if (profile?.preferredReportLanguage) {
      setReportLanguageState(profile.preferredReportLanguage);
    } else if (society?.languageSettings?.defaultReportLanguage) {
      setReportLanguageState(society.languageSettings.defaultReportLanguage);
    }
  }, [
    profile?.uid,
    profile?.preferredLanguage,
    profile?.preferredTypingMode,
    profile?.preferredNameDisplay,
    profile?.preferredReportLanguage,
    society?.languageSettings,
  ]);

  useEffect(() => {
    document.documentElement.lang = language === 'ta' ? 'ta' : 'en';
  }, [language]);

  const persistUserPref = useCallback(
    async (patch: Record<string, string>) => {
      if (!profile?.uid) return;
      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          ...patch,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Non-blocking fallback (localStorage still keeps preference immediately)
      }
    },
    [profile?.uid]
  );

  const setLanguage = useCallback(
    (next: AppLanguage) => {
      setLanguageState(next);
      writeStorage(STORAGE_KEY_LANG, next);
      if (profile?.uid) {
        writeStorage(`${STORAGE_KEY_LANG}_${profile.uid}`, next);
      }
      void persistUserPref({ preferredLanguage: next });
    },
    [profile?.uid, persistUserPref]
  );

  const setTypingMode = useCallback(
    (next: TypingLanguageMode) => {
      setTypingModeState(next);
      writeStorage(STORAGE_KEY_TYPING, next);
      void persistUserPref({ preferredTypingMode: next });
    },
    [persistUserPref]
  );

  const setNameDisplay = useCallback(
    (next: NameDisplayPreference) => {
      setNameDisplayState(next);
      writeStorage(STORAGE_KEY_NAME_DISP, next);
      void persistUserPref({ preferredNameDisplay: next });
    },
    [persistUserPref]
  );

  const setReportLanguage = useCallback(
    (next: ReportLanguageMode) => {
      setReportLanguageState(next);
      writeStorage(STORAGE_KEY_REPORT_LANG, next);
      void persistUserPref({ preferredReportLanguage: next });
    },
    [persistUserPref]
  );

  const tanglishEnabled = languageSettings.enableTanglish ?? true;
  const bilingualEnabled = languageSettings.enableBilingualDropdowns ?? true;

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translateKey(language, key, vars),
    [language]
  );

  const formatName = useCallback(
    (en?: string | null, ta?: string | null) =>
      formatBilingualName({ en, ta, preference: nameDisplay }),
    [nameDisplay]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        typingMode: !tanglishEnabled && typingMode === 'tanglish' ? 'en' : typingMode,
        setTypingMode,
        nameDisplay,
        setNameDisplay,
        reportLanguage,
        setReportLanguage,
        languageSettings,
        tanglishEnabled,
        bilingualEnabled,
        t,
        formatName,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
