export function formatCurrency(amount: number | string, currency = 'INR', locale = 'en-IN'): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  try {
    return new Intl.NumberFormat(locale || 'en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    }).format(Number.isFinite(num) ? num : 0);
  } catch {
    return `${currency} ${Number(num || 0).toFixed(2)}`;
  }
}

export function formatShortDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '—';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatRelativeDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '—';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '—';

  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startTarget - startToday) / 86400000);

  if (diffDays === 0) return 'today';
  if (diffDays === 1) return 'tomorrow';
  if (diffDays === -1) return 'yesterday';
  if (diffDays > 1) return `in ${diffDays} days`;
  return `${Math.abs(diffDays)} days overdue`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonthISO(): string {
  return new Date().toISOString().slice(0, 7);
}

export function getTimeGreeting(name?: string | null, now = new Date()): string {
  const hour = now.getHours();
  const salutation =
    hour >= 6 && hour < 12
      ? 'Good Morning'
      : hour >= 12 && hour < 16
        ? 'Good Afternoon'
        : hour >= 16 && hour < 20
          ? 'Good Evening'
          : 'Good Night';
  const displayName = name?.trim() || 'there';
  return `${salutation}, ${displayName}`;
}
