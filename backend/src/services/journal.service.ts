import { prisma } from '../lib/prisma';
import { decryptField, encryptField } from '../lib/crypto';
import { AppError } from '../middleware/errorHandler';

function formatEntry(entry: {
  id: string;
  entryDate: Date;
  title: string | null;
  prompt: string | null;
  contentEncrypted: string;
  mood: string | null;
  tags: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  let content = '';
  try {
    content = decryptField(entry.contentEncrypted);
  } catch {
    content = '[Decryption error]';
  }
  return {
    id: entry.id,
    entryDate: entry.entryDate.toISOString().slice(0, 10),
    title: entry.title,
    prompt: entry.prompt,
    content,
    mood: entry.mood,
    tags: Array.isArray(entry.tags) ? entry.tags : [],
    encryptedAtRest: true,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

export async function listJournalEntries(
  userId: string,
  filters?: { q?: string; mood?: string; tag?: string; date?: string }
) {
  const entries = await prisma.journalEntry.findMany({
    where: {
      userId,
      ...(filters?.mood ? { mood: filters.mood } : {}),
      ...(filters?.date ? { entryDate: new Date(`${filters.date.slice(0, 10)}T00:00:00Z`) } : {}),
    },
    orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
  });

  let formatted = entries.map(formatEntry);

  if (filters?.tag) {
    const tagLower = filters.tag.toLowerCase();
    formatted = formatted.filter((e) =>
      e.tags.some((t) => String(t).toLowerCase() === tagLower)
    );
  }

  if (filters?.q) {
    const qLower = filters.q.toLowerCase();
    formatted = formatted.filter(
      (e) =>
        e.content.toLowerCase().includes(qLower) ||
        (e.title && e.title.toLowerCase().includes(qLower))
    );
  }

  return formatted;
}

export async function getJournalEntry(userId: string, entryId: string) {
  const entry = await prisma.journalEntry.findFirst({ where: { id: entryId, userId } });
  if (!entry) throw new AppError(404, 'Journal entry not found');
  return formatEntry(entry);
}

export async function createJournalEntry(
  userId: string,
  data: {
    entryDate?: string;
    title?: string;
    prompt?: string;
    content: string;
    mood?: string;
    tags?: string[];
  }
) {
  const entryDate = data.entryDate
    ? new Date(`${data.entryDate.slice(0, 10)}T00:00:00Z`)
    : new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');

  const created = await prisma.journalEntry.create({
    data: {
      userId,
      entryDate,
      title: data.title || null,
      prompt: data.prompt || null,
      contentEncrypted: encryptField(data.content),
      mood: data.mood || null,
      tags: data.tags ?? [],
    },
  });

  return formatEntry(created);
}

export async function deleteJournalEntry(userId: string, entryId: string) {
  const existing = await prisma.journalEntry.findFirst({ where: { id: entryId, userId } });
  if (!existing) throw new AppError(404, 'Journal entry not found');
  await prisma.journalEntry.delete({ where: { id: entryId } });
}
