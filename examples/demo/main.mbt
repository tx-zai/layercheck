///|
/// Two IDs match the room inventory, but the coordinates are reversed.
/// This is a separate consumer of the library's public interface.
fn demo() -> String raise @layercheck.InputError {
  let rooms =
    #|sheet,room,x1_mm,y1_mm,x2_mm,y2_mm
    #|F1,001,0,0,4000,3000
    #|F1,002,4000,0,8000,3000
  let input =
    #|label_id,sheet,claimed_room,x_mm,y_mm
    #|A,F1,001,6000,1500
    #|B,F1,002,2000,1500
  let fixed =
    #|label_id,sheet,claimed_room,x_mm,y_mm
    #|A,F1,001,2000,1500
    #|B,F1,002,6000,1500
  let audit = @layercheck.audit_csv_with_sources(rooms, input)
  let lines : Array[String] = []
  for d in audit.report.decisions {
    let label = d.label
    if d.finding is Misplaced(room) {
      if audit.label_record(label.sheet, label.id) is Some(row) {
        lines.push(
          "labels #\{row}: \{label.id} claims \{label.claim}, inside \{room}",
        )
      }
    }
  }
  let corrected = @layercheck.audit_csv(rooms, fixed)
  lines.push("possible swaps: \{audit.report.possible_swaps().length()}")
  lines.push(
    "review before / after: \{audit.report.review_count()} / \{corrected.review_count()}",
  )
  lines.join("\n")
}

///|
fn main {
  let result = demo() catch { @layercheck.BadInput(message) => abort(message) }
  println(result)
}

///|
test "the demo uses the original two source records and clears after correction" {
  let expected =
    #|labels #2: A claims 001, inside 002
    #|labels #3: B claims 002, inside 001
    #|possible swaps: 1
    #|review before / after: 2 / 0
  assert_true(demo() == expected)
}
