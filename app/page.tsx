"use client";

import { useEffect, useState } from "react";
import Login from "@/components/Login";
import Workspace from "@/components/Workspace";

export default function Home() {
  const [user, setUser] = useState<{ email: string } | null | undefined>(undefined);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setUser(d.user))
      .catch(() => setUser(null));
  }, []);

  if (user === undefined) return <div className="auth"><p className="mut">Բեռնվում է…</p></div>;
  if (!user) return <Login onDone={setUser} />;
  return <Workspace email={user.email} onLogout={() => setUser(null)} />;
}
