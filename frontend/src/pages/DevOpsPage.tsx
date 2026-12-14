import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import {
  Server,
  ShieldAlert,
  Copy,
  Check,
  Plus,
  Trash2,
  AlertTriangle,
  Activity,
  HardDrive,
  Lock,
  Terminal,
  Search,
  Download,
  ClipboardCheck,
  Clock,
  FileText,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface DevOpsResource {
  id: string;
  name: string;
  provider: string;
  resourceType: string;
  environment: string;
  regionOrHost: string | null;
  backupStatus: 'OK' | 'PENDING' | 'FAILED';
  lastBackupAt: string | null;
  sslExpiresAt: string | null;
  status: 'HEALTHY' | 'DEGRADED' | 'MAINTENANCE';
  notes: string | null;
}

interface DevOpsIncident {
  id: string;
  title: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
  summary: string | null;
  resolvedAt: string | null;
  createdAt: string;
  resource?: { id: string; name: string } | null;
}

interface DevOpsCommand {
  id: string;
  title: string;
  category: string;
  command: string;
  notes: string | null;
}

interface DevOpsOverview {
  boundaryNotice: string;
  resources: DevOpsResource[];
  incidents: DevOpsIncident[];
  commands: DevOpsCommand[];
}

const READONLY_TEMPLATES: Array<{ title: string; category: string; command: string; notes: string }> = [
  {
    title: 'Inspect SSL Certificate Expiry',
    category: 'SSL',
    command: 'echo | openssl s_client -servername example.com -connect example.com:443 2>/dev/null | openssl x509 -noout -dates',
    notes: 'Read-only TLS validity check; replace domain before running.',
  },
  {
    title: 'Check Disk & Inode Headroom',
    category: 'Diagnostics',
    command: 'df -hT && df -ih',
    notes: 'Identify full volumes or exhausted inodes on Linux hosts.',
  },
  {
    title: 'List Non-Running Kubernetes Pods',
    category: 'Kubernetes',
    command: 'kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded',
    notes: 'Surfaces CrashLoopBackOff, Pending, or Error pods across namespaces.',
  },
  {
    title: 'Verify Active Listening Ports',
    category: 'Networking',
    command: 'ss -tulpn',
    notes: 'Read-only socket inspection to confirm expected service bindings.',
  },
  {
    title: 'Recent Container Health & Restarts',
    category: 'Docker',
    command: 'docker ps --format "table {{.Names}}\\t{{.Status}}\\t{{.RunningFor}}"',
    notes: 'Quick overview of container uptime and restart loops.',
  },
];

const DEFAULT_CHECKLIST = [
  { id: 'chk-backup', label: 'Verified latest database snapshot & backup checksum' },
  { id: 'chk-ssl', label: 'Confirmed zero SSL certificates expiring within 14 days' },
  { id: 'chk-logs', label: 'Reviewed 5xx error budget & P95 latency baseline' },
  { id: 'chk-rollback', label: 'Documented rollback target release & smoke-test route' },
  { id: 'chk-secrets', label: 'Confirmed zero production keys/tokens stored outside secret manager' },
];

function getSslDaysLeft(sslExpiresAt: string | null): number | null {
  if (!sslExpiresAt) return null;
  return Math.ceil((new Date(sslExpiresAt).getTime() - Date.now()) / 86400000);
}

export function DevOpsPage() {
  const isNativeApk = Capacitor.isNativePlatform();
  const { showToast } = useAppStore();
  const qc = useQueryClient();

  const [tab, setTab] = useState<'inventory' | 'ssl' | 'incidents' | 'commands' | 'runbook'>('inventory');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [err, setErr] = useState('');

  // Resource form
  const [resName, setResName] = useState('');
  const [provider, setProvider] = useState<'AWS' | 'VERCEL' | 'LINUX' | 'K8S' | 'DB'>('AWS');
  const [resourceType, setResourceType] = useState('EC2');
  const [environment, setEnvironment] = useState<'PRODUCTION' | 'STAGING' | 'DEVELOPMENT'>('PRODUCTION');
  const [regionOrHost, setRegionOrHost] = useState('ap-south-1');
  const [backupStatus, setBackupStatus] = useState<'OK' | 'PENDING' | 'FAILED'>('OK');
  const [resStatus, setResStatus] = useState<'HEALTHY' | 'DEGRADED' | 'MAINTENANCE'>('HEALTHY');
  const [sslExpiresAt, setSslExpiresAt] = useState('');
  const [resNotes, setResNotes] = useState('');

  // Web Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [envFilter, setEnvFilter] = useState<string>('ALL');
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [attentionOnly, setAttentionOnly] = useState(false);

  // Incident form & filters
  const [incTitle, setIncTitle] = useState('');
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [incResourceId, setIncResourceId] = useState('');
  const [incSummary, setIncSummary] = useState('');
  const [incFilter, setIncFilter] = useState<'ALL' | 'OPEN' | 'INVESTIGATING' | 'RESOLVED'>('ALL');
  const [editingSummaryId, setEditingSummaryId] = useState<string | null>(null);
  const [editingSummaryText, setEditingSummaryText] = useState('');

  // Command form & filters
  const [cmdTitle, setCmdTitle] = useState('');
  const [cmdCategory, setCmdCategory] = useState('Diagnostics');
  const [cmdText, setCmdText] = useState('');
  const [cmdNotes, setCmdNotes] = useState('');
  const [cmdSearch, setCmdSearch] = useState('');
  const [cmdCategoryFilter, setCmdCategoryFilter] = useState('ALL');

  // Web Readiness Runbook checklist
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const { data } = useQuery({
    queryKey: ['devops-overview'],
    queryFn: () => apiFetch<DevOpsOverview>('/devops/overview'),
  });

  const addResource = useMutation({
    mutationFn: () =>
      apiFetch('/devops/resources', {
        method: 'POST',
        body: JSON.stringify({
          name: resName,
          provider,
          resourceType,
          environment,
          regionOrHost,
          backupStatus,
          status: resStatus,
          sslExpiresAt: sslExpiresAt || null,
          notes: resNotes || null,
        }),
      }),
    onSuccess: () => {
      setResName('');
      setSslExpiresAt('');
      setResNotes('');
      setErr('');
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
      showToast('Resource added to DevOps inventory');
    },
    onError: (e: Error) => setErr(e.message),
  });

  const patchResource = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        backupStatus?: 'OK' | 'PENDING' | 'FAILED';
        status?: 'HEALTHY' | 'DEGRADED' | 'MAINTENANCE';
        sslExpiresAt?: string | null;
        notes?: string | null;
      };
    }) =>
      apiFetch(`/devops/resources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const deleteResource = useMutation({
    mutationFn: (id: string) => apiFetch(`/devops/resources/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['devops-overview'] }),
  });

  const addIncident = useMutation({
    mutationFn: () =>
      apiFetch('/devops/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: incTitle,
          severity,
          resourceId: incResourceId || null,
          summary: incSummary || null,
        }),
      }),
    onSuccess: () => {
      setIncTitle('');
      setIncSummary('');
      setErr('');
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
      showToast('Incident logged');
    },
    onError: (e: Error) => setErr(e.message),
  });

  const updateIncident = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        status?: 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
        severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
        summary?: string | null;
      };
    }) =>
      apiFetch(`/devops/incidents/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setEditingSummaryId(null);
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const addCommand = useMutation({
    mutationFn: (custom?: { title: string; category: string; command: string; notes?: string }) =>
      apiFetch('/devops/commands', {
        method: 'POST',
        body: JSON.stringify(
          custom || {
            title: cmdTitle,
            category: cmdCategory,
            command: cmdText,
            notes: cmdNotes || null,
          }
        ),
      }),
    onSuccess: (_res, custom) => {
      if (!custom) {
        setCmdTitle('');
        setCmdText('');
        setCmdNotes('');
      }
      setErr('');
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
      showToast('Command saved to library');
    },
    onError: (e: Error) => setErr(e.message),
  });

  const deleteCommand = useMutation({
    mutationFn: (id: string) => apiFetch(`/devops/commands/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
      showToast('Command removed');
    },
  });

  const copyCommand = async (id: string, text: string, notice = 'Command copied to clipboard') => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast(notice);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const metrics = useMemo(() => {
    const resources = data?.resources || [];
    const incidents = data?.incidents || [];
    const healthyCount = resources.filter((r) => r.status === 'HEALTHY').length;
    const degradedCount = resources.filter((r) => r.status !== 'HEALTHY').length;
    const okBackups = resources.filter((r) => r.backupStatus === 'OK').length;
    const badBackups = resources.filter((r) => r.backupStatus !== 'OK').length;
    const sslSoon = resources.filter((r) => {
      const days = getSslDaysLeft(r.sslExpiresAt);
      return days !== null && days <= 30;
    });
    const openIncidents = incidents.filter((i) => i.status !== 'RESOLVED');
    const resolvedWithTimes = incidents.filter((i) => i.status === 'RESOLVED' && i.resolvedAt);
    const avgMttrHours =
      resolvedWithTimes.length > 0
        ? Math.round(
            (resolvedWithTimes.reduce(
              (acc, inc) =>
                acc +
                Math.max(
                  0,
                  new Date(inc.resolvedAt!).getTime() - new Date(inc.createdAt).getTime()
                ),
              0
            ) /
              resolvedWithTimes.length /
              3600000) *
              10
          ) / 10
        : null;

    return {
      totalResources: resources.length,
      healthyCount,
      degradedCount,
      okBackups,
      badBackups,
      sslSoonCount: sslSoon.length,
      openIncidentsCount: openIncidents.length,
      avgMttrHours,
    };
  }, [data]);

  const filteredResources = useMemo(() => {
    const resources = data?.resources || [];
    return resources.filter((r) => {
      if (envFilter !== 'ALL' && r.environment !== envFilter) return false;
      if (providerFilter !== 'ALL' && r.provider !== providerFilter) return false;
      if (attentionOnly) {
        const sslDays = getSslDaysLeft(r.sslExpiresAt);
        const needsAttn =
          r.backupStatus !== 'OK' ||
          r.status !== 'HEALTHY' ||
          (sslDays !== null && sslDays <= 30);
        if (!needsAttn) return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = `${r.name} ${r.resourceType} ${r.provider} ${r.regionOrHost || ''} ${r.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.resources, envFilter, providerFilter, attentionOnly, searchTerm]);

  const sslSortedResources = useMemo(() => {
    return [...(data?.resources || [])]
      .filter((r) => r.sslExpiresAt)
      .sort(
        (a, b) =>
          new Date(a.sslExpiresAt!).getTime() - new Date(b.sslExpiresAt!).getTime()
      );
  }, [data?.resources]);

  const backupAttentionResources = useMemo(() => {
    return [...(data?.resources || [])].sort((a, b) => {
      const rank = { FAILED: 0, PENDING: 1, OK: 2 };
      return rank[a.backupStatus] - rank[b.backupStatus];
    });
  }, [data?.resources]);

  const filteredIncidents = useMemo(() => {
    const items = data?.incidents || [];
    if (incFilter === 'ALL') return items;
    return items.filter((i) => i.status === incFilter);
  }, [data?.incidents, incFilter]);

  const filteredCommands = useMemo(() => {
    const items = data?.commands || [];
    return items.filter((c) => {
      if (cmdCategoryFilter !== 'ALL' && c.category !== cmdCategoryFilter) return false;
      if (cmdSearch.trim()) {
        const q = cmdSearch.toLowerCase();
        if (!`${c.title} ${c.category} ${c.command} ${c.notes || ''}`.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [data?.commands, cmdCategoryFilter, cmdSearch]);

  const exportInventory = (format: 'json' | 'csv') => {
    if (!data) return;
    if (format === 'json') {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kendra-devops-report-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported DevOps JSON report');
      return;
    }
    const headers = ['Name', 'Provider', 'Type', 'Environment', 'RegionOrHost', 'Status', 'BackupStatus', 'SSLExpiresAt'];
    const rows = data.resources.map((r) => [
      r.name,
      r.provider,
      r.resourceType,
      r.environment,
      r.regionOrHost || '',
      r.status,
      r.backupStatus,
      r.sslExpiresAt ? r.sslExpiresAt.slice(0, 10) : '',
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kendra-devops-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported DevOps inventory CSV');
  };

  /* APK keeps the streamlined original mobile layout untouched */
  if (isNativeApk) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold flex items-center gap-2">
              <Server className="w-6 h-6 text-sky-600" /> DevOps Control Center
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Professional workspace — isolated from personal data.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5">
            {[
              { id: 'inventory', label: 'Servers & AWS' },
              { id: 'incidents', label: 'Incidents' },
              { id: 'commands', label: 'Command Library' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                  tab === t.id ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            {data?.boundaryNotice ||
              'Professional Workspace — Company-authorized read-only metadata only. Never store production credentials, private keys, or API tokens in Kendra.'}
          </span>
        </div>

        {err && <p className="text-sm text-rose-600 font-medium">{err}</p>}

        {tab === 'inventory' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addResource.mutate();
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end"
            >
              <input
                required
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                placeholder="Resource / server name"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as typeof provider)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="AWS">AWS</option>
                <option value="VERCEL">Vercel</option>
                <option value="LINUX">Linux Server</option>
                <option value="K8S">Kubernetes</option>
                <option value="DB">Database</option>
              </select>
              <input
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value)}
                placeholder="Type (EC2, RDS)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <input
                value={regionOrHost}
                onChange={(e) => setRegionOrHost(e.target.value)}
                placeholder="Region / Host"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">SSL Expiry (opt)</label>
                <input
                  type="date"
                  value={sslExpiresAt}
                  onChange={(e) => setSslExpiresAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={backupStatus}
                  onChange={(e) => setBackupStatus(e.target.value as typeof backupStatus)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
                >
                  <option value="OK">Backup OK</option>
                  <option value="PENDING">Pending</option>
                  <option value="FAILED">Failed</option>
                </select>
                <button className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-brand-600 text-white text-xs font-medium px-3 py-2">
                  <Plus className="w-4 h-4" /> Add
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data?.resources.map((r) => {
                const sslDays = getSslDaysLeft(r.sslExpiresAt);
                return (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-slate-500">
                          {r.provider} · {r.resourceType} · {r.environment}
                        </div>
                        <h2 className="font-semibold text-base">{r.name}</h2>
                        {r.regionOrHost && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">{r.regionOrHost}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteResource.mutate(r.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium ${
                            r.backupStatus === 'OK'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                          }`}
                        >
                          Backup: {r.backupStatus}
                        </span>
                        {sslDays !== null && (
                          <span
                            className={`px-2 py-0.5 rounded-full font-medium ${
                              sslDays <= 30
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                : 'bg-slate-100 dark:bg-slate-800'
                            }`}
                          >
                            SSL: {sslDays}d left
                          </span>
                        )}
                      </div>
                      {r.backupStatus !== 'OK' && (
                        <button
                          type="button"
                          onClick={() =>
                            patchResource.mutate({ id: r.id, payload: { backupStatus: 'OK' } })
                          }
                          className="text-brand-700 dark:text-brand-300 hover:underline font-medium"
                        >
                          Mark Backup Verified
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'incidents' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addIncident.mutate();
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-4 gap-2.5"
            >
              <input
                required
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                placeholder="Incident summary..."
                className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <select
                value={incResourceId}
                onChange={(e) => setIncResourceId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">All / Unlinked</option>
                {data?.resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as typeof severity)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
                <button className="flex-1 rounded-lg bg-brand-600 text-white text-xs font-medium px-3 py-2">
                  Log Incident
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {data?.incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5" /> {inc.severity}
                      </span>
                      {inc.resource && <span>· {inc.resource.name}</span>}
                      <span className="text-slate-500">· {formatShortDate(inc.createdAt)}</span>
                    </div>
                    <div className="font-medium text-sm mt-1">{inc.title}</div>
                  </div>

                  <select
                    value={inc.status}
                    onChange={(e) =>
                      updateIncident.mutate({
                        id: inc.id,
                        payload: { status: e.target.value as 'OPEN' | 'INVESTIGATING' | 'RESOLVED' },
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="INVESTIGATING">INVESTIGATING</option>
                    <option value="RESOLVED">RESOLVED</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'commands' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCommand.mutate(undefined);
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-4 gap-2.5"
            >
              <input
                required
                value={cmdTitle}
                onChange={(e) => setCmdTitle(e.target.value)}
                placeholder="Command title"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <input
                required
                value={cmdText}
                onChange={(e) => setCmdText(e.target.value)}
                placeholder="Read-only command snippet..."
                className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
              />
              <button className="rounded-lg bg-brand-600 text-white text-xs font-medium px-4 py-2">
                Save Snippet
              </button>
            </form>

            <div className="space-y-2.5">
              {data?.commands.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{c.title}</span>
                    <button
                      type="button"
                      onClick={() => copyCommand(c.id, c.command)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                    >
                      {copiedId === c.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-950 text-slate-100 text-xs overflow-x-auto font-mono">
                    {c.command}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* Enhanced Web DevOps Control Center */
  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Server className="w-6 h-6 text-sky-600" /> DevOps Control Center
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Professional infrastructure inventory, SSL &amp; backup compliance, incident MTTR, and read-only runbooks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportInventory('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportInventory('json')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
        </div>
      </div>

      {/* Infrastructure KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Fleet Health</div>
            <div className="text-xl font-semibold mt-0.5">
              {metrics.healthyCount}/{metrics.totalResources}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {metrics.degradedCount === 0
                ? 'All services healthy'
                : `${metrics.degradedCount} degraded/maintenance`}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Backup Compliance</div>
            <div className="text-xl font-semibold mt-0.5">
              {metrics.okBackups}/{metrics.totalResources}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {metrics.badBackups === 0
                ? '100% backups verified'
                : `${metrics.badBackups} pending or failed`}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center">
            <HardDrive className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">SSL Monitor (≤30d)</div>
            <div className="text-xl font-semibold mt-0.5">{metrics.sslSoonCount}</div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {metrics.sslSoonCount === 0 ? 'No urgent renewals' : 'Certificates need renewal'}
            </div>
          </div>
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              metrics.sslSoonCount > 0
                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600'
                : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600'
            }`}
          >
            <Lock className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Incidents &amp; MTTR</div>
            <div className="text-xl font-semibold mt-0.5">{metrics.openIncidentsCount} open</div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {metrics.avgMttrHours !== null
                ? `Avg resolution: ${metrics.avgMttrHours}h`
                : 'No resolved incidents yet'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Navigation Tabs + Isolation Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-0.5">
          {[
            { id: 'inventory', label: 'Servers & AWS' },
            { id: 'ssl', label: 'SSL & Backups' },
            { id: 'incidents', label: 'Incidents & MTTR' },
            { id: 'commands', label: 'Command Library' },
            { id: 'runbook', label: 'Readiness Runbook' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>Read-only metadata only · Never store secrets or API keys</span>
        </div>
      </div>

      {err && <p className="text-sm text-rose-600 font-medium">{err}</p>}

      {tab === 'inventory' && (
        <div className="space-y-5">
          {/* Add Resource Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addResource.mutate();
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
              <div className="lg:col-span-2">
                <label className="text-[11px] text-slate-500 block mb-1">Resource / Server Name</label>
                <input
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="e.g. prod-api-cluster-01"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Provider</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as typeof provider)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="AWS">AWS</option>
                  <option value="VERCEL">Vercel</option>
                  <option value="LINUX">Linux Server</option>
                  <option value="K8S">Kubernetes</option>
                  <option value="DB">Database</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Type</label>
                <input
                  value={resourceType}
                  onChange={(e) => setResourceType(e.target.value)}
                  placeholder="EC2, RDS, EKS"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Environment</label>
                <select
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value as typeof environment)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="PRODUCTION">PRODUCTION</option>
                  <option value="STAGING">STAGING</option>
                  <option value="DEVELOPMENT">DEVELOPMENT</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Region / Host</label>
                <input
                  value={regionOrHost}
                  onChange={(e) => setRegionOrHost(e.target.value)}
                  placeholder="ap-south-1"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">SSL Expiry (opt)</label>
                <input
                  type="date"
                  value={sslExpiresAt}
                  onChange={(e) => setSslExpiresAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Backup Status</label>
                <select
                  value={backupStatus}
                  onChange={(e) => setBackupStatus(e.target.value as typeof backupStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm"
                >
                  <option value="OK">Backup OK</option>
                  <option value="PENDING">Pending</option>
                  <option value="FAILED">Failed</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Health State</label>
                <select
                  value={resStatus}
                  onChange={(e) => setResStatus(e.target.value as typeof resStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm"
                >
                  <option value="HEALTHY">HEALTHY</option>
                  <option value="DEGRADED">DEGRADED</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="text-[11px] text-slate-500 block mb-1">Operational Notes</label>
                <input
                  value={resNotes}
                  onChange={(e) => setResNotes(e.target.value)}
                  placeholder="Read-only SLA, owner team, or runbook note..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <button className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium px-4 py-2.5">
                <Plus className="w-4 h-4" /> Add Resource
              </button>
            </div>
          </form>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search servers, regions, types..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="ALL">All Environments</option>
              <option value="PRODUCTION">PRODUCTION</option>
              <option value="STAGING">STAGING</option>
              <option value="DEVELOPMENT">DEVELOPMENT</option>
            </select>
            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="ALL">All Providers</option>
              <option value="AWS">AWS</option>
              <option value="VERCEL">Vercel</option>
              <option value="LINUX">Linux</option>
              <option value="K8S">Kubernetes</option>
              <option value="DB">Database</option>
            </select>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={attentionOnly}
                onChange={(e) => setAttentionOnly(e.target.checked)}
              />
              Needs attention only
            </label>
          </div>

          {filteredResources.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
              No resources match the current filter. Add your first server or adjust filters above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredResources.map((r) => {
                const sslDays = getSslDaysLeft(r.sslExpiresAt);
                return (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-200">
                            {r.environment}
                          </span>
                          <span>
                            {r.provider} · {r.resourceType}
                          </span>
                        </div>
                        <h2 className="font-semibold text-base mt-1">{r.name}</h2>
                        {r.regionOrHost && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {r.regionOrHost}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`Health status for ${r.name}`}
                          value={r.status}
                          onChange={(e) =>
                            patchResource.mutate({
                              id: r.id,
                              payload: {
                                status: e.target.value as 'HEALTHY' | 'DEGRADED' | 'MAINTENANCE',
                              },
                            })
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                            r.status === 'HEALTHY'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                              : r.status === 'DEGRADED'
                                ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200'
                          }`}
                        >
                          <option value="HEALTHY">HEALTHY</option>
                          <option value="DEGRADED">DEGRADED</option>
                          <option value="MAINTENANCE">MAINTENANCE</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => deleteResource.mutate(r.id)}
                          aria-label={`Delete ${r.name}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {r.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-lg px-2.5 py-1.5">
                        {r.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Backup status for ${r.name}`}
                          value={r.backupStatus}
                          onChange={(e) =>
                            patchResource.mutate({
                              id: r.id,
                              payload: {
                                backupStatus: e.target.value as 'OK' | 'PENDING' | 'FAILED',
                              },
                            })
                          }
                          className={`px-2 py-0.5 rounded-full font-medium border-0 ${
                            r.backupStatus === 'OK'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                          }`}
                        >
                          <option value="OK">Backup: OK</option>
                          <option value="PENDING">Backup: PENDING</option>
                          <option value="FAILED">Backup: FAILED</option>
                        </select>

                        {sslDays !== null && (
                          <span
                            className={`px-2 py-0.5 rounded-full font-medium ${
                              sslDays <= 30
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                : 'bg-slate-100 dark:bg-slate-800'
                            }`}
                          >
                            {sslDays < 0 ? `SSL expired ${Math.abs(sslDays)}d ago` : `SSL: ${sslDays}d left`}
                          </span>
                        )}
                      </div>

                      {r.lastBackupAt && (
                        <span className="text-[11px] text-slate-500">
                          Verified {formatShortDate(r.lastBackupAt)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'ssl' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* SSL Expiry Timeline */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-600" /> SSL Certificate Expiry Monitor
              </h2>
              <span className="text-xs text-slate-500">{sslSortedResources.length} tracked</span>
            </div>
            {sslSortedResources.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No resources with SSL expiry dates recorded yet. Add an expiry date when registering a server or domain.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sslSortedResources.map((r) => {
                  const days = getSslDaysLeft(r.sslExpiresAt)!;
                  const next90 = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
                  return (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-medium text-sm">{r.name}</div>
                        <div className="text-xs text-slate-500">
                          {r.regionOrHost || r.provider} · Expires {formatShortDate(r.sslExpiresAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            days <= 14
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                              : days <= 30
                                ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                          }`}
                        >
                          {days < 0 ? `${Math.abs(days)}d overdue` : `${days}d left`}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patchResource.mutate({ id: r.id, payload: { sslExpiresAt: next90 } })
                          }
                          className="text-xs font-medium text-brand-700 dark:text-brand-300 hover:underline"
                        >
                          Renew +90d
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Backup Audit Queue */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-sky-600" /> Backup Audit Queue
              </h2>
              <span className="text-xs text-slate-500">
                {metrics.okBackups}/{metrics.totalResources} verified
              </span>
            </div>
            {backupAttentionResources.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No infrastructure resources registered yet.</p>
            ) : (
              <div className="space-y-2.5">
                {backupAttentionResources.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-medium text-sm">{r.name}</div>
                      <div className="text-xs text-slate-500">
                        {r.provider} · {r.environment}
                        {r.lastBackupAt ? ` · Last check ${formatShortDate(r.lastBackupAt)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          r.backupStatus === 'OK'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                            : r.backupStatus === 'FAILED'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                        }`}
                      >
                        {r.backupStatus}
                      </span>
                      {r.backupStatus !== 'OK' && (
                        <button
                          type="button"
                          onClick={() =>
                            patchResource.mutate({ id: r.id, payload: { backupStatus: 'OK' } })
                          }
                          className="px-2.5 py-1 rounded-lg bg-brand-600 text-white text-xs font-medium"
                        >
                          Verify
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'incidents' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addIncident.mutate();
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
          >
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <input
                required
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                placeholder="Incident title..."
                className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <select
                value={incResourceId}
                onChange={(e) => setIncResourceId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">All / Unlinked</option>
                {data?.resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as typeof severity)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
                <button className="flex-1 rounded-lg bg-brand-600 text-white text-xs font-medium px-3 py-2">
                  Log Incident
                </button>
              </div>
            </div>
            <input
              value={incSummary}
              onChange={(e) => setIncSummary(e.target.value)}
              placeholder="Impact, root cause, or remediation summary (optional)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
            />
          </form>

          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'OPEN', 'INVESTIGATING', 'RESOLVED'] as const).map((statusOption) => (
              <button
                key={statusOption}
                type="button"
                onClick={() => setIncFilter(statusOption)}
                className={`px-3 py-1 rounded-full text-xs font-medium border ${
                  incFilter === statusOption
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {statusOption}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredIncidents.map((inc) => {
              const mttrHours =
                inc.resolvedAt && inc.status === 'RESOLVED'
                  ? Math.round(
                      ((new Date(inc.resolvedAt).getTime() - new Date(inc.createdAt).getTime()) /
                        3600000) *
                        10
                    ) / 10
                  : null;
              const postmortemMd = [
                `## Incident: ${inc.title}`,
                `- **Severity:** ${inc.severity}`,
                `- **Status:** ${inc.status}`,
                `- **Resource:** ${inc.resource?.name || 'General'}`,
                `- **Opened:** ${inc.createdAt}`,
                inc.resolvedAt ? `- **Resolved:** ${inc.resolvedAt} (MTTR: ${mttrHours}h)` : null,
                inc.summary ? `\n### Summary\n${inc.summary}` : null,
              ]
                .filter(Boolean)
                .join('\n');

              return (
                <div
                  key={inc.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="w-3.5 h-3.5" /> {inc.severity}
                        </span>
                        {inc.resource && <span>· {inc.resource.name}</span>}
                        <span className="text-slate-500">· Opened {formatShortDate(inc.createdAt)}</span>
                        {mttrHours !== null && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 font-medium">
                            MTTR: {mttrHours}h
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-sm mt-1">{inc.title}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          copyCommand(inc.id, postmortemMd, 'Postmortem Markdown copied')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <FileText className="w-3.5 h-3.5" /> Postmortem
                      </button>

                      <select
                        value={inc.status}
                        onChange={(e) =>
                          updateIncident.mutate({
                            id: inc.id,
                            payload: {
                              status: e.target.value as 'OPEN' | 'INVESTIGATING' | 'RESOLVED',
                            },
                          })
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="INVESTIGATING">INVESTIGATING</option>
                        <option value="RESOLVED">RESOLVED</option>
                      </select>
                    </div>
                  </div>

                  {editingSummaryId === inc.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        updateIncident.mutate({
                          id: inc.id,
                          payload: { summary: editingSummaryText },
                        });
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={editingSummaryText}
                        onChange={(e) => setEditingSummaryText(e.target.value)}
                        placeholder="Add root cause or resolution notes..."
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-1.5 text-xs"
                      />
                      <button className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-medium">
                        Save
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
                      <span>{inc.summary || 'No postmortem summary added yet.'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSummaryId(inc.id);
                          setEditingSummaryText(inc.summary || '');
                        }}
                        className="text-brand-700 dark:text-brand-300 hover:underline shrink-0 font-medium"
                      >
                        Edit Summary
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'commands' && (
        <div className="space-y-4">
          {/* Quick Safe Templates */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-brand-600" /> Quick Read-Only Diagnostic Templates
            </div>
            <div className="flex flex-wrap gap-2">
              {READONLY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.title}
                  type="button"
                  onClick={() => addCommand.mutate(tpl)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-brand-400 text-xs font-medium bg-slate-50 dark:bg-slate-800/60"
                >
                  + {tpl.title}
                </button>
              ))}
            </div>
          </div>

          {/* Add Command Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addCommand.mutate(undefined);
            }}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
          >
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
              <input
                required
                value={cmdTitle}
                onChange={(e) => setCmdTitle(e.target.value)}
                placeholder="Command title"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <select
                value={cmdCategory}
                onChange={(e) => setCmdCategory(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="Diagnostics">Diagnostics</option>
                <option value="Networking">Networking</option>
                <option value="Kubernetes">Kubernetes</option>
                <option value="Docker">Docker</option>
                <option value="AWS">AWS</option>
                <option value="SSL">SSL</option>
                <option value="Database">Database</option>
              </select>
              <input
                required
                value={cmdText}
                onChange={(e) => setCmdText(e.target.value)}
                placeholder="Read-only command snippet..."
                className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
              />
              <button className="rounded-lg bg-brand-600 text-white text-xs font-medium px-4 py-2">
                Save Snippet
              </button>
            </div>
            <input
              value={cmdNotes}
              onChange={(e) => setCmdNotes(e.target.value)}
              placeholder="When to use / safety notes (optional)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
            />
          </form>

          {/* Search & Category Filter */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={cmdSearch}
                onChange={(e) => setCmdSearch(e.target.value)}
                placeholder="Search saved commands..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={cmdCategoryFilter}
              onChange={(e) => setCmdCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="ALL">All Categories</option>
              <option value="Diagnostics">Diagnostics</option>
              <option value="Networking">Networking</option>
              <option value="Kubernetes">Kubernetes</option>
              <option value="Docker">Docker</option>
              <option value="AWS">AWS</option>
              <option value="SSL">SSL</option>
              <option value="Database">Database</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {filteredCommands.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
                      {c.category}
                    </span>
                    <span className="font-medium text-sm">{c.title}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyCommand(c.id, c.command)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                    >
                      {copiedId === c.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCommand.mutate(c.id)}
                      aria-label={`Delete command ${c.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {c.notes && <p className="text-xs text-slate-500">{c.notes}</p>}
                <pre className="p-2.5 rounded-lg bg-slate-950 text-slate-100 text-xs overflow-x-auto font-mono">
                  {c.command}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'runbook' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-base flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-brand-600" /> Pre-Deploy &amp; Readiness Checklist
              </h2>
              <p className="text-xs text-slate-500">
                {checkedIds.length}/{DEFAULT_CHECKLIST.length} checks verified before release or incident closeout
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCheckedIds([])}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  const summary = DEFAULT_CHECKLIST.map(
                    (c) => `- [${checkedIds.includes(c.id) ? 'x' : ' '}] ${c.label}`
                  ).join('\n');
                  copyCommand('runbook-copy', summary, 'Readiness checklist copied as Markdown');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-medium"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Markdown Sign-off
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {DEFAULT_CHECKLIST.map((item) => {
              const checked = checkedIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    checked
                      ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setCheckedIds((prev) =>
                        e.target.checked
                          ? [...prev, item.id]
                          : prev.filter((id) => id !== item.id)
                      )
                    }
                  />
                  <span className={`text-sm ${checked ? 'line-through text-slate-500' : ''}`}>
                    {item.label}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
