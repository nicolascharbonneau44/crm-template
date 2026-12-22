import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { backupFileName, createDatabaseBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  try {
    const backup = await createDatabaseBackup();
    return new NextResponse(new Uint8Array(backup), {
      headers: {
        "Content-Type": "application/vnd.sqlite3",
        "Content-Disposition": `attachment; filename="${backupFileName()}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[backup]", error);
    return NextResponse.json({ error: "La sauvegarde a échoué. Réessayez dans un instant." }, { status: 500 });
  }
}
