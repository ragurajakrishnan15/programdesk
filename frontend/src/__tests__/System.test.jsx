import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import System from "../components/System.jsx";
import { getSystem } from "../api.js";

vi.mock("../api.js", () => ({ getSystem: vi.fn() }));

const data = {
  database: { dialect: "postgresql", version: "PostgreSQL 16.4" },
  migration: { revision: "0004", head: "0004", up_to_date: true },
  rule_version: "2026.12.1",
  tables: [
    { table: "submissions", rows: 1234 },
    { table: "referral_resolutions", rows: 5 },
    { table: "policies", rows: 7 },
    { table: "claims", rows: 60 },
    { table: "audit_events", rows: 1300 },
  ],
  latest_audit_events: [
    { id: 9, created_at: "2026-12-16T10:00:00Z", entity_type: "submission", action: "rated", rule_version: "2026.12.1" },
  ],
};

describe("System", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the database, migration status, row counts and latest writes", async () => {
    getSystem.mockResolvedValue(data);
    render(<System />);
    expect(await screen.findByText("Matches head")).toHaveClass("good");
    expect(screen.getAllByText("PostgreSQL 16.4").length).toBeGreaterThan(0);
    const row = screen.getByText("submissions").closest("tr");
    expect(within(row).getByText("1,234")).toHaveClass("num");
    expect(screen.getByText(/Every decision is written to audit_events/)).toBeInTheDocument();
    expect(screen.getByText("Rated")).toBeInTheDocument();
  });

  it("flags a database that is behind head", async () => {
    getSystem.mockResolvedValue({ ...data, migration: { revision: "0003", head: "0004", up_to_date: false } });
    render(<System />);
    expect(await screen.findByText("Behind head")).toHaveClass("warn");
  });
});
