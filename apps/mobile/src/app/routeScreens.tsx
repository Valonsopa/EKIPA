/**
 * Route wrappers for screens that take their dependencies as props (so their tests can render them alone):
 * they read the shared app state and pass it in.
 */
import { VenueSearchScreen } from "../explore/VenueSearchScreen";
import { CasualSquadScreen } from "../squads/CasualSquadScreen";
import { TeamMatchScreen } from "../teams/TeamMatchScreen";
import { TournamentScreen } from "../tournaments/TournamentScreen";
import { useApp } from "./AppContext";
import { useBack } from "./navigation";

export function VenuesRoute() {
  const { locale, activities, city, push, onSessionExpired } = useApp();
  return (
    <VenueSearchScreen
      locale={locale}
      activities={activities}
      back={useBack()}
      onSessionExpired={onSessionExpired}
      initialCity={city}
      onCreateWithoutVenue={() => push({ name: "matchCreate" })}
      onCreateMatch={(venue) => push({ name: "matchCreate", venue: { id: venue.id, name: venue.name, city: venue.city } })}
    />
  );
}

export function SquadsRoute() {
  const { locale, activities, me, back, onSessionExpired } = useApp();
  const backLabel = useBack().accessibilityLabel;
  return (
    <CasualSquadScreen
      locale={locale}
      activities={[...activities]}
      selectedActivitySlugs={me?.activitySlugs ?? []}
      onClose={back}
      backLabel={backLabel}
      onSessionExpired={onSessionExpired}
    />
  );
}

export function TeamMatchesRoute() {
  const { locale, back, onSessionExpired } = useApp();
  const backLabel = useBack().accessibilityLabel;
  return <TeamMatchScreen locale={locale} onClose={back} backLabel={backLabel} onSessionExpired={onSessionExpired} />;
}

export function TournamentsRoute() {
  const { locale, activities, me, back, onSessionExpired } = useApp();
  const backLabel = useBack().accessibilityLabel;
  return (
    <TournamentScreen
      locale={locale}
      activities={[...activities]}
      selectedActivitySlugs={me?.activitySlugs ?? []}
      onClose={back}
      backLabel={backLabel}
      onSessionExpired={onSessionExpired}
    />
  );
}
