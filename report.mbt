///|
fn Decision::to_json(self : Decision, source_record : Int32) -> Json {
  let (status, candidates) = match self.finding {
    Matched => ("matched", [self.label.claim])
    Misplaced(room) => ("misplaced", [room])
    Overlap(rooms) => ("overlap", rooms)
    Boundary(rooms) => ("boundary", rooms)
    Outside => ("outside", [])
    InvalidInput => ("invalid", [])
  }
  {
    "source_record": Json(source_record),
    "label_id": Json(self.label.id),
    "sheet": Json(self.label.sheet),
    "claimed_room": Json(self.label.claim),
    "x_mm": Json(self.label.point.0),
    "y_mm": Json(self.label.point.1),
    "status": Json(status),
    "candidates": Json(candidates),
    "known_room": Json(self.known_room),
    "claim_count": Json(self.claim_count),
  }
}

///|
/// A stable, non-throwing wire format for JavaScript callers.
pub fn audit_json(
  rooms : String,
  labels : String,
  include_outlines~ : Bool = false,
) -> String {
  let json : Json = try {
    let (audit, outlines) = load_csv_audit(rooms, labels)
    let report = audit.report
    let decisions = report.decisions.map(d => {
      d.to_json(audit.labels[(d.label.sheet, d.label.id)])
    })
    let room_sources : Array[Json] = []
    for key, rows in audit.rooms {
      room_sources.push({
        "sheet": Json(key.0),
        "room": Json(key.1),
        "source_records": Json(rows),
      })
    }
    let fields : Map[String, Json] = {
      "ok": true,
      "review_count": Json(report.review_count()),
      "unclaimed": Json(report.unclaimed),
      "possible_swaps": Json(report.possible_swaps()),
      "decisions": Json(decisions),
      "room_sources": Json(room_sources),
    }
    if include_outlines {
      fields["outlines"] = Json(outlines)
    }
    Json::object(fields)
  } catch {
    BadInput(message) => { "ok": false, "error": Json(message) }
  }
  json.stringify()
}

///|
test "invalid input produces one JSON error with no partial results" {
  let json = @json.parse(audit_json("bad input", "bad input"))
  assert_true(json == { "ok": false, "error": "rooms: unexpected header" })
}
