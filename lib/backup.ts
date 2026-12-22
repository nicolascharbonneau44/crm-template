import { mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { prisma } from "@/lib/prisma";

/** Copie complète et cohérente de la base SQLite, même si le CRM est utilisé au même moment. */
export async function createDatabaseBackup() {
  const dir = await mkdtemp(path.join(tmpdir(), "crm-backup-"));
  try {
    const file = path.join(dir, "crm.db");
    await prisma.$executeRawUnsafe(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    return await readFile(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function backupFileName(date = new Date()) {
  // Format AAAA-MM-JJ, à l'heure de Paris.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(date);
  return `sauvegarde-crm-${day}.db`;
}
