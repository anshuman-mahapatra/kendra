import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Server, ShieldAlert, Copy, Check, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface DevOpsOverview {
  boundaryNotice: string;
  resources: Array<{
    id: string;
    name: string;
    provider: string;
    resourceType: string;
    environment: string;
    regionOrHost: string | null;
    backupStatus: 'OK' | 'PENDING' | 'FAILED';
    sslExpiresAt: string | null;
    status: string;
    notes: string | null;
  }>;
  incidents: Array<{
    id: string;
    title: string;
    severity: string;
    status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
    summary: string | null;
    createdAt: string;
    resource?: { id: string; name: string } | null;
  }>;
  commands: Array<{
    id: string;
    title: string;
    category: string;
    command: string;
    notes: string | null;
  }>;
}

export function DevOpsPage() {
  const { showToast } = useAppStore();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'inventory' | 'incidents' | 'commands'>('inventory');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [err, setErr] = useState('');

  // Resource form
  const [resName, setResName] = useState('');
  const [provider, setProvider] = useState<'AWS' | 'VERCEL' | 'LINUX' | 'K8S' | 'DB'>('AWS');
  const [resourceType, setResourceType] = useState('EC2');
  const [regionOrHost, setRegionOrHost] = useState('ap-south-1');
  const [backupStatus, setBackupStatus] = useState<'OK' | 'PENDING' | 'FAILED'>('OK');
  const [sslExpiresAt, setSslExpiresAt] = useState('');

  // Incident form
  const [incTitle, setIncTitle] = useState('');
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('MEDIUM');
  const [incResourceId, setIncResourceId] = useState('');

  // Command form
  const [cmdTitle, setCmdTitle] = useState('');
  const [cmdText, setCmdText] = useState('');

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
          regionOrHost,
          backupStatus,
          sslExpiresAt: sslExpiresAt || null,
        }),
      }),
    onSuccess: () => {
      setResName('');
      setSslExpiresAt('');
      setErr('');
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const updateBackup = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'OK' | 'PENDING' | 'FAILED' }) =>
      apiFetch(`/devops/resources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ backupStatus: status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['devops-overview'] }),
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
        }),
      }),
    onSuccess: () => {
      setIncTitle('');
      setErr('');
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const updateIncident = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' }) =>
      apiFetch(`/devops/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  const addCommand = useMutation({
    mutationFn: () =>
      apiFetch('/devops/commands', {
        method: 'POST',
        body: JSON.stringify({ title: cmdTitle, command: cmdText }),
      }),
    onSuccess: () => {
      setCmdTitle('');
      setCmdText('');
      setErr('');
      qc.invalidateQueries({ queryKey: ['devops-overview'] });
    },
    onError: (e: Error) => setErr(e.message),
  });

  const copyCommand = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast('Command copied to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  };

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

      {/* Explicit Isolation & No-Credentials Guardrail */}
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
              const sslDays = r.sslExpiresAt
                ? Math.ceil((new Date(r.sslExpiresAt).getTime() - Date.now()) / 86400000)
                : null;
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
                        onClick={() => updateBackup.mutate({ id: r.id, status: 'OK' })}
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
                      status: e.target.value as 'OPEN' | 'INVESTIGATING' | 'RESOLVED',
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
              addCommand.mutate();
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
