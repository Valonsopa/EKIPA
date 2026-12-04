import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import * as api from "../../api";
import { ApiError } from "../../api";
import { ReportButton } from "../ReportButton";
import { input, pressable, texts } from "../testing/renderHelpers";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("../../api", () => ({ ...jest.requireActual("../../api"), createReport: jest.fn() }));

const createReport = api.createReport as jest.MockedFunction<typeof api.createReport>;
const copy = getCopy("sq");
const TARGET = "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e0f";

async function render(targetType: api.ReportTargetType = "USER"): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<ReportButton locale="sq" targetType={targetType} targetId={TARGET} />);
  });
  return renderer as ReactTestRenderer;
}

async function press(renderer: ReactTestRenderer, label: string, role?: string) {
  await act(async () => {
    pressable(renderer, label, role).props.onPress();
  });
}

beforeEach(() => jest.clearAllMocks());

describe("ReportButton", () => {
  it("reports a post with a chosen reason and details, then thanks the reporter", async () => {
    createReport.mockResolvedValue({
      id: "r1", targetType: "POST", targetId: TARGET, reasonCode: "HARASSMENT", details: "Insults",
      status: "OPEN", createdAt: "2026-12-03T10:00:00Z", resolvedAt: null,
    });
    const renderer = await render("POST");

    await press(renderer, copy.report);
    expect(texts(renderer)).toEqual(expect.arrayContaining([copy.reportTitle, copy.reportReasons.HATE]));
    // Nothing is sent before a reason is chosen; tapping send says what is missing.
    await press(renderer, copy.reportSend);
    expect(createReport).not.toHaveBeenCalled();
    expect(texts(renderer)).toContain(copy.moderationUi.reasonRequired);

    await press(renderer, copy.reportReasons.HARASSMENT, "radio");
    await act(async () => input(renderer, copy.reportDetails).props.onChangeText("  Insults  "));
    await press(renderer, copy.reportSend);

    expect(createReport).toHaveBeenCalledWith({
      targetType: "POST", targetId: TARGET, reasonCode: "HARASSMENT", details: "Insults",
    });
    expect(texts(renderer)).toContain(copy.reportSent);
    expect(texts(renderer)).not.toContain(copy.reportTitle);
  });

  it("shows the translated server reason when the report is refused", async () => {
    createReport.mockRejectedValue(new ApiError("already", 409, "REPORT_ALREADY_OPEN"));
    const renderer = await render();

    await press(renderer, copy.report);
    await press(renderer, copy.reportReasons.SPAM, "radio");
    await press(renderer, copy.reportSend);

    expect(createReport).toHaveBeenCalledWith({ targetType: "USER", targetId: TARGET, reasonCode: "SPAM", details: null });
    expect(texts(renderer)).toContain(copy.errorReportAlreadyOpen);
    expect(texts(renderer)).not.toContain(copy.reportSent);
  });
});
