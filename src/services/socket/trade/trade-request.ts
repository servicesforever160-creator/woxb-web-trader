import { errorResponse, successResponse } from "../../api/core";
import type { BackendResponse } from "../../api/core/response";
import { getConnectedSocket } from "../socket";

type TradeAcknowledgement<T> = BackendResponse<T> & { statusCode: number };

const ACK_TIMEOUT_MS = 15_000;

export async function tradeSocketRequest<T>(
  event: "trade:open-request" | "trade:close-request",
  payload: object,
) {
  const socket = getConnectedSocket();
  if (!socket) {
    return {
      ...errorResponse({ message: "The trade connection is unavailable. Try again once connected." }),
      outcomeUnknown: false,
    };
  }

  try {
    // Drop commands if the transport closes before sending, so they cannot run on reconnect.
    const response: TradeAcknowledgement<T> = await socket.volatile
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck(event, payload);

    if (response.status === true) {
      return { ...successResponse(response), outcomeUnknown: false };
    }

    return {
      ...errorResponse({ response: { data: response } }),
      outcomeUnknown: response.statusCode === 408 || response.statusCode >= 500,
    };
  } catch {
    return {
      ...errorResponse({ message: "The trade outcome is unknown. Check your trading activity." }),
      outcomeUnknown: true,
    };
  }
}
