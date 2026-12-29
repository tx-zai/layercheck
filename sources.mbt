///|
/// Original logical CSV record numbers, including the header as record 1.
/// The in-memory Plan API has no input files and never invents record numbers.
pub struct CsvAudit {
  report : Report
  priv labels : Map[(String, String), Int32]
  priv rooms : Map[(String, String), Array[Int32]]
}

///|
/// Return the original position even if the decisions were reordered.
pub fn CsvAudit::label_record(
  self : CsvAudit,
  sheet : String,
  id : String,
) -> Int32? {
  self.labels.get((sheet, id))
}

///|
/// Return a copy in file order, independent of the polygon vertex order.
pub fn CsvAudit::room_records(
  self : CsvAudit,
  sheet : String,
  room : String,
) -> Array[Int32] {
  match self.rooms.get((sheet, room)) {
    Some(numbers) => numbers.copy()
    None => []
  }
}

///|
/// Like audit_csv, retaining an index back to the original inputs.
pub fn audit_csv_with_sources(
  rooms : String,
  labels : String,
) -> CsvAudit raise InputError {
  let (audit, _) = load_csv_audit(rooms, labels)
  audit
}

///|
/// Reuse the parsed outlines for the viewer. Index the original room rows,
/// not the grouped outlines or the sequence-sorted vertices.
fn load_csv_audit(
  rooms : String,
  labels : String,
) -> (CsvAudit, Array[Outline]) raise InputError {
  let rows = records(rooms, "rooms")
  let outlines = parse_room_rows(rows)
  // parse_room_rows already checks rectangle extents, vertex sequence,
  // simple rings and uniqueness. Avoid repeating the quadratic ring scan.
  let plan = index_validated(outlines)
  let room_index : Map[(String, String), Array[Int32]] = Map([])
  for i in 1..<rows.length() {
    let row = rows[i]
    room_index.get_or_init((row[0], row[1]), () => []).push(i + 1)
  }
  let label_index : Map[(String, String), Int32] = Map([])
  let report = plan.audit_validated(parse_label_rows(labels, label_index))
  ({ report, labels: label_index, rooms: room_index, }, outlines)
}

///|
fn index_validated(outlines : Array[Outline]) -> Plan {
  let sheets : Map[String, Map[String, Region]] = Map([])
  for outline in outlines {
    insert_valid_outline(sheets, outline)
  }
  index_sheets(sheets)
}
