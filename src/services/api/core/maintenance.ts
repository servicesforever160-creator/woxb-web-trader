import { isAxiosError } from "axios";

let activeMaintenancePath: string | null = null;
const listeners = new Set<() => void>();

export const normalizeMaintenancePath = (pathname: string) =>
  pathname.replace(/\/$/, "") || "/";

export function getCurrentMaintenancePath() {
  return typeof window === "undefined"
    ? null
    : normalizeMaintenancePath(window.location.pathname);
}

export const getActiveMaintenancePath = () => activeMaintenancePath;

export function subscribeToMaintenance(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setActiveMaintenancePath(pathname: string | null) {
  if (activeMaintenancePath === pathname) return;

  activeMaintenancePath = pathname;
  listeners.forEach((listener) => listener());
}

export function reportMaintenance(requestPath: string | undefined) {
  const currentPath = getCurrentMaintenancePath();

  if (currentPath && currentPath === requestPath && currentPath !== "/maintenance") {
    setActiveMaintenancePath(currentPath);
  }
}

export function clearInactiveMaintenance() {
  if (activeMaintenancePath !== getCurrentMaintenancePath()) {
    setActiveMaintenancePath(null);
  }
}

export function isMaintenanceResponse(status: number | undefined, message: unknown) {
  return status === 503 && (message === "under_maintenance" || message === "under_maintenace");
}

export function isMaintenanceError(error: unknown) {
  return isAxiosError<{ message?: string }>(error) &&
    isMaintenanceResponse(error.response?.status, error.response?.data?.message);
}
