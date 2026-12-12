import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAppStore, WorkspaceScope } from '../store/useAppStore';
import { DailyCommandSections, DashboardData } from '../components/DailyCommandSections';

export function PlannerPage() {
  const { activeWorkspace, setActiveWorkspace } = useAppStore();
  const queryKey = ['dashboard-today', activeWorkspace];

  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => apiFetch<DashboardData>(`/dashboard/today?workspace=${activeWorkspace}`),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-5 animate-pulse" aria-label="Loading daily planner">
        <div className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-brand-600" /> Planner &amp; Reminders
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Up Next schedule, Top Priorities, Habits Check-In, and Upcoming Reminders with 3-year calendar.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-xs">
          {(['ALL', 'PERSONAL', 'PROFESSIONAL'] as WorkspaceScope[]).map((ws) => (
            <button
              key={ws}
              type="button"
              onClick={() => setActiveWorkspace(ws)}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                activeWorkspace === ws
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {ws === 'ALL' ? 'All' : ws === 'PERSONAL' ? 'Personal' : 'Work'}
            </button>
          ))}
        </div>
      </div>

      <DailyCommandSections data={data} queryKey={queryKey} />
    </div>
  );
}
