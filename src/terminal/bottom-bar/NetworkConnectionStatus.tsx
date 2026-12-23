import { Signal, SignalLow, SignalZero } from "lucide-react";
import { useSyncExternalStore } from "react";
import { getSocketConnectionStatus, subscribeToSocketConnection } from "@/src/services/socket/connection-status";

type NetworkInformation = EventTarget & {
  downlink?: number;
  effectiveType?: "slow-2g" | "2g" | "3g" | "4g";
  rtt?: number;
};

const SLOW_DOWNLINK_MBPS = 1;
const SLOW_RTT_MS = 350;

const indicators = {
  connecting: { label: "Connecting", title: "Connecting to the trading server", icon: SignalZero },
  connected: { label: "Connected", title: "Connected to the trading server", icon: Signal },
  slow: { label: "Slow connection", title: "Trading server connected. The browser reports a slow network.", icon: SignalLow },
  reconnecting: { label: "Reconnecting", title: "Reconnecting to the trading server", icon: SignalLow },
  disconnected: { label: "Disconnected", title: "Trading server disconnected", icon: SignalZero },
  offline: { label: "Offline", title: "The browser reports that you are offline", icon: SignalZero },
};

function getConnection() {
  return (navigator as Navigator & { connection?: NetworkInformation }).connection;
}

function getNetworkStatus(): keyof typeof indicators {
  if (!navigator.onLine) return "offline";

  const socketStatus = getSocketConnectionStatus();
  if (socketStatus !== "connected") return socketStatus;

  const { downlink, effectiveType, rtt } = getConnection() ?? {};
  if (
    (downlink !== undefined && downlink < SLOW_DOWNLINK_MBPS)
    || (rtt !== undefined && rtt >= SLOW_RTT_MS)
    || effectiveType === "slow-2g" || effectiveType === "2g" || effectiveType === "3g"
  ) {
    return "slow";
  }

  return "connected";
}

function getInitialStatus() {
  return "connecting" as const;
}

function subscribe(onChange: () => void) {
  const connection = getConnection();
  const unsubscribeSocket = subscribeToSocketConnection(onChange);

  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  connection?.addEventListener("change", onChange);

  return () => {
    unsubscribeSocket();
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
    connection?.removeEventListener("change", onChange);
  };
}

export default function NetworkConnectionStatus() {
  const status = useSyncExternalStore(subscribe, getNetworkStatus, getInitialStatus);
  const { label, title, icon: Icon } = indicators[status];

  return (
    <span className="connection" data-status={status} title={title} role="status">
      <span className="sr-only">{label}</span>
      <span className="connection-label" aria-hidden="true">{label}</span>
      <Icon size={17} aria-hidden="true" />
    </span>
  );
}
