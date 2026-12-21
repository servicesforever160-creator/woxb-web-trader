import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { NextRequest } from "next/server.js";
import axios from "axios";
import ENDPOINTS, { API_ORIGIN } from "../src/services/api/core/endpoints.ts";

test("Axios resolves Web Trader requests at the API root and keeps trade requests versioned", () => {
  const api = axios.create({ baseURL: API_ORIGIN + "/api/v1" });
  const urlFor = url => api.getUri({ url });
  const web = ENDPOINTS.WEB_TRADER;
  assert.equal(urlFor(web.MY_ACCOUNTS), API_ORIGIN + "/web-trader/settings/get-my-accounts");
  assert.equal(urlFor(web.SWITCH_ACCOUNT), API_ORIGIN + "/web-trader/settings/switch-account");
  assert.equal(urlFor(web.REFRESH), API_ORIGIN + "/web-trader/settings/refresh");
  assert.equal(urlFor(ENDPOINTS.TRADE.OPEN_MY_ACCOUNT), API_ORIGIN + "/api/v1/clients/trades/open/my-account");
});

const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") return next("next/server.js", context);
    if (specifier.startsWith("@/")) return next(new URL("../" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    return next(specifier, context);
  },
});
const { PUT } = await import("../app/api/get-session/route.ts");
hook.deregister();

const account = {
  id: "target", account_number: "802", balance: "500.99", mode: { name: "Demo" },
  currency: { code: "USD" }, account_type_config: { ignored: "x".repeat(5000) },
};
const data = { previousAccountId: "current", account, accountId: "target", token: "next-token", expiresInSeconds: 120 };

async function switchSession(changes = {}, headers = {}, readOnly = false) {
  const request = new NextRequest("https://example.test/api/get-session", {
    method: "PUT",
    headers: { "sec-fetch-site": "same-origin", authorization: "Bearer old-token", ...headers },
    body: JSON.stringify({ ...data, ...changes }),
  });
  request.cookies.set("access_token", "old-token");
  request.cookies.set("refresh_token", "existing-refresh-token");
  request.cookies.set("trader_account", JSON.stringify({ id: "current", account_number: "101", equity: "1234" }));
  if (readOnly) request.cookies.set("view_token", "read-only");
  return PUT(request);
}

test("switch saves the selected account and token together without replacing refresh credentials", async () => {
  const response = await switchSession();
  assert.equal(response.status, 204);
  const token = response.cookies.get("access_token");
  assert.equal(token.value, "next-token");
  assert.equal(token.maxAge, 120);
  assert.equal(token.httpOnly, true);
  const saved = response.cookies.get("trader_account");
  assert.equal(saved.httpOnly, true);
  assert.deepEqual(JSON.parse(saved.value), {
    id: "target", account_number: "802", balance: "500.99", mode: { name: "Demo" },
    currency: { code: "USD" }, account_type: {}, platform: {}, leverage: {},
  });
  assert.equal(response.cookies.has("refresh_token"), false);
});

test("stale, read-only and invalid switches leave both cookies untouched", async () => {
  for (const response of await Promise.all([
    switchSession({ previousAccountId: "other" }),
    switchSession({}, { authorization: "Bearer stale" }),
    switchSession({}, { "sec-fetch-site": "cross-site" }),
    switchSession({}, {}, true),
    switchSession({ accountId: "wrong" }),
    switchSession({ token: "" }),
    switchSession({ expiresInSeconds: -1 }),
    switchSession({ account: { ...account, suspended: true } }),
    switchSession({ account: { ...account, isArchived: true } }),
  ])) {
    assert.equal(response.ok, false);
    assert.equal(response.cookies.getAll().length, 0);
  }
});
