import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileLock2, Trash2, Upload } from 'lucide-react';
import { API_BASE, apiFetch } from '../lib/api';
import { formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface DocumentItem {
  id: string;
  title: string;
  category: string;
  documentNumber: string | null;
  mimeType: string;
  sizeBytes: number;
  expiryDate: string | null;
  createdAt: string;
}

export function DocumentsPage() {
  const qc = useQueryClient();
  const { accessToken } = useAppStore();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Identity');
  const [documentNumber, setDocumentNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');

  const { data: docs = [] } = useQuery({
    queryKey: ['documents'],
    queryFn: () => apiFetch<DocumentItem[]>('/documents'),
  });

  const uploadDoc = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Please choose a PDF or image file');
      const form = new FormData();
      form.append('file', file);
      form.append('title', title);
      form.append('category', category);
      if (documentNumber) form.append('documentNumber', documentNumber);
      if (expiryDate) form.append('expiryDate', expiryDate);
      return apiFetch('/documents', { method: 'POST', body: form });
    },
    onSuccess: () => {
      setTitle('');
      setDocumentNumber('');
      setExpiryDate('');
      setFile(null);
      setError('');
      qc.invalidateQueries({ queryKey: ['documents'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
    onError: (e: Error) => setError(e.message),
  });

  const deleteDoc = useMutation({
    mutationFn: (id: string) => apiFetch(`/documents/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['documents'] }),
  });

  const downloadDoc = async (doc: DocumentItem) => {
    const res = await fetch(`${API_BASE}/documents/${doc.id}/download`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.title;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <FileLock2 className="w-6 h-6 text-brand-600" /> Document Vault
        </h1>
        <p className="text-sm text-slate-500">
          Store passports, insurance, and tax files privately with automatic 30, 7, and 1-day expiry reminders.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          uploadDoc.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Document title (e.g., Passport)"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="Identity">Identity</option>
          <option value="Insurance">Insurance</option>
          <option value="Finance">Finance / Tax</option>
          <option value="Health">Health</option>
          <option value="Other">Other</option>
        </select>
        <input
          value={documentNumber}
          onChange={(e) => setDocumentNumber(e.target.value)}
          placeholder="Doc # (optional)"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <div>
          <label className="text-[11px] text-slate-500 block mb-1">Expiry date (optional)</label>
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm"
          />
        </div>
        <div className="flex gap-2 items-center">
          <input
            required
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="text-xs w-full"
          />
          <button className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-medium shrink-0">
            <Upload className="w-3.5 h-3.5" /> Upload
          </button>
        </div>
      </form>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {docs.length === 0 ? (
          <div className="md:col-span-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
            Vault is empty. Upload PDF or image documents above.
          </div>
        ) : (
          docs.map((doc) => {
            const daysLeft = doc.expiryDate
              ? Math.ceil((new Date(doc.expiryDate).getTime() - Date.now()) / 86400000)
              : null;
            return (
              <div
                key={doc.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span>{doc.category}</span>
                    {daysLeft !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          daysLeft <= 30
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                            : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        {daysLeft >= 0 ? `Expires in ${daysLeft}d` : 'Expired'}
                      </span>
                    )}
                  </div>
                  <h2 className="font-semibold text-base">{doc.title}</h2>
                  {doc.documentNumber && (
                    <p className="text-xs text-slate-500">No: {doc.documentNumber}</p>
                  )}
                  {doc.expiryDate && (
                    <p className="text-xs text-slate-500">Expires: {formatShortDate(doc.expiryDate)}</p>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => downloadDoc(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                  <button
                    onClick={() => deleteDoc.mutate(doc.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
