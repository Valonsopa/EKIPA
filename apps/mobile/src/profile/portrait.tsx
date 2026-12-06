import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { getCopy, type Locale } from "@ekipa/i18n";
import { ApiError, SessionExpiredError, deletePortrait, fetchPortraitDataUri, uploadPortrait } from "../api";
import { describeError } from "../i18n/errorMessages";
import { Banner, Button, space, useToast } from "../theme";

/**
 * Portraits on the phone (T13). Pictures are fetched once per player and session and kept in memory as data URIs;
 * a missing, hidden or failed picture is null, and the Avatar then shows initials as before.
 */
const cache = new Map<string, string | null>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/** Replaces the cached picture (after an upload or removal) so every mounted avatar of that player updates. */
export function setCachedPortrait(playerId: string, uri: string | null) {
  cache.set(playerId, uri);
  notify();
}

/** Test helper: forget everything. */
export function clearPortraitCache() {
  cache.clear();
  notify();
}

export function usePortrait(playerId: string | null | undefined): string | null {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  useEffect(() => {
    if (!playerId || cache.has(playerId)) return;
    let live = true;
    fetchPortraitDataUri(playerId)
      .then((uri) => {
        cache.set(playerId, uri);
        if (live) notify();
      })
      .catch(() => undefined); // offline or session ended: keep the initials, try again next session
    return () => {
      live = false;
    };
  }, [playerId]);
  return playerId ? cache.get(playerId) ?? null : null;
}

type Picked = { uri: string; mimeType: "image/png" | "image/jpeg" };

/** Opens the photo library with a square crop. Null when the person cancels. */
export async function pickPortrait(): Promise<Picked | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
    // iOS: hand over JPEG instead of HEIC, which the server does not accept.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, mimeType: asset.mimeType === "image/png" ? "image/png" : "image/jpeg" };
}

/** "Add photo" / "Change photo" and "Remove photo" under the person's own avatar. */
export function PortraitEditor({
  locale,
  userId,
  onSessionExpired,
  pick = pickPortrait,
}: {
  locale: Locale;
  userId: string;
  onSessionExpired: () => void;
  /** Injected in tests; the photo library otherwise. */
  pick?: () => Promise<Picked | null>;
}) {
  const copy = getCopy(locale);
  const t = copy.profileUi.photo;
  const toast = useToast();
  const current = usePortrait(userId);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: "upload" | "remove", action: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else if (reason instanceof ApiError && reason.code === "SERVICE_UNAVAILABLE") setError(t.unavailable);
      else setError(describeError(reason, copy, t.failed).message);
    } finally {
      setBusy(null);
    }
  }

  const change = () =>
    void run("upload", async () => {
      const picked = await pick();
      if (!picked) return;
      await uploadPortrait(picked.uri, picked.mimeType);
      setCachedPortrait(userId, await fetchPortraitDataUri(userId));
      toast.show(t.saved);
    });

  const remove = () =>
    void run("remove", async () => {
      await deletePortrait();
      setCachedPortrait(userId, null);
      toast.show(t.removed);
    });

  return (
    <View style={styles.stack}>
      {error ? <Banner tone="error" locale={locale} message={error} onDismiss={() => setError(null)} /> : null}
      <View style={styles.row}>
        <Button
          variant="secondary"
          size="sm"
          fullWidth={false}
          label={current ? t.change : t.add}
          loading={busy === "upload"}
          disabled={busy !== null}
          onPress={change}
          testID="portrait-change"
        />
        {current ? (
          <Button
            variant="destructiveSecondary"
            size="sm"
            fullWidth={false}
            label={t.remove}
            loading={busy === "remove"}
            disabled={busy !== null}
            onPress={remove}
            testID="portrait-remove"
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[2] },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
