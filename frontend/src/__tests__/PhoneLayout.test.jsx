import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import Landing from "../landing/Landing.jsx";
import { getRules } from "../api.js";

// Every API call stays pending except the ones a test sets, so views render their loading state.
vi.mock("../api.js", async (orig) => {
  const real = await orig();
  const pending = Object.fromEntries(
    Object.entries(real).map(([k, v]) => [k, typeof v === "function" ? vi.fn(() => new Promise(() => {})) : v]),
  );
  return { ...pending, getApiKey: vi.fn(() => "dev-underwriter-key"), clearApiKey: vi.fn(), setApiKey: vi.fn() };
});

const RULES = {
  version: "2026.12.1",
  classes: { restaurant: { label: "Restaurant", exposure_label: "Annual revenue" }, fitness: { label: "Fitness center", exposure_label: "Members" } },
  limits: [1000000],
  states: ["NY", "NJ", "TX", "IL", "CA", "OH"],
};

describe("phone layout", () => {
  beforeEach(() => {
    location.hash = "#/submissions";
    getRules.mockReset();
    getRules.mockResolvedValue(RULES);
  });

  it("puts the page list behind a Menu button that names the current page", () => {
    const { container } = render(<App />);
    const toggle = screen.getByRole("button", { name: /Menu/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "main-nav");
    expect(container.querySelector(".nav-current")).toHaveTextContent("Submissions");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(container.querySelector(".sidebar")).toHaveClass("open");
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Portfolio" })).toHaveAttribute("href", "#/portfolio");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the menu after moving to another page", async () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Menu/ }));
    expect(container.querySelector(".sidebar")).toHaveClass("open");
    await act(async () => {
      location.hash = "#/portfolio";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(container.querySelector(".sidebar")).not.toHaveClass("open");
    expect(container.querySelector(".nav-current")).toHaveTextContent("Portfolio");
  });

  it("offers Show all instead of an inner scroll box for the appetite list", async () => {
    location.hash = "";
    render(<Landing />);
    // 2 classes x 6 states + 2 referral rules = 14 rows.
    const more = await screen.findByRole("button", { name: "Show all 14 results" });
    fireEvent.click(more);
    expect(screen.queryByRole("button", { name: /Show all/ })).not.toBeInTheDocument();
    expect(document.querySelector(".l-results")).toHaveClass("all");
  });
});
