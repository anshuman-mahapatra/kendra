import React, { useState } from 'react';
import { Eye, EyeOff, CheckCircle2, XCircle } from 'lucide-react';
import { evaluatePassword } from '../lib/password';

interface PasswordInputProps {
  value: string;
  onChange: (val: string) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  showRules?: boolean;
  className?: string;
  id?: string;
}

export function PasswordInput({
  value,
  onChange,
  label,
  placeholder = '8–16 chars (Aa1@)',
  required = true,
  showRules = false,
  className = '',
  id,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const evalRes = evaluatePassword(value);

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          required={required}
          minLength={showRules ? 8 : undefined}
          maxLength={showRules ? 16 : undefined}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 ${className}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'View password'}
          title={visible ? 'Hide password' : 'View password'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {showRules && (
        <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px]">
          {[
            { ok: evalRes.lengthValid, label: '8–16 chars' },
            { ok: evalRes.hasUpper, label: 'Uppercase' },
            { ok: evalRes.hasLower, label: 'Lowercase' },
            { ok: evalRes.hasNumber, label: 'Number' },
            { ok: evalRes.hasSymbol, label: 'Symbol (!@#)' },
          ].map((rule) => (
            <span
              key={rule.label}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                value.length === 0
                  ? 'border-slate-200 dark:border-slate-800 text-slate-500'
                  : rule.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
              }`}
            >
              {rule.ok && value.length > 0 && <CheckCircle2 className="w-3 h-3" />}
              {rule.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface ConfirmPasswordInputProps {
  password: string;
  confirmValue: string;
  onChange: (val: string) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  id?: string;
}

export function ConfirmPasswordInput({
  password,
  confirmValue,
  onChange,
  label = 'Confirm Password',
  placeholder = 'Re-enter password to verify',
  required = true,
  id,
}: ConfirmPasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const hasConfirm = confirmValue.length > 0;
  const matches = hasConfirm && password === confirmValue;
  const mismatch = hasConfirm && password !== confirmValue;

  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            id={id}
            required={required}
            maxLength={16}
            type={visible ? 'text' : 'password'}
            value={confirmValue}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={`w-full rounded-lg border bg-transparent px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 ${
              matches
                ? 'border-emerald-500 focus:ring-emerald-500'
                : mismatch
                  ? 'border-rose-500 focus:ring-rose-500'
                  : 'border-slate-300 dark:border-slate-700 focus:ring-brand-500'
            }`}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide confirm password' : 'View confirm password'}
            title={visible ? 'Hide password' : 'View password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        {/* Visual green tick right near the confirm password bar when matching */}
        {matches && (
          <span
            title="Passwords match"
            aria-label="Passwords match"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0"
          >
            <CheckCircle2 className="w-5 h-5" />
          </span>
        )}
        {mismatch && (
          <span
            title="Passwords do not match"
            aria-label="Passwords do not match"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 shrink-0"
          >
            <XCircle className="w-5 h-5" />
          </span>
        )}
      </div>

      {matches && (
        <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          Passwords match
        </p>
      )}
      {mismatch && (
        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
          Passwords do not match
        </p>
      )}
    </div>
  );
}
