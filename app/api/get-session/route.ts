import { NextRequest, NextResponse } from "next/server";
import { readTraderAccount } from "@/src/terminal/topbar/utils/accountDetails";

const headers = {
  "Cache-Control": "no-store",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function isSameOrigin(request: NextRequest) {
  return request.headers.get("sec-fetch-site") === "same-origin";
}

export function GET(request: NextRequest) {
  if (!isSameOrigin(request)) return new NextResponse(null, { status: 403, headers });

  return NextResponse.json({
    accessToken: request.cookies.get("access_token")?.value ?? null,
    refreshToken: request.cookies.get("refresh_token")?.value ?? null,
    accountId: readTraderAccount(request.cookies.get("trader_account")?.value)?.id ?? null,
  }, { headers });
}

// A switch issues a new access token but leaves the refresh cookie in place.
// Write both values consumed by app/page.tsx in one response before reloading.
export async function PUT(request: NextRequest) {
  if (!isSameOrigin(request) || request.cookies.has("view_token")) {
    return new NextResponse(null, { status: 403, headers });
  }
  const current = readTraderAccount(request.cookies.get("trader_account")?.value);
  const previousToken = request.cookies.get("access_token")?.value;
  const body = await request.json().catch(() => null);
  if (!current?.id || current.id !== body?.previousAccountId || !previousToken ||
      request.headers.get("authorization") !== `Bearer ${previousToken}`) {
    return new NextResponse(null, { status: 409, headers });
  }

  const { token, accountId, expiresInSeconds, account } = body;
  if (typeof token !== "string" || !token.trim() || token === previousToken ||
      !Number.isSafeInteger(expiresInSeconds) || expiresInSeconds <= 0 ||
      typeof accountId !== "string" || !accountId || accountId === current.id ||
      account?.id !== accountId || typeof account.account_number !== "string" || !account.account_number ||
      account.suspended || account.isArchived || account.archivedAt) {
    return new NextResponse(null, { status: 400, headers });
  }

  // Keep the account cookie small even when the API returns promotions and platform config.
  const summary = JSON.stringify({
    id: accountId, name: current.name, email: current.email,
    nickname: account.nickname, account_number: account.account_number,
    balance: account.balance, equity: account.equity,
    margin_free: account.margin_free, margin_used: account.margin_used,
    currency: { code: account.currency?.code },
    mode: { name: account.mode?.name },
    account_type: { name: account.account_type?.name },
    platform: { name: account.platform?.name },
    leverage: { leverage: account.leverage?.leverage },
  });
  if (encodeURIComponent(summary).length > 4000 || encodeURIComponent(token).length > 4000) {
    return new NextResponse(null, { status: 400, headers });
  }
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
  const response = new NextResponse(null, { status: 204, headers });
  response.cookies.set("access_token", token, { ...options, maxAge: expiresInSeconds });
  response.cookies.set("trader_account", summary, request.cookies.has("refresh_token")
    ? options : { ...options, maxAge: expiresInSeconds });
  return response;
}

export async function PATCH(request: NextRequest) {
  if (!isSameOrigin(request)) return new NextResponse(null, { status: 403, headers });

  const body = await request.json().catch(() => null);
  const expiry = typeof body?.refreshExpiresAt === "string" ? Date.parse(body.refreshExpiresAt) : NaN;

  if (
    typeof body?.accessToken !== "string" || !body.accessToken
    || typeof body.refreshToken !== "string" || !/^[a-f0-9]{64}$/.test(body.refreshToken)
    || typeof body.previousRefreshToken !== "string" || !body.previousRefreshToken
    || !Number.isSafeInteger(body.expiresInSeconds) || body.expiresInSeconds <= 0
    || !Number.isFinite(expiry) || expiry <= Date.now()
  ) {
    return new NextResponse(null, { status: 400, headers });
  }

  if (request.cookies.get("refresh_token")?.value !== body.previousRefreshToken) {
    return new NextResponse(null, { status: 409, headers });
  }

  const response = new NextResponse(null, { status: 204, headers });
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };

  response.cookies.set("access_token", body.accessToken, { ...options, maxAge: body.expiresInSeconds });
  response.cookies.set("refresh_token", body.refreshToken, { ...options, expires: new Date(expiry) });
  return response;
}

export function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) return new NextResponse(null, { status: 403, headers });

  const response = new NextResponse(null, { status: 204, headers });
  response.cookies.delete("access_token");
  response.cookies.delete("refresh_token");
  response.cookies.delete("trader_account");
  return response;
}
