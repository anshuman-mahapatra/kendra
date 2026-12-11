import { prisma } from '../lib/prisma';
import { deletePrivateFile, resolvePrivateFile, savePrivateFile } from '../lib/storage';
import { AppError } from '../middleware/errorHandler';

export async function listDocuments(userId: string) {
  return prisma.document.findMany({
    where: { userId },
    orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function createDocument(
  userId: string,
  file: Express.Multer.File,
  data: { title: string; category: string; documentNumber?: string; expiryDate?: string | null }
) {
  const fileKey = savePrivateFile(userId, file.originalname, file.buffer);
  const expiryDate = data.expiryDate ? new Date(`${data.expiryDate.slice(0, 10)}T00:00:00Z`) : null;

  const doc = await prisma.document.create({
    data: {
      userId,
      title: data.title,
      category: data.category,
      documentNumber: data.documentNumber || null,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      fileKey,
      expiryDate,
    },
  });

  // Schedule 30, 7, 1 day reminders if expiryDate is set (FR-DOC-02)
  if (expiryDate) {
    const now = new Date();
    const offsets = [30, 7, 1];
    const remindersData = offsets
      .map((days) => {
        const remindAt = new Date(expiryDate);
        remindAt.setUTCDate(remindAt.getUTCDate() - days);
        return {
          userId,
          refType: 'DOCUMENT',
          refId: doc.id,
          title: `${doc.title} expires in ${days} day${days > 1 ? 's' : ''}`,
          remindAt,
          channel: 'BOTH',
        };
      })
      .filter((r) => r.remindAt > now);

    if (remindersData.length > 0) {
      await prisma.reminder.createMany({ data: remindersData });
    }
  }

  return doc;
}

export async function getDocumentDownload(userId: string, docId: string) {
  const doc = await prisma.document.findFirst({ where: { id: docId, userId } });
  if (!doc) throw new AppError(404, 'Document not found');

  const fullPath = resolvePrivateFile(doc.fileKey);
  return { doc, fullPath };
}

export async function deleteDocument(userId: string, docId: string) {
  const doc = await prisma.document.findFirst({ where: { id: docId, userId } });
  if (!doc) throw new AppError(404, 'Document not found');

  deletePrivateFile(doc.fileKey);
  await prisma.$transaction([
    prisma.reminder.deleteMany({ where: { userId, refType: 'DOCUMENT', refId: docId } }),
    prisma.document.delete({ where: { id: docId } }),
  ]);
}
