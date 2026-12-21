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

export function formatAmount(amount: unknown, currency: string) {
  if (typeof amount !== "string" || !/^-?\d+(\.\d+)?$/.test(amount)) {
    return undefined;
  }

  const [whole, fraction] = amount.split(".");
  const decimals = (fraction ?? "").replace(/0+$/, "").padEnd(2, "0");

  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  return `${grouped}.${decimals}${currency ? ` ${currency}` : ""}`;
}

function formatMarginLevel(level: string | null | undefined) {
  if (typeof level !== "string") return undefined;

  const percentage = level.trim().replace(/%$/, "");
  return /^-?\d+(\.\d+)?$/.test(percentage) ? `${percentage}%` : undefined;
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

  const details = [
    { label: "Account", value: account.nickname },
    { label: "Masked name", value: maskedName(account.name) ?? maskedName(account.nickname) },
    { label: "Masked email", value: maskedEmail(account.email) },
    { label: "Account number", value: account.account_number },
    { label: "Mode", value: account.mode?.name },
    { label: "Balance", value: formatAmount(account.balance, currencyCode) },
    { label: "Equity", value: formatAmount(account.equity, currencyCode) },
    {
      label: "Used margin",
      value: formatAmount(account.margin_used, currencyCode),
    },
    {
      label: "Free margin",
      value: formatAmount(account.margin_free, currencyCode),
    },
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
  const values = new Map(details.map(({ label, value }) => [label, value]));

  if (update.margin_level === null) values.delete("Margin level");
  for (const { label, value } of liveDetails) values.set(label, value);

  return Array.from(values, ([label, value]) => ({ label, value }));
}
