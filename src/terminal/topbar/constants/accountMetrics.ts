export const ACCOUNT_METRICS = [
  {
    key: "Balance",
    label: "Balance",
    help: "Account funds excluding profit or loss on open positions.",
  },
  {
    key: "Equity",
    label: "Equity",
    help: "Account value including profit or loss on open positions.",
  },
  {
    key: "Used margin",
    label: "Margin",
    help: "Funds reserved for open positions.",
  },
  {
    key: "Free margin",
    label: "Free margin",
    help: "Equity remaining after used margin.",
  },
  {
    key: "Margin level",
    label: "Margin level",
    help: "Equity as a percentage of used margin.",
  },
  {
    key: "Leverage",
    label: "Account leverage",
    help: "The leverage ratio configured for this account.",
  },
] as const;
