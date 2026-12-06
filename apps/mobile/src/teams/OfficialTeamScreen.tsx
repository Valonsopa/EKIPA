import { useCallback, useEffect, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { getCopy } from "@ekipa/i18n";
import {
  ApiError,
  archiveOfficialTeam,
  cancelOfficialTeamInvitation,
  createOfficialTeam,
  getTeamCreatorEligibility,
  inviteToOfficialTeam,
  leaveOfficialTeam,
  listOfficialTeamInvitations,
  listOfficialTeamMembers,
  listOfficialTeams,
  removeOfficialTeamMember,
  respondToOfficialTeamInvitation,
  SessionExpiredError,
  type OfficialTeam,
  type OfficialTeamInvitation,
  type OfficialTeamMember,
  type TeamCreatorEligibility,
  openConversation,
} from "../api";
import { activityName, useApp } from "../app/AppContext";
import { useHardwareBack } from "../app/navigation";
import { LocationFields, type LocationValue } from "../profile/LocationFields";
import { PlayerPicker } from "../components/PlayerPicker";
import { describeError } from "../i18n/errorMessages";
import { ReportButton } from "../moderation/ReportButton";
import { TeamAvailabilityPanel } from "./TeamAvailabilityPanel";
import {
  AppText,
  Banner,
  Button,
  ChipRow,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Icon,
  InlineMessage,
  ListRow,
  LoadingState,
  PlayerRow,
  RowGroup,
  Screen,
  SectionHeader,
  TeamRow,
  TextField,
  fill,
  iconSize,
  space,
  textColor,
  useToast,
} from "../theme";

export const TEAM_NAME_MIN = 3;
export const TEAM_NAME_MAX = 100;
export const TEAM_DESCRIPTION_MAX = 500;
const ALL = "";

type Eligibility = { status: "loading" } | { status: "ready"; value: TeamCreatorEligibility } | { status: "unknown" };

/**
 * Teams tab: my teams, invitations, create an official team (only after the eligibility check says how), browse
 * teams and team availability. A selected team opens its roster, invites and leave/archive.
 */
export function OfficialTeamScreen() {
  const { locale, activities, me, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.teamsUi;
  const toast = useToast();
  const [teams, setTeams] = useState<OfficialTeam[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<OfficialTeamInvitation[]>([]);
  const [eligibility, setEligibility] = useState<Eligibility>({ status: "loading" });
  const [sportFilter, setSportFilter] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<OfficialTeam | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyInvite, setBusyInvite] = useState<string | null>(null);
  /** The create form is a step the user opens, not a permanent block on the tab root. */
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    const [list, invites] = await Promise.allSettled([
      listOfficialTeams(sportFilter || undefined, query.trim() || undefined, locale),
      listOfficialTeamInvitations(),
    ]);
    if (list.status === "fulfilled") setTeams(list.value);
    else if (list.reason instanceof SessionExpiredError) onSessionExpired();
    else setLoadError(describeError(list.reason, copy, t.loadError).message);
    if (invites.status === "fulfilled") setInvitations(invites.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, onSessionExpired, query, sportFilter]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  const loadEligibility = useCallback(async () => {
    setEligibility({ status: "loading" });
    try {
      setEligibility({ status: "ready", value: await getTeamCreatorEligibility() });
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      // Without an answer the form is shown and the server's error code explains any refusal.
      else setEligibility({ status: "unknown" });
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void loadEligibility();
  }, [loadEligibility]);

  async function respond(invitation: OfficialTeamInvitation, response: "accept" | "decline") {
    setBusyInvite(invitation.id);
    setActionError(null);
    try {
      await respondToOfficialTeamInvitation(invitation.id, response);
      if (response === "accept") toast.show(fill(t.joinedTeam, { team: invitation.teamName }));
      await load();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setActionError(describeError(reason, copy, t.actionFailed).message);
    } finally {
      setBusyInvite(null);
    }
  }

  const closeDetail = useCallback(() => {
    setSelected(null);
    void load();
  }, [load]);
  useHardwareBack(selected !== null, closeDetail);

  if (selected) {
    return (
      <TeamDetail
        team={selected}
        invitations={invitations.filter((invitation) => invitation.teamId === selected.id && !invitation.incoming && invitation.status === "PENDING")}
        onClose={closeDetail}
        onChanged={load}
      />
    );
  }

  const myTeams = (teams ?? []).filter((team) => team.viewerStatus !== "NONE" && team.status !== "ARCHIVED");
  const otherTeams = (teams ?? []).filter((team) => team.viewerStatus === "NONE" && team.status !== "ARCHIVED");
  const incoming = invitations.filter((invitation) => invitation.incoming && invitation.status === "PENDING");
  const managed = myTeams.filter((team) => team.viewerStatus === "OWNER" || team.viewerStatus === "CAPTAIN");

  return (
    <Screen header={{ title: copy.ui.tabTeams }} keyboardAvoiding testID="teams-screen">
      <View style={styles.sections}>
        {actionError ? <Banner tone="error" locale={locale} message={actionError} onDismiss={() => setActionError(null)} /> : null}

        {incoming.length > 0 ? (
          <View style={styles.stack}>
            <SectionHeader title={t.invitations} />
            <RowGroup>
              {incoming.map((invitation) => (
                <ListRow
                  key={invitation.id}
                  title={fill(t.invitationFrom, { name: invitation.inviterUsername, team: invitation.teamName })}
                  subtitle={activityName(activities, invitation.activitySlug)}
                  trailing={
                    <View style={styles.row}>
                      <Button size="sm" variant="secondary" fullWidth={false} label={t.accept} accessibilityLabel={`${t.accept}, ${invitation.teamName}`} loading={busyInvite === invitation.id} onPress={() => void respond(invitation, "accept")} />
                      <Button size="sm" variant="tertiary" fullWidth={false} label={t.decline} accessibilityLabel={`${t.decline}, ${invitation.teamName}`} onPress={() => void respond(invitation, "decline")} />
                    </View>
                  }
                />
              ))}
            </RowGroup>
          </View>
        ) : null}

        <View style={styles.stack}>
          <SectionHeader title={t.myTeams} />
          {teams === null && !loadError ? (
            <LoadingState locale={locale} rows={2} />
          ) : myTeams.length === 0 ? (
            <EmptyState
              title={t.noTeamTitle}
              body={t.noTeamBody}
              action={
                me ? { label: fill(t.shareUsername, { username: me.username }), onPress: () => void Share.share({ message: `@${me.username}` }).catch(() => undefined) } : undefined
              }
              secondaryAction={{ label: t.findTeam, onPress: () => push({ name: "search" }) }}
              testID="teams-empty"
            />
          ) : null}
          <RowGroup>
            {myTeams.map((team) => (
              <TeamRow
                key={team.id}
                locale={locale}
                name={team.name}
                sport={{ slug: team.activitySlug, name: activityName(activities, team.activitySlug, team.activityName) }}
                memberCount={team.memberCount}
                status={team.status === "ACTIVE" ? "verified" : "pending"}
                role={roleLabel(team.viewerStatus, t)}
                onPress={() => setSelected(team)}
                testID={`my-team-${team.id}`}
              />
            ))}
            <ListRow singleLine title={t.teamMatches} leading={<Icon name="referee" size={iconSize.header} color={textColor.text} />} onPress={() => push({ name: "teamMatches" })} />
            <ListRow singleLine title={t.tournaments} leading={<Icon name="tournament" size={iconSize.header} color={textColor.text} />} onPress={() => push({ name: "tournaments" })} />
            <ListRow
              singleLine
              title={t.createTitle}
              leading={<Icon name="create" size={iconSize.header} color={textColor.text} />}
              onPress={() => setCreating((current) => !current)}
              testID="team-create-open"
            />
          </RowGroup>
        </View>

        {creating ? (
          <View style={styles.stack}>
            <SectionHeader title={t.createTitle} />
            <CreateTeam eligibility={eligibility} onCreated={(team) => {
              toast.show(t.created);
              setCreating(false);
              void load();
              void loadEligibility();
              setSelected(team);
            }} />
          </View>
        ) : null}

        <View style={styles.stack}>
          <SectionHeader title={t.browse} />
          <TextField
            label={t.searchLabel}
            locale={locale}
            optional
            value={query}
            onChangeText={setQuery}
            placeholder={t.searchPlaceholder}
            maxLength={100}
            showCounter="never"
            testID="teams-search"
          />
          <ChipRow
            options={[{ value: ALL, label: copy.search.sportAll }, ...activities.map((activity) => ({ value: activity.slug, label: activity.name }))]}
            selected={sportFilter}
            onToggle={(value) => setSportFilter(value === sportFilter ? ALL : value)}
            accessibilityLabel={copy.search.sportLabel}
            locale={locale}
          />
          {loadError ? (
            <ErrorState locale={locale} message={loadError} onRetry={() => void load()} />
          ) : teams === null ? (
            <LoadingState locale={locale} rows={3} />
          ) : otherTeams.length === 0 ? (
            <AppText color="textSecondary">{t.noTeamsFound}</AppText>
          ) : (
            <RowGroup>
              {otherTeams.map((team) => (
                <BrowseTeamRow key={team.id} team={team} />
              ))}
            </RowGroup>
          )}
        </View>

        <TeamAvailabilityPanel
          locale={locale}
          activitySlug={sportFilter || undefined}
          managedTeams={managed}
          onSessionExpired={onSessionExpired}
        />
      </View>
    </Screen>
  );
}

/** A team in the browse list; report sits behind its overflow button. */
function BrowseTeamRow({ team }: { team: OfficialTeam }) {
  const { locale, activities, onSessionExpired } = useApp();
  const [reporting, setReporting] = useState(false);
  return (
    <View>
      <TeamRow
        locale={locale}
        name={team.name}
        sport={{ slug: team.activitySlug, name: activityName(activities, team.activitySlug, team.activityName) }}
        memberCount={team.memberCount}
        status={team.status === "ACTIVE" ? "verified" : "pending"}
        onMore={() => setReporting((current) => !current)}
        testID={`team-${team.id}`}
      />
      <ReportButton locale={locale} targetType="TEAM" targetId={team.id} onSessionExpired={onSessionExpired} open={reporting} onOpenChange={setReporting} />
    </View>
  );
}

function roleLabel(status: OfficialTeam["viewerStatus"] | OfficialTeamMember["role"], t: ReturnType<typeof getCopy>["teamsUi"]): string | undefined {
  if (status === "OWNER") return t.roleOwner;
  if (status === "CAPTAIN") return t.roleCaptain;
  if (status === "MEMBER") return t.roleMember;
  return undefined;
}

/** What the user must do before they can create a team, one line per missing requirement. */
export function EligibilityExplanation({ eligibility }: { eligibility: TeamCreatorEligibility }) {
  const { locale, push } = useApp();
  const t = getCopy(locale).teamsUi;
  return (
    <View style={styles.stack} testID="team-eligibility">
      <AppText variant="bodyStrong">{t.notEligibleTitle}</AppText>
      {eligibility.reasons.includes("EMAIL_NOT_VERIFIED") ? (
        <InlineMessage tone="warning" message={t.reasonEmail} testID="team-eligibility-email" />
      ) : null}
      {eligibility.reasons.includes("TEAM_CREATOR_LICENCE_REQUIRED") ? (
        <InlineMessage tone="info" message={t.reasonLicence} testID="team-eligibility-licence" />
      ) : null}
      {eligibility.reasons.includes("NO_ACTIVITY_ON_PROFILE") ? (
        <View style={styles.stack}>
          <InlineMessage tone="info" message={t.reasonSport} testID="team-eligibility-sport" />
          <Button variant="secondary" fullWidth={false} label={t.addSport} onPress={() => push({ name: "profileSports" })} testID="team-eligibility-add-sport" />
        </View>
      ) : null}
    </View>
  );
}

function CreateTeam({ eligibility, onCreated }: { eligibility: Eligibility; onCreated: (team: OfficialTeam) => void }) {
  const { locale, activities, me, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.teamsUi;
  const sports =
    eligibility.status === "ready" && eligibility.value.activitySlugs.length > 0 ? eligibility.value.activitySlugs : (me?.activitySlugs ?? []);
  const [sport, setSport] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<{ sport?: string; name?: string; description?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [place, setPlace] = useState<LocationValue>({ countryCode: null, cityId: null, cityText: "", showFlag: false });
  const [recruiting, setRecruiting] = useState(false);

  // A shown error clears as soon as its field is corrected (not at the next submit).
  useEffect(() => {
    setFormError(null);
    setErrors((current) => {
      if (!current.sport && !current.name && !current.description) return current;
      const next: typeof current = {};
      if (current.sport && !(sport ?? sports[0])) next.sport = current.sport;
      if (current.name && name.trim().length < TEAM_NAME_MIN) next.name = current.name;
      if (current.description && description.trim().length > TEAM_DESCRIPTION_MAX) next.description = current.description;
      return next.sport === current.sport && next.name === current.name && next.description === current.description ? current : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sport, name, description]);

  if (eligibility.status === "loading") return <AppText color="textSecondary">{t.checkingEligibility}</AppText>;
  if (eligibility.status === "ready" && !eligibility.value.eligible) return <EligibilityExplanation eligibility={eligibility.value} />;

  const chosen = sport ?? sports[0] ?? null;

  const w = t.wizard;

  function goNext() {
    const next: typeof errors = {};
    if (step === 0 && !chosen) next.sport = copy.matchUi.sportRequired;
    if (step === 1) {
      if (name.trim().length < TEAM_NAME_MIN) next.name = t.nameShort;
      if (description.trim().length > TEAM_DESCRIPTION_MAX) next.description = copy.errors.fieldTooLong;
    }
    setErrors(next);
    if (Object.keys(next).length === 0) setStep((current) => Math.min(3, current + 1));
  }

  async function submit() {
    const next: typeof errors = {};
    if (!chosen) next.sport = copy.matchUi.sportRequired;
    if (name.trim().length < TEAM_NAME_MIN) next.name = t.nameShort;
    if (description.trim().length > TEAM_DESCRIPTION_MAX) next.description = copy.errors.fieldTooLong;
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0 || !chosen) return;
    setBusy(true);
    try {
      const team = await createOfficialTeam({
        activitySlug: chosen,
        name: name.trim(),
        description: description.trim(),
        ...(place.cityId ? { cityId: place.cityId } : {}),
        recruiting,
      });
      setName("");
      setDescription("");
      setStep(0);
      setRecruiting(false);
      onCreated(team);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) {
        onSessionExpired();
        return;
      }
      const described = describeError(reason, copy, t.createFailed);
      const code = reason instanceof ApiError ? reason.code : undefined;
      if (code === "TEAM_NAME_TAKEN") setErrors({ name: described.message });
      else if (described.fieldErrors.name || described.fieldErrors.description || described.fieldErrors.activitySlug) {
        setErrors({ name: described.fieldErrors.name, description: described.fieldErrors.description, sport: described.fieldErrors.activitySlug });
      } else setFormError(described.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.stack} testID="team-create-form">
      {formError ? <Banner tone="error" locale={locale} message={formError} testID="team-create-error" /> : null}
      {sports.length === 0 ? (
        <EligibilityExplanation eligibility={{ eligible: false, reasons: ["NO_ACTIVITY_ON_PROFILE"], activitySlugs: [] }} />
      ) : (
        <>
          <AppText variant="caption" color="textSecondary" testID="team-wizard-step">
            {w.step.replace("{n}", String(step + 1))} · {w.steps[step]}
          </AppText>
          {step === 0 ? (
            <>
          <View style={styles.field}>
            <AppText variant="label">{t.sportLabel}</AppText>
            <ChipRow
              options={sports.map((slug) => ({ value: slug, label: activityName(activities, slug) }))}
              selected={chosen ?? ""}
              onToggle={setSport}
              accessibilityLabel={t.sportLabel}
              locale={locale}
            />
            <AppText variant="caption" color={errors.sport ? "error" : "textSecondary"}>
              {errors.sport ?? t.sportHelper}
            </AppText>
          </View>
            </>
          ) : null}
          {step === 1 ? (
            <>
          <TextField
            label={t.nameLabel}
            locale={locale}
            value={name}
            onChangeText={setName}
            placeholder={t.namePlaceholder}
            helper={t.nameHelper}
            maxLength={TEAM_NAME_MAX}
            error={errors.name}
            testID="team-name"
          />
          <TextField
            label={t.descriptionLabel}
            locale={locale}
            optional
            multiline
            value={description}
            onChangeText={setDescription}
            helper={t.descriptionHelper}
            maxLength={TEAM_DESCRIPTION_MAX}
            showCounter="always"
            error={errors.description}
            testID="team-description"
          />
            </>
          ) : null}
          {step === 2 ? (
            <>
              <View style={styles.field}>
                <AppText variant="label">{w.cityLabel}</AppText>
                <LocationFields locale={locale} value={place} onChange={setPlace} />
              </View>
              <View style={styles.field}>
                <AppText variant="label">{w.recruitingLabel}</AppText>
                <ChipRow
                  options={[
                    { value: "yes", label: w.recruitingOn },
                    { value: "no", label: w.recruitingOff },
                  ]}
                  selected={recruiting ? "yes" : "no"}
                  onToggle={(value) => setRecruiting(value === "yes")}
                  accessibilityLabel={w.recruitingLabel}
                  locale={locale}
                />
                <AppText variant="caption" color="textSecondary">{w.recruitingHelper}</AppText>
              </View>
            </>
          ) : null}
          {step === 3 ? (
            <View style={styles.field} testID="team-wizard-review">
              <AppText variant="label">{w.reviewTitle}</AppText>
              <AppText>{name.trim()}</AppText>
              <AppText color="textSecondary">{chosen ? activityName(activities, chosen) : ""}</AppText>
              {description.trim() ? <AppText color="textSecondary">{description.trim()}</AppText> : null}
              <AppText color="textSecondary">{place.cityText || w.noCity}</AppText>
              <AppText color="textSecondary">{recruiting ? w.recruitingOn : w.recruitingOff}</AppText>
            </View>
          ) : null}
          {step < 3 ? (
            <Button label={w.next} onPress={goNext} testID="team-wizard-next" />
          ) : (
            <Button label={t.create} onPress={submit} loading={busy} loadingLabel={t.creating} testID="team-create-submit" />
          )}
          {step > 0 ? (
            <Button variant="secondary" label={w.back} onPress={() => setStep(step - 1)} testID="team-wizard-back" />
          ) : null}
        </>
      )}
    </View>
  );
}

function TeamDetail({
  team,
  invitations,
  onClose,
  onChanged,
}: {
  team: OfficialTeam;
  invitations: OfficialTeamInvitation[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const { locale, activities, me, push, onSessionExpired } = useApp();
  const copy = getCopy(locale);
  const t = copy.teamsUi;
  const toast = useToast();
  const [members, setMembers] = useState<OfficialTeamMember[] | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [pending, setPending] = useState(invitations);
  const [confirm, setConfirm] = useState<{ kind: "remove"; member: OfficialTeamMember } | { kind: "leave" } | { kind: "archive" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const manager = team.viewerStatus === "OWNER" || team.viewerStatus === "CAPTAIN";

  const loadMembers = useCallback(async () => {
    try {
      setMembers(await listOfficialTeamMembers(team.id));
      setRosterError(null);
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setRosterError(describeError(reason, getCopy(locale), getCopy(locale).teamsUi.rosterError).message);
    }
  }, [locale, onSessionExpired, team.id]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (reason) {
      if (reason instanceof SessionExpiredError) onSessionExpired();
      else setActionError(describeError(reason, copy, t.actionFailed).message);
    } finally {
      setBusy(false);
    }
  }

  const confirmText =
    confirm?.kind === "remove"
      ? { title: fill(t.removeTitle, { name: confirm.member.username, team: team.name }), body: t.removeBody, label: t.remove, loading: t.removing }
      : confirm?.kind === "leave"
        ? { title: fill(t.leaveTitle, { team: team.name }), body: t.leaveBody, label: t.leave, loading: t.leaving }
        : { title: fill(t.archiveTitle, { team: team.name }), body: t.archiveBody, label: t.archive, loading: t.archiving };

  function onConfirm() {
    if (!confirm) return;
    void run(async () => {
      if (confirm.kind === "remove") {
        await removeOfficialTeamMember(team.id, confirm.member.userId);
        toast.show(t.removed);
        setConfirm(null);
        await loadMembers();
        return;
      }
      if (confirm.kind === "leave") {
        await leaveOfficialTeam(team.id);
        toast.show(t.left);
      } else {
        await archiveOfficialTeam(team.id);
        toast.show(t.archived);
      }
      setConfirm(null);
      onClose();
    });
  }

  return (
    <Screen
      header={{ title: team.name, back: { onPress: onClose, accessibilityLabel: fill(copy.ui.backTo, { parent: copy.ui.tabTeams }) } }}
      bottom="safeArea"
      keyboardAvoiding
      testID="team-detail"
    >
      <View style={styles.sections}>
        <RowGroup>
          <TeamRow
            locale={locale}
            name={team.name}
            sport={{ slug: team.activitySlug, name: activityName(activities, team.activitySlug, team.activityName) }}
            memberCount={team.memberCount}
            status={team.status === "ACTIVE" ? "verified" : "pending"}
            role={roleLabel(team.viewerStatus, t)}
          />
        </RowGroup>
        {team.description ? <AppText>{team.description}</AppText> : null}
        {team.recruiting ? <AppText variant="caption" color="textSecondary" testID="team-recruiting">{t.wizard.recruitingBadge}</AppText> : null}
        {team.viewerStatus !== "NONE" ? (
          <Button
            variant="secondary"
            fullWidth={false}
            label={t.wizard.teamChat}
            onPress={() =>
              void openConversation({ kind: "TEAM", teamId: team.id })
                .then((conversation) => push({ name: "conversation", conversationId: conversation.id, title: conversation.title }))
                .catch(() => undefined)
            }
            testID="team-chat"
          />
        ) : null}
        {actionError ? <Banner tone="error" locale={locale} message={actionError} onDismiss={() => setActionError(null)} /> : null}

        <View style={styles.stack}>
          <SectionHeader title={t.roster} />
          {rosterError ? (
            <ErrorState locale={locale} message={rosterError} onRetry={() => void loadMembers()} />
          ) : members === null ? (
            <LoadingState locale={locale} rows={3} />
          ) : (
            <RowGroup>
              {members.map((member) => (
                <PlayerRow
                  key={member.userId}
                  locale={locale}
                  displayName={member.displayName}
                  username={member.username}
                  detail={roleLabel(member.role, t)}
                  onPress={member.userId === me?.id ? undefined : () => push({ name: "playerProfile", playerId: member.userId })}
                  testID={`team-member-${member.userId}`}
                  trailing={
                    manager && member.role !== "OWNER" && member.userId !== me?.id ? (
                      <Button variant="destructiveSecondary" size="sm" fullWidth={false} label={t.remove} accessibilityLabel={`${t.remove}, ${member.displayName}`} onPress={() => setConfirm({ kind: "remove", member })} />
                    ) : undefined
                  }
                />
              ))}
            </RowGroup>
          )}
        </View>

        {manager ? (
          <View style={styles.stack}>
            <SectionHeader title={t.inviteTitle} />
            <PlayerPicker
              locale={locale}
              activitySlug={team.activitySlug}
              actionLabel={t.invite}
              excludeIds={[...(members ?? []).map((member) => member.userId), ...pending.map((invitation) => invitation.inviteeUserId)]}
              onSessionExpired={onSessionExpired}
              onPick={async (player) => {
                try {
                  const invitation = await inviteToOfficialTeam(team.id, player.id);
                  setPending((current) => [...current, invitation]);
                  toast.show(fill(t.invited, { name: player.username }));
                } catch (reason) {
                  if (reason instanceof SessionExpiredError) onSessionExpired();
                  else setActionError(describeError(reason, copy, t.actionFailed).message);
                }
              }}
              testID="team-invite-picker"
            />
            {pending.length > 0 ? (
              <View style={styles.stack}>
                <AppText variant="label" color="textSecondary">
                  {t.pendingInvites}
                </AppText>
                <RowGroup>
                  {pending.map((invitation) => (
                    <ListRow
                      key={invitation.id}
                      singleLine
                      title={`@${invitation.inviteeUsername}`}
                      trailing={
                        <Button
                          variant="tertiary"
                          size="sm"
                          fullWidth={false}
                          label={t.cancelInvite}
                          accessibilityLabel={`${t.cancelInvite}, @${invitation.inviteeUsername}`}
                          onPress={() =>
                            void run(async () => {
                              await cancelOfficialTeamInvitation(invitation.id);
                              setPending((current) => current.filter((item) => item.id !== invitation.id));
                              toast.show(t.inviteCancelled);
                              await onChanged();
                            })
                          }
                        />
                      }
                    />
                  ))}
                </RowGroup>
              </View>
            ) : null}
          </View>
        ) : null}

        {team.viewerStatus === "OWNER" ? (
          <Button variant="destructiveSecondary" label={t.archive} onPress={() => setConfirm({ kind: "archive" })} testID="team-archive" />
        ) : team.viewerStatus !== "NONE" ? (
          <Button variant="destructiveSecondary" label={t.leave} onPress={() => setConfirm({ kind: "leave" })} testID="team-leave" />
        ) : null}
      </View>
      <ConfirmDialog
        visible={confirm !== null}
        title={confirmText.title}
        body={confirmText.body}
        confirmLabel={confirmText.label}
        cancelLabel={t.keep}
        destructive
        loading={busy}
        loadingLabel={confirmText.loading}
        onConfirm={onConfirm}
        onCancel={() => setConfirm(null)}
        testID="team-confirm"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space[6], paddingTop: space[2] },
  stack: { gap: space[3] },
  field: { gap: space[2] },
  row: { flexDirection: "row", gap: space[1] },
});
