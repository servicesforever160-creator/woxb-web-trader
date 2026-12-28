export const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");

// Web Trader shares the API prefix with the clients router.
const WEB_TRADER_PATH = `/web-trader`;
const CUSTOM_INDICATORS_PATH = `${WEB_TRADER_PATH}/custom-indicators`;
const PRICE_ALERTS_PATH = `${WEB_TRADER_PATH}/price-alerts`;
const TEMPLATES_PATH = `${WEB_TRADER_PATH}/templates`;

const ENDPOINTS = {
  AUTH: {
    SIGN_IN: "/clients/auth/login",
    REGISTER: "/clients/auth/register",
    SIGN_OUT: "/clients/auth/sign-out",
    REFRESH: "/clients/auth/refresh",
    RESEND_MAIL_VERIFICATION: "/clients/auth/resend-email-verification",
    MAIL_VERIFICATION: "/clients/auth/verify-email",
    RESET_PASSWORD: "/clients/auth/reset-password",
    CONFIRM_PASSWORD: "/clients/auth/confirm-password",
    PROFILE: "/clients/auth/profile",
    ME: "/clients/auth/me",
    TRUST_DEVICE: "/clients/auth/device-trust",
    EXCHANGE_VIEW_CODE: "/clients/auth/exchange-view-code",
  },
  PROFILE: {
    ME: "clients/auth/me",
  },
  TRADING_CENTER: {
    HISTORY: "clients/trading-center/history"
  },
  SYMBOLS: {
    MARKETS: "/clients/symbols/markets-symbols",
    MARKET_ORDER: "/clients/symbols/markets-symbols/order",
    FAVORITES: "/clients/symbols/favorites",
    SHORTCUTS: "/clients/symbols/shortcuts",
  },
  TRADE: {
    OPEN_MY_ACCOUNT: "/clients/trades/open/my-account",
    OPEN: "/clients/trades/open",
    PENDING: "/clients/trades/pending",
    CLOSE: "/clients/trades/close",
    PARTIAL_CLOSE: "/clients/trades/partial-close",
    CLOSE_BY: "/clients/trades/close-by",
    PROTECTION: "/clients/trades/protection",
    HISTORY_BY_ACCOUNT: (accountId: string) =>
      `/clients/trades/history/account/${encodeURIComponent(accountId)}`,
  },
  WEB_TRADER: {
    REFRESH: `${WEB_TRADER_PATH}/settings/refresh`,
    SWITCH_ACCOUNT: `${WEB_TRADER_PATH}/settings/switch-account`,
    SETTINGS: `${WEB_TRADER_PATH}/settings/settings`,
    RESET_SETTINGS: `${WEB_TRADER_PATH}/settings/reset-settings`,
    MY_ACCOUNTS: `${WEB_TRADER_PATH}/settings/get-my-accounts`,
    CUSTOM_INDICATORS: CUSTOM_INDICATORS_PATH,
    CUSTOM_INDICATOR_BY_ID: (indicatorId: string) =>
      `${CUSTOM_INDICATORS_PATH}/${encodeURIComponent(indicatorId)}`,
    PRICE_ALERTS: PRICE_ALERTS_PATH,
    PRICE_ALERT_BY_ID: (alertId: string) => `${PRICE_ALERTS_PATH}/${encodeURIComponent(alertId)}`,
    PRICE_ALERT_HISTORY: `${PRICE_ALERTS_PATH}/history`,
    TEMPLATES: TEMPLATES_PATH,
    TEMPLATE_BY_ID: (templateId: string) => `${TEMPLATES_PATH}/${encodeURIComponent(templateId)}`,
    CHART_SETTINGS: (accountId: string, symbolId: string) =>
      `${WEB_TRADER_PATH}/chart-settings/${encodeURIComponent(accountId)}/${encodeURIComponent(symbolId)}`,
    DRAWINGS: (accountId: string, symbolId: string, timeframe: string) =>
      `${WEB_TRADER_PATH}/drawings/${encodeURIComponent(accountId)}/${encodeURIComponent(symbolId)}/${encodeURIComponent(timeframe)}`,
    FAVORITE_DRAWING_TOOLS: `${WEB_TRADER_PATH}/drawings/favorite-tools`,
    INDICATORS: (accountId: string, symbolId: string) =>
      `${WEB_TRADER_PATH}/indicators/${encodeURIComponent(accountId)}/${encodeURIComponent(symbolId)}`,
  },
} as const;

export default ENDPOINTS;
