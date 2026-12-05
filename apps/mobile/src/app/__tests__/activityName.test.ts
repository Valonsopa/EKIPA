import { activityName } from "../AppContext";
import type { Activity } from "../../api";

const activities = [{ slug: "football", name: "Football" }] as unknown as Activity[];

describe("activityName", () => {
  it("uses the name in the current language", () => {
    expect(activityName(activities, "football", "Futboll")).toBe("Football");
  });
  it("falls back to the name sent by the server, then to the slug", () => {
    expect(activityName([], "football", "Futboll")).toBe("Futboll");
    expect(activityName([], "football")).toBe("football");
  });
});
