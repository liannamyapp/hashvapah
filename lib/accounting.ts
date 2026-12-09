import type { Account, Books, Entry, Pending, Rule } from "./types";

export const ACC0: Account[] = [
  ["111", "Հիմնական միջոցներ"],
  ["211", "Նյութեր"],
  ["216", "Ապրանքներ"],
  ["221", "Դեբիտորական պարտքեր վաճառքների գծով"],
  ["224", "Տրված ընթացիկ կանխավճարներ"],
  ["226", "Հաշվանցման ենթակա ԱԱՀ"],
  ["228", "Այլ դեբիտորական պարտքեր"],
  ["251", "Դրամարկղ"],
  ["252", "Հաշվարկային հաշիվ"],
  ["311", "Կանոնադրական կապիտալ"],
  ["341", "Չբաշխված շահույթ"],
  ["521", "Կրեդիտորական պարտքեր գնումների գծով"],
  ["523", "Ստացված կանխավճարներ"],
  ["5241", "Պարտքեր բյուջեին՝ ԱԱՀ"],
  ["5242", "Պարտքեր բյուջեին՝ շահութահարկ"],
  ["5243", "Պարտքեր բյուջեին՝ եկամտային հարկ"],
  ["524", "Պարտքեր բյուջեին՝ այլ"],
  ["526", "Պարտքեր աշխատավարձի գծով"],
  ["528", "Այլ կրեդիտորական պարտքեր"],
  ["611", "Հասույթ արտադրանքի, ապրանքների, ծառայությունների վաճառքից"],
  ["621", "Այլ եկամուտներ"],
  ["711", "Իրացված ապրանքների ինքնարժեք"],
  ["712", "Իրացման ծախսեր"],
  ["713", "Վարչական ծախսեր"],
  ["714", "Այլ գործառնական ծախսեր"],
  ["721", "Ֆինանսական ծախսեր"],
].map(([c, n]) => ({ c, n }));

export const RULES0: Rule[] = (
  [
    ["ԱԱՀ", "5241"],
    ["ավելացված արժեք", "5241"],
    ["եկամտային", "5243"],
    ["շահութահարկ", "5242"],
    ["գանձապետ", "524"],
    ["ֆինանսների նախարար", "524"],
    ["պետական բյուջե", "524"],
    ["հարկ", "524"],
    ["աշխատավարձ", "526"],
    ["միջնորդավճար", "721"],
    ["սպասարկման վճար", "721"],
    ["կոմիսիոն", "721"],
    ["վարձ", "713"],
    ["կոմունալ", "713"],
    ["կանխավճար", "224"],
    ["կանոնադրական", "311", "in"],
    ["կանխավճար", "523", "in"],
  ] as [string, string, Rule["d"]?][]
).map(([k, a, d]) => ({ k, a, d: d || "out" }));

export const TEMPLATES: [string, string, string | null, string | null][] = [
  ["custom", "Ազատ գրանցում", null, null],
  ["sale", "Վաճառք ԱԱՀ-ով (221 / 611 + 5241)", "221", "611"],
  ["buy", "Գնում ԱԱՀ-ով (216 + 226 / 521)", "216", "521"],
  ["exp", "Ծախս (713 / 521)", "713", "521"],
  ["salary", "Աշխատավարձի հաշվարկ (713 / 526)", "713", "526"],
  ["cash", "Կանխիկ մուտք դրամարկղ (251 / 221)", "251", "221"],
];

export function emptyBooks(): Books {
  return {
    co: { name: "", tin: "", vat: 20 },
    accs: ACC0.map((a) => ({ ...a })),
    rules: RULES0.map((r) => ({ ...r })),
    cps: [],
    ent: [],
    bank: "252",
  };
}

/** Accepts data saved by any earlier version (including the single-page version) */
export function normalizeBooks(o: unknown): Books {
  const b = emptyBooks();
  if (!o || typeof o !== "object") return b;
  const x = o as Partial<Books>;
  if (x.co) b.co = { name: String(x.co.name || ""), tin: String(x.co.tin || ""), vat: Number(x.co.vat) >= 0 ? Number(x.co.vat) : 20 };
  if (Array.isArray(x.accs) && x.accs.length) b.accs = x.accs.map((a) => ({ c: String(a.c), n: String(a.n) }));
  if (Array.isArray(x.rules))
    b.rules = x.rules.map((r) => ({
      k: String(r.k),
      a: String(r.a),
      d: r.d === "in" || r.d === "any" || r.d === "out" ? r.d : r.k === "կանոնադրական" ? "in" : "out",
    }));
  if (Array.isArray(x.cps)) b.cps = x.cps.map((c) => ({ id: String(c.id || uid()), name: String(c.name), acc: String(c.acc || "") }));
  if (Array.isArray(x.ent))
    b.ent = x.ent
      .filter((e) => e && e.date && e.dt && e.ct && Number(e.amt) > 0)
      .map((e) => ({
        id: String(e.id || uid()),
        batch: String(e.batch || e.id || uid()),
        date: String(e.date),
        dt: String(e.dt),
        ct: String(e.ct),
        amt: Number(e.amt),
        cp: String(e.cp || ""),
        desc: String(e.desc || ""),
        src: e.src === "bank" ? "bank" : "manual",
      }));
  if (x.bank) b.bank = String(x.bank);
  return b;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const fmt = (n: number) =>
  (Math.round(n * 100) / 100 + 0).toLocaleString("hy-AM", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const today = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

export const sortAccs = (accs: Account[]) => accs.slice().sort((a, b) => a.c.localeCompare(b.c));
export const accName = (accs: Account[], c: string) => accs.find((a) => a.c === c)?.n || "";

/* ---------- parsing ---------- */

export type Cell = string | number;

export function parseCSV(text: string): Cell[][] {
  const t = text.replace(/^﻿/, "");
  const head = t.split(/\r?\n/).slice(0, 12).join("\n");
  const sep = [";", "\t", ","].map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let r: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      r.push(f);
      f = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      r.push(f);
      rows.push(r);
      r = [];
      f = "";
    } else f += ch;
  }
  if (f || r.length) {
    r.push(f);
    rows.push(r);
  }
  return rows.filter((x) => x.some((c) => String(c).trim()));
}

export function parseNum(v: Cell): number {
  if (typeof v === "number") return v;
  const s0 = String(v || "").trim();
  const neg = /^\(.*\)$/.test(s0);
  let s = s0.replace(/[−–]/g, "-").replace(/[\s ']/g, "").replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = /,\d{3}$/.test(s) && !/,\d{1,2}$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  }
  const r = parseFloat(s) || 0;
  return neg ? -Math.abs(r) : r;
}

export function parseDate(v: Cell): string {
  if (typeof v === "number") {
    if (v < 1000 || v > 100000) return "";
    const d = new Date(Math.round((v - 25569) * 864e5));
    return d.toISOString().slice(0, 10);
  }
  const s = String(v || "").trim();
  let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? "20" + m[3] : m[3];
    return y + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  }
  return "";
}

export type FieldKey = "date" | "amt" | "inc" | "out" | "cp" | "desc";
export const FIELDS: [FieldKey, string, RegExp][] = [
  ["date", "Ամսաթիվ", /ամսաթ|date|дата/i],
  [
    "amt",
    "Գումար (+/−)",
    /^(?!.*(մուտք|ելք|դեբետ|կրեդիտ|debit|credit|deposit|withdraw|дебет|кредит|приход|расход)).*(գումար|amount|сумма)/i,
  ],
  ["inc", "Մուտք", /մուտք|կրեդիտ|credit|deposit|приход|поступ/i],
  ["out", "Ելք", /ելք|դեբետ|debit|withdraw|расход|списан/i],
  ["cp", "Գործընկեր", /գործընկ|ստացող|վճարող|անվան|counterpart|payee|payer|beneficiar|name|контрагент|получател|плательщик/i],
  ["desc", "Նպատակ", /նպատակ|նկարագր|բովանդ|մեկնաբ|purpose|descr|detail|назначен|описан|коммент/i],
];
export type ColumnMap = Record<FieldKey, number>;

export function detectHeader(rows: Cell[][]): { head: string[]; data: Cell[][]; map: ColumnMap } {
  let h = 0;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    if (
      rows[i].filter((c) => String(c).trim()).length >= 3 &&
      rows[i].some((c) => FIELDS.some((f) => f[2].test(String(c))))
    ) {
      h = i;
      break;
    }
  }
  const head = rows[h].map((c) => String(c).trim());
  const map = {} as ColumnMap;
  const used = new Set<number>();
  for (const [k, , re] of FIELDS) {
    const i = head.findIndex((c, j) => re.test(c) && !used.has(j));
    map[k] = i;
    if (i >= 0) used.add(i);
  }
  return { head, data: rows.slice(h + 1), map };
}

/* ---------- suggestions ---------- */

export function suggestAccount(books: Books, amt: number, cp: string, desc: string): string {
  const c = findCp(books, cp);
  if (c && c.acc) return c.acc;
  const cleaned = String(desc).replace(/(այդ թվում|ներառյալ|առանց|ներառած)\s*ԱԱՀ[^,;.]*|ԱԱՀ-ով|ԱԱՀ-ն ներառյալ/gi, " ");
  const t = (cp + " " + cleaned).toLowerCase();
  const dir = amt > 0 ? "in" : "out";
  const r = books.rules.find((r) => (r.d === dir || r.d === "any") && t.includes(r.k.toLowerCase()));
  if (r) return r.a;
  return amt > 0 ? "221" : "521";
}

export const findCp = (books: Books, name: string) =>
  books.cps.find((c) => c.name.toLowerCase() === String(name).trim().toLowerCase());

export function buildPending(books: Books, data: Cell[][], map: ColumnMap): Pending[] {
  const g = (r: Cell[], k: FieldKey) => (map[k] >= 0 ? r[map[k]] ?? "" : "");
  const out: Pending[] = [];
  for (const r of data) {
    const a = map.amt >= 0 ? parseNum(g(r, "amt")) : parseNum(g(r, "inc")) - Math.abs(parseNum(g(r, "out")));
    const d = parseDate(g(r, "date"));
    const cp = String(g(r, "cp")).trim();
    const desc = String(g(r, "desc")).trim();
    if (!d || !a) continue;
    const dup = books.ent.some((e) => e.date === d && Math.abs(e.amt - Math.abs(a)) < 0.005 && e.cp === cp && e.desc === desc);
    out.push({ id: uid(), date: d, amt: Math.round(a * 100) / 100, cp, desc, acc: suggestAccount(books, a, cp, desc), on: !dup, dup });
  }
  return out;
}

/* ---------- reports ---------- */

export const isMoney = (c: string) => /^25/.test(c);
export const isSettlement = (c: string) => /^(22|52)/.test(c) && !/^(226|524)/.test(c);

export type TBRow = { code: string; o: number; d: number; k: number };

export function trialBalance(ent: Entry[], from: string, to: string): TBRow[] {
  const A: Record<string, TBRow> = {};
  const get = (c: string) => (A[c] ||= { code: c, o: 0, d: 0, k: 0 });
  for (const e of ent) {
    if (to && e.date > to) continue;
    if (from && e.date < from) {
      get(e.dt).o += e.amt;
      get(e.ct).o -= e.amt;
    } else {
      get(e.dt).d += e.amt;
      get(e.ct).k += e.amt;
    }
  }
  return Object.values(A).sort((a, b) => a.code.localeCompare(b.code));
}

export function summary(rows: TBRow[]) {
  let inc = 0,
    exp = 0,
    cash = 0,
    vatOut = 0,
    vatIn = 0;
  for (const a of rows) {
    if (/^6/.test(a.code)) inc += a.k - a.d;
    if (/^7/.test(a.code)) exp += a.d - a.k;
    if (isMoney(a.code)) cash += a.o + a.d - a.k;
    if (a.code === "5241") vatOut += a.k;
    if (a.code === "226") vatIn += a.d;
  }
  return { inc, exp, profit: inc - exp, cash, vatOut, vatIn };
}

export function counterpartyBalances(books: Books) {
  return books.cps
    .map((c) => {
      let b = 0,
        turn = 0;
      for (const e of books.ent) {
        if (e.cp !== c.name) continue;
        if (isSettlement(e.dt)) b += e.amt;
        if (isSettlement(e.ct)) b -= e.amt;
        turn += e.amt;
      }
      return { c, b, turn };
    })
    .sort((a, b) => Math.abs(b.b) - Math.abs(a.b));
}

export function entriesToCSV(ent: Entry[]): string {
  const q = (v: string | number) => '"' + String(v).replace(/"/g, '""') + '"';
  return (
    "﻿Ամսաթիվ;Դեբետ;Կրեդիտ;Գումար;Գործընկեր;Բովանդակություն\n" +
    ent
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => [e.date, e.dt, e.ct, String(e.amt).replace(".", ","), e.cp, e.desc].map(q).join(";"))
      .join("\n")
  );
}
