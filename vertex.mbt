///|
let vertex_header : Array[String] = ["sheet", "room", "vertex", "x_mm", "y_mm"]

///|
/// Keep record numbers so diagnostics survive sorting an interleaved survey.
priv struct Corner {
  seq : Int32
  point : (Int32, Int32)
  record : Int32
}

///|
fn vertex_rooms(data : Array[Array[String]]) -> Array[Outline] raise InputError {
  if data.length() == 1 {
    raise BadInput("rooms: at least one outline required")
  }
  let groups : Map[(String, String), Array[Corner]] = Map([])
  for i in 1..<data.length() {
    let row = data[i]
    let at = "rooms: record \{i+1}"
    let seq = integer(row[2], at, "vertex")
    let x = integer(row[3], at, "x_mm")
    let y = integer(row[4], at, "y_mm")
    groups
    .get_or_init((row[0], row[1]), () => [])
    .push({ seq, point: (x, y), record: i + 1, })
  }
  let outlines : Array[Outline] = []
  for key, corners in groups {
    corners.sort_by_key(c => c.seq)
    for i, c in corners {
      if i + 1 != c.seq {
        raise BadInput("rooms: record \{c.record}: expected vertex \{i+1}")
      }
    }
    let vertices = corners.map(c => c.point)
    if !simple(vertices) {
      raise BadInput(
        "rooms: outline starting at record \{corners[0].record} is not a simple polygon",
      )
    }
    outlines.push({ sheet: key.0, id: key.1, vertices, })
  }
  outlines
}

///|
test "shuffled corner observations on different floors" {
  let csv = vertex_header.join(",") +
    "\nA,1,3,6,8\nA,1,1,0,0\nB,1,1,0,0\nA,1,2,6,0\nB,1,3,0,8\nB,1,2,6,0"
  let shapes = read_rooms(csv)
  assert_true(check(shapes, "A", "1", (5, 5)) == Matched)
  assert_true(check(shapes, "B", "1", (5, 5)) == Outside)
}

///|
test "a missing, repeated or crossing corner invalidates the whole survey" {
  let h = vertex_header.join(",") + "\nA,1,1,0,0\nA,1,2,4,4\n"
  for tail in ["A,1,1,0,4", "A,1,4,0,4", "A,1,3,0,4\nA,1,4,4,0"] {
    let bad = try {
      ignore(read_rooms(h + tail))
      false
    } catch {
      _ => true
    }
    assert_true(bad)
  }
}
