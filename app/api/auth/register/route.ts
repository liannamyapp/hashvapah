import { NextResponse } from "next/server";
import { createUser, findUser, normEmail, setSession } from "@/lib/auth";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  const e = normEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return NextResponse.json({ error: "Էլ. հասցեն ճիշտ չէ" }, { status: 400 });
  if (typeof password !== "string" || password.length < 8)
    return NextResponse.json({ error: "Գաղտնաբառը պետք է լինի առնվազն 8 նիշ" }, { status: 400 });
  if (process.env.ALLOW_SIGNUP === "false") return NextResponse.json({ error: "Գրանցումը փակ է" }, { status: 403 });
  if (await findUser(e)) return NextResponse.json({ error: "Այս էլ. հասցեով հաշիվ արդեն կա" }, { status: 409 });
  const user = await createUser(e, password);
  await setSession(user);
  return NextResponse.json({ email: user.email });
}
