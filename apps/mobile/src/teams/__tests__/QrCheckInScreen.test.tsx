import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { getCopy } from "@ekipa/i18n";
import * as camera from "expo-camera";
import * as api from "../../api";
import { ApiError, type TeamMatch, type TeamMatchRosterEntry } from "../../api";
import { QrCheckInScreen } from "../QrCheckInScreen";
import { qrRows } from "../QrCode";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-camera", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    CameraView: (props: object) => createElement("CameraView", props),
    useCameraPermissions: jest.fn(),
  };
});

jest.mock("../../api", () => ({
  ...jest.requireActual("../../api"),
  issueCheckInToken: jest.fn(),
  checkInWithQr: jest.fn(),
}));

const issueCheckInToken = api.issueCheckInToken as jest.MockedFunction<typeof api.issueCheckInToken>;
const checkInWithQr = api.checkInWithQr as jest.MockedFunction<typeof api.checkInWithQr>;
const useCameraPermissions = camera.useCameraPermissions as jest.MockedFunction<typeof camera.useCameraPermissions>;
const copy = getCopy("en");

const match: TeamMatch = {
  id: "match-1",
  activitySlug: "football",
  homeTeamId: "team-home",
  homeTeamName: "Skopje Eleven",
  awayTeamId: "team-away",
  awayTeamName: "Tetovo United",
  challengedByUserId: "captain",
  refereeUserId: "ref-1",
  refereeUsername: "referee",
  startAt: "2026-12-05T17:30:00Z",
  endAt: "2026-12-05T19:00:00Z",
  location: null,
  message: null,
  status: "CONFIRMED",
  rosterLockedAt: "2026-12-04T10:00:00Z",
  checkInOpensAt: "2026-12-05T16:30:00Z",
  viewerRoles: ["REFEREE"],
  roster: [],
  createdAt: "2026-12-04T09:00:00Z",
};

const besa: TeamMatchRosterEntry = {
  userId: "user-2",
  username: "besa",
  displayName: "Besa",
  teamId: "team-home",
  checkedInAt: "2026-12-05T17:00:00Z",
  checkInMethod: "QR",
  reportedByViewer: false,
};

function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

function texts(renderer: ReactTestRenderer): string[] {
  return renderer.root.findAllByType(Text).map(flatten);
}

function button(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  const found = renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === "button" &&
      typeof node.props.onPress === "function" &&
      node.findAllByType(Text).some((text) => flatten(text) === label),
  );
  if (found.length === 0) throw new Error(`No button labelled ${label}`);
  return found[0];
}

function cameraView(renderer: ReactTestRenderer): ReactTestInstance {
  return renderer.root.find((node) => (node.type as unknown) === "CameraView");
}

async function render(mode: "show" | "scan", onCheckedIn = jest.fn()): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
        <QrCheckInScreen
          locale="en"
          match={match}
          mode={mode}
          onClose={jest.fn()}
          onSessionExpired={jest.fn()}
          onCheckedIn={onCheckedIn}
        />
      ,
    );
  });
  if (!renderer) throw new Error("Screen did not render");
  return renderer;
}

async function scan(renderer: ReactTestRenderer, data: string) {
  await act(async () => {
    cameraView(renderer).props.onBarcodeScanned({ type: "qr", data, cornerPoints: [], bounds: undefined });
  });
}

describe("QR code drawing", () => {
  it("encodes the token as a square QR matrix with dark cells", () => {
    const { size, rows } = qrRows("ekc1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.signature");
    expect(size).toBeGreaterThanOrEqual(21);
    expect(rows).toHaveLength(size);
    // The top-left finder pattern starts with seven dark cells.
    expect(rows[0][0]).toEqual({ start: 0, length: 7 });
  });
});

describe("QrCheckInScreen: the player's code", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: Date.parse("2026-12-05T17:00:00Z") });
    issueCheckInToken.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("shows a fresh code with its countdown and fetches a new one when it expires", async () => {
    issueCheckInToken
      .mockResolvedValueOnce({ matchId: "match-1", userId: "me", token: "ekc1.first.sig", expiresAt: "2026-12-05T17:02:00Z" })
      .mockResolvedValueOnce({ matchId: "match-1", userId: "me", token: "ekc1.second.sig", expiresAt: "2026-12-05T17:04:00Z" });
    const renderer = await render("show");

    expect(issueCheckInToken).toHaveBeenCalledWith("match-1");
    const code = renderer.root.findByProps({ testID: "check-in-qr" });
    expect(code.props.accessibilityLabel).toBe(copy.qrCheckInCodeLabel);
    expect(texts(renderer)).toContain(copy.qrCheckInExpiresIn.replace("{seconds}", "120"));

    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(texts(renderer)).toContain(copy.qrCheckInExpiresIn.replace("{seconds}", "90"));

    await act(async () => {
      jest.advanceTimersByTime(90_000);
    });
    expect(issueCheckInToken).toHaveBeenCalledTimes(2);
    expect(texts(renderer)).toContain(copy.qrCheckInExpiresIn.replace("{seconds}", "120"));
    await act(async () => {
      renderer.unmount();
    });
  });

  it("explains when check-in is not open yet and shows no code", async () => {
    issueCheckInToken.mockRejectedValue(new ApiError("closed", 409, "CHECK_IN_WINDOW_CLOSED"));
    const renderer = await render("show");
    expect(texts(renderer)).toContain(copy.errorCheckInWindowClosed);
    expect(renderer.root.findAllByProps({ testID: "check-in-qr" })).toHaveLength(0);
    await act(async () => {
      renderer.unmount();
    });
  });
});

describe("QrCheckInScreen: scanning players", () => {
  beforeEach(() => {
    checkInWithQr.mockReset();
    useCameraPermissions.mockReset();
  });

  it("asks for camera access when it is not granted", async () => {
    const requestPermission = jest.fn(async () => ({ granted: true }) as camera.PermissionResponse);
    useCameraPermissions.mockReturnValue([{ granted: false } as camera.PermissionResponse, requestPermission, jest.fn()]);
    const renderer = await render("scan");

    expect(texts(renderer)).toContain(copy.qrCheckInCameraPermission);
    expect(renderer.root.findAll((node) => (node.type as unknown) === "CameraView")).toHaveLength(0);
    await act(async () => {
      button(renderer, copy.qrCheckInAllowCamera).props.onPress();
    });
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it("checks a player in from a scanned code and waits before scanning the next one", async () => {
    useCameraPermissions.mockReturnValue([{ granted: true } as camera.PermissionResponse, jest.fn(), jest.fn()]);
    checkInWithQr.mockResolvedValue(besa);
    const onCheckedIn = jest.fn();
    const renderer = await render("scan", onCheckedIn);

    expect(cameraView(renderer).props.barcodeScannerSettings).toEqual({ barcodeTypes: ["qr"] });
    await scan(renderer, "ekc1.besa.sig");

    expect(checkInWithQr).toHaveBeenCalledWith("match-1", "ekc1.besa.sig");
    expect(onCheckedIn).toHaveBeenCalledWith(besa);
    expect(texts(renderer)).toContain(copy.qrCheckInSuccess.replace("{name}", "Besa"));
    // The camera pauses until the scanner moves on, so one code is not sent twice.
    expect(cameraView(renderer).props.onBarcodeScanned).toBeUndefined();

    await act(async () => {
      button(renderer, copy.qrCheckInScanAgain).props.onPress();
    });
    expect(typeof cameraView(renderer).props.onBarcodeScanned).toBe("function");
    expect(texts(renderer)).not.toContain(copy.qrCheckInSuccess.replace("{name}", "Besa"));
  });

  it.each([
    ["CHECK_IN_TOKEN_EXPIRED", 409, "errorCheckInTokenExpired"],
    ["CHECK_IN_TOKEN_USED", 409, "errorCheckInTokenUsed"],
    ["CHECK_IN_TOKEN_INVALID", 400, "errorCheckInTokenInvalid"],
    ["NOT_MATCH_PARTICIPANT", 403, "errorNotMatchParticipant"],
  ] as const)("shows the translated message for %s", async (code, status, key) => {
    useCameraPermissions.mockReturnValue([{ granted: true } as camera.PermissionResponse, jest.fn(), jest.fn()]);
    checkInWithQr.mockRejectedValue(new ApiError("English server detail", status, code));
    const renderer = await render("scan");

    await scan(renderer, "ekc1.old.sig");

    const shown = texts(renderer);
    expect(shown).toContain(copy[key]);
    expect(shown).not.toContain("English server detail");
    expect(shown.some((text) => text.startsWith(copy.qrCheckInSuccess.slice(0, 6)))).toBe(false);
  });

  it("accepts the code text typed or pasted by hand", async () => {
    useCameraPermissions.mockReturnValue([{ granted: false } as camera.PermissionResponse, jest.fn(), jest.fn()]);
    checkInWithQr.mockResolvedValue(besa);
    const renderer = await render("scan");

    await act(async () => {
      button(renderer, copy.qrCheckInSubmitManual).props.onPress();
    });
    expect(checkInWithQr).not.toHaveBeenCalled();
    expect(texts(renderer)).toContain(copy.errors.fieldRequired);
    await act(async () => {
      renderer.root.findAllByProps({ accessibilityLabel: copy.qrCheckInManualToken })[0].props.onChangeText("  ekc1.typed.sig ");
    });
    await act(async () => {
      button(renderer, copy.qrCheckInSubmitManual).props.onPress();
    });
    expect(checkInWithQr).toHaveBeenCalledWith("match-1", "ekc1.typed.sig");
    expect(texts(renderer)).toContain(copy.qrCheckInSuccess.replace("{name}", "Besa"));
  });
});
