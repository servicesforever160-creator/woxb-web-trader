import { io, type Socket } from "socket.io-client";
import { signout } from "../api/auth/auth.api";
import { getBrowserAccessToken } from "../api/core/client";
import { API_ORIGIN, TRADE_ENGINE_ORIGIN } from "../api/core/endpoints";
import { setSocketConnectionStatus } from "./connection-status";

const RECONNECT_DELAY = 5000;

let signingOut = false;

async function handleLogout() {
  if (signingOut) return;
  signingOut = true;
  disconnectSocket();

  try {
    const result = await signout();

    if (!result.success) {
      sessionStorage.removeItem("accessToken");
      sessionStorage.removeItem("refreshToken");
      await fetch("/api/get-session", { method: "DELETE" });
    }
  } catch (error) {
    console.error("Failed to clear the session after socket logout:", error);
  } finally {
    window.location.replace("/sign-in");
  }
}

function createSocketConnection(origin: string, setStatus?: typeof setSocketConnectionStatus) {
  let socket: Socket | null = null;
  let reconnectTimeout: ReturnType<typeof setTimeout> | undefined;

  function cancelReconnect() {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = undefined;
  }

  function scheduleReconnect(connection: Socket) {
    if (signingOut || connection !== socket || connection.connected) return;

    setStatus?.("reconnecting");
    if (reconnectTimeout !== undefined) return;

    reconnectTimeout = setTimeout(async () => {
      reconnectTimeout = undefined;

      try {
        const token = await getBrowserAccessToken();
        if (connection !== socket || connection.connected || signingOut) return;

        if (!token) {
          setStatus?.("disconnected");
          return;
        }

        connection.auth = { token };
        connection.connect();
      } catch {
        if (sessionStorage.getItem("accessToken")) {
          scheduleReconnect(connection);
        } else if (connection === socket) {
          setStatus?.("disconnected");
        }
      }
    }, RECONNECT_DELAY);
  }

  function connect(accessToken: string): Socket {
    if (!socket) {
      setStatus?.("connecting");

      const connection = io(origin, {
        path: "/web-socket/",
        auth: { token: accessToken },
        forceNew: true,
        reconnection: false,
      });

      socket = connection;
      connection.on("connect", () => {
        cancelReconnect();
        setStatus?.("connected");
      });
      connection.on("disconnect", (reason) => {
        if (reason === "io client disconnect") {
          setStatus?.("disconnected");
        } else {
          scheduleReconnect(connection);
        }
      });
      connection.on("connect_error", () => scheduleReconnect(connection));
      connection.on("logout", handleLogout);

      return connection;
    }

    const currentToken = (socket.auth as { token?: string }).token;
    if (currentToken !== accessToken) {
      cancelReconnect();
      socket.auth = { token: accessToken };
      socket.disconnect();
      setStatus?.("connecting");
      socket.connect();
    } else if (!socket.connected && reconnectTimeout === undefined) {
      setStatus?.("connecting");
      socket.connect();
    }

    return socket;
  }

  function connectedForCurrentSession() {
    if (typeof window === "undefined" || !socket?.connected) return null;

    const token = sessionStorage.getItem("accessToken");
    return token && (socket.auth as { token?: string }).token === token ? socket : null;
  }

  function updateToken(accessToken: string) {
    if (socket && !signingOut) connect(accessToken);
  }

  function disconnect() {
    cancelReconnect();

    const connection = socket;
    socket = null;
    connection?.disconnect();
    connection?.removeAllListeners();
    setStatus?.("disconnected");
  }

  return { connect, connectedForCurrentSession, updateToken, disconnect };
}

const applicationSocket = createSocketConnection(API_ORIGIN);
const tradeSocket = TRADE_ENGINE_ORIGIN
  ? createSocketConnection(TRADE_ENGINE_ORIGIN, setSocketConnectionStatus)
  : null;

export const getSocket = applicationSocket.connect;

export function getTradeSocket(accessToken: string) {
    console.log(accessToken)
  return tradeSocket?.connect(accessToken) ?? null;
}

export function getConnectedTradeSocket() {
  return tradeSocket?.connectedForCurrentSession() ?? null;
}

export function updateSocketAccessToken(accessToken: string) {
  applicationSocket.updateToken(accessToken);
  tradeSocket?.updateToken(accessToken);
}

export function disconnectTradeSocket() {
  tradeSocket?.disconnect();
}

export function disconnectSocket() {
  applicationSocket.disconnect();
  disconnectTradeSocket();
}
