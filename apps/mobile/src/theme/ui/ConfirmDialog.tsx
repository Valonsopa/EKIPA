import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useLargeText, useReducedMotion } from "../motion";
import { color, elevation, layout, radius, space } from "../tokens";
import { AppText } from "./AppText";
import { Button } from "./Button";

export type ConfirmDialogProps = {
  visible: boolean;
  /** The question with the object named: "Cancel tonight's 21:00 game?" */
  title: string;
  /** What happens and whether it can be undone. */
  body: string;
  /** Repeats the verb ("Cancel game"); never "OK" or "Yes". */
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Removals: a destructive confirm button. */
  destructive?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  testID?: string;
};

/**
 * Confirmation dialog (spec 6.14). Centred, width = screen − 32 (max 400), scrim behind. Buttons sit side by
 * side (cancel left) only at normal text sizes; otherwise they stack with confirm first. The back gesture and
 * a tap on the scrim cancel.
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  destructive = false,
  loading = false,
  loadingLabel,
  testID,
}: ConfirmDialogProps) {
  const { width } = useWindowDimensions();
  const stacked = useLargeText();
  const reduced = useReducedMotion();
  const dialogWidth = Math.min(width - layout.dialogMargin * 2, layout.dialogMaxWidth);
  const confirm = (
    <Button
      key="confirm"
      variant={destructive ? "destructive" : "primary"}
      label={confirmLabel}
      onPress={onConfirm}
      loading={loading}
      loadingLabel={loadingLabel}
      testID={testID ? `${testID}-confirm` : undefined}
      style={stacked ? null : styles.sideButton}
    />
  );
  const cancel = (
    <Button
      key="cancel"
      variant="secondary"
      label={cancelLabel}
      onPress={onCancel}
      testID={testID ? `${testID}-cancel` : undefined}
      style={stacked ? null : styles.sideButton}
    />
  );
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? "none" : "fade"}
      onRequestClose={onCancel}
      statusBarTranslucent
      testID={testID}
    >
      <View style={styles.center}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={onCancel}
          accessible={false}
          importantForAccessibility="no"
        />
        <View style={[styles.dialog, { width: dialogWidth }]} accessibilityViewIsModal accessibilityRole="alert">
          <AppText variant="headline" accessibilityRole="header">
            {title}
          </AppText>
          <AppText variant="body">{body}</AppText>
          <View style={[styles.buttons, stacked ? styles.buttonsStacked : styles.buttonsRow]}>
            {stacked ? [confirm, cancel] : [cancel, confirm]}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scrim: { backgroundColor: color.scrim },
  dialog: {
    backgroundColor: color.surface,
    borderRadius: radius.md,
    padding: space[5],
    gap: space[3],
    ...elevation[2],
  },
  buttons: { marginTop: space[2], gap: space[3] },
  buttonsRow: { flexDirection: "row" },
  buttonsStacked: { flexDirection: "column" },
  sideButton: { flex: 1 },
});
