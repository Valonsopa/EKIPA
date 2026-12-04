import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import { ApiError, type AccountDeletion, type MyModeration } from "../../api";
import { AccountSafetyPanel } from "../AccountSafetyPanel";
import { input, pressable, texts } from "../testing/renderHelpers";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  getMyModeration: jest.fn(),
  appealModerationDecision: jest.fn(),
  getAccountDeletion: jest.fn(),
  requestAccountDeletion: jest.fn(),
  cancelAccountDeletion: jest.fn(),
}));

const getMyModeration = api.getMyModeration as jest.MockedFunction<typeof api.getMyModeration>;
const appeal = api.appealModerationDecision as jest.MockedFunction<typeof api.appealModerationDecision>;
const getAccountDeletion = api.getAccountDeletion as jest.MockedFunction<typeof api.getAccountDeletion>;
const requestDeletion = api.requestAccountDeletion as jest.MockedFunction<typeof api.requestAccountDeletion>;
const cancelDeletion = api.cancelAccountDeletion as jest.MockedFunction<typeof api.cancelAccountDeletion>;
const copy = getCopy("en");

const none: AccountDeletion = { status: "NONE", requestedAt: null, scheduledFor: null, cancelledAt: null };
const pending: AccountDeletion = {
  status: "PENDING", requestedAt: "2026-12-03T10:00:00Z", scheduledFor: "2027-01-02T10:00:00Z", cancelledAt: null,
};
const suspended: MyModeration = {
  mutedUntil: null,
  suspendedUntil: "2026-12-06T10:00:00Z",
  decisions: [{
    actionId: "a1", action: "SUSPEND", reason: "Threats in chat", occurredAt: "2026-12-03T10:00:00Z",
    sanctionEndsAt: "2026-12-06T10:00:00Z", active: true, liftedAt: null, appeal: null,
  }],
  reports: [],
};

async function render(): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<AccountSafetyPanel locale="en" onSessionExpired={jest.fn()} />);
  });
  return renderer as ReactTestRenderer;
}

async function press(renderer: ReactTestRenderer, label: string) {
  await act(async () => {
    pressable(renderer, label).props.onPress();
  });
}

beforeEach(() => jest.clearAllMocks());

describe("AccountSafetyPanel", () => {
  it("shows a suspension and lets the person appeal it with a real explanation", async () => {
    getMyModeration.mockResolvedValueOnce(suspended);
    getAccountDeletion.mockResolvedValue(none);
    const renderer = await render();

    expect(texts(renderer).some((text) => text.startsWith(copy.suspendedBanner.split("{time}")[0]))).toBe(true);
    expect(texts(renderer)).toContain(copy.moderationReason.replace("{reason}", "Threats in chat"));

    await press(renderer, copy.appeal);
    await act(async () => input(renderer, copy.appealPlaceholder).props.onChangeText("short"));
    await press(renderer, copy.appealSend);
    expect(appeal).not.toHaveBeenCalled();
    expect(texts(renderer)).toContain(copy.appealTooShort);

    appeal.mockResolvedValue({
      id: "ap1", message: "My brother used my phone.", status: "OPEN", createdAt: "2026-12-03T11:00:00Z",
      decidedAt: null, decisionReason: null,
    });
    getMyModeration.mockResolvedValueOnce({
      ...suspended,
      decisions: [{ ...suspended.decisions[0], appeal: {
        id: "ap1", message: "My brother used my phone.", status: "OPEN", createdAt: "2026-12-03T11:00:00Z",
        decidedAt: null, decisionReason: null,
      } }],
    });
    await act(async () => input(renderer, copy.appealPlaceholder).props.onChangeText(" My brother used my phone. "));
    await press(renderer, copy.appealSend);

    expect(appeal).toHaveBeenCalledWith("a1", "My brother used my phone.");
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.appealSent, copy.appealStatuses.OPEN]));
    expect(() => pressable(renderer, copy.appeal)).toThrow();
  });

  it("requests deletion with the password, shows the date, and can cancel it", async () => {
    getMyModeration.mockResolvedValue({ mutedUntil: null, suspendedUntil: null, decisions: [], reports: [] });
    getAccountDeletion.mockResolvedValue(none);
    const renderer = await render();

    expect(texts(renderer)).toContain(copy.moderationNoDecisions);
    // Without the password, tapping delete says what is missing and asks nothing yet.
    await press(renderer, copy.deleteAccountButton);
    expect(texts(renderer)).toContain(copy.moderationUi.passwordRequired);
    expect(requestDeletion).not.toHaveBeenCalled();

    requestDeletion.mockRejectedValueOnce(new ApiError("wrong", 403, "PASSWORD_CONFIRMATION_FAILED"));
    await act(async () => input(renderer, copy.deleteAccountPassword).props.onChangeText("wrong-password"));
    await press(renderer, copy.deleteAccountButton);
    await press(renderer, copy.moderationUi.deleteConfirm);
    expect(texts(renderer)).toContain(copy.errorPasswordConfirmationFailed);

    requestDeletion.mockResolvedValueOnce(pending);
    await act(async () => input(renderer, copy.deleteAccountPassword).props.onChangeText("Secure-test-password-2026"));
    await press(renderer, copy.deleteAccountButton);
    await press(renderer, copy.moderationUi.deleteConfirm);
    expect(requestDeletion).toHaveBeenLastCalledWith("Secure-test-password-2026");
    expect(texts(renderer).some((text) => text.startsWith(copy.deleteAccountScheduled.split("{time}")[0]))).toBe(true);
    expect(texts(renderer).join(" ")).toContain("2027");

    cancelDeletion.mockResolvedValue({ ...pending, status: "CANCELLED", cancelledAt: "2026-12-04T10:00:00Z" });
    await press(renderer, copy.deleteAccountCancel);
    expect(cancelDeletion).toHaveBeenCalled();
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.deleteAccountCancelled, copy.deleteAccountBody]));
  });
});
