import { getFingerprint } from "@/src/lib/client-fingerprint";
import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import ENDPOINTS from "./endpoints";

declare module "axios" {
  export interface AxiosRequestConfig {
    skipAuthRefresh?: boolean;
    fingerprintLogout?: boolean;
    lastTry?: boolean;
    publicEndpoint?: boolean;
    skipMaintenanceRedirect?: boolean
  }
}

const getDefaultApiBaseUrl = () => {
  const hostname =
    typeof window === "undefined"
      ? "192.168.100.5"
      : window.location.hostname;

  return `http://${hostname}:5000/api/v1`;
};

export const getEnvApiBaseUrl = () => {
  const hostname =
    process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

  const prefix =
    process.env.NEXT_PUBLIC_API_PREFIX ?? "/api";

  const apiVersion =
    process.env.NEXT_PUBLIC_API_VERSION ?? "/v1";

  return `${hostname}${prefix}${apiVersion}`;
};

const PUBLIC_PATHS = [
  "/sign-in",
  "/sign-up",
  "/reset-password",
  "/verify-authenticator",
];

const MAINTENANCE_STATUS = 503;

const isOnPublicPath = () => {
  if (typeof window === "undefined") return false;

  const pathname = window.location.pathname;

  return (
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith("/confirm-password/")
  );
};

const buildScreenPayload = () => ({
  width: typeof window !== "undefined" ? window.screen.width : 0,
  height: typeof window !== "undefined" ? window.screen.height : 0,
  pixelRatio: typeof window !== "undefined" ? window.devicePixelRatio : 1,
});

const getCookie = (name: string): string | undefined => {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  if (!match) return undefined;
  return decodeURIComponent(match.substring(name.length + 1));
};

const isViewMode = (): boolean => {
  return !!getCookie("view_token");
};

const clearSessionAndRedirect = async () => {
  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("refreshToken");

  try {
    await fetch("/api/get-session", { method: "DELETE" });
  } catch {
    // ignore
  }

  if (!isOnPublicPath()) {
    window.location.replace("/sign-in");
  }
};

const client = axios.create({
  baseURL: getEnvApiBaseUrl() || getDefaultApiBaseUrl(),

  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },

  withCredentials: true,

  timeout: 15_000,
});

const isOnMaintenancePath = () => typeof window !== "undefined" && window.location.pathname === "/maintenance";

client.interceptors.response.use(
  (response) => response,

  (error: AxiosError) => {
    if (
      axios.isCancel(error) ||
      error.code === "ERR_CANCELED" ||
      (error as { name?: string })?.name === "CanceledError"
    ) {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const message = (error.response?.data as { message?: string })?.message;

    const originalRequest = error.config as | (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (status === MAINTENANCE_STATUS && message === "under_maintenance") {
      if (typeof window !== "undefined" && !originalRequest?.skipMaintenanceRedirect && !isOnMaintenancePath()) {
        window.location.replace("/maintenance");
      }

      return Promise.reject(error);
    }

    return Promise.reject(error);
  }
);


type BrowserSession = {
  accessToken: string | null;
  refreshToken: string | null;
  accountId: string | null;
};

const SESSION_URL = "/api/get-session";
let refreshPromise: Promise<string> | null = null;

async function readBrowserSession(): Promise<BrowserSession> {
  const response = await fetch(SESSION_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not read the WebTrader session.");
  return response.json();
}

function readTokenClaims(token?: string | null): { exp?: number; account_id?: string; sid?: string } | undefined {
  try {
    const payload = token?.split(".")[1];
    if (payload) return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return undefined;
  }
}

function isExpiring(token: string) {
  const exp = readTokenClaims(token)?.exp;
  return typeof exp === "number" && exp * 1000 <= Date.now() + 5_000;
}

function assertAccountBinding(previousToken: string | undefined, accountId?: string | null, sessionId?: string) {
  const previous = readTokenClaims(previousToken);
  if (
    (previous?.account_id && accountId && previous.account_id !== accountId)
    || (previous?.sid && sessionId && previous.sid !== sessionId)
  ) {
    throw new Error("The WebTrader session changed. Reopen the trading terminal.");
  }
}

function storeAccessToken(token: string) {
  const previousToken = sessionStorage.getItem("accessToken");
  sessionStorage.setItem("accessToken", token);
  if (previousToken !== token) {
    // The socket module also uses this client, so load it after initialization.
    void import("../../socket/socket").then(({ updateSocketAccessToken }) => {
      if (sessionStorage.getItem("accessToken") === token) updateSocketAccessToken(token);
    });
  }
}

async function rotateAccessToken(rejectedToken?: string) {
  const session = await readBrowserSession();
  assertAccountBinding(rejectedToken, session.accountId, readTokenClaims(session.accessToken)?.sid);
  if (session.accessToken && session.accessToken !== rejectedToken && !isExpiring(session.accessToken)) {
    storeAccessToken(session.accessToken);
    return session.accessToken;
  }

  if (!session.refreshToken) {
    await clearSessionAndRedirect();
    throw new Error("The WebTrader session has expired.");
  }

  const { refreshWebTraderToken } = await import("../auth/auth.api");
  const result = await refreshWebTraderToken(session.refreshToken);
  if (!result.success) {
    if ("statusCode" in result && result.statusCode === 401) {
      const current = await readBrowserSession();
      if (current.refreshToken === session.refreshToken && navigator.locks) {
        await clearSessionAndRedirect();
      } else if (current.refreshToken !== session.refreshToken && current.accessToken
        && !isExpiring(current.accessToken)) {
        assertAccountBinding(rejectedToken, current.accountId, readTokenClaims(current.accessToken)?.sid);
        storeAccessToken(current.accessToken);
        return current.accessToken;
      }
    }
    throw new Error(result.message);
  }

  const { token, refreshToken, refreshExpiresAt, expiresInSeconds } = result.data;
  assertAccountBinding(rejectedToken, result.data.accountId, result.data.sessionId);
  const saved = await fetch(SESSION_URL, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      accessToken: token,
      refreshToken,
      refreshExpiresAt,
      expiresInSeconds,
      previousRefreshToken: session.refreshToken,
    }),
  });

  if (!saved.ok) throw new Error("Could not save the refreshed WebTrader session.");

  storeAccessToken(token);
  return token;
}

async function refreshAccessToken(rejectedToken?: string) {
  if (refreshPromise) return refreshPromise;

  const rotate = () => rotateAccessToken(rejectedToken);
  refreshPromise = navigator.locks
    ? navigator.locks.request("web-trader-session-refresh", rotate).then((token) => token)
    : rotate();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function getBrowserAccessToken() {
  if (typeof window === "undefined" || isViewMode()) return null;
  if (refreshPromise) return refreshPromise;

  const token = sessionStorage.getItem("accessToken");
  if (token && !isExpiring(token)) return token;
  return refreshAccessToken(token ?? undefined);
}

client.interceptors.request.use(
  async (config) => {
    if (typeof window === "undefined") return config;
    if (config.publicEndpoint) return config;

    /*
     * View mode takes precedence over any normal session.
     * The `view_token` is a read-only JWT signed with a separate
     * secret; the backend guard verifies it and rejects all non-GET.
     */
    const viewToken = getCookie("view_token");
    if (viewToken) {
      config.headers.Authorization = `Bearer ${viewToken}`;
      config.headers["X-View-Mode"] = "read-only";
      return config;
    }


    const accessToken = await getBrowserAccessToken();
    if (!accessToken) return config;

    config.headers.Authorization = `Bearer ${accessToken}`;
    return config;
  },
  (error) => Promise.reject(error)
);

client.interceptors.request.use((config) => {
  if (typeof document === "undefined") return config;

  const csrfCookie = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrfToken="));

  const csrfToken = csrfCookie
    ? decodeURIComponent(csrfCookie.substring("csrfToken=".length))
    : undefined;

  if (csrfToken) {
    config.headers["X-CSRF-Token"] = csrfToken;
  }

  return config;
});

client.interceptors.request.use(async (config) => {
  const fingerprint = await getFingerprint();

  if (fingerprint) {
    config.headers = config.headers ?? {};
    config.headers["x-fingerprint"] = fingerprint;
  }

  config.headers["X-Screen"] = JSON.stringify(buildScreenPayload());

  return config;
});

client.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    if (
      axios.isCancel(error) ||
      error.code === "ERR_CANCELED" ||
      (error as { name?: string })?.name === "CanceledError"
    ) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (!originalRequest || !error.response) {
      return Promise.reject(error);
    }

    /*
     * View mode: the view token is short-lived and not refreshable.
     * Do NOT try to refresh — just surface the error. The view session
     * banner should show "session expired" and offer to close the tab.
     */
    if (isViewMode()) {
      // 401 from the backend means the view token expired or was revoked
      if (error.response.status === 401 || error.response.status === 403) {
        console.log(
          "[client] view session expired or rejected:",
          error.response.status
        );
      }
      return Promise.reject(error);
    }

    if (typeof window === "undefined" || originalRequest.publicEndpoint || originalRequest.skipAuthRefresh) {
      return Promise.reject(error);
    }

    if (originalRequest.lastTry) {
      window.location.reload();
      return Promise.reject(error);
    }

    if (originalRequest._retry || originalRequest.signal?.aborted) return Promise.reject(error);

    const { status, data } = error.response;
    const message = (data as { message?: string } | undefined)?.message;
    const invalidFingerprint = status === 403 && message === "Invalid Device Fingerprint!";
    const expiredToken = status === 401 && message === "Token Expired";

    if (!expiredToken && (!invalidFingerprint || originalRequest.fingerprintLogout)) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    if (invalidFingerprint) {
      await fetch("/api/fingerprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ screen: buildScreenPayload() }),
      });

      if (originalRequest.url === ENDPOINTS.AUTH.MAIL_VERIFICATION) {
        return client(originalRequest);
      }
    }

    const rejectedToken = String(originalRequest.headers.Authorization ?? "").replace(/^Bearer /i, "");
    const token = await refreshAccessToken(rejectedToken);
    const claims = readTokenClaims(token);
    assertAccountBinding(rejectedToken, claims?.account_id, claims?.sid);
    return client(originalRequest);
  }
);

export default client;
