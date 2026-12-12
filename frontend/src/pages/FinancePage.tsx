import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { currentMonthISO, formatCurrency, formatShortDate, todayISO } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];

interface FinanceSummary {
  month: string;
  totalIncome: number;
  totalExpense: number;
  savings: number;
  savingsRate: number;
  netBalance: number;
  byCategory: Array<{ name: string; amount: number }>;
  monthlyTrend: Array<{ month: string; income: number; expense: number }>;
  budgets: Array<{
    id: string;
    categoryId: string;
    category: { name: string };
    limitAmount: number;
    spent: number;
    pct: number;
    exceeded: boolean;
  }>;
}

export function FinancePage() {
  const { user } = useAppStore();
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonthISO());
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [txnDate, setTxnDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [budgetCategoryId, setBudgetCategoryId] = useState('');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [alertBanner, setAlertBanner] = useState<string | null>(null);
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<'BANK' | 'CASH' | 'CARD' | 'WALLET'>('BANK');
  const [newAccBal, setNewAccBal] = useState('');
  const [showAccForm, setShowAccForm] = useState(false);

  const createAccount = useMutation({
    mutationFn: () =>
      apiFetch('/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: newAccName,
          type: newAccType,
          openingBalance: newAccBal ? Number(newAccBal) : 0,
        }),
      }),
    onSuccess: () => {
      setNewAccName('');
      setNewAccBal('');
      setShowAccForm(false);
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });

  const { data: summary } = useQuery({
    queryKey: ['finance-summary', month],
    queryFn: () => apiFetch<FinanceSummary>(`/finance/summary?month=${month}`),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiFetch<Array<{ id: string; name: string; type: string; currentBalance: number }>>('/accounts'),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Array<{ id: string; name: string; type: string }>>('/categories'),
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', month],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          amount: string;
          type: 'INCOME' | 'EXPENSE';
          txnDate: string;
          notes: string | null;
          account: { name: string };
          category: { name: string };
        }>
      >(`/transactions?month=${month}`),
  });

  const [instName, setInstName] = useState('');
  const [instKind, setInstKind] = useState<'SIP' | 'EMI' | 'RECURRING_BILL' | 'ASSET' | 'LIABILITY'>('SIP');
  const [instAmount, setInstAmount] = useState('');
  const [instDueDay, setInstDueDay] = useState('5');

  const { data: instrumentsData } = useQuery({
    queryKey: ['finance-instruments'],
    queryFn: () =>
      apiFetch<{
        items: Array<{ id: string; name: string; kind: string; amount: number; frequency: string; dueDay: number | null }>;
        totals: { assets: number; liabilities: number; netWorth: number; monthlySip: number; monthlyEmi: number; monthlyBills: number };
      }>('/finance/instruments'),
  });

  const addInstrument = useMutation({
    mutationFn: () =>
      apiFetch('/finance/instruments', {
        method: 'POST',
        body: JSON.stringify({
          name: instName,
          kind: instKind,
          amount: Number(instAmount),
          dueDay: instDueDay ? Number(instDueDay) : null,
        }),
      }),
    onSuccess: () => {
      setInstName('');
      setInstAmount('');
      qc.invalidateQueries({ queryKey: ['finance-instruments'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  const deleteInstrument = useMutation({
    mutationFn: (id: string) => apiFetch(`/finance/instruments/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['finance-instruments'] }),
  });

  const filteredCats = categories.filter((c) => c.type === type);
  const expenseCats = categories.filter((c) => c.type === 'EXPENSE');

  const addTxn = useMutation({
    mutationFn: () =>
      apiFetch<{ budgetAlert: { categoryName: string; spent: number; limit: number } | null }>(
        '/transactions',
        {
          method: 'POST',
          body: JSON.stringify({
            accountId: accountId || accounts[0]?.id,
            categoryId: categoryId || filteredCats[0]?.id,
            amount: Number(amount),
            type,
            txnDate,
            notes,
          }),
        }
      ),
    onSuccess: (res) => {
      setAmount('');
      setNotes('');
      if (res.budgetAlert) {
        setAlertBanner(
          `Budget exceeded for ${res.budgetAlert.categoryName}: spent ${formatCurrency(
            res.budgetAlert.spent,
            user?.currency,
            user?.locale
          )} / ${formatCurrency(res.budgetAlert.limit, user?.currency, user?.locale)}`
        );
      } else {
        setAlertBanner(null);
      }
      qc.invalidateQueries();
    },
  });

  const saveBudget = useMutation({
    mutationFn: () =>
      apiFetch('/budgets', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: budgetCategoryId || expenseCats[0]?.id,
          month,
          limitAmount: Number(budgetLimit),
        }),
      }),
    onSuccess: () => {
      setBudgetLimit('');
      qc.invalidateQueries({ queryKey: ['finance-summary'] });
    },
  });

  const deleteTxn = useMutation({
    mutationFn: (id: string) => apiFetch(`/transactions/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries(),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Finance & Budgets</h1>
          <p className="text-sm text-slate-500">Track accounts, cash flow, category budgets, and savings rate.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAccForm((v) => !v)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            + Add Account
          </button>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {(accounts.length === 0 || showAccForm) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAccount.mutate();
          }}
          className="rounded-2xl bg-brand-50/70 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-800 p-4 space-y-3"
        >
          <div className="text-sm font-semibold">
            {accounts.length === 0
              ? 'Add your first bank, cash, or wallet account to start tracking'
              : 'Add another financial account'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={newAccName}
              onChange={(e) => setNewAccName(e.target.value)}
              placeholder="Account name (e.g. HDFC Savings)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <select
              value={newAccType}
              onChange={(e) => setNewAccType(e.target.value as 'BANK' | 'CASH' | 'CARD' | 'WALLET')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="BANK">Bank Account</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="WALLET">Digital Wallet</option>
            </select>
            <input
              type="number"
              step="0.01"
              value={newAccBal}
              onChange={(e) => setNewAccBal(e.target.value)}
              placeholder="Opening balance (optional)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={createAccount.isPending}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 py-2"
            >
              {createAccount.isPending ? 'Saving...' : 'Save Account'}
            </button>
          </div>
        </form>
      )}

      {alertBanner && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 p-4 flex items-center gap-3 text-sm text-rose-700 dark:text-rose-200">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{alertBanner}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Net Worth', val: formatCurrency((instrumentsData?.totals.netWorth ?? 0) + (summary?.netBalance ?? 0), user?.currency, user?.locale) },
          { label: 'Monthly Income', val: formatCurrency(summary?.totalIncome ?? 0, user?.currency, user?.locale) },
          { label: 'Monthly Expense', val: formatCurrency(summary?.totalExpense ?? 0, user?.currency, user?.locale) },
          { label: 'Monthly SIPs / EMIs', val: `${formatCurrency(instrumentsData?.totals.monthlySip ?? 0, user?.currency, user?.locale)} / ${formatCurrency(instrumentsData?.totals.monthlyEmi ?? 0, user?.currency, user?.locale)}` },
          { label: 'Savings Rate', val: `${summary?.savingsRate ?? 0}%` },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">{kpi.label}</div>
            <div className="text-lg font-semibold mt-1">{kpi.val}</div>
          </div>
        ))}
      </div>

      {/* Add Transaction */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          addTxn.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-6 gap-3"
      >
        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value as 'INCOME' | 'EXPENSE');
            setCategoryId('');
          }}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="EXPENSE">Expense</option>
          <option value="INCOME">Income</option>
        </select>
        <input
          required
          type="number"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <select
          value={accountId || accounts[0]?.id || ''}
          onChange={(e) => setAccountId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={categoryId || filteredCats[0]?.id || ''}
          onChange={(e) => setCategoryId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          {filteredCats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <button className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-3 py-2">
          <Plus className="w-4 h-4" /> Add
        </button>
      </form>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-semibold mb-4">6-Month Income vs Expense Trend</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.monthlyTrend ?? []}>
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar dataKey="income" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-semibold mb-4">Spending by Category</h2>
          <div className="h-64">
            {summary?.byCategory?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summary.byCategory}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {summary.byCategory.map((_entry, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No expenses recorded for {month}.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Budgets & Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="font-semibold">Monthly Category Budgets</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveBudget.mutate();
            }}
            className="flex gap-2"
          >
            <select
              value={budgetCategoryId || expenseCats[0]?.id || ''}
              onChange={(e) => setBudgetCategoryId(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
            >
              {expenseCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              required
              type="number"
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              placeholder="Limit"
              className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
            />
            <button className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-medium">
              Set
            </button>
          </form>

          <div className="space-y-3">
            {summary?.budgets.map((b) => (
              <div key={b.id}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium">{b.category.name}</span>
                  <span className={b.exceeded ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                    {formatCurrency(b.spent, user?.currency, user?.locale)} /{' '}
                    {formatCurrency(b.limitAmount, user?.currency, user?.locale)} ({b.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${b.exceeded ? 'bg-rose-500' : 'bg-emerald-500'}`}
                    style={{ width: `${Math.min(100, b.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="font-semibold">Recent Transactions</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {transactions.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {t.category.name} {t.notes ? `· ${t.notes}` : ''}
                  </div>
                  <div className="text-xs text-slate-500">
                    {t.account.name} · {formatShortDate(t.txnDate)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={t.type === 'INCOME' ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                    {t.type === 'INCOME' ? '+' : '-'}
                    {formatCurrency(t.amount, user?.currency, user?.locale)}
                  </span>
                  <button onClick={() => deleteTxn.mutate(t.id)} className="text-slate-400 hover:text-rose-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SIPs, EMIs, Recurring Bills & Net Worth Assets/Liabilities */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">SIPs, EMIs, Recurring Bills &amp; Net Worth</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Recurring bills and EMIs automatically schedule reminders on your Command Center.
            </p>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Assets: <strong>{formatCurrency(instrumentsData?.totals.assets ?? 0, user?.currency, user?.locale)}</strong> · Liabilities: <strong>{formatCurrency(instrumentsData?.totals.liabilities ?? 0, user?.currency, user?.locale)}</strong>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addInstrument.mutate();
          }}
          className="grid grid-cols-1 md:grid-cols-5 gap-2.5"
        >
          <select
            value={instKind}
            onChange={(e) => setInstKind(e.target.value as typeof instKind)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="SIP">SIP</option>
            <option value="EMI">EMI</option>
            <option value="RECURRING_BILL">Recurring Bill</option>
            <option value="ASSET">Asset</option>
            <option value="LIABILITY">Liability</option>
          </select>
          <input
            required
            value={instName}
            onChange={(e) => setInstName(e.target.value)}
            placeholder="Name (e.g., Nifty 50 SIP)"
            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <input
            required
            type="number"
            value={instAmount}
            onChange={(e) => setInstAmount(e.target.value)}
            placeholder="Amount"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              max="31"
              value={instDueDay}
              onChange={(e) => setInstDueDay(e.target.value)}
              placeholder="Due day"
              className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm"
              title="Day of month"
            />
            <button className="flex-1 rounded-lg bg-brand-600 text-white text-sm font-medium px-3 py-2">
              Add
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {instrumentsData?.items.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-brand-700 dark:text-brand-300">
                  {item.kind.replace('_', ' ')} {item.dueDay ? `· Day ${item.dueDay}` : ''}
                </div>
                <div className="text-sm font-medium truncate">{item.name}</div>
                <div className="text-sm font-semibold">
                  {formatCurrency(item.amount, user?.currency, user?.locale)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => deleteInstrument.mutate(item.id)}
                className="p-1.5 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
