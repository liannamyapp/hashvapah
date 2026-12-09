import { NextResponse } from "next/server";
import { checkPassword, findUser, setSession } from "@/lib/auth";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  const user = await findUser(String(email || ""));
  const ok = user && typeof password === "string" && (await checkPassword(user, password));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Էլ. հասցեն կամ գաղտնաբառը սխալ է" }, { status: 401 });
  }
  await setSession(user);
  return NextResponse.json({ email: user.email });
}
