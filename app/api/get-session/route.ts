import { NextRequest, NextResponse } from "next/server";
import { readTraderAccount } from "@/src/terminal/topbar/accountDetails";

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
