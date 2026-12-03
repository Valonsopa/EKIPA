package app.ekipa.api.tournament;

import java.util.List;

public record GroupStandingsResponse(String label, List<StandingRowResponse> rows) {
}
