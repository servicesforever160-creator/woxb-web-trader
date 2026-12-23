const SOCKET_CONNECTION_EVENT = "paxivo:socket-connection";

type SocketConnectionStatus = "connecting" | "connected" | "reconnecting" | "disconnected";

let status: SocketConnectionStatus = "disconnected";

export function getSocketConnectionStatus() {
    return status;
}

export function subscribeToSocketConnection(onChange: () => void) {
    window.addEventListener(SOCKET_CONNECTION_EVENT, onChange);
    return () => window.removeEventListener(SOCKET_CONNECTION_EVENT, onChange);
}

export function setSocketConnectionStatus(value: SocketConnectionStatus) {
    if (typeof window === "undefined" || status === value) return;

    status = value;
    window.dispatchEvent(new Event(SOCKET_CONNECTION_EVENT));
}
