import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CatalogItemForm from "../CatalogItemForm";

const sampleItem = {
  sys_id: "abc",
  name: "Test Item",
  short_description: "Hello",
  description: null,
  type: "catalog_item",
  catalogs: [],
  category: null,
  categories: [],
  variables: [
    {
      id: "1",
      name: "fav_color",
      label: "Favorite color",
      type: 6,
      display_type: "Single Line Text",
      mandatory: true,
      order: 0,
      help_text: null,
    },
    {
      id: "2",
      name: "tea_or_coffee",
      label: "Tea or Coffee",
      type: 3,
      display_type: "Multiple Choice",
      mandatory: false,
      order: 1,
      help_text: null,
      choices: [
        { value: "tea", label: "Tea" },
        { value: "coffee", label: "Coffee" },
      ],
    },
    {
      id: "3",
      name: "section",
      label: "About you",
      type: 19,
      display_type: "Container Start",
      mandatory: false,
      order: 2,
      help_text: null,
    },
    {
      id: "4",
      name: "alien_field",
      label: "Hologram",
      type: 999,
      display_type: "Hologram",
      mandatory: false,
      order: 3,
      help_text: null,
    },
  ],
};

describe("CatalogItemForm", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("renders supported variables and falls through to Unsupported for unknown types", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify(sampleItem), { status: 200 })
    );
    render(<CatalogItemForm sysId="abc" />);
    await waitFor(() => expect(screen.getByText("Test Item")).toBeInTheDocument());

    expect(screen.getByLabelText(/Favorite color/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Tea$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Coffee$/i)).toBeInTheDocument();
    expect(screen.getByText(/About you/i)).toBeInTheDocument();
    expect(screen.getByText(/display_type: Hologram/)).toBeInTheDocument();
  });

  it("blocks submit until mandatory field is filled", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      new Response(JSON.stringify(sampleItem), { status: 200 })
    );
    const user = userEvent.setup();
    render(<CatalogItemForm sysId="abc" />);
    await waitFor(() => screen.getByText("Test Item"));

    await user.click(screen.getByRole("button", { name: /Submit/i }));
    expect(await screen.findByText(/Favorite color is required/i)).toBeInTheDocument();
  });

  it("submits via fetch and shows the request number on success", async () => {
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(sampleItem), { status: 200 }));
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ request_number: "REQ123", request_id: "id" }), { status: 200 })
    );
    const user = userEvent.setup();
    render(<CatalogItemForm sysId="abc" />);
    await waitFor(() => screen.getByText("Test Item"));

    await user.type(screen.getByLabelText(/Favorite color/i), "blue");
    await user.click(screen.getByRole("button", { name: /Submit/i }));

    await waitFor(() => expect(screen.getByText(/Request submitted/i)).toBeInTheDocument());
    expect(screen.getByText(/REQ123/)).toBeInTheDocument();

    const submitCall = fetchMock.mock.calls[1];
    expect(submitCall[0]).toBe("/api/sn/catalog/items/abc/order_now");
    expect(JSON.parse(submitCall[1].body)).toEqual({ variables: { fav_color: "blue" } });
  });
});
