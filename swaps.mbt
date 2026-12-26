///|
#derive(Eq, Debug, ToJson)
pub(all) struct Swap {
  sheet : String
  first_label : String
  second_label : String
}

///|
/// A hint, never an automatic repair. Ignore ambiguous wall and outside
/// labels and suppress the hint if a second interior label competes at
/// either end. Keys include the sheet even when a room ID is reused.
pub fn Report::possible_swaps(self : Report) -> Array[Swap] {
  let source : Map[(String, String), Array[Decision]] = Map([])
  let target : Map[(String, String), Int32] = Map([])
  for d in self.decisions {
    let room = match d.finding {
      Matched => d.label.claim
      Misplaced(id) => id
      _ => continue
    }
    let key = (d.label.sheet, room)
    target[key] = target.get_or_default(key, 0) + 1
    source.get_or_init((d.label.sheet, d.label.claim), () => []).push(d)
  }
  let result : Array[Swap] = []
  for key, from in source {
    guard from is [a] else { continue }
    guard a.finding is Misplaced(other) else { continue }
    let (sheet, room) = key
    let reverse = (sheet, other)
    if room >= other ||
      target.get(key) != Some(1) ||
      target.get(reverse) != Some(1) {
      continue
    }
    guard source.get(reverse) is Some([b]) else { continue }
    if b.finding == Misplaced(room) {
      result.push({ sheet, first_label: a.label.id, second_label: b.label.id, })
    }
  }
  result.sort_by_key(s => (s.sheet, s.first_label, s.second_label))
  result
}

///|
test "hints are insensitive to input order and cannot override competitors" {
  let rooms = "sheet,room,x1_mm,y1_mm,x2_mm,y2_mm\nA,1,0,0,5,5\nA,2,5,0,10,5"
  let labels = "label_id,sheet,claimed_room,x_mm,y_mm\nY,A,2,1,1\nX,A,1,9,1"
  let report = audit_csv(rooms, labels + "\nZ,A,2,5,1")
  assert_true(
    report.possible_swaps() ==
    [{ sheet: "A", first_label: "X", second_label: "Y", }],
  )
  for extra in ["\nZ,A,1,1,2", "\nZ,A,9,1,2", "\nZ,A,1,8,2"] {
    assert_true(audit_csv(rooms, labels + extra).possible_swaps().is_empty())
  }
  let other = "label_id,sheet,claimed_room,x_mm,y_mm\nY,B,2,1,1\nX,A,1,9,1"
  assert_true(
    audit_csv(rooms + "\nB,1,0,0,5,5", other).possible_swaps().is_empty(),
  )
}
