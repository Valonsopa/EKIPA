import { NextRequest } from "next/server";
import { forwardToApi } from "@/lib/admin-api";
import { POST as grantLicense } from "../licenses/route";

jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("@/lib/admin-api", () => {
  const actual = jest.requireActual("@/lib/admin-api");
  return { ...actual, forwardToApi: jest.fn() };
});

const forward = forwardToApi as jest.MockedFunction<typeof forwardToApi>;
const ORIGIN = "http://admin.test";
const USER_ID = "00000000-0000-4000-8000-00000000e003";

function post(body: unknown) {
  return new NextRequest(`${ORIGIN}/api/admin/licenses`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: ORIGIN },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/licenses", () => {
  beforeEach(() => {
    forward.mockReset();
    forward.mockResolvedValue(new Response(JSON.stringify({ id: "x" }), { status: 201 }));
  });

  it("grants a licence with no end date (the form sends expiresAt: null)", async () => {
    const response = await grantLicense(
      post({ userId: USER_ID, activitySlug: "football", expiresAt: null, reason: "Club captain" }),
    );
    expect(response.status).toBe(201);
    expect(JSON.parse(String(forward.mock.calls[0][1]?.body))).toEqual({
      userId: USER_ID,
      activitySlug: "football",
      expiresAt: null,
      reason: "Club captain",
    });
  });

  it("still rejects an expiry that is not a string", async () => {
    const response = await grantLicense(
      post({ userId: USER_ID, activitySlug: "football", expiresAt: 5, reason: "Club captain" }),
    );
    expect(response.status).toBe(400);
    expect(forward).not.toHaveBeenCalled();
  });
});
