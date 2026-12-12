import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles, Send, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface InsightItem {
  id: string;
  type: string;
  text: string;
  source: string;
  createdAt: string;
}

interface MeData {
  settings: { aiEnabled: boolean } | null;
}

export function InsightsPage() {
  const qc = useQueryClient();
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; shared?: unknown }>>([]);

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeData>('/me'),
  });

  const { data: insights = [] } = useQuery({
    queryKey: ['insights'],
    queryFn: () => apiFetch<InsightItem[]>('/insights'),
  });

  const toggleAi = useMutation({
    mutationFn: (enabled: boolean) =>
      apiFetch('/me', { method: 'PATCH', body: JSON.stringify({ aiEnabled: enabled }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });

  const askAi = useMutation({
    mutationFn: (q: string) =>
      apiFetch<{ reply: string; source: string; sharedContext: unknown }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ prompt: q }),
      }),
    onSuccess: (res, q) => {
      setMessages((prev) => [
        ...prev,
        { role: 'user', text: q },
        { role: 'assistant', text: res.reply, shared: res.sharedContext },
      ]);
      setPrompt('');
    },
  });

  const aiEnabled = Boolean(me?.settings?.aiEnabled);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-brand-600" /> Cross-Domain Insights & AI
          </h1>
          <p className="text-sm text-slate-500">
            Rule-based patterns always run locally. AI Assistant is strictly opt-in (FR-AI-04).
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={aiEnabled}
            onChange={(e) => toggleAi.mutate(e.target.checked)}
            className="rounded text-brand-600"
          />
          <span>Opt-in AI Assistant</span>
        </label>
      </div>

      {/* Rule-Based Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {insights.map((ins) => (
          <div
            key={ins.id}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5"
          >
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-brand-600 mb-1.5">
              {ins.type.replace(/_/g, ' ')} · {ins.source}
            </span>
            <p className="text-sm leading-relaxed">{ins.text}</p>
          </div>
        ))}
      </div>

      {/* AI Chat */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Ask About Your Data</h2>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Minimum aggregated summary shared only when enabled
          </span>
        </div>

        {!aiEnabled ? (
          <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-sm text-slate-500 text-center">
            AI Assistant is currently turned off. Toggle <strong>Opt-in AI Assistant</strong> above to ask questions about your tasks, sleep, goals, and spending.
          </div>
        ) : (
          <>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {messages.length === 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Answers are grounded strictly in your authorized Kendra records:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      'What did I accomplish this week?',
                      'Which servers have pending backup checks?',
                      'Summarize my SIPs, EMIs, and spending',
                    ].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => askAi.mutate(q)}
                        className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950 text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl text-sm ${
                    m.role === 'user'
                      ? 'bg-brand-50 dark:bg-brand-950/40 ml-8'
                      : 'bg-slate-100 dark:bg-slate-800 mr-8'
                  }`}
                >
                  <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">{m.role}</div>
                  <p>{m.text}</p>
                  {Boolean(m.shared) && (
                    <details className="mt-2 text-[11px] text-slate-500">
                      <summary className="cursor-pointer">View shared data context</summary>
                      <pre className="mt-1 overflow-x-auto">{JSON.stringify(m.shared, null, 2)}</pre>
                    </details>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (prompt.trim()) askAi.mutate(prompt);
              }}
              className="flex gap-2"
            >
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask LifeOS Assistant..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <button
                disabled={askAi.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium"
              >
                <Send className="w-4 h-4" /> Ask
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
