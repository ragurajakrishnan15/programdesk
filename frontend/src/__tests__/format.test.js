import { describe, expect, it } from "vitest";
import { compactMoney } from "../lib/format.js";

describe("compactMoney", () => {
  // Older ICU builds (Node 20 in CI, older browsers) printed "$1.0M" unless the minimum is set to 0.
  it("prints whole millions without a trailing .0 on every engine", () => {
    expect(compactMoney(1000000)).toBe("$1M");
    expect(compactMoney(2000000)).toBe("$2M");
    expect(compactMoney(5000000)).toBe("$5M");
  });

  it("keeps one decimal when it carries information", () => {
    expect(compactMoney(2500000)).toBe("$2.5M");
  });
});
