import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CommandPalette from "../components/CommandPalette.jsx";
import Referrals from "../components/Referrals.jsx";
import ShortcutSheet from "../components/ShortcutSheet.jsx";
import { listPolicies, listReferrals, searchSubmissions } from "../api.js";
import { useListCursor } from "../lib/keys.js";

vi.mock("../api.js", () => ({ listReferrals: vi.fn(), resolveReferral: vi.fn(), searchSubmissions: vi.fn(), listPolicies: vi.fn() }));

const VIEWS = [{ id: "desk", label: "Desk" }, { id: "policies", label: "Policies" }, { id: "referrals", label: "Referrals" }];
const ref = (id, name) => ({ id, business_name: name, broker_id: "BRK-A", business_class: "restaurant", state: "TX", rule_version: "2026.12.1", reasons: ["x"], factors: [], base_premium: 1, composite: 1, resolution: null });

beforeEach(() => {
  vi.clearAllMocks();
  location.hash = "";
  searchSubmissions.mockResolvedValue({ rows: [], total: 0 });
  listPolicies.mockResolvedValue([]);
  listReferrals.mockResolvedValue([ref("r1", "First Diner"), ref("r2", "Second Diner")]);
});

describe("Command palette", () => {
  it("opens on Ctrl+K, follows the combobox pattern and navigates with Enter", async () => {
    render(<CommandPalette views={VIEWS} onSignOut={() => {}} />);
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    const box = screen.getByRole("combobox");
    expect(box).toHaveFocus();
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "poli" } });
    const option = screen.getByRole("option", { name: "Policies" });
    expect(box.getAttribute("aria-activedescendant")).toBe(option.id);
    fireEvent.keyDown(box, { key: "Enter" });
    expect(location.hash).toBe("#/policies");
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("moves with the arrow keys, closes on Escape and shows shortcuts", () => {
    render(<CommandPalette views={VIEWS} onSignOut={() => {}} />);
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    const box = screen.getByRole("combobox");
    const first = box.getAttribute("aria-activedescendant");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(box.getAttribute("aria-activedescendant")).not.toBe(first);
    expect(screen.getByText("?")).toBeInTheDocument();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("searches submissions and policies after a pause", async () => {
    searchSubmissions.mockResolvedValue({ rows: [{ id: "abc", business_name: "Harbor Diner", decision: "quote", premium: 1200 }], total: 1 });
    listPolicies.mockResolvedValue([{ id: 7, policy_number: "PD-0007", business_name: "Harbor Diner" }]);
    render(<CommandPalette views={VIEWS} onSignOut={() => {}} />);
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "harbor" } });
    // Rows read as words, not internal IDs: the name, then the decision and premium.
    const sub = await screen.findByRole("option", { name: /Harbor Diner.*Quote, \$1,200\.00/ });
    expect(sub).not.toHaveTextContent("abc");
    expect(searchSubmissions).toHaveBeenCalledWith({ q: "harbor", limit: 5 });
    expect(await screen.findByRole("option", { name: /PD-0007/ })).toBeInTheDocument();
  });
});

describe("Keyboard triage", () => {
  it("moves the cursor with j and k in the referral list", async () => {
    render(<Referrals />);
    await screen.findByText("First Diner");
    const row = (name) => screen.getByText(name).closest("tr");
    fireEvent.keyDown(document.body, { key: "j" });
    expect(row("First Diner")).toHaveAttribute("data-cursor", "true");
    fireEvent.keyDown(document.body, { key: "j" });
    expect(row("Second Diner")).toHaveAttribute("data-cursor", "true");
    expect(row("First Diner")).not.toHaveAttribute("data-cursor");
    fireEvent.keyDown(document.body, { key: "k" });
    expect(row("First Diner")).toHaveAttribute("data-cursor", "true");
  });

  it("opens with Enter, then a focuses the approve form and d the decline form", async () => {
    render(<Referrals />);
    await screen.findByText("First Diner");
    fireEvent.keyDown(document.body, { key: "j" });
    fireEvent.keyDown(document.body, { key: "Enter" });
    await screen.findByRole("heading", { name: "Underwriter decision" });
    fireEvent.keyDown(document.body, { key: "a" });
    await waitFor(() => expect(screen.getByLabelText(/Premium/)).toHaveFocus());
    fireEvent.keyDown(document.body, { key: "d" });
    await waitFor(() => expect(screen.getByLabelText(/Reason/)).toHaveFocus());
    expect(screen.getByLabelText("Decision")).toHaveValue("decline");
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Underwriter decision" })).toBeNull());
  });

  it("ignores shortcuts while typing in a field", () => {
    const onOpen = vi.fn();
    function Harness() {
      const [cursor] = useListCursor({ count: 3, onOpen });
      return (
        <div>
          <input aria-label="search" />
          <select aria-label="pick"><option>a</option></select>
          <textarea aria-label="note" />
          <output data-testid="cursor">{cursor}</output>
        </div>
      );
    }
    render(<Harness />);
    for (const label of ["search", "pick", "note"]) fireEvent.keyDown(screen.getByLabelText(label), { key: "j" });
    expect(screen.getByTestId("cursor")).toHaveTextContent("-1");
    fireEvent.keyDown(document.body, { key: "j" });
    expect(screen.getByTestId("cursor")).toHaveTextContent("0");
  });

  it("opens the shortcut sheet with ? but not while typing", () => {
    render(<><input aria-label="search" /><ShortcutSheet /></>);
    fireEvent.keyDown(screen.getByLabelText("search"), { key: "?" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(document.body, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
