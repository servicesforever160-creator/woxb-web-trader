import axios, { isAxiosError } from "axios";
import { ENDPOINTS, errorResponse, post, successResponse } from "../core";
import { BackendError, BackendResponse } from "../core/response";
export const signout = async () => {
  try {

    const response = await post<BackendResponse<null>>(
      ENDPOINTS.AUTH.SIGN_OUT,
    );

    sessionStorage.removeItem("accessToken");
    sessionStorage.removeItem("refreshToken");

    await fetch("/api/remove-session", { method: "DELETE" });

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