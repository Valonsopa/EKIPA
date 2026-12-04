import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import type { TeamCreatorEligibility } from "../../api";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { pressable, texts } from "../../moderation/testing/renderHelpers";
import { EligibilityExplanation } from "../OfficialTeamScreen";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const copy = getCopy("en");

async function render(eligibility: TeamCreatorEligibility, push = jest.fn()): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(withApp(<EligibilityExplanation eligibility={eligibility} />, fakeApp({ push })));
  });
  if (!renderer) throw new Error("Explanation did not render");
  return renderer;
}

const has = (renderer: ReactTestRenderer, testID: string) => renderer.root.findAll((node) => node.props.testID === testID).length > 0;

describe("EligibilityExplanation", () => {
  it("explains every missing requirement with what to do next", async () => {
    const push = jest.fn();
    const renderer = await render(
      { eligible: false, reasons: ["EMAIL_NOT_VERIFIED", "TEAM_CREATOR_LICENCE_REQUIRED", "NO_ACTIVITY_ON_PROFILE"], activitySlugs: [] },
      push,
    );
    expect(texts(renderer)).toEqual(
      expect.arrayContaining([copy.teamsUi.notEligibleTitle, copy.teamsUi.reasonEmail, copy.teamsUi.reasonLicence, copy.teamsUi.reasonSport]),
    );
    await act(async () => {
      pressable(renderer, copy.teamsUi.addSport).props.onPress();
    });
    expect(push).toHaveBeenCalledWith({ name: "profileSports" });
  });

  it("shows only the reasons the server gave", async () => {
    const renderer = await render({ eligible: false, reasons: ["TEAM_CREATOR_LICENCE_REQUIRED"], activitySlugs: [] });
    expect(has(renderer, "team-eligibility-licence")).toBe(true);
    expect(has(renderer, "team-eligibility-email")).toBe(false);
    expect(has(renderer, "team-eligibility-sport")).toBe(false);
    expect(has(renderer, "team-eligibility-add-sport")).toBe(false);
  });

  it("is written in the user's language", async () => {
    let renderer: ReactTestRenderer | undefined;
    await act(async () => {
      renderer = create(
        withApp(<EligibilityExplanation eligibility={{ eligible: false, reasons: ["EMAIL_NOT_VERIFIED"], activitySlugs: [] }} />, fakeApp({ locale: "mk" })),
      );
    });
    if (!renderer) throw new Error("Explanation did not render");
    expect(texts(renderer)).toContain(getCopy("mk").teamsUi.reasonEmail);
  });
});
