export const FIXED_MEMBERS = ["川上", "石川", "齋藤"] as const;
export type Member = (typeof FIXED_MEMBERS)[number];

export const PELICAN_IMG_URL =
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgLFwBTWP6kbIVcGu7RiCbrWR1OjEsmDDnq1k_ltXu3ZruzuMZL9FpmeLD0a-mQkgYcyG8kgpfUR5CPuGFdHcunnn05ZlOAruhH_chfEJHdavWQkrae8ZkQbLP0u0RV2gQUy-xOKBnzwFc/s400/animal_pelican.png";

export const STORAGE_KEY = "warikan_kun_v1";
export const EVENT_SELECT_CHANNEL = "warikan:select-event";

export interface PaymentItem {
  id: string;
  payer: string;
  title: string;
  amount: number;
  participants: string[];
  details?: Record<string, number>;
}

export interface SettlementStatusMap {
  [key: string]: boolean;
}

export interface EventData {
  id: string;
  name: string;
  isCompleted: boolean;
  payments: PaymentItem[];
  settlementStatus: SettlementStatusMap;
}

export interface SettlementResult {
  from: string;
  to: string;
  amount: number;
  isCompleted: boolean;
}

export const DEFAULT_EVENTS: EventData[] = [
  {
    id: "ev-initial",
    name: "サンプルイベント",
    isCompleted: false,
    payments: [],
    settlementStatus: {},
  },
];

export function loadEventsFromStorage(): EventData[] {
  if (typeof window === "undefined") return DEFAULT_EVENTS;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_EVENTS;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [];
  } catch {
    return DEFAULT_EVENTS;
  }
}

export function saveEventsToStorage(events: EventData[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {
    // ignore storage errors
  }
}

export function calculateSettlements(
  payments: PaymentItem[],
  statusMap: SettlementStatusMap
): SettlementResult[] {
  const netBalances: Record<string, number> = {};

  for (const p of payments) {
    const payer = p.payer.trim();
    const amount = Number(p.amount);
    if (!payer || !amount) continue;

    netBalances[payer] = (netBalances[payer] || 0) + amount;

    if (p.details && Object.keys(p.details).length > 0) {
      for (const [person, cost] of Object.entries(p.details)) {
        netBalances[person] = (netBalances[person] || 0) - (Number(cost) || 0);
      }
    } else if (p.participants.length > 0) {
      const share = amount / p.participants.length;
      for (const person of p.participants) {
        const clean = person.trim();
        if (clean) {
          netBalances[clean] = (netBalances[clean] || 0) - share;
        }
      }
    }
  }

  const creditors: { name: string; amount: number }[] = [];
  const debtors: { name: string; amount: number }[] = [];

  for (const [person, rawBal] of Object.entries(netBalances)) {
    const balance = Math.round(rawBal);
    if (balance > 0) creditors.push({ name: person, amount: balance });
    else if (balance < 0) debtors.push({ name: person, amount: -balance });
  }

  const results: SettlementResult[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const payment = Math.min(debtor.amount, creditor.amount);

    const key = `${debtor.name}-${creditor.name}-${payment}`;
    results.push({
      from: debtor.name,
      to: creditor.name,
      amount: payment,
      isCompleted: Boolean(statusMap[key]),
    });

    debtor.amount -= payment;
    creditor.amount -= payment;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return results;
}
