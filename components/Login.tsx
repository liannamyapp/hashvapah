"use client";

import { useState } from "react";

export default function Login({ onDone }: { onDone: (u: { email: string }) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const r = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const d = await r.json();
      if (!r.ok) setErr(d.error || "Սխալ");
      else onDone({ email: d.email });
    } catch {
      setErr("Կապի սխալ, փորձիր նորից");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <form onSubmit={submit}>
        <h1>Հաշվապահ</h1>
        <p className="mut" style={{ margin: 0 }}>
          Բանկային քաղվածքից հաշվապահական գրանցումներ՝ մեկ քայլով
        </p>
        <label>
          Էլ. հասցե
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Գաղտնաբառ{mode === "register" ? " (առնվազն 8 նիշ)" : ""}
          <input
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={mode === "register" ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {err && <div className="err">{err}</div>}
        <button className="p" disabled={busy}>
          {busy ? "Սպասիր…" : mode === "login" ? "Մուտք" : "Գրանցվել"}
        </button>
        <button type="button" className="link" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}>
          {mode === "login" ? "Չունե՞ս հաշիվ — գրանցվիր" : "Արդեն ունե՞ս հաշիվ — մուտք գործիր"}
        </button>
      </form>
    </div>
  );
}
