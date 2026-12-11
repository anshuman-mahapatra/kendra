import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { todayISO } from '../lib/format';

const PROMPTS = [
  'What gave you energy today?',
  'What is one win you want to acknowledge?',
  'What can you simplify tomorrow?',
];

interface JournalItem {
  id: string;
  entryDate: string;
  title: string | null;
  prompt: string | null;
  content: string;
  mood: string | null;
  tags: string[];
}

export function JournalPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [moodFilter, setMoodFilter] = useState('');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState(PROMPTS[0]);
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('Calm');
  const [tagsText, setTagsText] = useState('');

  const { data: entries = [] } = useQuery({
    queryKey: ['journal', search, moodFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (search) p.set('q', search);
      if (moodFilter) p.set('mood', moodFilter);
      return apiFetch<JournalItem[]>(`/journal?${p.toString()}`);
    },
  });

  const createEntry = useMutation({
    mutationFn: () =>
      apiFetch('/journal', {
        method: 'POST',
        body: JSON.stringify({
          entryDate: todayISO(),
          title,
          prompt,
          content,
          mood,
          tags: tagsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setContent('');
      setTagsText('');
      qc.invalidateQueries({ queryKey: ['journal'] });
    },
  });

  const deleteEntry = useMutation({
    mutationFn: (id: string) => apiFetch(`/journal/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            Journal & Reflection
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">
              <Lock className="w-3 h-3" /> Encrypted at rest (AES-256-GCM)
            </span>
          </h1>
          <p className="text-sm text-slate-500">Private daily reflections with optional prompts and mood tags.</p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createEntry.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry title (optional)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <select
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            {PROMPTS.map((p) => (
              <option key={p} value={p}>
                Prompt: {p}
              </option>
            ))}
          </select>
          <select
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="Energized">Energized</option>
            <option value="Calm">Calm</option>
            <option value="Focused">Focused</option>
            <option value="Stressed">Stressed</option>
            <option value="Tired">Tired</option>
          </select>
        </div>

        <textarea
          required
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write your reflection..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Tags (comma-separated, e.g. energy, work)"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <button className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium">
            Save Encrypted Entry
          </button>
        </div>
      </form>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search journal entries..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <select
          value={moodFilter}
          onChange={(e) => setMoodFilter(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">All moods</option>
          <option value="Energized">Energized</option>
          <option value="Calm">Calm</option>
          <option value="Focused">Focused</option>
          <option value="Stressed">Stressed</option>
          <option value="Tired">Tired</option>
        </select>
      </div>

      <div className="space-y-4">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs text-slate-500">
                  {entry.entryDate} {entry.mood ? `· ${entry.mood}` : ''}
                </div>
                <h2 className="font-semibold text-base">{entry.title || 'Daily Reflection'}</h2>
                {entry.prompt && <div className="text-xs italic text-slate-500">{entry.prompt}</div>}
              </div>
              <button
                onClick={() => deleteEntry.mutate(entry.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">{entry.content}</p>
            {entry.tags.length > 0 && (
              <div className="flex gap-1.5 flex-wrap pt-1">
                {entry.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
