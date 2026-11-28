import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, X } from 'lucide-react';
import { TypingLanguageMode } from '../types/paccs';
import { useLanguage } from '../context/LanguageContext';
import { getTanglishContext } from '../utils/tanglishTransliterator';

const TAMIL_VOWELS = ['அ', 'ஆ', 'இ', 'ஈ', 'உ', 'ஊ', 'எ', 'ஏ', 'ஐ', 'ஒ', 'ஓ', 'ஔ', 'ஃ'];
const TAMIL_SIGNS = ['ா', 'ி', 'ீ', 'ு', 'ூ', 'ெ', 'ே', 'ை', 'ொ', 'ோ', 'ௌ', '்'];
const TAMIL_CONSONANTS = [
  'க', 'ங', 'ச', 'ஞ', 'ட', 'ண',
  'த', 'ந', 'ப', 'ம', 'ய', 'ர',
  'ல', 'வ', 'ழ', 'ள', 'ற', 'ன',
  'ஜ', 'ஷ', 'ஸ', 'ஹ', 'க்ஷ', 'ஸ்ரீ',
];

interface TypingModePillProps {
  mode: TypingLanguageMode;
  onChange: (m: TypingLanguageMode) => void;
  tanglishEnabled: boolean;
  showKeypadBtn?: boolean;
  keypadOpen?: boolean;
  onToggleKeypad?: () => void;
}

function TypingModePill({
  mode,
  onChange,
  tanglishEnabled,
  showKeypadBtn,
  keypadOpen,
  onToggleKeypad,
}: TypingModePillProps) {
  const { t } = useLanguage();
  return (
    <div className="inline-flex items-center gap-1">
      <div
        className="inline-flex items-center rounded border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-medium"
        role="group"
        aria-label={t('typing.mode')}
      >
        <button
          type="button"
          onClick={() => onChange('en')}
          className={`px-1.5 py-0.5 rounded transition-colors ${
            mode === 'en'
              ? 'bg-emerald-900 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
          title={t('typing.en')}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => onChange('ta')}
          className={`px-1.5 py-0.5 rounded transition-colors ${
            mode === 'ta'
              ? 'bg-emerald-900 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
          title={t('typing.ta')}
        >
          த
        </button>
        {tanglishEnabled && (
          <button
            type="button"
            onClick={() => onChange('tanglish')}
            className={`px-1.5 py-0.5 rounded transition-colors ${
              mode === 'tanglish'
                ? 'bg-emerald-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title={t('typing.tanglish')}
          >
            Tg
          </button>
        )}
      </div>
      {showKeypadBtn && mode === 'ta' && onToggleKeypad && (
        <button
          type="button"
          onClick={onToggleKeypad}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium ${
            keypadOpen
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
          title={t('typing.keypad')}
        >
          <Keyboard className="w-3 h-3" />
          <span className="hidden sm:inline">{t('typing.keypad')}</span>
        </button>
      )}
    </div>
  );
}

function TamilVirtualKeypad({
  onInsert,
  onBackspace,
  onClose,
}: {
  onInsert: (char: string) => void;
  onBackspace: () => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="mt-1.5 p-2.5 rounded-lg border border-slate-200 bg-white shadow-lg z-40 space-y-2 text-xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-1">
        <span className="text-[11px] font-semibold text-slate-700">{t('typing.keypad')}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onInsert(' ')}
            className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px]"
          >
            Space
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onBackspace}
            className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px]"
          >
            ⌫
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 text-slate-400 hover:text-slate-600"
            aria-label="Close keypad"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {TAMIL_VOWELS.map((ch) => (
          <button
            key={ch}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onInsert(ch)}
            className="w-7 h-7 rounded border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 font-medium text-slate-900"
          >
            {ch}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {TAMIL_SIGNS.map((ch) => (
          <button
            key={ch}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onInsert(ch)}
            className="w-7 h-7 rounded border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 font-medium text-emerald-950"
          >
            {ch === '்' ? 'க்' : `க${ch}`}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {TAMIL_CONSONANTS.map((ch) => (
          <button
            key={ch}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onInsert(ch)}
            className="min-w-[28px] px-1 h-7 rounded border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 font-medium text-slate-900"
          >
            {ch}
          </button>
        ))}
      </div>
    </div>
  );
}

interface CommonMultilingualProps {
  value: string;
  onValueChange: (val: string) => void;
  defaultTypingMode?: TypingLanguageMode;
  showTypingSwitcher?: boolean;
  label?: React.ReactNode;
  labelRight?: React.ReactNode;
  wrapperClassName?: string;
}

export type MultilingualInputProps = CommonMultilingualProps &
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>;

export function MultilingualInput({
  value,
  onValueChange,
  defaultTypingMode,
  showTypingSwitcher = true,
  label,
  labelRight,
  wrapperClassName = '',
  className = '',
  onKeyDown,
  ...rest
}: MultilingualInputProps) {
  const { typingMode: globalTypingMode, tanglishEnabled, t } = useLanguage();
  const [localMode, setLocalMode] = useState<TypingLanguageMode>(
    defaultTypingMode || globalTypingMode
  );
  const [dismissedToken, setDismissedToken] = useState<string>('');
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [caretPos, setCaretPos] = useState<number>(value.length);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!defaultTypingMode) {
      setLocalMode(globalTypingMode);
    }
  }, [globalTypingMode, defaultTypingMode]);

  const effectiveMode: TypingLanguageMode =
    !tanglishEnabled && localMode === 'tanglish' ? 'en' : localMode;

  const tanglishCtx = useMemo(() => {
    if (effectiveMode !== 'tanglish' || !focused) return null;
    const slice = value.slice(0, caretPos);
    // Avoid converting alphanumeric codes like KCC-001 or survey numbers like 125/1A
    const ctx = getTanglishContext(slice);
    if (!ctx) return null;
    const prefixChar = ctx.replaceStart > 0 ? slice[ctx.replaceStart - 1] : '';
    if (prefixChar && /[0-9/\-_]/.test(prefixChar)) return null;
    if (ctx.sourceToken === dismissedToken) return null;
    return ctx;
  }, [effectiveMode, focused, value, caretPos, dismissedToken]);

  const applyCandidate = (tamilText: string, appendSpace = false) => {
    if (!tanglishCtx) return;
    const before = value.slice(0, tanglishCtx.replaceStart);
    const after = value.slice(caretPos);
    const inserted = appendSpace ? `${tamilText} ` : tamilText;
    const nextVal = `${before}${inserted}${after}`;
    const nextCaret = before.length + inserted.length;
    onValueChange(nextVal);
    setDismissedToken('');
    setCaretPos(nextCaret);
    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleInsertChar = (ch: string) => {
    const start = inputRef.current?.selectionStart ?? value.length;
    const end = inputRef.current?.selectionEnd ?? value.length;
    const nextVal = value.slice(0, start) + ch + value.slice(end);
    const nextCaret = start + ch.length;
    onValueChange(nextVal);
    setCaretPos(nextCaret);
    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleKeypadBackspace = () => {
    const start = inputRef.current?.selectionStart ?? value.length;
    const end = inputRef.current?.selectionEnd ?? value.length;
    if (start !== end) {
      const nextVal = value.slice(0, start) + value.slice(end);
      onValueChange(nextVal);
      setCaretPos(start);
      return;
    }
    if (start > 0) {
      const nextVal = value.slice(0, start - 1) + value.slice(start);
      onValueChange(nextVal);
      setCaretPos(start - 1);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (effectiveMode === 'tanglish' && tanglishCtx && tanglishCtx.candidates.length > 0) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedToken(tanglishCtx.sourceToken);
        return;
      }
      if (e.key === ' ' || e.key === 'Tab') {
        e.preventDefault();
        applyCandidate(tanglishCtx.candidates[0], e.key === ' ');
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCandidate(tanglishCtx.candidates[0], false);
        return;
      }
      if (/^[1-5]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (tanglishCtx.candidates[idx]) {
          e.preventDefault();
          applyCandidate(tanglishCtx.candidates[idx], false);
          return;
        }
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className={`relative ${wrapperClassName}`}>
      {(label || showTypingSwitcher) && (
        <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
          <div className="text-xs font-medium text-slate-700">{label}</div>
          <div className="flex items-center gap-1.5">
            {labelRight}
            {showTypingSwitcher && (
              <TypingModePill
                mode={effectiveMode}
                onChange={(m) => {
                  setLocalMode(m);
                  if (m !== 'ta') setKeypadOpen(false);
                }}
                tanglishEnabled={tanglishEnabled}
                showKeypadBtn
                keypadOpen={keypadOpen}
                onToggleKeypad={() => setKeypadOpen((p) => !p)}
              />
            )}
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        value={value}
        onChange={(e) => {
          setDismissedToken('');
          setCaretPos(e.target.selectionStart ?? e.target.value.length);
          onValueChange(e.target.value);
        }}
        onSelect={(e) => setCaretPos((e.target as HTMLInputElement).selectionStart ?? value.length)}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setTimeout(() => setFocused(false), 160);
        }}
        onKeyDown={handleKeyDown}
        className={className}
        {...rest}
      />

      {tanglishCtx && tanglishCtx.candidates.length > 0 && (
        <div className="mt-1 p-1.5 rounded-lg border border-emerald-200 bg-white shadow-md flex flex-wrap items-center gap-1.5 z-30">
          <span className="text-[10px] font-medium text-slate-500 px-1">
            {t('typing.suggestions')}:
          </span>
          {tanglishCtx.candidates.map((cand, idx) => (
            <button
              key={`${cand}_${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyCandidate(cand, false);
              }}
              className={`px-2 py-0.5 rounded text-xs font-medium border transition-colors ${
                idx === 0
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
              }`}
            >
              <span className="opacity-70 mr-1 text-[10px]">{idx + 1}.</span>
              {cand}
            </button>
          ))}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setDismissedToken(tanglishCtx.sourceToken);
            }}
            className="ml-auto px-2 py-0.5 rounded text-[10px] text-slate-600 hover:bg-slate-100 border border-slate-200"
          >
            {t('typing.keepEnglish')} (Esc)
          </button>
        </div>
      )}

      {keypadOpen && effectiveMode === 'ta' && (
        <TamilVirtualKeypad
          onInsert={handleInsertChar}
          onBackspace={handleKeypadBackspace}
          onClose={() => setKeypadOpen(false)}
        />
      )}
    </div>
  );
}

export type MultilingualTextareaProps = CommonMultilingualProps &
  Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>;

export function MultilingualTextarea({
  value,
  onValueChange,
  defaultTypingMode,
  showTypingSwitcher = true,
  label,
  labelRight,
  wrapperClassName = '',
  className = '',
  onKeyDown,
  ...rest
}: MultilingualTextareaProps) {
  const { typingMode: globalTypingMode, tanglishEnabled, t } = useLanguage();
  const [localMode, setLocalMode] = useState<TypingLanguageMode>(
    defaultTypingMode || globalTypingMode
  );
  const [dismissedToken, setDismissedToken] = useState<string>('');
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [caretPos, setCaretPos] = useState<number>(value.length);
  const [focused, setFocused] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!defaultTypingMode) {
      setLocalMode(globalTypingMode);
    }
  }, [globalTypingMode, defaultTypingMode]);

  const effectiveMode: TypingLanguageMode =
    !tanglishEnabled && localMode === 'tanglish' ? 'en' : localMode;

  const tanglishCtx = useMemo(() => {
    if (effectiveMode !== 'tanglish' || !focused) return null;
    const slice = value.slice(0, caretPos);
    const ctx = getTanglishContext(slice);
    if (!ctx) return null;
    const prefixChar = ctx.replaceStart > 0 ? slice[ctx.replaceStart - 1] : '';
    if (prefixChar && /[0-9/\-_]/.test(prefixChar)) return null;
    if (ctx.sourceToken === dismissedToken) return null;
    return ctx;
  }, [effectiveMode, focused, value, caretPos, dismissedToken]);

  const applyCandidate = (tamilText: string, appendSpace = false) => {
    if (!tanglishCtx) return;
    const before = value.slice(0, tanglishCtx.replaceStart);
    const after = value.slice(caretPos);
    const inserted = appendSpace ? `${tamilText} ` : tamilText;
    const nextVal = `${before}${inserted}${after}`;
    const nextCaret = before.length + inserted.length;
    onValueChange(nextVal);
    setDismissedToken('');
    setCaretPos(nextCaret);
    requestAnimationFrame(() => {
      if (areaRef.current) {
        areaRef.current.focus();
        areaRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleInsertChar = (ch: string) => {
    const start = areaRef.current?.selectionStart ?? value.length;
    const end = areaRef.current?.selectionEnd ?? value.length;
    const nextVal = value.slice(0, start) + ch + value.slice(end);
    const nextCaret = start + ch.length;
    onValueChange(nextVal);
    setCaretPos(nextCaret);
    requestAnimationFrame(() => {
      if (areaRef.current) {
        areaRef.current.focus();
        areaRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleKeypadBackspace = () => {
    const start = areaRef.current?.selectionStart ?? value.length;
    const end = areaRef.current?.selectionEnd ?? value.length;
    if (start !== end) {
      onValueChange(value.slice(0, start) + value.slice(end));
      setCaretPos(start);
      return;
    }
    if (start > 0) {
      onValueChange(value.slice(0, start - 1) + value.slice(start));
      setCaretPos(start - 1);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (effectiveMode === 'tanglish' && tanglishCtx && tanglishCtx.candidates.length > 0) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedToken(tanglishCtx.sourceToken);
        return;
      }
      if (e.key === ' ' || e.key === 'Tab') {
        e.preventDefault();
        applyCandidate(tanglishCtx.candidates[0], e.key === ' ');
        return;
      }
      if (/^[1-5]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (tanglishCtx.candidates[idx]) {
          e.preventDefault();
          applyCandidate(tanglishCtx.candidates[idx], false);
          return;
        }
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className={`relative ${wrapperClassName}`}>
      {(label || showTypingSwitcher) && (
        <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
          <div className="text-xs font-medium text-slate-700">{label}</div>
          <div className="flex items-center gap-1.5">
            {labelRight}
            {showTypingSwitcher && (
              <TypingModePill
                mode={effectiveMode}
                onChange={(m) => {
                  setLocalMode(m);
                  if (m !== 'ta') setKeypadOpen(false);
                }}
                tanglishEnabled={tanglishEnabled}
                showKeypadBtn
                keypadOpen={keypadOpen}
                onToggleKeypad={() => setKeypadOpen((p) => !p)}
              />
            )}
          </div>
        </div>
      )}

      <textarea
        ref={areaRef}
        value={value}
        onChange={(e) => {
          setDismissedToken('');
          setCaretPos(e.target.selectionStart ?? e.target.value.length);
          onValueChange(e.target.value);
        }}
        onSelect={(e) => setCaretPos((e.target as HTMLTextAreaElement).selectionStart ?? value.length)}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setTimeout(() => setFocused(false), 160);
        }}
        onKeyDown={handleKeyDown}
        className={className}
        {...rest}
      />

      {tanglishCtx && tanglishCtx.candidates.length > 0 && (
        <div className="mt-1 p-1.5 rounded-lg border border-emerald-200 bg-white shadow-md flex flex-wrap items-center gap-1.5 z-30">
          <span className="text-[10px] font-medium text-slate-500 px-1">
            {t('typing.suggestions')}:
          </span>
          {tanglishCtx.candidates.map((cand, idx) => (
            <button
              key={`${cand}_${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyCandidate(cand, false);
              }}
              className={`px-2 py-0.5 rounded text-xs font-medium border transition-colors ${
                idx === 0
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
              }`}
            >
              <span className="opacity-70 mr-1 text-[10px]">{idx + 1}.</span>
              {cand}
            </button>
          ))}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setDismissedToken(tanglishCtx.sourceToken);
            }}
            className="ml-auto px-2 py-0.5 rounded text-[10px] text-slate-600 hover:bg-slate-100 border border-slate-200"
          >
            {t('typing.keepEnglish')} (Esc)
          </button>
        </div>
      )}

      {keypadOpen && effectiveMode === 'ta' && (
        <TamilVirtualKeypad
          onInsert={handleInsertChar}
          onBackspace={handleKeypadBackspace}
          onClose={() => setKeypadOpen(false)}
        />
      )}
    </div>
  );
}
