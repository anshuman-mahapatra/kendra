import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency, todayISO } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface CalendarReminder {
  id: string;
  title: string;
  amount: number | null;
  remindAt: string;
  refType: string;
  completedAt: string | null;
}

interface CalendarTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt: string | null;
  scheduledTime: string | null;
  estimatedMinutes: number | null;
  workspace: string;
}

interface CalendarAgendaEvent {
  id: string;
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string | null;
  workspace: string;
  category: string;
}

interface CalendarRangeResponse {
  start: string;
  end: string;
  reminders: CalendarReminder[];
  tasks: CalendarTask[];
  agendaEvents: CalendarAgendaEvent[];
}

interface ReminderCalendarModalProps {
  open: boolean;
  initialDate?: string;
  onClose: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function buildMonthGrid(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  const mm = String(monthIndex + 1).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${mm}-${String(d).padStart(2, '0')}`);
  }
  return cells;
}

export function ReminderCalendarModal({
  open,
  initialDate,
  onClose,
}: ReminderCalendarModalProps) {
  const { user, showToast } = useAppStore();
  const qc = useQueryClient();

  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7)) - 1;

  const [selectedDate, setSelectedDate] = useState(initialDate || today);
  const [anchorYear, setAnchorYear] = useState(
    initialDate ? Number(initialDate.slice(0, 4)) : currentYear
  );
  // Span: 'year' shows the selected 12-month year; '3years' shows 36 months starting from anchorYear (always including current month when anchorYear <= currentYear)
  const [spanMode, setSpanMode] = useState<'year' | '3years'>('year');

  // Add item state inside selected date drawer
  const [itemKind, setItemKind] = useState<'REMINDER' | 'TASK' | 'EVENT'>('REMINDER');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:30');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [amount, setAmount] = useState('');
  const [workspace, setWorkspace] = useState<'PERSONAL' | 'PROFESSIONAL'>('PERSONAL');

  const yearsToDisplay = useMemo(() => {
    if (spanMode === 'year') return [anchorYear];
    return [anchorYear, anchorYear + 1, anchorYear + 2];
  }, [spanMode, anchorYear]);

  const rangeStart = `${yearsToDisplay[0]}-01-01`;
  const rangeEnd = `${yearsToDisplay[yearsToDisplay.length - 1]}-12-31`;

  const { data } = useQuery({
    queryKey: ['calendar-range', rangeStart, rangeEnd],
    queryFn: () =>
      apiFetch<CalendarRangeResponse>(
        `/calendar/range?start=${rangeStart}&end=${rangeEnd}`
      ),
    enabled: open,
  });

  // Group items by YYYY-MM-DD for O(1) calendar lookup
  const dateIndex = useMemo(() => {
    const map = new Map<
      string,
      {
        reminders: CalendarReminder[];
        tasks: CalendarTask[];
        events: CalendarAgendaEvent[];
      }
    >();
    const ensure = (iso: string) => {
      if (!map.has(iso)) map.set(iso, { reminders: [], tasks: [], events: [] });
      return map.get(iso)!;
    };
    for (const r of data?.reminders ?? []) {
      ensure(r.remindAt.slice(0, 10)).reminders.push(r);
    }
    for (const t of data?.tasks ?? []) {
      if (t.dueAt) ensure(t.dueAt.slice(0, 10)).tasks.push(t);
    }
    for (const ev of data?.agendaEvents ?? []) {
      ensure(ev.eventDate.slice(0, 10)).events.push(ev);
    }
    return map;
  }, [data]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['calendar-range'] });
    qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    qc.invalidateQueries({ queryKey: ['reminders'] });
    qc.invalidateQueries({ queryKey: ['tasks'] });
  };

  const addItem = useMutation({
    mutationFn: async () => {
      if (itemKind === 'REMINDER') {
        const remindIso = `${selectedDate}T${time || '09:00'}:00.000Z`;
        return apiFetch('/reminders', {
          method: 'POST',
          body: JSON.stringify({
            title,
            remindAt: remindIso,
            refType: amount ? 'BILL' : 'CUSTOM',
            amount: amount ? Number(amount) : null,
            channel: 'BOTH',
          }),
        });
      }
      if (itemKind === 'TASK') {
        return apiFetch('/tasks', {
          method: 'POST',
          body: JSON.stringify({
            title,
            dueAt: `${selectedDate}T18:00:00.000Z`,
            scheduledTime: time || undefined,
            priority,
            workspace,
          }),
        });
      }
      return apiFetch('/agenda-events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          eventDate: selectedDate,
          startTime: time || '09:30',
          workspace,
          category: workspace === 'PROFESSIONAL' ? 'Work' : 'Personal',
        }),
      });
    },
    onSuccess: () => {
      setTitle('');
      setAmount('');
      invalidateAll();
      showToast(`Added to ${selectedDate}`);
    },
  });

  const completeReminder = useMutation({
    mutationFn: (id: string) => apiFetch(`/reminders/${id}/complete`, { method: 'POST' }),
    onSuccess: invalidateAll,
  });

  const deleteReminder = useMutation({
    mutationFn: (id: string) => apiFetch(`/reminders/${id}`, { method: 'DELETE' }),
    onSuccess: invalidateAll,
  });

  const toggleTaskDone = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DONE' | 'TODO' }) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: invalidateAll,
  });

  const deleteEvent = useMutation({
    mutationFn: (id: string) => apiFetch(`/agenda-events/${id}`, { method: 'DELETE' }),
    onSuccess: invalidateAll,
  });

  if (!open) return null;

  const selectedEntries = dateIndex.get(selectedDate) ?? {
    reminders: [],
    tasks: [],
    events: [],
  };

  const selectedDateHuman = new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Full Year and Multi-Year Calendar"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[90vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-brand-600" />
            <div>
              <h2 className="font-bold text-base">
                {spanMode === 'year'
                  ? `${anchorYear} Yearly Calendar`
                  : `${anchorYear}–${anchorYear + 2} (Next 3 Years)`}
              </h2>
              <p className="text-xs text-slate-500">
                Click any date to inspect or add reminders, tasks, and events.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Current Year vs Next 3 Years */}
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSpanMode('year')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  spanMode === 'year'
                    ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                1 Year (12 Months)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnchorYear(currentYear);
                  setSpanMode('3years');
                }}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  spanMode === '3years'
                    ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Next 3 Years (36 Months)
              </button>
            </div>

            {/* Quick Year Stepper */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-1.5 py-1 text-xs">
              <button
                type="button"
                onClick={() => setAnchorYear((y) => y - 1)}
                aria-label="Previous year"
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnchorYear(currentYear);
                  setSelectedDate(today);
                }}
                className="px-2 py-0.5 rounded font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setAnchorYear((y) => y + 1)}
                aria-label="Next year"
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close calendar"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Calendar Months Grid */}
          <div className="lg:col-span-8 overflow-y-auto p-4 md:p-5 space-y-8 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            {yearsToDisplay.map((yr) => {
              // Ensure current month comes first in multi-year mode OR clearly mark it in the full year grid
              const monthIndices = Array.from({ length: 12 }, (_, m) => m);
              return (
                <div key={yr} className="space-y-3">
                  <div className="flex items-center justify-between sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur py-1 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="font-bold text-sm text-brand-700 dark:text-brand-300">
                      {yr} {yr === currentYear ? '· Current Year' : ''}
                    </h3>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-brand-600" /> Reminder
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500" /> Task
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-sky-500" /> Event
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {monthIndices.map((mIdx) => {
                      const cells = buildMonthGrid(yr, mIdx);
                      const isCurrentMonth = yr === currentYear && mIdx === currentMonth;
                      return (
                        <div
                          key={`${yr}-${mIdx}`}
                          className={`rounded-xl border p-3 ${
                            isCurrentMonth
                              ? 'border-brand-400 dark:border-brand-600 bg-brand-50/30 dark:bg-brand-950/20'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold">
                              {MONTH_NAMES[mIdx]} {yr}
                            </span>
                            {isCurrentMonth && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-100 dark:bg-brand-900 text-brand-700 dark:text-brand-200">
                                Current
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] text-slate-400 mb-1">
                            {WEEKDAYS.map((wd, i) => (
                              <span key={i}>{wd}</span>
                            ))}
                          </div>

                          <div className="grid grid-cols-7 gap-0.5 text-center">
                            {cells.map((iso, idx) => {
                              if (!iso) return <div key={`empty-${idx}`} className="h-7" />;
                              const entry = dateIndex.get(iso);
                              const hasRem = (entry?.reminders.filter((r) => !r.completedAt).length ?? 0) > 0;
                              const hasTask = (entry?.tasks.filter((t) => t.status !== 'DONE').length ?? 0) > 0;
                              const hasEv = (entry?.events.length ?? 0) > 0;
                              const isSelected = iso === selectedDate;
                              const isTodayCell = iso === today;

                              return (
                                <button
                                  key={iso}
                                  type="button"
                                  onClick={() => setSelectedDate(iso)}
                                  className={`h-7 rounded-md flex flex-col items-center justify-center text-[11px] transition-colors ${
                                    isSelected
                                      ? 'bg-brand-600 text-white font-semibold'
                                      : isTodayCell
                                        ? 'ring-1 ring-brand-500 font-semibold text-brand-700 dark:text-brand-200'
                                        : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="leading-none">{Number(iso.slice(8, 10))}</span>
                                  {(hasRem || hasTask || hasEv) && (
                                    <span className="flex items-center gap-0.5 mt-0.5">
                                      {hasRem && (
                                        <span
                                          className={`w-1 h-1 rounded-full ${
                                            isSelected ? 'bg-white' : 'bg-brand-600'
                                          }`}
                                        />
                                      )}
                                      {hasTask && (
                                        <span
                                          className={`w-1 h-1 rounded-full ${
                                            isSelected ? 'bg-amber-200' : 'bg-amber-500'
                                          }`}
                                        />
                                      )}
                                      {hasEv && (
                                        <span
                                          className={`w-1 h-1 rounded-full ${
                                            isSelected ? 'bg-sky-200' : 'bg-sky-500'
                                          }`}
                                        />
                                      )}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Panel: Selected Date Items & Quick Add */}
          <div className="lg:col-span-4 overflow-y-auto p-4 md:p-5 space-y-5 bg-slate-50/70 dark:bg-slate-950/40">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-300">
                  Selected Date
                </div>
                <div className="font-bold text-base">{selectedDateHuman}</div>
              </div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedDate(e.target.value);
                    setAnchorYear(Number(e.target.value.slice(0, 4)));
                  }
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
              />
            </div>

            {/* Add Reminder / Task / Event for Selected Date */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addItem.mutate();
              }}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <CalendarPlus className="w-3.5 h-3.5 text-brand-600" />
                  Schedule on {selectedDate}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
                {(['REMINDER', 'TASK', 'EVENT'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setItemKind(k)}
                    className={`py-1 rounded-md font-medium ${
                      itemKind === k
                        ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-200 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {k === 'REMINDER' ? 'Reminder' : k === 'TASK' ? 'Task' : 'Event'}
                  </button>
                ))}
              </div>

              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  itemKind === 'REMINDER'
                    ? 'Reminder or bill title...'
                    : itemKind === 'TASK'
                      ? 'Task title...'
                      : 'Event or meeting title...'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
                />
                {itemKind === 'REMINDER' && (
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Amount (optional)"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
                  />
                )}
                {itemKind === 'TASK' && (
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                )}
                {itemKind === 'EVENT' && (
                  <select
                    value={workspace}
                    onChange={(e) =>
                      setWorkspace(e.target.value as 'PERSONAL' | 'PROFESSIONAL')
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="PERSONAL">Personal</option>
                    <option value="PROFESSIONAL">Work</option>
                  </select>
                )}
              </div>

              <button
                type="submit"
                disabled={addItem.isPending}
                className="w-full py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {addItem.isPending ? 'Saving...' : `Add ${itemKind.toLowerCase()} to ${selectedDate}`}
              </button>
            </form>

            {/* Items for Selected Date */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Schedule & Reminders ({selectedEntries.reminders.length + selectedEntries.tasks.length + selectedEntries.events.length})
              </h4>

              {selectedEntries.reminders.length === 0 &&
              selectedEntries.tasks.length === 0 &&
              selectedEntries.events.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500">
                  Nothing scheduled for {selectedDate} yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedEntries.reminders.map((r) => (
                    <div
                      key={r.id}
                      className={`p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs ${
                        r.completedAt ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-semibold uppercase text-brand-600 dark:text-brand-300">
                          {r.refType} Reminder · {r.remindAt.slice(11, 16)}
                        </span>
                        <div className={`font-medium truncate ${r.completedAt ? 'line-through' : ''}`}>
                          {r.title}
                        </div>
                        {r.amount !== null && (
                          <div className="text-slate-500">
                            {formatCurrency(r.amount, user?.currency, user?.locale)}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!r.completedAt && (
                          <button
                            type="button"
                            onClick={() => completeReminder.mutate(r.id)}
                            title="Mark done"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 text-emerald-600"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteReminder.mutate(r.id)}
                          title="Delete reminder"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {selectedEntries.tasks.map((t) => (
                    <div
                      key={t.id}
                      className={`p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs ${
                        t.status === 'DONE' ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-300">
                          Task · {t.priority} {t.scheduledTime ? `· ${t.scheduledTime}` : ''}
                        </span>
                        <div className={`font-medium truncate ${t.status === 'DONE' ? 'line-through' : ''}`}>
                          {t.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          toggleTaskDone.mutate({
                            id: t.id,
                            status: t.status === 'DONE' ? 'TODO' : 'DONE',
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 text-emerald-600 shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {selectedEntries.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-semibold uppercase text-sky-600 dark:text-sky-300">
                          Event · {ev.startTime} · {ev.workspace}
                        </span>
                        <div className="font-medium truncate">{ev.title}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteEvent.mutate(ev.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
