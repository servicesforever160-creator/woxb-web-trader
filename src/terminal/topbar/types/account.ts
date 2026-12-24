export type TraderAccount = {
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
