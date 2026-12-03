/** Shared lookups for the moderation component tests (kept outside __tests__ so Jest does not run it as a suite). */
import { Text, TextInput } from "react-native";
import type { ReactTestInstance, ReactTestRenderer } from "react-test-renderer";

export function flatten(node: ReactTestInstance): string {
  return node.children.map((child) => (typeof child === "string" ? child : flatten(child))).join("");
}

export function texts(renderer: ReactTestRenderer): string[] {
  return renderer.root.findAllByType(Text).map(flatten);
}

export function pressable(renderer: ReactTestRenderer, label: string, role = "button"): ReactTestInstance {
  const found = renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === role &&
      typeof node.props.onPress === "function" &&
      node.findAllByType(Text).some((text) => flatten(text) === label),
  );
  if (found.length === 0) throw new Error(`No ${role} "${label}" in: ${texts(renderer).join(" | ")}`);
  return found[0];
}

export function input(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  return renderer.root.findAll((node) => node.type === TextInput && node.props.accessibilityLabel === label)[0];
}
