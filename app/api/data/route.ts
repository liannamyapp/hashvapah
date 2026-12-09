import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { readJSON, writeJSON } from "@/lib/storage";
import { emptyBooks, normalizeBooks } from "@/lib/accounting";
import type { Books } from "@/lib/types";

export const dynamic = "force-dynamic";

type Stored = { rev: number; updatedAt: string; books: Books };
const key = (uid: string) => `books/${uid}.json`;

export async function GET() {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const s = await readJSON<Stored>(key(u.uid));
  return NextResponse.json(s ? { rev: s.rev, books: normalizeBooks(s.books) } : { rev: 0, books: emptyBooks() });
}

export async function PUT(req: Request) {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.rev !== "number" || !body.books) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const raw = JSON.stringify(body.books);
  if (raw.length > 4_000_000) return NextResponse.json({ error: "Տվյալները չափազանց մեծ են" }, { status: 413 });
  const cur = await readJSON<Stored>(key(u.uid));
  const curRev = cur?.rev ?? 0;
  if (body.rev !== curRev) return NextResponse.json({ error: "conflict", rev: curRev, books: cur ? normalizeBooks(cur.books) : emptyBooks() }, { status: 409 });
  const next: Stored = { rev: curRev + 1, updatedAt: new Date().toISOString(), books: normalizeBooks(body.books) };
  await writeJSON(key(u.uid), next);
  return NextResponse.json({ rev: next.rev });
}
