import { NextRequest, NextResponse } from "next/server";
import { noStoreJson, problem, setAdminSession } from "@/lib/admin-api";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return problem(403, "Cross-origin request rejected.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, "Invalid request body.");
  }
  if (
    !body
    || typeof body !== "object"
    || !("email" in body)
    || !("password" in body)
    || typeof body.email !== "string"
    || typeof body.password !== "string"
    || body.email.length > 320
    || body.password.length > 72
  ) {
    return problem(400, "Enter a valid email address and password.");
  }
  try {
    const base = process.env.EKIPA_API_URL ?? "http://localhost:8080";
    const apiUrl = new URL("/v1/auth/login", base);
    if (apiUrl.protocol !== "http:" && apiUrl.protocol !== "https:") {
      return problem(500, "EKIPA_API_URL must use HTTP or HTTPS.");
    }
    const upstream = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email: body.email.trim(), password: body.password }),
      cache: "no-store",
    });
    if (!upstream.ok) {
      return problem(upstream.status, upstream.status === 401
        ? "Sign-in failed. Check your credentials or administrator access."
        : "The EKIPA API could not complete sign-in.");
    }
    const tokens = await upstream.json();
    const response = noStoreJson({ authenticated: true }, 200);
    await setAdminSession(response, tokens);
    return response;
  } catch {
    return problem(502, "The EKIPA API is unavailable.");
  }
}
