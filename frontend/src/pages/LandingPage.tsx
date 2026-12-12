import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Target, Flame, Wallet, BookLock, Sparkles, ArrowRight, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch } from '../lib/api';
import { useAppStore, UserProfile } from '../store/useAppStore';

interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
}

export function LandingPage() {
  const [loadingDemo, setLoadingDemo] = useState(false);
  const { setAuth } = useAppStore();
  const navigate = useNavigate();

  const tryDemo = async () => {
    setLoadingDemo(true);
    try {
      const res = await apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'meera@lifeos.app', password: 'LifeOS@2026' }),
      });
      setAuth(res.user, res.accessToken, res.refreshToken);
      navigate('/');
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size={34} />
            <span className="font-bold text-lg tracking-tight">Kendra</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-3.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium shadow-sm"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 md:px-8 py-12 md:py-20 space-y-16">
        <section className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" /> Your Personal Command Center
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
            One calm command center for your goals, habits, money, and wellness.
          </h1>
          <p className="text-base md:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            Kendra brings disconnected tasks, streaks, category budgets, health logs, encrypted
            journaling, and weekly reviews into a single daily briefing and 5-domain Life Score.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={tryDemo}
              disabled={loadingDemo}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-sm disabled:opacity-60"
            >
              {loadingDemo ? 'Opening Demo...' : 'Launch Live Demo'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Create Free Account
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: Target,
              title: 'Goals & Top 3 Focus',
              desc: 'Link tasks and habits to goals with automatic progress and daily focus caps.',
            },
            {
              icon: Flame,
              title: 'Guilt-Free Habits',
              desc: 'One-tap check-ins with Rest days that preserve your streak when recovery comes first.',
            },
            {
              icon: Wallet,
              title: 'Budgets & Bill Alerts',
              desc: 'Multi-account ledger with monthly category limits and actionable reminders.',
            },
            {
              icon: BookLock,
              title: 'Encrypted Journal',
              desc: 'AES-256-GCM field-level encryption at rest plus full JSON/CSV data export anytime.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
              >
                <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-300 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-semibold text-base">{card.title}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">{card.desc}</p>
              </div>
            );
          })}
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 px-4 md:px-8 text-xs text-slate-600 dark:text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Privacy-first personal productivity & general wellness tracking — not medical or financial advice.
          </span>
          <span>Kendra Command Center</span>
        </div>
      </footer>
    </div>
  );
}
