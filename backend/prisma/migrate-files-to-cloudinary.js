/**
 * Chuyển các tệp đang nằm trên ổ đĩa (uploads/) lên Cloudinary và cập nhật files.storage_key.
 *   npm run storage:to-cloudinary              # chuyển, giữ lại tệp gốc trên ổ đĩa
 *   npm run storage:to-cloudinary -- --dry-run # chỉ liệt kê, không thay đổi gì
 *   npm run storage:to-cloudinary -- --delete-local  # xoá tệp gốc sau khi chuyển thành công
 * Cần CLOUDINARY_URL trong .env. Chạy lại nhiều lần không bị trùng: tệp đã ở Cloudinary được bỏ qua.
 */
import 'dotenv/config';
import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { UPLOAD_ROOT, UPLOAD_RULES } from '../src/config/uploads.js';
import { deleteFile, saveFile } from '../src/services/storage.js';

const dryRun = process.argv.includes('--dry-run');
const deleteLocal = process.argv.includes('--delete-local');
const prisma = new PrismaClient();
const VISIBILITY = Object.fromEntries(Object.values(UPLOAD_RULES).map((rule) => [rule.db, rule.visibility]));

async function main() {
  if (!process.env.CLOUDINARY_URL) throw new Error('Thiếu CLOUDINARY_URL trong .env');
  process.env.STORAGE_DRIVER = 'cloudinary';

  const files = await prisma.fileUpload.findMany({ where: { NOT: { storageKey: { startsWith: 'cld:' } } }, orderBy: { id: 'asc' } });
  console.log(`${files.length} tệp đang ở ổ đĩa${dryRun ? ' (chạy thử, không thay đổi gì)' : ''}`);

  let moved = 0;
  const missing = [];
  for (const file of files) {
    const localPath = path.join(UPLOAD_ROOT, file.storageKey);
    let buffer;
    try {
      buffer = await readFile(localPath);
    } catch {
      missing.push(file);
      continue;
    }
    if (dryRun) {
      console.log(`  #${file.id} ${file.storageKey} (${VISIBILITY[file.purpose]})`);
      continue;
    }
    const key = await saveFile({ buffer, mimeType: file.mimeType, visibility: VISIBILITY[file.purpose] });
    try {
      // Chỉ cập nhật nếu storage_key chưa bị đổi trong lúc chạy
      const { count } = await prisma.fileUpload.updateMany({ where: { id: file.id, storageKey: file.storageKey }, data: { storageKey: key } });
      if (!count) throw new Error('storage_key đã thay đổi');
    } catch (error) {
      await deleteFile(key).catch(() => {});
      throw error;
    }
    if (deleteLocal) await unlink(localPath).catch(() => {});
    moved += 1;
    console.log(`  ✔ #${file.id} → ${key}`);
  }

  if (!dryRun) console.log(`✔ Đã chuyển ${moved} tệp lên Cloudinary`);
  if (missing.length) {
    console.log(`⚠ ${missing.length} tệp không còn trên ổ đĩa (giữ nguyên bản ghi): ${missing.map((f) => `#${f.id}`).join(', ')}`);
  }
}

main()
  .catch((error) => {
    console.error('❌ Chuyển tệp thất bại:', error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
