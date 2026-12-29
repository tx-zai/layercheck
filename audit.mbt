///|
#derive(Eq, Debug, ToJson)
pub(all) struct Label {
  sheet : String
  id : String
  claim : String
  point : (Int32, Int32)
}

///|
#derive(Eq, Debug)
pub(all) struct Decision {
  label : Label
  finding : Finding
  known_room : Bool
  claim_count : Int32
}

///|
#derive(Eq, Debug, ToJson)
pub(all) struct RoomKey {
  sheet : String
  room : String
}

///|
#derive(Eq, Debug)
pub(all) struct Report {
  decisions : Array[Decision]
  unclaimed : Array[RoomKey]
}

///|
/// Text coverage and geometric placement are independent. A room whose
/// only label lies outside the plan is still claimed by that label.
pub fn Plan::audit(
  self : Plan,
  labels : Array[Label],
) -> Report raise InputError {
  let ids : Map[(String, String), Bool] = Map([])
  for index, label in labels {
    let id = (label.sheet, label.id)
    if label.id.trim().is_empty() ||
      label.claim.trim().is_empty() ||
      label.sheet.trim().is_empty() ||
      !in_range(label.point) {
      raise BadInput("label \{index+1}: empty name or coordinate outside range")
    }
    if ids.contains(id) {
      raise BadInput("label \{index+1}: repeated label ID on same sheet")
    }
    ids[id] = true
  }
  self.audit_validated(labels)
}

///|
/// CSV decoding already validates names, coordinates and unique IDs
/// while indexing source rows. Public in-memory callers go through audit.
fn Plan::audit_validated(self : Plan, labels : Array[Label]) -> Report {
  let counts : Map[(String, String), Int32] = Map([])
  for label in labels {
    let key = (label.sheet, label.claim)
    counts[key] = counts.get_or_default(key, 0) + 1
  }
  let decisions : Array[Decision] = []
  for label in labels {
    let known_room = match self.sheets.get(label.sheet) {
      Some(rooms) => rooms.contains(label.claim)
      None => false
    }
    decisions.push({
      label,
      finding: self.check(label.sheet, label.claim, label.point),
      known_room,
      claim_count: counts[(label.sheet, label.claim)],
    })
  }
  let unclaimed : Array[RoomKey] = []
  for sheet, rooms in self.sheets {
    for room in rooms.keys() {
      if !counts.contains((sheet, room)) {
        unclaimed.push({ sheet, room, })
      }
    }
  }
  unclaimed.sort_by_key(key => (key.sheet, key.room))
  { decisions, unclaimed, }
}

///|
/// Number of label rows requiring attention. Count a row only once.
pub fn Report::review_count(self : Report) -> Int32 {
  let mut n = 0
  for d in self.decisions {
    if d.finding != Matched || d.claim_count > 1 || !d.known_room {
      n += 1
    }
  }
  n
}
