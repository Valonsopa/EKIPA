import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { BracketView, knockoutRounds } from "../BracketView";
import { groupFixtures, knockoutFixtures } from "../__fixtures__/tournamentData";

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function textsIn(node: ReactTestInstance): string[] {
  // Icons (the winner's check) are decorative and hidden from screen readers.
  return node.findAllByType(Text).filter((text) => text.props.accessibilityElementsHidden !== true).map(flatten);
}

async function render(locale: Locale = "en", onSelectFixture = jest.fn()): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <BracketView
        locale={locale}
        fixtures={[...groupFixtures, ...knockoutFixtures]}
        activitySlug="football"
        selectedFixtureId="r2s1"
        onSelectFixture={onSelectFixture}
      />,
    );
  });
  if (!renderer) throw new Error("Bracket did not render");
  return renderer;
}

const byId = (renderer: ReactTestRenderer, testID: string) => renderer.root.findByProps({ testID });

describe("BracketView", () => {
  const copy = getCopy("en");

  it("orders knockout rounds and slots and leaves group games out", () => {
    const rounds = knockoutRounds([...groupFixtures, ...knockoutFixtures]);
    expect(rounds.map((round) => round.map((game) => game.id))).toEqual([
      ["r1s1", "r1s2", "r1s3", "r1s4"],
      ["r2s1", "r2s2"],
      ["r3s1"],
    ]);
  });

  it("labels the rounds, ending with the semi-finals and the final", async () => {
    const renderer = await render();
    expect(textsIn(byId(renderer, "bracket-round-1"))[0]).toBe(copy.bracketRound.replace("{round}", "1"));
    expect(textsIn(byId(renderer, "bracket-round-2"))[0]).toBe(copy.bracketSemiFinal);
    expect(textsIn(byId(renderer, "bracket-round-3"))[0]).toBe(copy.bracketFinal);
    expect(renderer.root.findAllByType(Text).map(flatten)).toContain(copy.bracketTitle);
  });

  it("shows byes: the seeded team advances without an opponent", async () => {
    const renderer = await render();
    for (const [slot, team] of [[1, "Alpha"], [3, "Bravo"], [4, "Charlie"]] as const) {
      const bye = byId(renderer, `bracket-fixture-1-${slot}`);
      expect(textsIn(bye)).toEqual([team, copy.bracketBye, copy.fixtureStatusBye]);
      expect(bye.findAll((node) => node.props.testID === `bracket-fixture-1-${slot}-away`)).toHaveLength(0);
    }
  });

  it("shows a completed knockout round with scores and the winner marked", async () => {
    const renderer = await render();
    const played = byId(renderer, "bracket-fixture-1-2");
    expect(textsIn(byId(renderer, "bracket-fixture-1-2-home"))).toEqual(["Delta", "1"]);
    expect(textsIn(byId(renderer, "bracket-fixture-1-2-away"))).toEqual(["Echo", "3"]);
    expect(byId(renderer, "bracket-fixture-1-2-away").props.accessibilityState).toEqual({ selected: true });
    expect(byId(renderer, "bracket-fixture-1-2-home").props.accessibilityState).toEqual({ selected: false });
    expect(textsIn(played)).toContain(copy.fixtureStatusCompleted);
    // Every first-round game is decided: a bye or a completed game.
    const firstRound = knockoutRounds(knockoutFixtures)[0];
    expect(firstRound.every((game) => game.status === "BYE" || game.status === "COMPLETED")).toBe(true);
    expect(textsIn(byId(renderer, "bracket-fixture-2-2-home"))).toEqual(["Bravo", "2"]);
  });

  it("shows open places, disputed scores and the selected game", async () => {
    const onSelect = jest.fn();
    const renderer = await render("en", onSelect);
    expect(textsIn(byId(renderer, "bracket-fixture-3-1"))).toEqual([
      copy.bracketToBeDecided,
      "Bravo",
      copy.fixtureStatusWaiting,
    ]);
    const disputed = byId(renderer, "bracket-fixture-2-1");
    expect(textsIn(disputed)).toContain(copy.fixtureResultDisputed);
    expect(disputed.props.accessibilityState).toEqual({ selected: true });
    await act(async () => {
      byId(renderer, "bracket-fixture-3-1").props.onPress();
    });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "r3s1" }));
  });

  it("speaks the viewer's language", async () => {
    const mk = getCopy("mk");
    const renderer = await render("mk");
    expect(textsIn(byId(renderer, "bracket-round-3"))[0]).toBe(mk.bracketFinal);
    expect(textsIn(byId(renderer, "bracket-fixture-1-1"))).toContain(mk.bracketBye);
  });

  it("renders nothing without knockout games", async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(<BracketView locale="en" fixtures={groupFixtures} activitySlug="football" />);
    });
    expect(renderer?.toJSON()).toBeNull();
  });
});
