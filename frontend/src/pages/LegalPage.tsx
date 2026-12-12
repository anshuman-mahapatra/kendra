import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Lock, Download, Trash2, FileText } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';

export function LegalPage({ mode }: { mode: 'privacy' | 'terms' }) {
  const isPrivacy = mode === 'privacy';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <BrandLogo size={32} />
            <span className="font-bold text-lg tracking-tight">Kendra</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link
              to={isPrivacy ? '/terms' : '/privacy'}
              className="text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 font-medium"
            >
              {isPrivacy ? 'Terms of Use' : 'Privacy Policy'}
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-4 h-4" /> Home
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 md:px-8 py-12 space-y-8">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200 text-xs font-semibold">
            {isPrivacy ? <ShieldCheck className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
            Kendra Legal & Trust Documentation
          </div>
          <h1 className="text-3xl font-bold tracking-tight">
            {isPrivacy ? 'Privacy Policy & Data Handling' : 'Terms of Use'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Clear overview of how Kendra stores, protects, exports, and deletes your personal command center records.
          </p>
        </div>

        {isPrivacy ? (
          <div className="space-y-6">
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-semibold text-lg flex items-center gap-2">
                <Lock className="w-4 h-4 text-brand-600" /> Encryption & Account Security
              </h2>
              <ul className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-disc pl-5">
                <li>
                  <strong>Journal entries at rest:</strong> Journal body text is encrypted server-side using{' '}
                  <code>AES-256-GCM</code> with a unique 12-byte random IV and authentication tag per entry.
                </li>
                <li>
                  <strong>Passwords & sessions:</strong> Passwords are hashed using <code>bcrypt</code> (cost factor 12).
                  Sessions use short-lived JWT access tokens and SHA-256 hashed refresh tokens.
                </li>
                <li>
                  <strong>Workspace separation:</strong> Personal wellness, journal, and finance data are kept separated
                  from DevOps Control Center resource metadata, which is designed for non-secret inventory and read-only operational notes.
                </li>
              </ul>
            </section>

            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-semibold text-lg">AI Assistant Opt-In Control</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Rule-based pattern summaries run inside Kendra without sharing data externally. The interactive AI Assistant is
                strictly opt-in via your account settings and only queries aggregated context from your authorized workspace
                when enabled.
              </p>
            </section>

            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-semibold text-lg flex items-center gap-2">
                <Download className="w-4 h-4 text-emerald-600" /> Your Data Ownership, Export & Deletion
              </h2>
              <ul className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-disc pl-5">
                <li>
                  <strong>Export anytime:</strong> Download your structured goals, tasks, habits, transactions, journal entries,
                  health logs, and reviews as JSON or summary CSV from Settings.
                </li>
                <li className="flex items-start gap-1.5">
                  <Trash2 className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                  <span>
                    <strong>Permanent account deletion:</strong> Using <em>Delete Account</em> in Settings permanently removes your
                    profile, database records, and uploaded vault files.
                  </span>
                </li>
              </ul>
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-semibold text-lg">1. Scope of Kendra</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Kendra is a personal productivity, habit, journaling, finance tracking, and wellness organization application.
                It is provided as a self-management command center and does not provide medical, psychological, legal, tax,
                or investment advice.
              </p>
            </section>

            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-semibold text-lg">2. Life Score & Automated Insights</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Life Score is a transparent self-tracking index computed from your own logged entries and customizable
                domain weights across Health, Focus, Money, Relationships, and Growth. Default baseline estimates appear
                when limited history is present and are intended solely for personal reflection.
              </p>
            </section>

            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h2 className="font-semibold text-lg">3. Infrastructure & Credentials Hygiene</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                You are responsible for keeping your password confidential and must not store live production secrets,
                private SSH keys, or third-party API credentials inside DevOps Control Center notes or document fields.
              </p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
