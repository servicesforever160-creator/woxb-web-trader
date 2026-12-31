import { io, Socket } from "socket.io-client";
import { signout } from "../api/auth/auth.api";
import { getBrowserAccessToken } from "../api/core/client";
import { signInUrl } from "../api/core/base-url";
import { setSocketConnectionStatus } from "./connection-status";

let socket: Socket | null = null;

// const MAX_RECONNECT_ATTEMPTS = 20;
const RECONNECT_DELAY = 5000;

let reconnectAttempts = 0;
let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
let signingOut = false;

const resetReconnect = () => {
    reconnectAttempts = 0;
    if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
    }
};

export const createSocket = (accessToken: string) => {
    setSocketConnectionStatus("connecting");
    const newSocket = io(process.env.NEXT_PUBLIC_API_URL!, {
        path: "/web-socket/",
        auth: {
            token: accessToken,
        },
        reconnection: false,
    });

    newSocket.on("connect", () => {
        resetReconnect();
        setSocketConnectionStatus("connected");

        if (reconnectTimeout) {
            clearTimeout(reconnectTimeout);
            reconnectTimeout = null;
        }

        console.log("Socket connected:", newSocket.id);
    });

    newSocket.on("disconnect", (reason) => {
        console.log("Socket disconnected:", reason);

        if (reason === "io client disconnect") {
            setSocketConnectionStatus("disconnected");
        } else {
            scheduleReconnect(newSocket);
        }
    });

    newSocket.on("connect_error", (error) => {
        console.log("Socket connection failed:", error.message);

        scheduleReconnect(newSocket);
    });

    newSocket.on("logout", async () => {
        if (signingOut) return;
        signingOut = true;

        if (newSocket !== socket) {
            newSocket.disconnect();
        }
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
            window.location.replace(signInUrl);
        }
    });

    return newSocket;
};

const scheduleReconnect = (socketInstance: Socket) => {
    if (signingOut || socketInstance.connected) return;

    setSocketConnectionStatus("reconnecting");

    // if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    //     console.log(
    //         `Socket reconnect failed after ${MAX_RECONNECT_ATTEMPTS} attempts`
    //     );
    //     return;
    // }

    if (reconnectTimeout) return;

    reconnectAttempts++;

    // console.log(
    //     `Socket reconnect attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} in ${RECONNECT_DELAY}ms`
    // );

    reconnectTimeout = setTimeout(async () => {
        reconnectTimeout = null;

        try {
            const latestAccessToken = await getBrowserAccessToken();
            if (socketInstance !== socket || socketInstance.connected || !latestAccessToken) return;
            socketInstance.auth = { token: latestAccessToken };
            socketInstance.connect();
        } catch {
            if (socketInstance === socket && sessionStorage.getItem("accessToken")) scheduleReconnect(socketInstance);
        }
    }, RECONNECT_DELAY);
};

export const getSocket = (accessToken: string): Socket => {
    if (!socket) {
        socket = createSocket(accessToken);
    } else {
        const currentToken = (socket.auth as { token?: string })?.token;
        if (currentToken !== accessToken) {
            resetReconnect();
            socket.auth = { token: accessToken };
            socket.disconnect();
            setSocketConnectionStatus("connecting");
            socket.connect();
        } else if (!socket.connected && !reconnectTimeout) {
            socket.connect();
        }
    }

    return socket;
};

export function getConnectedSocket() {
    if (typeof window === "undefined" || !socket?.connected) return null;

    const token = sessionStorage.getItem("accessToken");
    return token && (socket.auth as { token?: string }).token === token ? socket : null;
}

export function updateSocketAccessToken(accessToken: string) {
    if (socket && !signingOut) getSocket(accessToken);
}

export const disconnectSocket = () => {
    resetReconnect();
    setSocketConnectionStatus("disconnected");

    if (socket) {
        socket.disconnect();
        socket.removeAllListeners();
        socket = null;
    }
};
