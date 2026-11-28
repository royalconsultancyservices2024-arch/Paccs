import React, { useState } from 'react';
import { ShieldCheck, LogIn, Clock, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageSelector } from './LanguageSelector';

export function LoginView() {
  const { signInWithGoogle, authError } = useAuth();
  const { t } = useLanguage();
  const [imgError, setImgError] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Institutional Visual Panel */}
      <div className="relative lg:w-1/2 min-h-[320px] lg:min-h-screen bg-emerald-950 overflow-hidden flex flex-col justify-between p-8 lg:p-12 text-white">
        {!imgError && (
          <img
            src="/src/assets/images/paccs_login_agriculture_1795864652496.jpg"
            alt="Irrigated agricultural paddy fields serving cooperative society members"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/95 via-emerald-950/60 to-emerald-950/50" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-emerald-200" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M12 3L3 8v13h18V8l-9-5z" />
              <path d="M9 21V12h6v9" />
              <path d="M12 7v2" />
            </svg>
          </div>
          <div>
            <p className="text-xs font-medium tracking-wider uppercase text-emerald-200">
              {t('app.societyFallback')}
            </p>
            <h1 className="text-xl font-bold tracking-tight text-white">
              {t('auth.loginHeading')}
            </h1>
          </div>
        </div>

        <div className="relative z-10 max-w-lg space-y-4 mt-12">
          <h2 className="text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
            {t('app.subtitle')}
          </h2>
          <p className="text-sm text-emerald-100/90 leading-relaxed">
            {t('auth.loginSubheading')}
          </p>
          <div className="pt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-emerald-200">
            <span>{t('nav.members')} &amp; {t('nav.landRecords')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('nav.scaleOfFinance')}</span>
            <span aria-hidden="true">·</span>
            <span>{t('nav.loanSanction')} &amp; {t('nav.loanIssue')}</span>
          </div>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:w-1/2 flex flex-col justify-between p-8 lg:p-16 bg-white">
        <div className="flex justify-end">
          <LanguageSelector />
        </div>

        <div className="w-full max-w-md mx-auto space-y-8 my-auto py-8">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              {t('auth.loginHeading')}
            </h2>
            <p className="text-sm text-slate-600">
              {t('auth.accessGuide')}
            </p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {authError}
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              <LogIn className="w-4 h-4" />
              {t('auth.signIn')}
            </button>
          </div>

          <div className="border-t border-slate-200 pt-6 space-y-3 text-xs text-slate-500">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
              <p>{t('auth.accessGuide')}</p>
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-400 text-center">
          {t('app.workspace')}
        </div>
      </div>
    </div>
  );
}

export function PendingActivationView() {
  const { profile, signOut } = useAuth();
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 gap-4">
      <LanguageSelector />
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5 text-center">
        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-slate-900">{t('auth.pendingTitle')}</h2>
          <p className="text-sm text-slate-600">
            <span className="font-mono text-slate-800">{profile?.email}</span> — <strong>{profile?.role} / {profile?.status}</strong>
          </p>
          <p className="text-xs text-slate-500 pt-1">
            {t('auth.pendingDesc')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          <LogOut className="w-4 h-4" />
          {t('auth.signOut')}
        </button>
      </div>
    </div>
  );
}
