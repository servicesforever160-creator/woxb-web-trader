import { ProtectedUser } from "@/src/types/user";
import { ENDPOINTS, get } from "../core";
import { BackendError, BackendResponse, errorResponse, successResponse } from "../core/response";
import { isAxiosError } from "axios";

export const getUserAllDetails = async (signal?: AbortSignal, request = get) => {
    try {
        const response = await request<BackendResponse<ProtectedUser>>(ENDPOINTS.PROFILE.ME, { signal });
        if (response.status === false) return errorResponse({ message: response.message });
        if (!response.data) return errorResponse({ message: "The profile response is incomplete." });
        return successResponse(response);
    } catch (error) {
        if (isAxiosError<BackendError>(error)) {
            return errorResponse(error);
        }

        return errorResponse({
            message: error instanceof Error ? error.message : "Something went wrong.",
        });
    }
};