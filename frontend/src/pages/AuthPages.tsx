import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { ConfirmPasswordInput, PasswordInput } from '../components/PasswordInput';
import { evaluatePassword } from '../lib/password';
import { todayISO } from '../lib/format';
import { apiFetch } from '../lib/api';
import { useAppStore, UserProfile } from '../store/useAppStore';

interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
  verificationTokenDev?: string;
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAppStore();
  const navigate = useNavigate();

  const submitLogin = async (loginEmail: string, loginPass: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      setAuth(res.user, res.accessToken, res.refreshToken);
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm">
        <Link to="/" className="flex items-center gap-3 mb-6 group">
          <BrandLogo size={40} />
          <div>
            <h1 className="text-xl font-bold group-hover:text-brand-600 transition-colors">Sign in to Kendra</h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">Your Personal Command Center</p>
          </div>
        </Link>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitLogin(email, password);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              placeholder="you@example.com"
            />
          </div>
          <PasswordInput
            label="Password"
            value={password}
            onChange={setPassword}
            placeholder="Enter password"
          />

          {error && <p className="text-sm text-rose-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-medium text-sm disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={loading}
            onClick={() => submitLogin('meera@lifeos.app', 'LifeOS@2026')}
            className="w-full py-2 rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50/60 dark:bg-brand-950/40 text-brand-700 dark:text-brand-200 text-xs font-medium hover:bg-brand-100/70"
          >
            Try Demo Account (meera@lifeos.app)
          </button>
        </div>

        <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
          <Link to="/register" className="text-brand-600 hover:underline">
            Create an account
          </Link>
          <Link to="/forgot-password" className="hover:underline">
            Forgot password?
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAppStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const pwEval = evaluatePassword(password);
    if (!pwEval.isValid) {
      setError(pwEval.firstError || 'Password does not meet complexity rules.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          confirmPassword,
          dateOfBirth: dateOfBirth || null,
          currency,
        }),
      });
      setAuth(res.user, res.accessToken, res.refreshToken);
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm">
        <Link to="/" className="flex items-center gap-3 mb-6 group">
          <BrandLogo size={40} />
          <div>
            <h1 className="text-xl font-bold group-hover:text-brand-600 transition-colors">
              Create your Kendra account
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Your Personal Command Center · Ready in minutes
            </p>
          </div>
        </Link>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              placeholder="Enter Your Name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              placeholder="name@example.com"
            />
          </div>
          <PasswordInput
            label="Password"
            value={password}
            onChange={setPassword}
            showRules
            placeholder="Enter a strong password"
          />
          <ConfirmPasswordInput
            password={password}
            confirmValue={confirmPassword}
            onChange={setConfirmPassword}
            label="Confirm Password"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Date of Birth</label>
              <input
                type="date"
                max={todayISO()}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Preferred Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-medium text-sm"
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <div className="mt-5 text-xs text-slate-500 text-center">
          Already have an account?{' '}
          <Link to="/login" className="text-brand-600 hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      setStatus('Email verified successfully! You can continue to your dashboard.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8">
        <h1 className="text-xl font-bold mb-2">Verify Email</h1>
        <form onSubmit={verify} className="space-y-4">
          <input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Verification token"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          {status && <p className="text-sm text-emerald-600">{status}</p>}
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <button className="w-full py-2.5 rounded-lg bg-brand-600 text-white text-sm font-medium">
            Verify
          </button>
        </form>
        <div className="mt-4 text-xs text-center">
          <Link to="/" className="text-brand-600 hover:underline">
            Go to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ForgotResetPasswordPage() {
  const [params] = useSearchParams();
  const initialToken = params.get('token') || '';
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ sent: boolean; resetTokenDev?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      if (res.resetTokenDev) setToken(res.resetTokenDev);
      setMsg('If the account exists, a reset token has been sent (auto-filled in dev mode).');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const pwEval = evaluatePassword(newPassword);
    if (!pwEval.isValid) {
      setError(pwEval.firstError || 'Password does not meet complexity requirements.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setMsg('Password updated! You can now sign in.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-6">
        <h1 className="text-xl font-bold">Password Recovery</h1>
        <form onSubmit={requestReset} className="space-y-3">
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your account email"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <button className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium">
            Send Reset Token
          </button>
        </form>

        <form onSubmit={confirmReset} className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Reset token"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <PasswordInput
            label="New Password"
            value={newPassword}
            onChange={setNewPassword}
            showRules
            placeholder="8–16 chars with upper, lower, number & sign"
          />
          <ConfirmPasswordInput
            password={newPassword}
            confirmValue={confirmNewPassword}
            onChange={setConfirmNewPassword}
          />
          <button className="w-full py-2 rounded-lg bg-brand-600 text-white text-sm font-medium">
            Reset Password
          </button>
        </form>

        {msg && <p className="text-xs text-emerald-600">{msg}</p>}
        {error && <p className="text-xs text-rose-600">{error}</p>}

        <div className="text-xs text-center">
          <Link to="/login" className="text-brand-600 hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
