import { act, create } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { ToastProvider } from "../../theme";
import { PortraitMenu, clearPortraitCache } from "../portrait";
import * as api from "../../api";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: "compatible" },
}));
jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  fetchPortraitDataUri: jest.fn(),
  uploadPortrait: jest.fn(),
  deletePortrait: jest.fn(async () => undefined),
}));
const m = api as jest.Mocked<typeof api>;
const t = getCopy("en").profileUi.photo;
const ME = "11111111-2222-3333-4444-555555555555";

async function render(pick: () => Promise<{ uri: string; mimeType: "image/png" | "image/jpeg" } | null>) {
  let r: ReturnType<typeof create> | undefined;
  await act(async () => {
    r = create(withApp(<ToastProvider><PortraitMenu locale="en" userId={ME} open onClose={jest.fn()} onSessionExpired={jest.fn()} pick={pick} pickerDelayMs={0} /></ToastProvider>, fakeApp({})));
  });
  return r!;
}
/** The menu's option with this label (PickerDialog rows are radio buttons). */
const option = (r: ReturnType<typeof create>, label: string) =>
  r.root.findAll((n) => n.props.accessibilityRole === "radio" && n.props.accessibilityLabel === label && n.props.onPress)[0];
const texts = (r: ReturnType<typeof create>) => r.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children as string);

beforeEach(() => {
  clearPortraitCache();
  jest.clearAllMocks();
});

describe("portrait menu", () => {
  it("uploads a picked photo, then offers Change and Remove", async () => {
    m.fetchPortraitDataUri.mockResolvedValueOnce(null).mockResolvedValue("data:image/png;base64,AAAA");
    m.uploadPortrait.mockResolvedValue({ assetId: "a", width: 512, height: 512, backgroundRemoved: false });
    const r = await render(async () => ({ uri: "file:///me.jpg", mimeType: "image/jpeg" }));
    expect(option(r, t.remove)).toBeUndefined();
    await act(async () => option(r, t.add).props.onPress());
    expect(m.uploadPortrait).toHaveBeenCalledWith("file:///me.jpg", "image/jpeg");
    expect(option(r, t.change)).toBeDefined();
    await act(async () => option(r, t.remove).props.onPress());
    expect(m.deletePortrait).toHaveBeenCalled();
    expect(option(r, t.remove)).toBeUndefined();
    await act(async () => r.unmount());
  });

  it("does nothing when the picker is cancelled", async () => {
    m.fetchPortraitDataUri.mockResolvedValue(null);
    const r = await render(async () => null);
    await act(async () => option(r, t.add).props.onPress());
    expect(m.uploadPortrait).not.toHaveBeenCalled();
    await act(async () => r.unmount());
  });

  it("says plainly when photo storage is not switched on", async () => {
    m.fetchPortraitDataUri.mockResolvedValue(null);
    m.uploadPortrait.mockRejectedValue(new api.ApiError("unavailable", 503, "SERVICE_UNAVAILABLE"));
    const r = await render(async () => ({ uri: "file:///me.png", mimeType: "image/png" }));
    await act(async () => option(r, t.add).props.onPress());
    expect(texts(r)).toContain(t.unavailable);
    await act(async () => r.unmount());
  });
});
