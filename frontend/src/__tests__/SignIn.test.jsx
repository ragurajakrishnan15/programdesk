import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import SignIn from "../components/SignIn.jsx";

vi.mock("../api.js", async (orig) => ({
  ...(await orig()),
  getRules: vi.fn().mockResolvedValue({ version: "2026.12.1", classes: {}, states: [], limits: [] }),
  getDesk: vi.fn().mockResolvedValue({ open_referrals: 3, quotes_to_bind: 0, policies_in_force: 0, premium_in_force: 0, p1_claims: 0, recent: [] }),
  getPortfolio: vi.fn().mockResolvedValue({ quote_rate: 0.5 }),
}));

describe("sign-in", () => {
  beforeEach(() => {
    localStorage.clear();
    location.hash = "";
  });

  it("offers the three demo identities and a token field", () => {
    const onSignIn = vi.fn();
    render(<SignIn onSignIn={onSignIn} />);
    fireEvent.click(screen.getByRole("button", { name: /Adjuster/ }));
    expect(onSignIn).toHaveBeenCalledWith("dev-adjuster-key");
    expect(screen.getByText(/scripts\/demo_token.py/)).toBeInTheDocument();
  });

  it("stores the demo key, names the identity in words and lands on the desk", async () => {
    location.hash = "#/signin";
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Underwriter/ }));
    expect(localStorage.getItem("programdesk.apiKey")).toBe("dev-underwriter-key");
    expect(await screen.findByText("Underwriter, all brokers")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Desk" })).toBeInTheDocument();
    expect(await screen.findByLabelText("3 open")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(localStorage.getItem("programdesk.apiKey")).toBeNull();
    // Signing out returns to the public landing page.
    expect(await screen.findByRole("heading", { level: 1, name: /priced in the open/ })).toBeInTheDocument();
  });
});
