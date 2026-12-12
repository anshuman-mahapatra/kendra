import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

const STORAGE_ROOT = process.env.VERCEL
  ? path.join(os.tmpdir(), 'kendra-documents')
  : path.resolve(process.cwd(), 'storage', 'documents');

function ensureStorageDir(): void {
  if (!fs.existsSync(STORAGE_ROOT)) {
    fs.mkdirSync(STORAGE_ROOT, { recursive: true });
  }
}

export function savePrivateFile(userId: string, originalName: string, buffer: Buffer): string {
  ensureStorageDir();
  const userDir = path.join(STORAGE_ROOT, userId);
  if (!fs.existsSync(userDir)) {
    fs.mkdirSync(userDir, { recursive: true });
  }
  const ext = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, '');
  const key = `${userId}/${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(STORAGE_ROOT, key);
  fs.writeFileSync(fullPath, buffer);
  return key;
}

export function resolvePrivateFile(fileKey: string): string {
  const fullPath = path.resolve(STORAGE_ROOT, fileKey);
  if (!fullPath.startsWith(STORAGE_ROOT)) {
    throw new Error('Invalid file key');
  }
  return fullPath;
}

export function deletePrivateFile(fileKey: string): void {
  try {
    const fullPath = resolvePrivateFile(fileKey);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // Ignore cleanup errors on missing files
  }
}

export function deleteUserStorage(userId: string): void {
  try {
    const userDir = path.resolve(STORAGE_ROOT, userId);
    if (userDir.startsWith(STORAGE_ROOT) && fs.existsSync(userDir)) {
      fs.rmSync(userDir, { recursive: true, force: true });
    }
  } catch {
    // Ignore cleanup errors
  }
}
