import { rankLabel } from "../ProfileScreen";

describe("rankLabel", () => {
  it("shows a rank as words, never the raw enum", () => {
    expect(rankLabel("GOLD_I")).toBe("Gold I");
    expect(rankLabel("SILVER_III")).toBe("Silver III");
    expect(rankLabel("UNRANKED")).toBe("Unranked");
  });
});
