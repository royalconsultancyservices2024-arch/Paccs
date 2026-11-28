import React from 'react';
import { Globe } from 'lucide-react';
import { AppLanguage } from '../types/paccs';
import { useLanguage } from '../context/LanguageContext';

interface LanguageSelectorProps {
  compact?: boolean;
  className?: string;
}

const OPTIONS: { id: AppLanguage; label: string; title: string }[] = [
  { id: 'ta', label: 'தமிழ்', title: 'Tamil Interface' },
  { id: 'en', label: 'English', title: 'English Interface' },
  { id: 'tanglish', label: 'Tanglish', title: 'Tanglish Interface' },
];

export function LanguageSelector({ compact = false, className = '' }: LanguageSelectorProps) {
  const { language, setLanguage } = useLanguage();

  return (
    <div
      className={`inline-flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-0.5 shrink-0 ${className}`}
      role="group"
      aria-label="Interface Language"
    >
      {!compact && <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5 hidden sm:block" />}
      {OPTIONS.map((opt) => {
        const active = language === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.title}
            onClick={() => setLanguage(opt.id)}
            className={`rounded-md font-medium transition-colors whitespace-nowrap ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
            } ${
              active
                ? 'bg-emerald-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
