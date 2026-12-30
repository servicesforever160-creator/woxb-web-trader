import "server-only";

import { cookies, headers } from "next/headers";
import type { AxiosRequestConfig } from "axios";
import { redirect } from "next/navigation";
import { getEnvApiBaseUrl, maintenanceUrl } from "./base-url";
import { isMaintenanceResponse } from "./maintenance";
import type { BackendResponse } from "./response";

export type ServerApiResult<T> =
    | { status: "ready"; data: T }
    | { status: "recover-session" }
    | { status: "maintenance" }
    | { status: "error"; message: string; statusCode?: number };

export async function serverGet<T>(
    endpoint: string,
    config: Pick<AxiosRequestConfig, "params" | "signal"> = {},
): Promise<ServerApiResult<BackendResponse<T>>> {
    const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
    const viewToken = cookieStore.get("view_token");
    if (viewToken && !viewToken.value) {
        return { status: "error", message: "The read-only view session is unavailable." };
    }

    const accessToken = viewToken
        ? viewToken.value
        : cookieStore.get("access_token")?.value;
    const fingerprint = cookieStore.get("device_fingerprint")?.value;

    if (!accessToken || !fingerprint) return { status: "recover-session" };

    const upstreamHeaders = new Headers({
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
        "X-Fingerprint": fingerprint,
    });
    const clientIp = requestHeaders.get("x-forwarded-for")
        ?? requestHeaders.get("x-real-ip")
        ?? cookieStore.get("device_ip")?.value;

    const deviceHeaders = {
        "User-Agent": requestHeaders.get("user-agent"),
        "Accept-Language": requestHeaders.get("accept-language"),
        "X-Forwarded-For": clientIp,
        "X-Screen": cookieStore.get("device_screen")?.value,
        "X-CSRF-Token": cookieStore.get("csrfToken")?.value,
        "X-View-Mode": viewToken ? "read-only" : undefined,
    };

    for (const [name, value] of Object.entries(deviceHeaders)) {
        if (value) upstreamHeaders.set(name, value);
    }

    let response: Response;
    let body: BackendResponse<T> | null;
    try {
        const baseUrl = getEnvApiBaseUrl();
        const url = new URL(baseUrl + (endpoint.startsWith("/") ? endpoint : `/${endpoint}`));
        for (const [name, value] of Object.entries(config.params ?? {})) {
            if (value != null) url.searchParams.set(name, String(value));
        }

        const timeout = AbortSignal.timeout(15_000);
        response = await fetch(url, {
            headers: upstreamHeaders,
            cache: "no-store",
            redirect: "error",
            signal: config.signal instanceof AbortSignal ? AbortSignal.any([config.signal, timeout]) : timeout,
        });
        body = await response.json().catch(() => null);
    } catch {
        return { status: "error", message: "Unable to reach the API." };
    }

    const message = typeof body?.message === "string" ? body.message : undefined;

    if (isMaintenanceResponse(response.status, message)) redirect(maintenanceUrl);

    if (
        (response.status === 403 && message === "Invalid Device Fingerprint!") ||
        (!viewToken && response.status === 401 && message === "Token Expired")
    ) {
        // Session rotation and device recovery need to run in the browser.
        return { status: "recover-session" };
    }

    if (!response.ok || body?.status !== true) {
        return { status: "error", statusCode: response.status, message: message ?? "Unable to load data." };
    }

    return { status: "ready", data: body };
}

export async function getInitialData<T>(endpoint: string, params?: Record<string, string | number>) {
    const result = await serverGet<T>(endpoint, { params });
    if (result.status !== "ready" || result.data.data == null) return undefined;
    return result.data.data;
}
