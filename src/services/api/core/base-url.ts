export const getEnvApiBaseUrl = () => {
  const hostname = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");
  const prefix = process.env.NEXT_PUBLIC_API_PREFIX ?? "/api";
  const apiVersion = process.env.NEXT_PUBLIC_API_VERSION ?? "/v1";

  return `${hostname}${prefix}${apiVersion}`;
};

const clientFrontendUrl = (process.env.NEXT_PUBLIC_CLIENT_FRONTEND_URL ?? "").replace(/\/+$/, "");
export const maintenanceUrl = clientFrontendUrl + "/maintenance";
export const signInUrl = clientFrontendUrl + "/sign-in";
