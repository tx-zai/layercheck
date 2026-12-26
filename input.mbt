///|
let box_header : Array[String] = [
  "sheet", "room", "x1_mm", "y1_mm", "x2_mm", "y2_mm",
]

///|
let label_header : Array[String] = [
  "label_id", "sheet", "claimed_room", "x_mm", "y_mm",
]

///|
fn records(
  text : String,
  source : String,
) -> Array[Array[String]] raise InputError {
  let data = parse_csv(text) catch {
    BadInput(message) => raise BadInput("\{source}: \{message}")
  }
  if data.is_empty() {
    raise BadInput("\{source}: header required")
  }
  for i, row in data {
    if row.length() != data[0].length() {
      raise BadInput("\{source}: record \{i+1}: wrong number of fields")
    }
    for k, v in row {
      if v.trim().is_empty() {
        raise BadInput("\{source}: record \{i+1}: empty field \{k+1}")
      }
    }
  }
  data
}

///|
/// Reject decimals, exponents, thousands separators and overflowing
/// spreadsheet values before multiplication. IDs never use this parser.
fn integer(
  value : String,
  row : String,
  field : String,
) -> Int32 raise InputError {
  let mut result = 0
  let mut first = true
  let mut negative = false
  let mut digits = false
  for c in value {
    if first && c == '-' {
      negative = true
      first = false
      continue
    }
    first = false
    let d = c.to_int() - '0'.to_int()
    if d < 0 || d > 9 || result > 100000000 || (result == 100000000 && d > 0) {
      raise BadInput("\{row}: invalid integer or out of range in \{field}")
    }
    digits = true
    result = result * 10 + d
  }
  if !digits {
    raise BadInput("\{row}: missing digits in \{field}")
  }
  if negative {
    -result
  } else {
    result
  }
}

///|
/// Load non-empty rectangle or vertex records and reject invalid outlines.
pub fn read_rooms(text : String) -> Array[Outline] raise InputError {
  parse_room_rows(records(text, "rooms"))
}

///|
fn parse_room_rows(
  data : Array[Array[String]],
) -> Array[Outline] raise InputError {
  if data[0] == vertex_header {
    return vertex_rooms(data)
  }
  if data[0] != box_header {
    raise BadInput("rooms: unexpected header")
  }
  if data.length() == 1 {
    raise BadInput("rooms: at least one room required")
  }
  let seen : Map[(String, String), Int32] = Map([])
  let rooms : Array[Outline] = []
  for i in 1..<data.length() {
    let row = data[i]
    let at = "rooms: record \{i+1}"
    let key = (row[0], row[1])
    if seen.get(key) is Some(previous) {
      raise BadInput(
        "\{at}: duplicate room on sheet (first at record \{previous})",
      )
    }
    seen[key] = i + 1
    let x = integer(row[2], at, box_header[2])
    let y = integer(row[3], at, box_header[3])
    let x2 = integer(row[4], at, box_header[4])
    let y2 = integer(row[5], at, box_header[5])
    if x >= x2 || y >= y2 {
      raise BadInput("\{at}: require x1 < x2 and y1 < y2")
    }
    rooms.push({
      sheet: row[0],
      id: row[1],
      vertices: [(x, y), (x2, y), (x2, y2), (x, y2)],
    })
  }
  rooms
}

///|
/// Decode one row per label. An empty survey still needs a header.
pub fn read_labels(text : String) -> Array[Label] raise InputError {
  parse_label_rows(text, Map([]))
}

///|
fn parse_label_rows(
  text : String,
  sources : Map[(String, String), Int32],
) -> Array[Label] raise InputError {
  let data = records(text, "labels")
  if data[0] != label_header {
    raise BadInput("labels: unexpected header")
  }
  let labels : Array[Label] = []
  for i in 1..<data.length() {
    let row = data[i]
    let at = "labels: record \{i+1}"
    let key = (row[1], row[0])
    if sources.get(key) is Some(previous) {
      raise BadInput(
        "\{at}: repeated label ID on same sheet (first at record \{previous})",
      )
    }
    sources[key] = i + 1
    let x = integer(row[3], at, label_header[3])
    let y = integer(row[4], at, label_header[4])
    labels.push({ id: row[0], sheet: row[1], claim: row[2], point: (x, y), })
  }
  labels
}

///|
/// Check both tables. An input error aborts the whole survey.
pub fn audit_csv(rooms : String, labels : String) -> Report raise InputError {
  audit_csv_with_sources(rooms, labels).report
}

///|
test "audit quoted sheet names in a complete spreadsheet pair" {
  let report = audit_csv(
    box_header.join(",") + "\n\"楼,1\",001,-30,-50,1,1",
    label_header.join(",") + "\nA,\"楼,1\",001,0,0",
  )
  assert_true(report.review_count() == 0 && report.unclaimed.is_empty())
  assert_true(report.decisions[0].label.claim == "001")
}

///|
test "bad records never become zeros and no record is skipped" {
  let h = box_header.join(",") + "\n"
  for
    input in [
      "",
      h,
      "a,b",
      h + "S,1,0,0,4",
      h + "S,1,0,0,0,5",
      h + "S,,0,0,6,8",
      h + "S,1,0,0,1,1\nS,1,1,1,2,2",
    ] {
    let bad = try {
      ignore(read_rooms(input))
      false
    } catch {
      _ => true
    }
    assert_true(bad)
  }
  for v in ["-", "3.6", " 1", "+1", "1e3", "1000000001", "-1234567890123456789"] {
    let bad = try {
      ignore(integer(v, "r", "x"))
      false
    } catch {
      _ => true
    }
    assert_true(bad)
  }
  assert_true(integer("-1000000000", "r", "x") == -1000000000)
  assert_true(integer("1000000000", "r", "x") == 1000000000)
}
