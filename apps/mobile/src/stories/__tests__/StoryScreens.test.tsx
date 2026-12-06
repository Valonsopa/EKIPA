import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { getCopy } from "@ekipa/i18n";
import { fakeApp, withApp } from "../../app/testing/fakeApp";
import { ToastProvider } from "../../theme";
import { clearPortraitCache } from "../../profile/portrait";
import { StoryCreateScreen, StoryViewerScreen } from "../StoryScreens";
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
  listStories: jest.fn(),
  fetchStoryImageDataUri: jest.fn(async () => "data:image/jpeg;base64,AAAA"),
  markStorySeen: jest.fn(async () => undefined),
  deleteStory: jest.fn(async () => undefined),
  postStory: jest.fn(),
  listMatches: jest.fn(),
  fetchPortraitDataUri: jest.fn(async () => null),
}));
const m = api as jest.Mocked<typeof api>;
const t = getCopy("en").stories;

const item = (id: string, seen: boolean, caption: string | null = null): api.StoryItem => ({
  id,
  caption,
  matchId: null,
  matchTitle: null,
  width: 1080,
  height: 810,
  createdAt: "2026-12-06T18:00:00Z",
  expiresAt: "2026-12-07T18:00:00Z",
  seen,
});
const byId = (r: ReactTestRenderer, id: string) => r.root.findAll((n) => n.props.testID === id && typeof n.type !== "string")[0];
const texts = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.props.children === "string").map((n) => n.props.children as string);

beforeEach(() => {
  clearPortraitCache();
  jest.clearAllMocks();
});

describe("story viewer", () => {
  it("starts at the first new post, marks it seen and steps through", async () => {
    m.listStories.mockResolvedValue([
      { userId: "f1", username: "besa", displayName: "Besa", you: false, allSeen: false, stories: [item("s1", true, "first"), item("s2", false, "second")] },
    ]);
    const back = jest.fn();
    let r: ReactTestRenderer | undefined;
    await act(async () => {
      r = create(withApp(<ToastProvider><StoryViewerScreen userId="f1" showMs={0} /></ToastProvider>, fakeApp({ back })));
    });
    expect(texts(r!)).toContain("second");
    expect(m.markStorySeen).toHaveBeenCalledWith("s2");
    expect(m.markStorySeen).not.toHaveBeenCalledWith("s1");
    await act(async () => byId(r!, "story-previous").props.onPress());
    expect(texts(r!)).toContain("first");
    await act(async () => byId(r!, "story-next").props.onPress());
    await act(async () => byId(r!, "story-next").props.onPress());
    expect(back).toHaveBeenCalled();
    expect(byId(r!, "story-report")).toBeDefined();
    expect(byId(r!, "story-delete")).toBeUndefined();
    await act(async () => r!.unmount());
  });

  it("lets me delete my own post", async () => {
    m.listStories.mockResolvedValue([
      { userId: "me", username: "ardi", displayName: "Ardi", you: true, allSeen: true, stories: [item("s1", true), item("s2", true)] },
    ]);
    let r: ReactTestRenderer | undefined;
    await act(async () => {
      r = create(withApp(<ToastProvider><StoryViewerScreen userId="me" showMs={0} /></ToastProvider>, fakeApp({})));
    });
    expect(m.markStorySeen).not.toHaveBeenCalled();
    await act(async () => byId(r!, "story-delete").props.onPress());
    expect(m.deleteStory).toHaveBeenCalledWith("s1");
    expect(texts(r!)).toContain(t.deleted);
    await act(async () => r!.unmount());
  });
});

describe("post a photo", () => {
  const now = new Date("2026-12-06T20:00:00Z");
  const played = {
    id: "m1",
    title: "Friday 5v5",
    startAt: "2026-12-06T18:00:00Z",
    endAt: "2026-12-06T19:30:00Z",
    status: "SCHEDULED",
    viewerStatus: "PARTICIPANT",
  } as unknown as api.Match;

  it("posts the picked photo with caption and the recent match", async () => {
    m.listMatches.mockResolvedValue([played]);
    m.postStory.mockResolvedValue(item("s9", true));
    const back = jest.fn();
    let r: ReactTestRenderer | undefined;
    await act(async () => {
      r = create(
        withApp(
          <ToastProvider>
            <StoryCreateScreen now={now} pick={async () => ({ uri: "file:///game.jpg", mimeType: "image/jpeg" })} />
          </ToastProvider>,
          fakeApp({ back }),
        ),
      );
    });
    expect(texts(r!)).toContain("Friday 5v5");
    await act(async () => byId(r!, "story-pick").props.onPress());
    await act(async () => byId(r!, "story-caption-input").props.onChangeText("What a game"));
    await act(async () => byId(r!, "story-post").props.onPress());
    expect(m.postStory).toHaveBeenCalledWith("file:///game.jpg", "image/jpeg", { caption: "What a game", matchId: "m1" });
    expect(back).toHaveBeenCalled();
    await act(async () => r!.unmount());
  });

  it("says plainly when photo storage is off", async () => {
    m.listMatches.mockResolvedValue([]);
    m.postStory.mockRejectedValue(new api.ApiError("off", 503, "SERVICE_UNAVAILABLE"));
    let r: ReactTestRenderer | undefined;
    await act(async () => {
      r = create(
        withApp(
          <ToastProvider>
            <StoryCreateScreen now={now} pick={async () => ({ uri: "file:///game.png", mimeType: "image/png" })} />
          </ToastProvider>,
          fakeApp({}),
        ),
      );
    });
    await act(async () => byId(r!, "story-pick").props.onPress());
    await act(async () => byId(r!, "story-post").props.onPress());
    expect(texts(r!)).toContain(t.unavailable);
    await act(async () => r!.unmount());
  });
});
