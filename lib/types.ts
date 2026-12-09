export type Account = { c: string; n: string };
export type Rule = { k: string; a: string; d: "in" | "out" | "any" };
export type Counterparty = { id: string; name: string; acc: string };
export type Entry = {
  id: string;
  batch: string;
  date: string; // YYYY-MM-DD
  dt: string;
  ct: string;
  amt: number;
  cp: string;
  desc: string;
  src: "bank" | "manual";
};
export type Company = { name: string; tin: string; vat: number };

export type Books = {
  co: Company;
  accs: Account[];
  rules: Rule[];
  cps: Counterparty[];
  ent: Entry[];
  bank: string;
};

export type Pending = {
  id: string;
  date: string;
  amt: number; // signed: + in, - out
  cp: string;
  desc: string;
  acc: string;
  on: boolean;
  dup: boolean;
};
