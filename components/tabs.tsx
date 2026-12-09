"use client";

import { useMemo, useState } from "react";
import type { Books, Pending } from "@/lib/types";
import {
  FIELDS,
  TEMPLATES,
  accName,
  buildPending,
  counterpartyBalances,
  detectHeader,
  entriesToCSV,
  findCp,
  fmt,
  normalizeBooks,
  parseCSV,
  sortAccs,
  summary,
  today,
  trialBalance,
  uid,
  type Cell,
  type ColumnMap,
  type FieldKey,
} from "@/lib/accounting";
import type { Update } from "./Workspace";

type P = { books: Books; update: Update };

function AccSelect({ books, value, onChange, label, empty }: { books: Books; value: string; onChange: (v: string) => void; label?: string; empty?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {empty !== undefined && <option value="">{empty}</option>}
      {sortAccs(books.accs).map((a) => (
        <option key={a.c} value={a.c}>
          {a.c} {a.n}
        </option>
      ))}
    </select>
  );
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ensureCp(b: Books, name: string) {
  const n = name.trim();
  if (!n) return null;
  let c = findCp(b, n);
  if (!c) {
    c = { id: uid(), name: n, acc: "" };
    b.cps.push(c);
  }
  return c;
}

const DEMO = `Ամսաթիվ;Մուտք;Ելք;Գործընկեր;Նպատակ
01.12.2026;350000;;Ալֆա ՍՊԸ;Վճարում ըստ հաշիվ-ապրանքագրի 15, այդ թվում ԱԱՀ
02.12.2026;;120000;ABC LTD;Ապրանքների դիմաց վճարում
03.12.2026;;45000;Մարքեթինգ Պրո ՍՊԸ;Գովազդային ծառայություններ
04.12.2026;;180000;Գրասենյակի վարձ ԱՁ;Դեկտեմբերի վարձավճար
05.12.2026;;1500;Բանկ;Հաշվի սպասարկման միջնորդավճար
08.12.2026;;95000;ՀՀ պետական բյուջե;ԱԱՀ վճարում նոյեմբեր
09.12.2026;75000;;Սիմոնյան Արամ;Դասընթացի վճար`;

/* ============ Import ============ */

export function ImportTab({ books, update }: P) {
  const [msg, setMsg] = useState("");
  const [paste, setPaste] = useState("");
  const [hot, setHot] = useState(false);
  const [parsed, setParsed] = useState<{ head: string[]; data: Cell[][]; map: ColumnMap } | null>(null);
  const [bank, setBank] = useState(books.bank);
  const [pend, setPend] = useState<Pending[]>([]);

  function take(rows: Cell[][]) {
    if (!rows.length) return setMsg("Ֆայլում տվյալներ չգտնվեցին");
    const p = detectHeader(rows);
    setParsed(p);
    setPend([]);
    setMsg(p.data.length + " տող գտնվեց");
  }

  async function readFile(f: File) {
    try {
      if (/\.xlsx?$/i.test(f.name)) {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
        take(XLSX.utils.sheet_to_json<Cell[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" }));
      } else take(parseCSV(await f.text()));
    } catch {
      setMsg("Ֆայլը չհաջողվեց կարդալ։ Պահպանիր այն CSV կամ XLSX ձևաչափով։");
    }
  }

  function makePending() {
    if (!parsed) return;
    const list = buildPending({ ...books, bank }, parsed.data, parsed.map);
    if (!list.length) return setMsg("Ոչ մի տող չճանաչվեց. ստուգիր «Ամսաթիվ» և «Գումար» (կամ «Մուտք»/«Ելք») սյունակները");
    if (bank !== books.bank) update((b) => void (b.bank = bank));
    setPend(list);
  }

  function setRow(id: string, patch: Partial<Pending>) {
    setPend((ps) => {
      const p = ps.find((x) => x.id === id);
      if (!p) return ps;
      return ps.map((o) => {
        if (o.id === id) return { ...o, ...patch };
        if (patch.acc && p.cp && o.cp === p.cp) return { ...o, acc: patch.acc };
        return o;
      });
    });
  }

  function post() {
    const sel = pend.filter((p) => p.on);
    const batch = uid();
    update((b) => {
      for (const p of sel) {
        const c = ensureCp(b, p.cp);
        if (c) c.acc = p.acc;
        b.ent.push({
          id: uid(),
          batch,
          date: p.date,
          dt: p.amt > 0 ? bank : p.acc,
          ct: p.amt > 0 ? p.acc : bank,
          amt: Math.abs(p.amt),
          cp: p.cp,
          desc: p.desc,
          src: "bank",
        });
      }
    });
    setPend([]);
    setParsed(null);
    setMsg(sel.length + " գրանցում ավելացվեց");
  }

  const inS = pend.filter((p) => p.on && p.amt > 0).reduce((s, p) => s + p.amt, 0);
  const outS = pend.filter((p) => p.on && p.amt < 0).reduce((s, p) => s - p.amt, 0);

  return (
    <section>
      <h2>Ներբեռնիր բանկային քաղվածքը մեկ քայլով</h2>
      <div className="steps">
        <div><b>1. Ներբեռնիր</b>CSV կամ Excel քաղվածքը բանկի առցանց համակարգից</div>
        <div><b>2. Ստուգիր</b>ծրագիրը ճանաչում է գործընկերներին և առաջարկում ձևակերպումը</div>
        <div><b>3. Հաստատիր</b>մեկ կոճակով բոլոր տողերը դառնում են գրանցումներ</div>
      </div>
      <div
        className={"drop" + (hot ? " hot" : "")}
        onDragOver={(e) => { e.preventDefault(); setHot(true); }}
        onDragLeave={() => setHot(false)}
        onDrop={(e) => { e.preventDefault(); setHot(false); const f = e.dataTransfer.files[0]; if (f) readFile(f); }}
      >
        <div className="row">
          <input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ""; }} />
          <button onClick={() => take(parseCSV(DEMO))}>Փորձել օրինակով</button>
        </div>
        <div className="mut">Կամ քաշիր ֆայլն այստեղ, կամ փակցրու աղյուսակը (Excel-ից պատճենած) ներքևում։</div>
        <textarea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Ամսաթիվ;Գումար;Գործընկեր;Նպատակ" />
        <div className="row">
          <button onClick={() => paste.trim() && take(parseCSV(paste))}>Կարդալ փակցվածը</button>
          <span className="mut" role="status">{msg}</span>
        </div>
      </div>

      {parsed && (
        <div>
          <h3 style={{ marginTop: 18 }}>Սյունակների համապատասխանեցում</h3>
          <div className="mut">Ստուգիր՝ ճիշտ է ճանաչել սյունակները։ Եթե մուտքն ու ելքը առանձին սյունակներ են, նշիր երկուսն էլ։</div>
          <div className="grid">
            {FIELDS.map(([k, l]) => (
              <label key={k}>
                {l}
                <select value={parsed.map[k]} onChange={(e) => setParsed({ ...parsed, map: { ...parsed.map, [k as FieldKey]: +e.target.value } })}>
                  <option value={-1}>—</option>
                  {parsed.head.map((c, i) => (
                    <option key={i} value={i}>{c || "Սյունակ " + (i + 1)}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="row">
            <label className="mut inline">
              Բանկային հաշիվ <AccSelect books={books} value={bank} onChange={setBank} />
            </label>
            <button className="p" onClick={makePending}>Ստանալ ձևակերպումները</button>
          </div>
        </div>
      )}

      {pend.length > 0 && (
        <div>
          <h3 style={{ marginTop: 22 }}>Առաջարկվող ձևակերպումներ</h3>
          <p className="mut">
            Մուտքը՝ Դտ {bank} / Կտ թղթակցող հաշիվ, ելքը՝ Դտ թղթակցող հաշիվ / Կտ {bank}։ Փոխիր հաշիվը, եթե պետք է. նույն գործընկերոջ մյուս տողերը կփոխվեն ինքնաբերաբար։
          </p>
          <div className="scroll">
            <table className="wide">
              <thead>
                <tr><th></th><th>Ամսաթիվ</th><th className="n">Գումար</th><th>Գործընկեր</th><th>Նպատակ</th><th>Թղթակցող հաշիվ</th><th>Ձևակերպում</th></tr>
              </thead>
              <tbody>
                {pend.map((p) => (
                  <tr key={p.id} className={p.on ? "" : "off"}>
                    <td><input type="checkbox" checked={p.on} aria-label="Ներառել" onChange={(e) => setRow(p.id, { on: e.target.checked })} /></td>
                    <td style={{ whiteSpace: "nowrap" }}>{p.date}</td>
                    <td className={"n " + (p.amt > 0 ? "in" : "out")}>{(p.amt > 0 ? "+" : "−") + fmt(Math.abs(p.amt))}</td>
                    <td>{p.cp}{p.dup && <> <span className="tag dup">արդեն կա</span></>}</td>
                    <td className="mut dsc">{p.desc}</td>
                    <td><AccSelect books={books} value={p.acc} onChange={(v) => setRow(p.id, { acc: v })} label="Թղթակցող հաշիվ" /></td>
                    <td className="pair">{p.amt > 0 ? `${bank} / ${p.acc}` : `${p.acc} / ${bank}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bar row">
            <button className="p" onClick={post} disabled={!pend.some((p) => p.on)}>✓ Հաստատել ընտրվածները</button>
            <button onClick={() => setPend([])}>Չեղարկել</button>
            <span className="mut">Մուտք <b className="in">{fmt(inS)}</b> · Ելք <b className="out">{fmt(outS)}</b></span>
          </div>
        </div>
      )}
    </section>
  );
}

/* ============ Journal ============ */

export function JournalTab({ books, update }: P) {
  const [tpl, setTpl] = useState("custom");
  const [date, setDate] = useState(today());
  const [amt, setAmt] = useState("");
  const [cp, setCp] = useState("");
  const [dt, setDt] = useState("252");
  const [ct, setCt] = useState("221");
  const [desc, setDesc] = useState("");
  const [mmsg, setMmsg] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [armed, setArmed] = useState("");
  const [undoMsg, setUndoMsg] = useState("");

  function chooseTpl(v: string) {
    setTpl(v);
    const t = TEMPLATES.find((x) => x[0] === v)!;
    setDt(t[2] || "252");
    setCt(t[3] || "221");
  }

  function add() {
    const a = Number(amt);
    if (!(a > 0) || !date) return setMmsg("Լրացրու ամսաթիվը և դրական գումար");
    if (dt === ct) return setMmsg("Դեբետն ու կրեդիտը չեն կարող նույնը լինել");
    const v = books.co.vat / 100;
    const net = Math.round((a / (1 + v)) * 100) / 100;
    const vat = Math.round((a - net) * 100) / 100;
    const batch = uid();
    update((b) => {
      const E = (d: string, c: string, x: number, ds?: string) =>
        b.ent.push({ id: uid(), batch, date, dt: d, ct: c, amt: x, cp: cp.trim(), desc: ds ?? desc.trim(), src: "manual" });
      const vatDesc = (desc.trim() ? desc.trim() + " · " : "") + "ԱԱՀ";
      if (tpl === "sale") { E(dt, ct, net); if (vat) E(dt, "5241", vat, vatDesc); }
      else if (tpl === "buy") { E(dt, ct, net); if (vat) E("226", ct, vat, vatDesc); }
      else E(dt, ct, a);
      ensureCp(b, cp);
    });
    setAmt("");
    setDesc("");
    setMmsg("Ավելացվեց");
  }

  function undo() {
    const l = books.ent[books.ent.length - 1];
    if (!l) return;
    const n = books.ent.filter((e) => e.batch === l.batch).length;
    update((b) => void (b.ent = b.ent.filter((e) => e.batch !== l.batch)));
    setUndoMsg("Հետարկվեց " + n + " գրանցում");
    setTimeout(() => setUndoMsg(""), 2500);
  }

  const list = useMemo(() => {
    const qq = q.toLowerCase();
    return books.ent
      .filter(
        (e) =>
          (!from || e.date >= from) &&
          (!to || e.date <= to) &&
          (!qq || [e.dt, e.ct, e.cp, e.desc, accName(books.accs, e.dt), accName(books.accs, e.ct)].join(" ").toLowerCase().includes(qq)),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [books, q, from, to]);

  const isVatTpl = tpl === "sale" || tpl === "buy";

  return (
    <section>
      <h2>Հաշվապահական գրանցումներ</h2>
      <details style={{ marginBottom: 14 }}>
        <summary>+ Նոր գործառնություն ձեռքով</summary>
        <div className="grid" style={{ marginTop: 8 }}>
          <label>Տեսակ
            <select value={tpl} onChange={(e) => chooseTpl(e.target.value)}>
              {TEMPLATES.map((t) => <option key={t[0]} value={t[0]}>{t[1]}</option>)}
            </select>
          </label>
          <label>Ամսաթիվ<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Գումար{isVatTpl ? ` (ներառյալ ԱԱՀ ${books.co.vat}%)` : ""}
            <input type="number" step="0.01" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} />
          </label>
          <label>Գործընկեր<input list="cpList" value={cp} onChange={(e) => setCp(e.target.value)} /></label>
          <label>Դեբետ<AccSelect books={books} value={dt} onChange={setDt} /></label>
          <label>Կրեդիտ<AccSelect books={books} value={ct} onChange={setCt} /></label>
          <label style={{ gridColumn: "1/-1" }}>Բովանդակություն<input value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
        </div>
        <datalist id="cpList">{books.cps.map((c) => <option key={c.id} value={c.name} />)}</datalist>
        <div className="row">
          <button className="p" onClick={add}>Ավելացնել</button>
          <span className="mut" role="status">{mmsg}</span>
        </div>
      </details>

      <div className="row" style={{ marginBottom: 10 }}>
        <input type="search" placeholder="Որոնել՝ գործընկեր, հաշիվ, բովանդակություն" value={q} onChange={(e) => setQ(e.target.value)} />
        <input type="date" aria-label="Սկիզբ" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" aria-label="Վերջ" value={to} onChange={(e) => setTo(e.target.value)} />
        <button className="s" onClick={undo} disabled={!books.ent.length}>{undoMsg || "Հետարկել վերջինը"}</button>
      </div>
      <div className="scroll">
        {list.length ? (
          <table className="wide">
            <thead>
              <tr><th>Ամսաթիվ</th><th>Դեբետ</th><th>Կրեդիտ</th><th className="n">Գումար</th><th>Գործընկեր</th><th>Բովանդակություն</th><th></th></tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{e.date}</td>
                  <td className="pair" title={accName(books.accs, e.dt)}>{e.dt}</td>
                  <td className="pair" title={accName(books.accs, e.ct)}>{e.ct}</td>
                  <td className="n">{fmt(e.amt)}</td>
                  <td>{e.cp}</td>
                  <td className="mut dsc">{e.desc} <span className="tag">{e.src === "bank" ? "բանկ" : "ձեռքով"}</span></td>
                  <td>
                    <button
                      className="s"
                      aria-label="Ջնջել"
                      onClick={() => (armed === e.id ? update((b) => void (b.ent = b.ent.filter((x) => x.id !== e.id))) : setArmed(e.id))}
                    >
                      {armed === e.id ? "Ջնջե՞լ" : "✕"}
                    </button>
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={3}><b>Ընդամենը {list.length}</b></td>
                <td className="n"><b>{fmt(list.reduce((s, e) => s + e.amt, 0))}</b></td>
                <td colSpan={3}></td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p className="mut">Գրանցումներ դեռ չկան։ Ներմուծիր քաղվածքը կամ ավելացրու ձեռքով։</p>
        )}
      </div>
    </section>
  );
}

/* ============ Counterparties ============ */

export function CounterpartiesTab({ books, update }: P) {
  const rows = useMemo(() => counterpartyBalances(books), [books]);
  return (
    <section>
      <h2>Գործընկերներ և հաշվարկներ</h2>
      <p className="mut">
        Մնացորդ՝ հաշվարկային հաշիվներով (22x դեբիտորական և 52x կրեդիտորական, բացի ԱԱՀ-ի և բյուջեի 226, 524 հաշիվներից)։ Դրական՝ մեզ են պարտք, բացասական՝ մենք ենք պարտք։ «Հաշիվ» սյունակը ծրագիրը կհիշի հաջորդ քաղվածքների համար։
      </p>
      <div className="scroll">
        {rows.length ? (
          <table>
            <thead><tr><th>Գործընկեր</th><th>Հաշիվ</th><th className="n">Շրջանառություն</th><th className="n">Մնացորդ</th></tr></thead>
            <tbody>
              {rows.map(({ c, b, turn }) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>
                    <AccSelect books={books} value={c.acc} empty="ավտոմատ" label="Հաշիվ" onChange={(v) => update((x) => { const k = x.cps.find((y) => y.id === c.id); if (k) k.acc = v; })} />
                  </td>
                  <td className="n">{fmt(turn)}</td>
                  <td className={"n " + (b > 0 ? "in" : b < 0 ? "out" : "")}>{fmt(b)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mut">Գործընկերները կհայտնվեն քաղվածքը ներմուծելուց հետո։</p>
        )}
      </div>
    </section>
  );
}

/* ============ Reports ============ */

export function ReportsTab({ books }: { books: Books }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rows = useMemo(() => trialBalance(books.ent, from, to), [books, from, to]);
  const s = summary(rows);
  const sp = (v: number) => (v > 0.004 ? [v, 0] : v < -0.004 ? [0, -v] : [0, 0]);
  const T = [0, 0, 0, 0, 0, 0];
  const lines = rows.map((a) => {
    const v = [...sp(a.o), a.d, a.k, ...sp(a.o + a.d - a.k)];
    v.forEach((x, i) => (T[i] += x));
    return { a, v };
  });
  const balanced = [0, 2, 4].every((i) => Math.abs(T[i] - T[i + 1]) < 0.01);

  function csv() {
    const q = (x: string | number) => '"' + String(x).replace(/"/g, '""') + '"';
    const head = ["Հաշիվ", "Անվանում", "Սկզբ. Դտ", "Սկզբ. Կտ", "Շրջ. Դտ", "Շրջ. Կտ", "Վերջն. Դտ", "Վերջն. Կտ"];
    const body = lines.map(({ a, v }) => [a.code, accName(books.accs, a.code), ...v.map((x) => String(Math.round(x * 100) / 100).replace(".", ","))]);
    download(`shrjanarou-${from || "skizb"}-${to || today()}.csv`, "﻿" + [head, ...body].map((r) => r.map(q).join(";")).join("\n"), "text/csv;charset=utf-8");
  }

  const K = ({ l, v, c }: { l: string; v: number; c?: string }) => (
    <div className="kpi"><div className="mut">{l}</div><b className={c}>{fmt(v)}</b></div>
  );

  return (
    <section>
      <h2>Հաշվետվություններ</h2>
      <div className="row" style={{ marginBottom: 12 }}>
        <label className="mut">Սկիզբ <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="mut">Վերջ <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <div className="kpis">
        <K l="Եկամուտներ (6xx)" v={s.inc} />
        <K l="Ծախսեր (7xx)" v={s.exp} />
        <K l="Արդյունք" v={s.profit} c={s.profit >= 0 ? "in" : "out"} />
        <K l="Դրամական միջոցներ (25x)" v={s.cash} />
        <K l="Հաշվարկված ԱԱՀ (5241 Կտ)" v={s.vatOut} />
        <K l="Հաշվանցվող ԱԱՀ (226 Դտ)" v={s.vatIn} />
      </div>
      <p className="mut">
        Ժամանակաշրջանի ցուցանիշներ, մնացորդը՝ վերջի ամսաթվի դրությամբ։ ԱԱՀ-ի թվերը օգնում են 260 ձևի լրացմանը, բայց վերջնական հաշվարկը ստուգիր e-invoicing-ի տվյալներով։
      </p>
      <div className="row" style={{ marginTop: 22, justifyContent: "space-between" }}>
        <h3 style={{ margin: 0 }}>Շրջանառու տեղեկագիր</h3>
        {rows.length > 0 && <button className="s" onClick={csv}>Ներբեռնել CSV</button>}
      </div>
      <div className="scroll">
        {rows.length ? (
          <table className="tb">
            <thead>
              <tr><th rowSpan={2}>Հաշիվ</th><th className="n" colSpan={2}>Սկզբնական մնացորդ</th><th className="n" colSpan={2}>Շրջանառություն</th><th className="n" colSpan={2}>Վերջնական մնացորդ</th></tr>
              <tr><th className="n">Դտ</th><th className="n">Կտ</th><th className="n">Դտ</th><th className="n">Կտ</th><th className="n">Դտ</th><th className="n">Կտ</th></tr>
            </thead>
            <tbody>
              {lines.map(({ a, v }) => (
                <tr key={a.code}>
                  <td><b>{a.code}</b> <span className="mut">{accName(books.accs, a.code)}</span></td>
                  {v.map((x, i) => <td key={i} className="n">{x ? fmt(x) : ""}</td>)}
                </tr>
              ))}
              <tr>
                <td><b>Ընդամենը</b></td>
                {T.map((x, i) => <td key={i} className="n"><b>{fmt(x)}</b></td>)}
              </tr>
              <tr>
                <td colSpan={7}>{balanced ? <span className="in">✓ Դեբետն ու կրեդիտը հավասար են</span> : <span className="out">Անհավասարություն կա</span>}</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p className="mut">Տվյալներ չկան։</p>
        )}
      </div>
    </section>
  );
}

/* ============ Chart of accounts + rules ============ */

export function AccountsTab({ books, update }: P) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [rk, setRk] = useState("");
  const [ra, setRa] = useState("713");
  const [rd, setRd] = useState<"in" | "out" | "any">("out");
  const [err, setErr] = useState("");
  const used = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of books.ent) { m[e.dt] = (m[e.dt] || 0) + 1; m[e.ct] = (m[e.ct] || 0) + 1; }
    return m;
  }, [books.ent]);

  function addAcc() {
    const c = code.trim(), n = name.trim();
    if (!c || !n) return setErr("Լրացրու կոդը և անվանումը");
    if (books.accs.some((a) => a.c === c)) return setErr("Այս կոդով հաշիվ արդեն կա");
    update((b) => void b.accs.push({ c, n }));
    setCode(""); setName(""); setErr("");
  }

  const dirName = { in: "մուտք", out: "ելք", any: "միշտ" };

  return (
    <section>
      <h2>Հաշվային պլան</h2>
      <p className="mut">ՀՀ առևտրային կազմակերպությունների հաշվային պլանի հիմնական հաշիվները։ Կարող ես ավելացնել ենթահաշիվներ։ Ճշտիր քո հաշվապահի հետ։</p>
      <div className="row" style={{ marginBottom: 10 }}>
        <input placeholder="Կոդ, օր.՝ 2521" style={{ width: 150 }} value={code} onChange={(e) => setCode(e.target.value)} />
        <input placeholder="Անվանում" style={{ flex: 1 }} value={name} onChange={(e) => setName(e.target.value)} />
        <button onClick={addAcc}>Ավելացնել</button>
        {err && <span className="err">{err}</span>}
      </div>
      <div className="scroll">
        <table>
          <thead><tr><th>Կոդ</th><th>Անվանում</th><th className="n">Գրանցումներ</th><th></th></tr></thead>
          <tbody>
            {sortAccs(books.accs).map((a) => (
              <tr key={a.c}>
                <td className="pair">{a.c}</td>
                <td>{a.n}</td>
                <td className="n">{used[a.c] || 0}</td>
                <td>{!used[a.c] && <button className="s" aria-label="Ջնջել" onClick={() => update((b) => void (b.accs = b.accs.filter((x) => x.c !== a.c)))}>✕</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 style={{ marginTop: 22 }}>Ավտոմատ կանոններ</h3>
      <p className="mut">Եթե նպատակում կամ գործընկերի անվանման մեջ կա բառը, առաջարկվում է նշված հաշիվը։ Գործընկերոջ համար հիշված հաշիվն ավելի կարևոր է, քան կանոնը։</p>
      <div className="row" style={{ marginBottom: 10 }}>
        <input placeholder="Բառ, օր.՝ վարձ" value={rk} onChange={(e) => setRk(e.target.value)} />
        <AccSelect books={books} value={ra} onChange={setRa} />
        <select value={rd} onChange={(e) => setRd(e.target.value as "in" | "out" | "any")}>
          <option value="out">ելքի դեպքում</option>
          <option value="in">մուտքի դեպքում</option>
          <option value="any">միշտ</option>
        </select>
        <button onClick={() => { if (rk.trim()) { update((b) => void b.rules.unshift({ k: rk.trim(), a: ra, d: rd })); setRk(""); } }}>Ավելացնել կանոն</button>
      </div>
      <div className="scroll">
        <table>
          <thead><tr><th>Բառ</th><th>Հաշիվ</th><th>Երբ</th><th></th></tr></thead>
          <tbody>
            {books.rules.map((r, i) => (
              <tr key={i + r.k}>
                <td>{r.k}</td>
                <td><b>{r.a}</b> <span className="mut">{accName(books.accs, r.a)}</span></td>
                <td className="mut">{dirName[r.d]}</td>
                <td><button className="s" aria-label="Ջնջել" onClick={() => update((b) => void b.rules.splice(i, 1))}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ============ Settings ============ */

export function SettingsTab({ books, update, replace }: P & { replace: (b: Books) => void }) {
  const [name, setName] = useState(books.co.name);
  const [tin, setTin] = useState(books.co.tin);
  const [vat, setVat] = useState(String(books.co.vat));
  const [msg, setMsg] = useState("");
  const [wipeArm, setWipeArm] = useState(false);

  async function restore(f: File) {
    try {
      const o = JSON.parse(await f.text());
      if (!o || !Array.isArray(o.ent) || !Array.isArray(o.accs)) throw new Error();
      replace(normalizeBooks(o));
      setMsg("Վերականգնված է՝ " + o.ent.length + " գրանցում");
    } catch {
      setMsg("Ֆայլը պահուստային JSON չէ");
    }
  }

  return (
    <section>
      <h2>Կարգավորումներ և պահուստ</h2>
      <div className="grid">
        <label>Կազմակերպություն / ԱՁ<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>ՀՎՀՀ<input value={tin} inputMode="numeric" onChange={(e) => setTin(e.target.value)} /></label>
        <label>ԱԱՀ դրույք, %<input type="number" min={0} max={100} value={vat} onChange={(e) => setVat(e.target.value)} /></label>
      </div>
      <button
        onClick={() => {
          const v = Number(vat);
          update((b) => void (b.co = { name: name.trim(), tin: tin.trim(), vat: v >= 0 && v <= 100 ? v : 20 }));
          setMsg("Պահպանված է");
        }}
      >
        Պահպանել
      </button>

      <h3 style={{ marginTop: 22 }}>Պահուստ և արտահանում</h3>
      <p className="mut">Տվյալները պահվում են սերվերում և հասանելի են քո բոլոր սարքերից։ Ցանկության դեպքում ներբեռնիր պահուստային պատճենը։ Այստեղ կարող ես վերականգնել նաև նախորդ (մեկ էջանոց) տարբերակից պատճենված JSON-ը՝ պահպանելով այն .json ֆայլով։</p>
      <div className="row">
        <button onClick={() => download(`hashvapah-pahust-${today()}.json`, JSON.stringify(books, null, 1), "application/json")}>Ներբեռնել պահուստ (JSON)</button>
        <button onClick={() => download(`grancumner-${today()}.csv`, entriesToCSV(books.ent), "text/csv;charset=utf-8")}>Գրանցումները CSV (Excel)</button>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <label className="mut">Վերականգնել պահուստից <input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = ""; }} /></label>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button
          onClick={() => {
            if (!wipeArm) return setWipeArm(true);
            update((b) => { b.ent = []; b.cps = []; });
            setWipeArm(false);
            setMsg("Գրանցումներն ու գործընկերները ջնջված են");
          }}
        >
          {wipeArm ? "Սեղմիր նորից՝ հաստատելու" : "Ջնջել բոլոր գրանցումները"}
        </button>
        <span className="mut" role="status">{msg}</span>
      </div>
    </section>
  );
}
