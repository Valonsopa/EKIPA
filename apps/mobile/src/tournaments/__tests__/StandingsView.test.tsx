import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { StandingsView } from "../StandingsView";
import { standings } from "../__fixtures__/tournamentData";

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

async function render(locale: Locale = "en"): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<StandingsView locale={locale} groups={standings} activitySlug="football" />);
  });
  if (!renderer) throw new Error("Standings did not render");
  return renderer;
}

const row = (renderer: ReactTestRenderer, group: string, position: number) =>
  renderer.root.findByProps({ testID: `standings-row-${group}-${position}` }).findAllByType(Text).map(flatten);

describe("StandingsView", () => {
  const copy = getCopy("en");

  it("shows one table per group in the server's order, with the column headings", async () => {
    const renderer = await render();
    const texts = renderer.root.findAllByType(Text).map(flatten);
    expect(texts).toContain(copy.tournamentStandingsTitle);
    expect(texts).toContain(copy.tournamentGroup.replace("{label}", "A"));
    expect(texts).toContain(copy.tournamentGroup.replace("{label}", "B"));
    const header = renderer.root.findByProps({ testID: "standings-group-A" }).findAllByType(Text).map(flatten);
    expect(header.slice(1, 9)).toEqual([
      "#",
      copy.standingsTeam,
      copy.standingsPlayed,
      copy.standingsWon,
      copy.standingsDrawn,
      copy.standingsLost,
      copy.standingsGoalDifference,
      copy.standingsPoints,
    ]);
  });

  it("shows played, won, drawn, lost, goal difference and points for each team", async () => {
    const renderer = await render();
    expect(row(renderer, "A", 1)).toEqual(["1", "Alpha", "2", "2", "0", "0", "+4", "6"]);
    // Charlie and Delta are level on points; the server's tie-breakers put Charlie second.
    expect(row(renderer, "A", 2)).toEqual(["2", "Charlie", "2", "0", "1", "1", "-1", "1"]);
    expect(row(renderer, "A", 3)).toEqual(["3", "Delta", "2", "0", "1", "1", "-3", "1"]);
    expect(row(renderer, "B", 2)).toEqual(["2", "Echo", "1", "0", "0", "1", "-1", "0"]);
  });

  it("marks the places that reach the knockout stage", async () => {
    const renderer = await render();
    const label = (group: string, position: number) =>
      renderer.root.findByProps({ testID: `standings-row-${group}-${position}` }).props.accessibilityLabel;
    expect(label("A", 1)).toBe(copy.standingsQualifies);
    expect(label("A", 2)).toBe(copy.standingsQualifies);
    expect(label("A", 3)).toBeUndefined();
  });

  it("uses the viewer's language for headings", async () => {
    const sq = getCopy("sq");
    const renderer = await render("sq");
    const texts = renderer.root.findAllByType(Text).map(flatten);
    expect(texts).toContain(sq.tournamentGroup.replace("{label}", "A"));
    expect(texts).toContain(sq.standingsPoints);
  });

  it("renders nothing for a knockout-only tournament", async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(<StandingsView locale="en" groups={[]} activitySlug="football" />);
    });
    expect(renderer?.toJSON()).toBeNull();
  });
});
