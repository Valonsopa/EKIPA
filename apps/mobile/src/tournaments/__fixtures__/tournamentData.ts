import type { GroupStandings, Tournament, TournamentFixture } from "../../api";

/** Test data shaped like GET /v1/tournaments/{id}. Team names are data, not user interface text. */
export function fixture(overrides: Partial<TournamentFixture> & Pick<TournamentFixture, "id">): TournamentFixture {
  return {
    stage: "KNOCKOUT",
    groupLabel: null,
    round: 1,
    slot: 1,
    homeTeamId: null,
    homeTeamName: null,
    awayTeamId: null,
    awayTeamName: null,
    status: "WAITING",
    homeScore: null,
    awayScore: null,
    winnerTeamId: null,
    refereeUserId: null,
    refereeUsername: null,
    result: null,
    viewerRoles: [],
    ...overrides,
  };
}

/**
 * Five teams, a bracket of eight: seeds 1-3 (Alpha, Bravo, Charlie) have byes, Echo beat Delta 3-1, so the first
 * round is complete. Bravo beat Charlie 2-0 in the second round; Alpha v Echo is ready (its score is disputed);
 * the final waits for that winner.
 */
export const knockoutFixtures: TournamentFixture[] = [
  fixture({ id: "r1s1", round: 1, slot: 1, status: "BYE", homeTeamId: "alpha", homeTeamName: "Alpha", winnerTeamId: "alpha" }),
  fixture({
    id: "r1s2",
    round: 1,
    slot: 2,
    status: "COMPLETED",
    homeTeamId: "delta",
    homeTeamName: "Delta",
    awayTeamId: "echo",
    awayTeamName: "Echo",
    homeScore: 1,
    awayScore: 3,
    winnerTeamId: "echo",
    result: {
      id: "res-1",
      status: "VERIFIED",
      homeScore: 1,
      awayScore: 3,
      submittedByUserId: "ref",
      verifiedByUserId: "ref",
      verifiedAt: "2026-12-01T18:00:00Z",
      dispute: null,
    },
  }),
  fixture({ id: "r1s3", round: 1, slot: 3, status: "BYE", homeTeamId: "bravo", homeTeamName: "Bravo", winnerTeamId: "bravo" }),
  fixture({ id: "r1s4", round: 1, slot: 4, status: "BYE", homeTeamId: "charlie", homeTeamName: "Charlie", winnerTeamId: "charlie" }),
  fixture({
    id: "r2s1",
    round: 2,
    slot: 1,
    status: "READY",
    homeTeamId: "alpha",
    homeTeamName: "Alpha",
    awayTeamId: "echo",
    awayTeamName: "Echo",
    result: {
      id: "res-2",
      status: "DISPUTED",
      homeScore: 2,
      awayScore: 0,
      submittedByUserId: "alpha-owner",
      verifiedByUserId: null,
      verifiedAt: null,
      dispute: {
        id: "dis-1",
        status: "OPEN",
        reason: "Wrong score",
        openedByUserId: "echo-owner",
        reviewerUserId: null,
        resolutionNote: null,
        openedAt: "2026-12-02T18:00:00Z",
        closedAt: null,
      },
    },
  }),
  fixture({
    id: "r2s2",
    round: 2,
    slot: 2,
    status: "COMPLETED",
    homeTeamId: "bravo",
    homeTeamName: "Bravo",
    awayTeamId: "charlie",
    awayTeamName: "Charlie",
    homeScore: 2,
    awayScore: 0,
    winnerTeamId: "bravo",
  }),
  // Listed out of order on purpose: the bracket sorts by round and slot.
  fixture({ id: "r3s1", round: 3, slot: 1, status: "WAITING", awayTeamId: "bravo", awayTeamName: "Bravo" }),
];

export const groupFixtures: TournamentFixture[] = [
  fixture({
    id: "gA1",
    stage: "GROUP",
    groupLabel: "A",
    status: "COMPLETED",
    homeTeamId: "alpha",
    homeTeamName: "Alpha",
    awayTeamId: "delta",
    awayTeamName: "Delta",
    homeScore: 2,
    awayScore: 0,
    winnerTeamId: "alpha",
  }),
  fixture({
    id: "gB1",
    stage: "GROUP",
    groupLabel: "B",
    status: "READY",
    homeTeamId: "bravo",
    homeTeamName: "Bravo",
    awayTeamId: "echo",
    awayTeamName: "Echo",
    viewerRoles: ["HOME_MANAGER"],
  }),
];

export const standings: GroupStandings[] = [
  {
    label: "A",
    rows: [
      { position: 1, teamId: "alpha", teamName: "Alpha", seed: 1, played: 2, won: 2, drawn: 0, lost: 0, goalsFor: 5, goalsAgainst: 1, goalDifference: 4, points: 6, qualifies: true },
      { position: 2, teamId: "charlie", teamName: "Charlie", seed: 4, played: 2, won: 0, drawn: 1, lost: 1, goalsFor: 1, goalsAgainst: 2, goalDifference: -1, points: 1, qualifies: true },
      { position: 3, teamId: "delta", teamName: "Delta", seed: 5, played: 2, won: 0, drawn: 1, lost: 1, goalsFor: 1, goalsAgainst: 4, goalDifference: -3, points: 1, qualifies: false },
    ],
  },
  {
    label: "B",
    rows: [
      { position: 1, teamId: "bravo", teamName: "Bravo", seed: 2, played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 1, goalsAgainst: 0, goalDifference: 1, points: 3, qualifies: true },
      { position: 2, teamId: "echo", teamName: "Echo", seed: 3, played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 0, goalsAgainst: 1, goalDifference: -1, points: 0, qualifies: true },
    ],
  },
];

export function tournament(overrides: Partial<Tournament> = {}): Tournament {
  return {
    id: "cup-1",
    activitySlug: "football",
    name: "Skopje Cup",
    format: "GROUPS_KNOCKOUT",
    groupCount: 2,
    advancePerGroup: 2,
    status: "KNOCKOUT",
    organiserUserId: "org",
    organiserUsername: "organiser",
    championTeamId: null,
    championTeamName: null,
    viewerRoles: [],
    teams: [
      { teamId: "alpha", name: "Alpha", seed: 1, groupLabel: "A", rating: 1032 },
      { teamId: "bravo", name: "Bravo", seed: 2, groupLabel: "B", rating: 1016 },
    ],
    groups: standings,
    fixtures: [...groupFixtures, ...knockoutFixtures],
    createdAt: "2026-11-30T10:00:00Z",
    ...overrides,
  };
}
