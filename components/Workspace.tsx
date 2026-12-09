"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Books } from "@/lib/types";
import { AccountsTab, CounterpartiesTab, ImportTab, JournalTab, ReportsTab, SettingsTab } from "./tabs";

export type Update = (fn: (b: Books) => void) => void;

const TABS = [
  ["imp", "Քաղվածքի ներմուծում"],
  ["jr", "Գրանցումներ"],
  ["cp", "Գործընկերներ"],
  ["rep", "Հաշվետվություններ"],
  ["acc", "Հաշվային պլան"],
  ["set", "Կարգավորումներ"],
] as const;
type Tab = (typeof TABS)[number][0];

type SaveState = "saved" | "dirty" | "saving" | "error" | "conflict";

export default function Workspace({ email, onLogout }: { email: string; onLogout: () => void }) {
  const [books, setBooks] = useState<Books | null>(null);
  const [tab, setTab] = useState<Tab>("imp");
  const [save, setSave] = useState<SaveState>("saved");
  const [loadErr, setLoadErr] = useState("");
  const rev = useRef(0);
  const latest = useRef<Books | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const pendingSave = useRef(false);

  const load = useCallback(async () => {
    setLoadErr("");
    const r = await fetch("/api/data", { cache: "no-store" });
    if (r.status === 401) return onLogout();
    if (!r.ok) return setLoadErr("Տվյալները չբեռնվեցին։ Թարմացրու էջը։");
    const d = await r.json();
    rev.current = d.rev;
    latest.current = d.books;
    setBooks(d.books);
    setSave("saved");
  }, [onLogout]);

  useEffect(() => {
    load().catch(() => setLoadErr("Կապի սխալ։ Թարմացրու էջը։"));
  }, [load]);

  const flush = useCallback(async () => {
    if (inFlight.current) {
      pendingSave.current = true;
      return;
    }
    inFlight.current = true;
    setSave("saving");
    try {
      const r = await fetch("/api/data", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rev: rev.current, books: latest.current }),
      });
      if (r.status === 401) return onLogout();
      if (r.status === 409) {
        const d = await r.json();
        rev.current = d.rev;
        latest.current = d.books;
        setBooks(d.books);
        pendingSave.current = false;
        setSave("conflict");
        return;
      }
      if (!r.ok) throw new Error();
      rev.current = (await r.json()).rev;
      setSave(pendingSave.current ? "dirty" : "saved");
    } catch {
      setSave("error");
    } finally {
      inFlight.current = false;
      if (pendingSave.current) {
        pendingSave.current = false;
        flush();
      }
    }
  }, [onLogout]);

  const update: Update = useCallback(
    (fn) => {
      if (!latest.current) return;
      const next = structuredClone(latest.current);
      fn(next);
      latest.current = next;
      setBooks(next);
      setSave("dirty");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 700);
    },
    [flush],
  );

  const replace = useCallback(
    (b: Books) => update((x) => Object.assign(x, b)),
    [update],
  );

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (save === "dirty" || save === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [save]);

  async function logout() {
    if (timer.current) {
      clearTimeout(timer.current);
      await flush();
    }
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

  if (!books)
    return (
      <div className="auth">
        <p className={loadErr ? "err" : "mut"}>{loadErr || "Բեռնվում է…"}</p>
      </div>
    );

  const saveText: Record<SaveState, string> = {
    saved: "✓ Պահպանված է",
    dirty: "Կպահպանվի…",
    saving: "Պահպանվում է…",
    error: "⚠ Չպահպանվեց — կփորձեմ նորից",
    conflict: "⚠ Տվյալները փոխվել էին մեկ այլ սարքում. բեռնվեց վերջին տարբերակը",
  };

  return (
    <>
      <header className="top">
        <div className="band">
          <div>
            <h1>Հաշվապահ</h1>
            <div className="co">
              {books.co.name || "Անվանումը լրացրու Կարգավորումներում"}
              {books.co.tin ? " · ՀՎՀՀ " + books.co.tin : ""}
            </div>
          </div>
          <div className="row">
            <span className="co save" role="status">
              {save === "error" ? (
                <button className="s" onClick={flush}>{saveText.error}</button>
              ) : (
                saveText[save]
              )}
            </span>
            <span className="co">{email}</span>
            <button onClick={logout}>Ելք</button>
          </div>
        </div>
      </header>
      <nav className="tabs">
        <div className="band" role="tablist">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
      </nav>
      <main className="band">
        {tab === "imp" && <ImportTab books={books} update={update} />}
        {tab === "jr" && <JournalTab books={books} update={update} />}
        {tab === "cp" && <CounterpartiesTab books={books} update={update} />}
        {tab === "rep" && <ReportsTab books={books} />}
        {tab === "acc" && <AccountsTab books={books} update={update} />}
        {tab === "set" && <SettingsTab books={books} update={update} replace={replace} />}
      </main>
    </>
  );
}
