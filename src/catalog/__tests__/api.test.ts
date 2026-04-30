import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchItem, searchReference } from "../api";

describe("api.fetchItem", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("calls /api/sn/catalog/items/:sysId and returns parsed body", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(
      new Response(JSON.stringify({ sys_id: "abc", name: "Laptop", variables: [] }), { status: 200 })
    );
    const item = await fetchItem("abc");
    expect(item.sys_id).toBe("abc");
    expect(fetch).toHaveBeenCalledWith("/api/sn/catalog/items/abc", expect.any(Object));
  });

  it("throws with status and message on non-ok response", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 })
    );
    await expect(fetchItem("missing")).rejects.toThrow(/not found/);
  });
});

describe("api.searchReference", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("encodes query params correctly", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(
      new Response(JSON.stringify([{ sys_id: "1", display_value: "x" }]), { status: 200 })
    );
    await searchReference({ table: "sys_user", query: "j d", limit: 5, refQualifier: "active=true" });
    const url = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(url).toBe("/api/sn/reference?table=sys_user&query=j+d&limit=5&refQualifier=active%3Dtrue");
  });
});
