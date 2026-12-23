type TraderAccount = {
  id?: string;
  nickname?: string;
  name?: string;
  email?: string;
  account_number?: string;
  balance?: string;
  equity?: string;
  margin_used?: string;
  margin_free?: string;
  margin_level?: string | null;
  currency?: { code?: string };
  account_type?: { name?: string };
  mode?: { name?: string };
  platform?: { name?: string };
  leverage?: { leverage?: number };
};

export type AccountDetail = {
  label: string;
  value: string;
  amount?: number;
};

export type AccountUpdate = {
  account_id: string;
  currency: string;
  balance: string;
  equity: string;
  margin_used: string;
  margin_free: string;
  margin_level: string | null;
  withdrawal_reserved: string;
  floating_pnl: string;
};

const accountNumberFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "negative",
});

export function formatAmount(amount: unknown, currency: string) {
  if (typeof amount !== "string" || !/^-?\d+(\.\d+)?$/.test(amount) || !Number.isFinite(Number(amount))) {
    return undefined;
  }

  const formatted = accountNumberFormat.format(amount as `${number}`);
  return currency ? `${formatted} ${currency}` : formatted;
}

function formatMarginLevel(level: string | null | undefined) {
  if (typeof level !== "string") return undefined;

  const percentage = formatAmount(level.trim().replace(/%$/, ""), "");
  return percentage ? `${percentage}%` : undefined;
}

export function readTraderAccount(cookie?: string): TraderAccount | null {
  if (!cookie) return null;

  try {
    const account = JSON.parse(cookie);
    return account && typeof account === "object" && !Array.isArray(account)
      ? account
      : null;
  } catch {
    return null;
  }
}

function maskedName(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return undefined;
  return value.trim().split(/\s+/).map((word) => Array.from(word)[0] + "*****").join(" ");
}

function maskedEmail(value: unknown) {
  if (typeof value !== "string") return undefined;
  const match = /^([^@\s]+)@([^@\s]+)$/.exec(value.trim());
  if (!match) return undefined;
  const local = Array.from(match[1]);
  return local[0] + "*****" + (local.length > 2 ? local.at(-1) : "") + "@" + match[2];
}

export function readAccountDetails(account: TraderAccount | null): AccountDetail[] {
  if (!account) return [];

  const currency = account.currency?.code;
  const currencyCode = typeof currency === "string" ? currency : "";
  const leverage = account.leverage?.leverage;
  const money = (label: string, raw?: string) => ({
    label, value: formatAmount(raw, currencyCode), amount: Number(raw),
  });

  const details = [
    { label: "Account", value: account.nickname },
    { label: "Masked name", value: maskedName(account.name) ?? maskedName(account.nickname) },
    { label: "Masked email", value: maskedEmail(account.email) },
    { label: "Account number", value: account.account_number },
    { label: "Mode", value: account.mode?.name },
    money("Balance", account.balance),
    money("Equity", account.equity),
    money("Used margin", account.margin_used),
    money("Free margin", account.margin_free),
    { label: "Margin level", value: formatMarginLevel(account.margin_level) },
    { label: "Currency", value: currencyCode },
    { label: "Account type", value: account.account_type?.name },
    { label: "Platform", value: account.platform?.name },
    {
      label: "Leverage",
      value: typeof leverage === "number" && leverage > 0
        ? `1:${leverage}`
        : undefined,
    },
  ];

  return details.filter(
    (detail): detail is AccountDetail =>
      typeof detail.value === "string" && detail.value.trim().length > 0,
  );
}

export function applyAccountUpdate(details: AccountDetail[], update: AccountUpdate): AccountDetail[] {
  const liveDetails = readAccountDetails({ ...update, currency: { code: update.currency } });
  const values = new Map(details.map(detail => [detail.label, detail]));

  if (update.margin_level === null) values.delete("Margin level");
  for (const detail of liveDetails) values.set(detail.label, detail);

  return Array.from(values.values());
}
