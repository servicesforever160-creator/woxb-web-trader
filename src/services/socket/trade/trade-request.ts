import { addToast } from "@/src/components/ui/toast";
import { errorResponse, successResponse } from "../../api/core";
import type { BackendResponse } from "../../api/core/response";
import { getConnectedTradeSocket } from "../socket";

type TradeAcknowledgement<T> = BackendResponse<T> & { statusCode: number };

const ACK_TIMEOUT_MS = 15_000;

export async function tradeSocketRequest<T>(
  event: "trade:open-request" | "trade:close-request"
    | "trade:partial-close-request" | "trade:close-by-request",
  payload: object,
) {
  const socket = getConnectedTradeSocket();
  if (!socket) {
    const message = "The trade connection is unavailable. Try again once connected.";
    addToast({ title: message, type: "error" });
    return {
      ...errorResponse({ message }),
      outcomeUnknown: false,
    };
  }

  try {
    // Drop commands if the transport closes before sending, so they cannot run on reconnect.
    const response: TradeAcknowledgement<T> = await socket.volatile
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck(event, payload);

    if (typeof response?.status !== "boolean" || typeof response.message !== "string") {
      throw new Error("Invalid trade acknowledgement.");
    }

    // The pending editor verifies the returned order ID and prices before confirming a change.
    if (!("pending_order_id" in payload) && event !== "trade:partial-close-request" && event !== "trade:close-by-request") {
      addToast({ title: response.message, type: response.status ? "success" : "error" });
    }

    if (response.status) {
      return { ...successResponse(response), outcomeUnknown: false };
    }

    return {
      ...errorResponse({ response: { data: response } }),
      // The trade service uses 503 for unavailable execution or quotes before submission.
      outcomeUnknown: response.statusCode === 408 || (response.statusCode >= 500 && response.statusCode !== 503),
    };
  } catch {
    return {
      ...errorResponse({ message: "The trade outcome is unknown. Check your trading activity." }),
      outcomeUnknown: true,
    };
  }
}
