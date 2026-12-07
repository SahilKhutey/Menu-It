import { afterEach, describe, expect, it, vi } from "vitest";
import { APIClientError, apiRequest, registerApiAuthContext } from "../../src/services/api-client";

describe("Web API Client Error", () => {
  afterEach(() => {
    registerApiAuthContext({ getToken: undefined, getOrganizationId: undefined });
    vi.restoreAllMocks();
  });

  it("constructs APIClientError with expected envelope properties", () => {
    const error = new APIClientError(
      "Validation failed",
      422,
      "VALIDATION_ERROR",
      "req-12345",
      [{ field: "email", message: "Invalid email format", code: "INVALID_EMAIL" }]
    );

    expect(error.name).toBe("APIClientError");
    expect(error.message).toBe("Validation failed");
    expect(error.status).toBe(422);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.requestId).toBe("req-12345");
    expect(error.details).toHaveLength(1);
    expect(error.details?.[0].field).toBe("email");
  });

  it("attaches X-Organization-ID header for engagement routes and skips public routes", async () => {
    registerApiAuthContext({
      getToken: () => "tok-123",
      getOrganizationId: () => "org-456",
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(JSON.stringify({ success: true, data: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );

    await apiRequest("/engagement/restaurants/rest-1/summary");
    const engagementInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((engagementInit.headers as Record<string, string>)["X-Organization-ID"]).toBe("org-456");

    await apiRequest("/public/restaurants/pilot-bistro");
    const publicInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect((publicInit.headers as Record<string, string>)["X-Organization-ID"]).toBeUndefined();
  });
});
