import { Children, useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { getCopy, type Locale } from "@ekipa/i18n";
import { fill, plural, pluralCategory, spotsText } from "../format";
import { useLargeText, useScreenPadding } from "../motion";
import { sportIconName, type SportRef } from "../sports";
import { color, control, iconSize, layout, radius, space, textColor, touch } from "../tokens";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import { SpotsLeft } from "./SpotsLeft";
import { SportPhoto } from "./SportPhoto";
import { SportTag } from "./SportTag";
import { StatusBadge } from "./StatusBadge";

// ---------------------------------------------------------------------------------------------------------------------
// ListRow: the shared row shell (spec 6.6)
// ---------------------------------------------------------------------------------------------------------------------

export type ListRowProps = {
  /** Line 1 (`rowTitle`, max 2 lines). */
  title: string;
  /** Line 2 (`caption`, `textSecondary`), a string or composed content (sport tag + text). */
  subtitle?: ReactNode;
  /** Optional line 3. */
  meta?: ReactNode;
  /** Avatar, crest, thumbnail or icon on the left. */
  leading?: ReactNode;
  /** One status or one small button on the right (never the row's main action). A sibling of the row text for screen readers. */
  trailing?: ReactNode;
  /** Small actions or links under the text (inside the row's white block). A sibling of the row text for screen readers. */
  below?: ReactNode;
  /** The whole row is the tap target. Without it the row is static. */
  onPress?: () => void;
  /** Read as one; defaults to the title. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** 56 pt for single-line rows; 68 pt otherwise (default). */
  singleLine?: boolean;
  /** Draw the divider at the bottom (inset 16, or 72 with a 40 pt leading). Default true. */
  divider?: boolean;
  testID?: string;
};

/**
 * `surface` row, ≥ 68 pt (56 single-line), 12 × 16 padding, pressed fill `sunken`. No chevrons.
 *
 * Screen readers: the text part (avatar, title, lines) is one element, and `trailing` and `below` are siblings of
 * it, never children. An accessible parent (a Pressable or a View with a label) hides its children from VoiceOver
 * and TalkBack, which would make a button in `trailing` unreachable.
 */
export function ListRow({
  title,
  subtitle,
  meta,
  leading,
  trailing,
  below,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  singleLine = false,
  divider = true,
  testID,
}: ListRowProps) {
  const [pressed, setPressed] = useState(false);
  const largeText = useLargeText();
  const main = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.body}>
        {/* At large text the whole title shows (a clipped invitation hides which match it is about). */}
        <AppText variant="rowTitle" numberOfLines={largeText ? undefined : 2}>
          {title}
        </AppText>
        {typeof subtitle === "string" ? (
          <AppText variant="caption" color="textSecondary">
            {subtitle}
          </AppText>
        ) : (
          subtitle ?? null
        )}
        {typeof meta === "string" ? (
          <AppText variant="caption" color="textSecondary">
            {meta}
          </AppText>
        ) : (
          meta ?? null
        )}
      </View>
    </>
  );
  const minHeight = singleLine ? layout.rowMinHeightSingle : layout.rowMinHeight;
  const dividerInset = leading ? layout.dividerInsetAvatar : layout.dividerInset;
  const mainStyle = [styles.main, trailing ? null : styles.mainEnd];
  return (
    <View testID={testID}>
      <View style={[styles.row, styles.rowShell, { minHeight }, onPress && pressed ? styles.pressed : null]}>
        {onPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? title}
            accessibilityHint={accessibilityHint}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            style={mainStyle}
          >
            {main}
          </Pressable>
        ) : (
          <View style={mainStyle} accessible={accessibilityLabel !== undefined} accessibilityLabel={accessibilityLabel}>
            {main}
          </View>
        )}
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
      {below ? <View style={[styles.below, { paddingLeft: dividerInset }]}>{below}</View> : null}
      {divider ? <View style={[styles.divider, { marginLeft: dividerInset }]} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// RowGroup: a full-width list section (spec 4.2)
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A list section: white rows that run edge to edge (it cancels the screen padding) with a hairline above.
 * Wrap every run of rows in one, so lists read as one printed block on paper rather than floating strips.
 */
export function RowGroup({ children, testID }: { children: ReactNode; testID?: string }) {
  const padding = useScreenPadding();
  // An empty list draws nothing (not a stray hairline); the screen shows its empty state instead.
  if (Children.toArray(children).length === 0) return null;
  return (
    <View style={styles.group} testID={testID}>
      {children}
    </View>
  );
}

/** A 44 × 44 "more actions" button (dots) for a row's trailing slot: report and block live behind it. */
export function OverflowButton({ accessibilityLabel, onPress, testID }: { accessibilityLabel: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
      testID={testID}
    >
      <Icon name="more" size={iconSize.header} color={textColor.text} />
    </Pressable>
  );
}

/** Caption line made of parts separated by " · " (empty parts are dropped). */
function joinParts(parts: ReadonlyArray<string | null | undefined | false>): string {
  return parts.filter((part): part is string => typeof part === "string" && part.length > 0).join(" · ");
}

function SubtitleLine({ children }: { children: ReactNode }) {
  return <View style={styles.subtitleLine}>{children}</View>;
}

// ---------------------------------------------------------------------------------------------------------------------
// MatchRow (spec 6.6)
// ---------------------------------------------------------------------------------------------------------------------

export type MatchRowProps = {
  locale: Locale;
  /** Local start time in the match city, 24-hour ("21:00"). */
  time: string;
  /** "Today" / "Tomorrow" / "Sat 6" (sentence case; shown uppercase). */
  dayLabel: string;
  /** The day label is brand-coloured when the match is today. */
  isToday?: boolean;
  /** Venue name, or the match title when there is no venue. */
  title: string;
  sport: SportRef;
  /** "5v5", "BO1". */
  format?: string;
  /** Neighbourhood or city. */
  place?: string;
  /** "3 €", "300 den". */
  price?: string;
  taken: number;
  capacity: number;
  waitlist?: number;
  state?: "scheduled" | "live" | "cancelled";
  /** The user is in: a "You're in" badge replaces the spots indicator. */
  joined?: boolean;
  onPress?: () => void;
  accessibilityHint?: string;
  testID?: string;
};

/**
 * Match row: time and day | venue + sport · format · place · price | spots text + slot bar. Stacks at font
 * scale ≥ 1.5 or width < 360. Read as one sentence by screen readers.
 */
export function MatchRow({
  locale,
  time,
  dayLabel,
  isToday = false,
  title,
  sport,
  format,
  place,
  price,
  taken,
  capacity,
  waitlist,
  state = "scheduled",
  joined = false,
  onPress,
  accessibilityHint,
  testID,
}: MatchRowProps) {
  const stacked = useLargeText();
  const cancelled = state === "cancelled";
  const live = state === "live";
  const spots = spotsText(locale, taken, capacity);
  const ui = getCopy(locale).ui;
  const a11y = joinParts([
    `${dayLabel} ${time}`,
    title,
    joinParts([sport.name, format ?? null]).replace(" · ", " "),
    place,
    price,
    live ? ui.badgeLive : null,
    cancelled ? ui.badgeCancelled : joined ? ui.badgeConfirmed : spots.accessibilityLabel,
  ]).replaceAll(" · ", ", ");

  const timeText = (
    <AppText variant="time" color={cancelled ? "textTertiary" : "text"} strike={cancelled}>
      {time}
    </AppText>
  );
  const day = live ? (
    <StatusBadge status="live" locale={locale} />
  ) : (
    <AppText variant="dayLabel" color={isToday && !cancelled ? "textLink" : "textTertiary"}>
      {dayLabel}
    </AppText>
  );
  const line2 = (
    <SubtitleLine>
      <SportTag sport={sport} />
      <AppText variant="caption" color={cancelled ? "textTertiary" : "textSecondary"} style={styles.flexShrink}>
        {joinParts([format, place, price])}
      </AppText>
      {cancelled ? <StatusBadge status="cancelled" locale={locale} /> : null}
    </SubtitleLine>
  );
  const right = cancelled ? null : joined ? (
    <StatusBadge status="confirmed" locale={locale} />
  ) : (
    <SpotsLeft taken={taken} capacity={capacity} waitlist={waitlist} locale={locale} align={stacked ? "left" : "right"} />
  );

  const content = stacked ? (
    <View style={styles.stack}>
      <View style={styles.stackTime}>
        {timeText}
        {day}
      </View>
      <AppText variant="rowTitle" color={cancelled ? "textTertiary" : "text"} numberOfLines={2}>
        {title}
      </AppText>
      {line2}
      {right}
    </View>
  ) : (
    <>
      <View style={styles.timeColumn}>
        {timeText}
        {day}
      </View>
      <View style={styles.body}>
        <AppText variant="rowTitle" color={cancelled ? "textTertiary" : "text"} numberOfLines={2}>
          {title}
        </AppText>
        {line2}
      </View>
      {right ? <View style={styles.spotsColumn}>{right}</View> : null}
    </>
  );

  return (
    <View testID={testID}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={a11y}
          accessibilityHint={accessibilityHint}
          onPress={onPress}
          style={({ pressed }) => [styles.row, styles.matchRow, pressed ? styles.pressed : null]}
        >
          <SportPhoto slug={sport.slug} testID={testID ? `${testID}-photo` : undefined} />
          {content}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={a11y} style={[styles.row, styles.matchRow]}>
          <SportPhoto slug={sport.slug} testID={testID ? `${testID}-photo` : undefined} />
          {content}
        </View>
      )}
      <View style={[styles.divider, { marginLeft: layout.dividerInset }]} />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Avatar and crest
// ---------------------------------------------------------------------------------------------------------------------

/** Up to two initials from a name ("FC Lagja" → "FL"). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0][0], words[1][0]] : [...(words[0] ?? "")].slice(0, 2);
  return letters.join("").toLocaleUpperCase();
}

export type AvatarProps = { name: string; imageUri?: string | null; size?: number };

/** Circle avatar with an initials fallback on `sunken`. Decorative: the row reads the name. */
export function Avatar({ name, imageUri, size = layout.avatar }: AvatarProps) {
  const dimension = { width: size, height: size, borderRadius: radius.full };
  return (
    <View style={[styles.avatar, dimension]} accessible={false} importantForAccessibility="no-hide-descendants">
      {imageUri ? (
        <Image source={{ uri: imageUri }} resizeMode="cover" style={dimension} />
      ) : (
        <AppText variant="avatarInitials">{initialsOf(name)}</AppText>
      )}
    </View>
  );
}

export type CrestProps = { name: string; sportSlug: string };

/** Team crest: 40 × 40 square-ish tile with up to 2 initials and a small sport glyph bottom-right. */
export function Crest({ name, sportSlug }: CrestProps) {
  return (
    <View style={styles.crest} accessible={false} importantForAccessibility="no-hide-descendants">
      <AppText variant="crestInitials">{initialsOf(name)}</AppText>
      <View style={styles.crestSport}>
        <Icon name={sportIconName(sportSlug)} size={iconSize.badge} color={textColor.text} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// PlayerRow, TeamRow, VenueRow (spec 6.6)
// ---------------------------------------------------------------------------------------------------------------------

export type PlayerRowProps = {
  locale: Locale;
  displayName: string;
  username: string;
  city?: string;
  avatarUri?: string | null;
  /** Optional line 3: up to 3 sport tags or the availability line. */
  detail?: ReactNode;
  /** One `sm` secondary Button ("Add", "Invite") or a StatusBadge. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Report / Block live in this overflow menu (44 × 44), never as links on every row. */
  onMore?: () => void;
  testID?: string;
};

export function PlayerRow({ locale, displayName, username, city, avatarUri, detail, trailing, onPress, onMore, testID }: PlayerRowProps) {
  const subtitle = joinParts([`@${username}`, city]);
  const more = onMore ? (
    <OverflowButton accessibilityLabel={`${getCopy(locale).ui.moreActions}, ${displayName}`} onPress={onMore} testID={testID ? `${testID}-more` : undefined} />
  ) : null;
  return (
    <ListRow
      testID={testID}
      title={displayName}
      subtitle={subtitle}
      meta={detail}
      leading={<Avatar name={displayName} imageUri={avatarUri} />}
      trailing={
        trailing || more ? (
          <View style={styles.trailingGroup}>
            {trailing}
            {more}
          </View>
        ) : undefined
      }
      onPress={onPress}
      accessibilityLabel={joinParts([displayName, subtitle]).replaceAll(" · ", ", ")}
    />
  );
}

export type TeamRowProps = {
  locale: Locale;
  name: string;
  sport: SportRef;
  memberCount?: number;
  capacity?: number;
  city?: string;
  /** "verified" (Confirmed style) or "pending" (Warning tint); nothing otherwise. */
  status?: "verified" | "pending";
  /** The user's role as a word ("Captain"), never an enum. Shown after the counts. */
  role?: string;
  onPress?: () => void;
  /** Report lives behind this overflow button (44 × 44), never as a link under the row. */
  onMore?: () => void;
  testID?: string;
};

export function TeamRow({ locale, name, sport, memberCount, capacity, city, status, role, onPress, onMore, testID }: TeamRowProps) {
  const ui = getCopy(locale).ui;
  const members =
    memberCount === undefined
      ? null
      : capacity === undefined
        ? plural(locale, memberCount, { one: ui.teamPlayersOne, other: ui.teamPlayersOther })
        : fill(ui.teamPlayersOf, { n: memberCount, max: capacity });
  const text = joinParts([members, city, role]);
  return (
    <ListRow
      testID={testID}
      title={name}
      leading={<Crest name={name} sportSlug={sport.slug} />}
      subtitle={
        <SubtitleLine>
          <SportTag sport={sport} />
          {text ? (
            <AppText variant="caption" color="textSecondary" style={styles.flexShrink}>
              {text}
            </AppText>
          ) : null}
        </SubtitleLine>
      }
      trailing={
        status || onMore ? (
          <View style={styles.trailingGroup}>
            {status ? <StatusBadge status={status} locale={locale} /> : null}
            {onMore ? <OverflowButton accessibilityLabel={`${ui.moreActions}, ${name}`} onPress={onMore} testID={testID ? `${testID}-more` : undefined} /> : null}
          </View>
        ) : undefined
      }
      onPress={onPress}
      accessibilityLabel={joinParts([name, sport.name, text, status ? ui[status === "verified" ? "badgeVerified" : "badgePending"] : null]).replaceAll(" · ", ", ")}
    />
  );
}

export type VenueRowProps = {
  locale: Locale;
  name: string;
  /** "Ulpianë, Prishtinë". */
  area: string;
  /** "1.2 km", only when location is granted. */
  distance?: string;
  /** Surface and sports: "Artificial grass · Football, Futsal". */
  details?: string;
  /** Opens the matches at this venue. */
  matchesToday?: number;
  onMatchesTodayPress?: () => void;
  photoUri?: string | null;
  onPress?: () => void;
  /** One small inline action under the text ("Create a match here"), inside the row's white block. */
  action?: ReactNode;
  testID?: string;
};

export function VenueRow({ locale, name, area, distance, details, matchesToday, onMatchesTodayPress, photoUri, onPress, action, testID }: VenueRowProps) {
  const ui = getCopy(locale).ui;
  const todayText =
    matchesToday !== undefined && matchesToday > 0
      ? fill(pluralCategory(locale, matchesToday) === "one" ? ui.matchesTodayOne : ui.matchesTodayOther, { n: matchesToday })
      : null;
  const thumb = (
    <View style={styles.thumb} accessible={false} importantForAccessibility="no-hide-descendants">
      {photoUri ? (
        <Image source={{ uri: photoUri }} resizeMode="cover" style={styles.thumbImage} />
      ) : (
        <Icon name="venue" size={iconSize.header} color={textColor.textSecondary} />
      )}
    </View>
  );
  // The "matches today" link and the inline action sit under the row text (siblings of it), so they stay
  // reachable by screen readers and keep a 44 pt target. The count is also part of the row's spoken label.
  const metaLine = details ? (
    <View style={styles.subtitleLine}>
      <AppText variant="caption" color="textSecondary" style={styles.flexShrink}>
        {details}
      </AppText>
      {todayText && !onMatchesTodayPress ? (
        <AppText variant="caption" color="textLink">
          {todayText}
        </AppText>
      ) : null}
    </View>
  ) : todayText && !onMatchesTodayPress ? (
    <AppText variant="caption" color="textLink">
      {todayText}
    </AppText>
  ) : null;
  const below =
    (todayText && onMatchesTodayPress) || action ? (
      <View style={styles.rowActions}>
        {todayText && onMatchesTodayPress ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${todayText}, ${name}`}
            onPress={onMatchesTodayPress}
            style={styles.linkTarget}
          >
            <AppText variant="caption" color="textLink" style={styles.linkStrong}>
              {todayText}
            </AppText>
          </Pressable>
        ) : null}
        {action}
      </View>
    ) : undefined;
  return (
    <ListRow
      testID={testID}
      title={name}
      subtitle={joinParts([area, distance])}
      meta={metaLine ?? undefined}
      below={below}
      leading={thumb}
      onPress={onPress}
      accessibilityLabel={joinParts([name, area, distance, details, todayText]).replaceAll(" · ", ", ")}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    backgroundColor: color.transparent,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
  },
  /** ListRow: padding lives on the parts so the row text can be its own accessible element. */
  rowShell: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: space[3],
    paddingLeft: space[4],
  },
  mainEnd: { paddingRight: space[4] },
  below: { backgroundColor: color.transparent, paddingBottom: space[3], paddingRight: space[4], alignItems: "flex-start" },
  matchRow: { minHeight: layout.rowMinHeight, alignItems: "flex-start", overflow: "hidden" },
  pressed: { backgroundColor: color.sunken },
  leading: { alignSelf: "flex-start" },
  body: { flex: 1, gap: space[1] },
  trailing: { alignItems: "flex-end", justifyContent: "center", paddingLeft: space[3], paddingRight: space[4], alignSelf: "stretch" },
  trailingGroup: { flexDirection: "row", alignItems: "center", gap: space[1] },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.divider },
  group: {
    backgroundColor: color.glass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.glassBorder,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  subtitleLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] },
  flexShrink: { flexShrink: 1 },
  timeColumn: { minWidth: layout.matchTimeColumn, maxWidth: layout.matchTimeColumn + space[6], gap: 2 },
  // flexShrink 0: the title column gives way, never the badge or the spots text (sq "JE BRENDA" was cut to "JE").
  spotsColumn: { minWidth: layout.matchSpotsColumn, flexShrink: 0, alignItems: "flex-end" },
  stack: { flex: 1, gap: space[1] },
  stackTime: { flexDirection: "row", alignItems: "center", gap: space[2] },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: color.sunken,
  },
  crest: {
    width: layout.avatar,
    height: layout.avatar,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: color.sunken,
  },
  crestSport: {
    position: "absolute",
    right: -2,
    bottom: -2,
    backgroundColor: color.surface,
    borderRadius: radius.sm,
    padding: 1,
  },
  iconButton: {
    width: control.iconButton,
    height: control.iconButton,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  thumb: {
    width: layout.venueThumb,
    height: layout.venueThumb,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: radius.sm,
    backgroundColor: color.sunken,
  },
  thumbImage: { width: layout.venueThumb, height: layout.venueThumb },
  linkStrong: { textDecorationLine: "underline" },
  rowActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[3] },
  linkTarget: { minHeight: touch.min, justifyContent: "center" },
});
