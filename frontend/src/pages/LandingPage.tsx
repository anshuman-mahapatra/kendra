import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Target,
  Flame,
  Wallet,
  BookLock,
  CalendarCheck,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Lock,
  Download,
  Trash2,
  KeyRound,
  Layers,
  CheckCircle2,
  Compass,
  TrendingUp,
  HeartPulse,
  Brain,
  Users,
  Sprout,
  Info,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch } from '../lib/api';
import { useAppStore, UserProfile } from '../store/useAppStore';

interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
}

interface FeatureItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  highlights: string[];
  screenshot: string;
  screenshotAlt: string;
}

const FEATURES: FeatureItem[] = [
  {
    id: 'goals-focus',
    title: 'Goals & Focus',
    subtitle: 'Structure long-term targets into calm daily execution',
    icon: Target,
    description:
      'Connect milestones, scheduled tasks, and Life Inbox captures directly to measurable goals, backed by a built-in Pomodoro and Deep Work timer.',
    highlights: [
      'Milestone-linked goals with live progress tracking',
      'Daily Top 3 priority cap and unified Up Next timeline',
      'Distraction-free Pomodoro (25m) & Deep Work (50m) sessions',
    ],
    screenshot: '/screenshots/goals-focus.png',
    screenshotAlt: 'Kendra Focus Mode with Pomodoro timer and session history',
  },
  {
    id: 'habits-wellness',
    title: 'Habits & Wellness',
    subtitle: 'Sustainable consistency without streak guilt',
    icon: Flame,
    description:
      'Track daily and weekly habits alongside sleep, mood, energy, hydration, and exercise logs in one restorative view.',
    highlights: [
      'Non-judgmental Rest days preserve streaks when recovery matters',
      '7-day mini calendar check-ins and completion rate history',
      'General wellness trend awareness across sleep, mood, and energy',
    ],
    screenshot: '/screenshots/habits-wellness.png',
    screenshotAlt: 'Kendra Habits and streak tracking interface',
  },
  {
    id: 'money-management',
    title: 'Money Management',
    subtitle: 'Clear cash flow, budgets, SIPs, and net worth',
    icon: Wallet,
    description:
      'Monitor accounts, monthly income vs. expenses, category spending limits, recurring SIPs/EMIs, and upcoming bill alerts in one ledger.',
    highlights: [
      'Multi-account balances across bank accounts and wallets',
      'Monthly category budgets with real-time progress bars',
      'Recurring SIP, EMI, asset, and liability net-worth overview',
    ],
    screenshot: '/screenshots/finance.png',
    screenshotAlt: 'Kendra Financial Command Center with budgets and transactions',
  },
  {
    id: 'private-journal',
    title: 'Private Journal',
    subtitle: 'Guided reflection protected at the field level',
    icon: BookLock,
    description:
      'Capture daily clarity using optional guided prompts, mood tags, and full-text search — stored encrypted at rest with AES-256-GCM.',
    highlights: [
      'Server-side AES-256-GCM encryption per entry at rest',
      'Searchable archive filtered by mood, tag, or date',
      'Optional reflection prompts to keep journaling effortless',
    ],
    screenshot: '/screenshots/journal.png',
    screenshotAlt: 'Kendra Private Journal encrypted at rest with AES-256-GCM',
  },
  {
    id: 'weekly-reflection',
    title: 'Weekly Reflection',
    subtitle: 'Turn a week of activity into concrete next steps',
    icon: CalendarCheck,
    description:
      'Automatically review completed tasks, logged focus hours, habit consistency, learning sessions, and weekly spending alongside structured prompts.',
    highlights: [
      'Automated Weekly Intelligence Summary across workspaces',
      'Side-by-side wins, friction, key lessons, and next priorities',
      'Consistent weekly cadence synced directly to your workspace',
    ],
    screenshot: '/screenshots/review.png',
    screenshotAlt: 'Kendra Weekly Intelligence Report summary and guided prompts',
  },
  {
    id: 'intelligent-insights',
    title: 'Intelligent Insights',
    subtitle: 'Grounded answers from your own authorized records',
    icon: Sparkles,
    description:
      'Surface rule-based cross-domain patterns automatically and ask natural questions to your opt-in assistant across personal goals or DevOps metadata.',
    highlights: [
      'Local pattern detection linking sleep, habits, and focus',
      'Strictly opt-in Assistant grounded in your authorized records',
      'Work-separated DevOps inventory & incident readouts',
    ],
    screenshot: '/screenshots/insights.png',
    screenshotAlt: 'Kendra Cross-Domain Insights and opt-in AI Assistant',
  },
];

const LIFE_SCORE_DOMAINS = [
  {
    name: 'Health',
    weight: '25%',
    score: 84,
    icon: HeartPulse,
    color: 'bg-emerald-500',
    basis: 'Computed from recent 7-day sleep duration and mood logs (defaults to 60 baseline before health logs exist).',
  },
  {
    name: 'Focus',
    weight: '25%',
    score: 76,
    icon: Brain,
    color: 'bg-brand-600',
    basis: 'Combines task completion ratio, active habit completion rates, and a weekly focus-session bonus.',
  },
  {
    name: 'Money',
    weight: '20%',
    score: 80,
    icon: Wallet,
    color: 'bg-sky-500',
    basis: 'Reflects monthly savings ratio from logged income vs. expenses, reduced when category budgets are exceeded.',
  },
  {
    name: 'Relationships',
    weight: '15%',
    score: 72,
    icon: Users,
    color: 'bg-violet-500',
    basis: 'Derived from relationship-tagged goals or reflective check-ins when no explicit relationship goals are set.',
  },
  {
    name: 'Growth',
    weight: '15%',
    score: 68,
    icon: Sprout,
    color: 'bg-amber-500',
    basis: 'Blends overall goal progress with recent reflection frequency across your journal entries.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Capture',
    icon: Compass,
    desc: 'Drop tasks, expenses, health check-ins, focus sessions, or fleeting ideas into Life Inbox in seconds without breaking momentum.',
  },
  {
    step: '02',
    title: 'Organise',
    icon: Layers,
    desc: 'Place priorities on your unified Up Next timeline, separate Personal and Work workspaces cleanly, and link actions to long-term goals.',
  },
  {
    step: '03',
    title: 'Improve',
    icon: TrendingUp,
    desc: 'Review your 5-domain Life Score trajectory, Weekly Intelligence Report, and rule-based patterns to adjust habits and workloads calmly.',
  },
];

export function LandingPage() {
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [demoError, setDemoError] = useState('');
  const [activeFeatureId, setActiveFeatureId] = useState<string>(FEATURES[0].id);
  const { setAuth } = useAppStore();
  const navigate = useNavigate();

  const activeFeature = FEATURES.find((f) => f.id === activeFeatureId) ?? FEATURES[0];

  const tryDemo = async () => {
    setLoadingDemo(true);
    setDemoError('');
    try {
      const res = await apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'meera@lifeos.app', password: 'LifeOS@2026' }),
      });
      setAuth(res.user, res.accessToken, res.refreshToken);
      navigate('/');
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Unable to start live demo right now.');
    } finally {
      setLoadingDemo(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <BrandLogo size={34} />
            <div className="leading-tight">
              <span className="font-bold text-lg tracking-tight block">Kendra</span>
            </div>
          </Link>

          <nav aria-label="Landing sections" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#preview" className="hover:text-brand-600 dark:hover:text-brand-300 transition-colors">
              Product
            </a>
            <a href="#features" className="hover:text-brand-600 dark:hover:text-brand-300 transition-colors">
              Features
            </a>
            <a href="#life-score" className="hover:text-brand-600 dark:hover:text-brand-300 transition-colors">
              Life Score
            </a>
            <a href="#how-it-works" className="hover:text-brand-600 dark:hover:text-brand-300 transition-colors">
              How It Works
            </a>
            <a href="#security" className="hover:text-brand-600 dark:hover:text-brand-300 transition-colors">
              Privacy & Security
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/login"
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* 1. Hero Section */}
        <section className="relative overflow-hidden pt-14 pb-16 md:pt-20 md:pb-24 px-4 md:px-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-24 h-96 bg-gradient-to-b from-brand-100/70 via-indigo-50/40 to-transparent dark:from-brand-950/50 dark:via-slate-950/10"
          />
          <div className="relative max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-200 text-xs font-semibold tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              Your Personal Command Center
            </div>

            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
                Bring your entire life into focus.
              </h1>
              <p className="text-lg sm:text-xl md:text-2xl font-medium text-brand-700 dark:text-brand-300">
                One place for everything that moves you forward.
              </p>
            </div>

            <p className="max-w-2xl mx-auto text-base md:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
              Unify your long-term goals, daily focus sessions, guilt-free habits, category budgets and SIPs, wellness
              trends, encrypted journaling, and personal organisation in one calm workspace.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-sm transition-colors"
              >
                Get Started — Free
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={tryDemo}
                disabled={loadingDemo}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {loadingDemo ? 'Opening Live Demo...' : 'Explore Live Demo'}
              </button>
            </div>

            {demoError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{demoError}</p>
            )}
          </div>
        </section>

        {/* 2. Authentic Product Preview */}
        <section id="preview" className="px-4 md:px-8 pb-20 md:pb-28">
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="rounded-2xl md:rounded-3xl bg-slate-900 p-2 md:p-3 shadow-2xl ring-1 ring-slate-900/10 dark:ring-white/10">
              <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Kendra Command Center · Live Workspace Preview
                </span>
                <span className="text-[11px] text-slate-500 hidden sm:inline">kendra-hq.vercel.app</span>
              </div>
              <div className="overflow-hidden rounded-b-xl md:rounded-b-2xl bg-slate-950">
                <img
                  src="/screenshots/dashboard.png"
                  alt="Kendra Command Center Dashboard featuring Daily Briefing, 5-Domain Life Score, Up Next agenda, Top Priorities, Habits Check-In, and 7-day Reminders"
                  className="w-full h-auto block object-cover"
                  loading="eager"
                />
              </div>
            </div>
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              Captured directly from the live Kendra workspace — Daily Briefing, 5-Domain Life Score, Up Next timeline,
              priorities, habits, and 7-day reminders.
            </p>
          </div>
        </section>

        {/* 3. Feature Showcase (6 categories) */}
        <section id="features" className="py-20 md:py-24 px-4 md:px-8 bg-white dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800">
          <div className="max-w-6xl mx-auto space-y-12">
            <div className="max-w-2xl space-y-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-300">
                Built for Clarity
              </span>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
                Six integrated systems, zero app-switching.
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Every module feeds into a shared timeline and weekly report — designed to reduce friction rather than add
                more dashboards to manage.
              </p>
            </div>

            {/* Interactive Tabbed Product Showcase + Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                {FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  const active = feat.id === activeFeature.id;
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => setActiveFeatureId(feat.id)}
                      className={`text-left rounded-2xl p-4 border transition-all flex items-start gap-3.5 ${
                        active
                          ? 'bg-brand-50/90 dark:bg-brand-950/60 border-brand-500 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-brand-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <div className="font-semibold text-base text-slate-900 dark:text-white">{feat.title}</div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{feat.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 lg:sticky lg:top-24 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden shadow-xl">
                <div className="p-5 md:p-6 border-b border-slate-800 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-brand-400 uppercase tracking-wider">
                      {activeFeature.title}
                    </div>
                    <h3 className="text-lg md:text-xl font-semibold text-white">{activeFeature.subtitle}</h3>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300 w-full sm:w-auto">
                    {activeFeature.highlights.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="p-2 md:p-3 bg-slate-900">
                  <img
                    src={activeFeature.screenshot}
                    alt={activeFeature.screenshotAlt}
                    className="w-full h-auto rounded-xl border border-slate-800 block"
                    loading="lazy"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Life Score Showcase */}
        <section id="life-score" className="py-20 md:py-24 px-4 md:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-300">
                  Signature Metric
                </span>
                <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
                  A transparent Life Score across five essential domains.
                </h2>
                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  Instead of vanity streaks that fall apart after one busy week, Kendra combines five weighted pillars into
                  a single directional index — helping you notice imbalances early.
                </p>
              </div>

              <div className="space-y-3">
                {LIFE_SCORE_DOMAINS.map((domain) => {
                  const Icon = domain.icon;
                  return (
                    <div
                      key={domain.name}
                      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-start gap-3.5"
                    >
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-brand-600 dark:text-brand-300 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm">{domain.name}</span>
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Default weight: {domain.weight}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{domain.basis}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              {/* Illustrative Mockup Card */}
              <div className="rounded-2xl bg-slate-900 text-white p-6 md:p-7 border border-slate-800 shadow-xl space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 text-[11px] font-medium">
                      Illustrative example · Not live user data
                    </span>
                    <h3 className="text-xl font-bold pt-1">5-Domain Life Score</h3>
                    <p className="text-xs text-slate-400">
                      Week-over-week comparison, 4-week trajectory, and data completeness tracking
                    </p>
                  </div>
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 flex flex-col items-center justify-center shrink-0 ring-4 ring-brand-500/20">
                    <span className="text-2xl font-bold leading-none">77</span>
                    <span className="text-[10px] text-indigo-100 mt-0.5">/ 100</span>
                  </div>
                </div>

                <div className="space-y-3">
                  {LIFE_SCORE_DOMAINS.map((domain) => (
                    <div key={domain.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">
                          {domain.name} <span className="text-slate-400">({domain.weight})</span>
                        </span>
                        <span className="font-semibold text-slate-100">{domain.score}/100</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${domain.color}`} style={{ width: `${domain.score}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-800/70 p-3">
                    <div className="text-slate-400">Data Completeness</div>
                    <div className="font-semibold text-white mt-0.5">5 / 5 domains active</div>
                  </div>
                  <div className="rounded-xl bg-slate-800/70 p-3">
                    <div className="text-slate-400">Weight Customization</div>
                    <div className="font-semibold text-white mt-0.5">Adjustable in Settings</div>
                  </div>
                </div>
              </div>

              {/* Honest Methodology & Limitations Box */}
              <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-4 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
                <Info className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold">Methodology & limitations:</strong> When you are just getting started and
                  a domain has no logged records yet, Kendra assigns a neutral baseline estimate (60–70) alongside a{' '}
                  <em>Data Completeness</em> readout so missing logs never penalize you unexpectedly. Life Score is a personal
                  self-reflection index — not a medical, clinical, or financial benchmark.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. How It Works */}
        <section
          id="how-it-works"
          className="py-20 md:py-24 px-4 md:px-8 bg-white dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800"
        >
          <div className="max-w-6xl mx-auto space-y-12">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-300">
                Simple Daily Rhythm
              </span>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Capture → Organise → Improve</h2>
              <p className="text-base text-slate-600 dark:text-slate-300">
                Built around a lightweight loop you can sustain on busy days in under five minutes.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-brand-600 text-white flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-sm font-bold text-slate-400 dark:text-slate-500">{item.step}</span>
                    </div>
                    <h3 className="text-xl font-bold">{item.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. Privacy & Security */}
        <section id="security" className="py-20 md:py-24 px-4 md:px-8">
          <div className="max-w-6xl mx-auto space-y-10">
            <div className="max-w-2xl space-y-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Privacy & Data Ownership
              </span>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
                Honest engineering controls you actually control.
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Your goals, finances, and private reflections belong strictly to you. Here is exactly how Kendra handles
                your records — nothing exaggerated.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                {
                  icon: Lock,
                  title: 'AES-256-GCM Journal Encryption',
                  desc: 'Private journal entries are encrypted at the field level using AES-256-GCM with unique random 12-byte IVs and authentication tags before database storage.',
                },
                {
                  icon: KeyRound,
                  title: 'Strong Auth & Rotating Tokens',
                  desc: 'Account passwords are hashed with bcrypt (12 rounds). Sessions pair short-lived JWT access tokens with SHA-256 hashed refresh tokens.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Workspace Separation & Opt-In AI',
                  desc: 'Personal logs stay separate from read-only DevOps metadata (designed never to hold live secrets). The AI Assistant stays off unless you opt in.',
                },
                {
                  icon: Download,
                  title: 'One-Click JSON & CSV Export',
                  desc: 'Take your data with you anytime. Export full structured backups as JSON or spreadsheet summaries as CSV directly from Settings.',
                },
                {
                  icon: Trash2,
                  title: 'Permanent Account Deletion',
                  desc: 'Leave cleanly whenever you choose. Account deletion permanently erases your user profile, logs, encrypted entries, and uploaded files.',
                },
                {
                  icon: BookLock,
                  title: 'Clear Privacy Policy & Terms',
                  desc: 'Plain-language documentation covering wellness disclaimers, AI boundaries, and encryption practices without hidden clauses.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-semibold text-base">{card.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{card.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm">
              <Link
                to="/privacy"
                className="font-semibold text-brand-600 dark:text-brand-300 hover:underline inline-flex items-center gap-1"
              >
                Read Privacy Policy <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <Link
                to="/terms"
                className="font-semibold text-brand-600 dark:text-brand-300 hover:underline inline-flex items-center gap-1"
              >
                Read Terms of Use <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* 7. Final Conversion Section */}
        <section className="px-4 md:px-8 pb-20 md:pb-24">
          <div className="max-w-5xl mx-auto rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-indigo-800 text-white p-8 md:p-14 text-center space-y-6 shadow-xl">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
              Start organizing what truly matters today.
            </h2>
            <p className="max-w-xl mx-auto text-sm md:text-base text-indigo-100 leading-relaxed">
              Create your personal Kendra workspace in under a minute or step straight into the live demo to explore the
              dashboard, Life Score, and tools first.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white text-brand-700 hover:bg-indigo-50 font-semibold text-sm shadow-sm transition-colors"
              >
                Create Your Free Account
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={tryDemo}
                disabled={loadingDemo}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {loadingDemo ? 'Opening Live Demo...' : 'Explore Live Demo'}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-4 md:px-8 bg-white dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Kendra provides personal productivity & general wellness organization — not medical, financial, or legal advice.
            </span>
          </div>
          <div className="flex items-center gap-5 shrink-0 font-medium">
            <Link to="/privacy" className="hover:text-brand-600 dark:hover:text-brand-300">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-brand-600 dark:hover:text-brand-300">
              Terms of Use
            </Link>
            <Link to="/login" className="hover:text-brand-600 dark:hover:text-brand-300">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
