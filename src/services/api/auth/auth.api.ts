import { isAxiosError } from "axios";
import { ENDPOINTS, errorResponse, post, successResponse } from "../core";
import type { BackendError, BackendResponse } from "../core/response";
import { terminalRequest } from "../core/terminal-request";

export interface SwitchWebTraderAccountResponse {
  token: string;
  accountId: string;
  sessionId: string;
  expiresInSeconds: number;
}

export interface RefreshWebTraderTokenResponse extends SwitchWebTraderAccountResponse {
  refreshToken: string;
  refreshExpiresAt: string;
}

export async function refreshWebTraderToken(refreshToken: string) {
  const fallback = "Unable to refresh the WebTrader session.";

  try {
    const response = await post<BackendResponse<RefreshWebTraderTokenResponse>>(
      ENDPOINTS.WEB_TRADER.REFRESH,
      { token: refreshToken },
      { publicEndpoint: true, skipAuthRefresh: true, timeout: 8_000 },
    );

    if (response.status !== true) {
      return errorResponse({ response: { data: response }, message: fallback });
    }

    return successResponse(response);
  } catch (error: unknown) {
    if (isAxiosError<BackendError>(error)) {
      return {
        ...errorResponse({ response: error.response, message: fallback }),
        statusCode: error.response?.status,
      };
    }

    return errorResponse({
      message: error instanceof Error ? error.message : fallback,
    });
  }
}

export function switchWebTraderAccount(accountId: string) {
  return terminalRequest<SwitchWebTraderAccountResponse>(
    (config) => post(ENDPOINTS.WEB_TRADER.SWITCH_ACCOUNT, { account_id: accountId }, config),
    "Unable to switch WebTrader accounts.",
  );
}

export const signout = async () => {
  try {
    const response = await post<BackendResponse<null>>(
      ENDPOINTS.AUTH.SIGN_OUT,
    );

    sessionStorage.removeItem("accessToken");
    sessionStorage.removeItem("refreshToken");

    await fetch("/api/get-session", { method: "DELETE" });

    return successResponse(response);
  } catch (error: unknown) {
    if (isAxiosError<BackendError>(error)) {
      return errorResponse(error);
    }

    return errorResponse({
      message: error instanceof Error ? error.message : "Something went wrong.",
    });
  }
};
