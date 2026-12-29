///|
priv struct DxfSurvey {
  report : Report
  outlines : Array[Outline]
  labels : Map[(String, String), Int32]
  rooms : Map[(String, String), Array[Int32]]
  refs : Map[String, Int32]
  unit : String
  ignored : Int32
}

///|
/// One drawing can contain multiple floors, e.g. ROOMS$F2 and LABELS$F2.
/// A room ID comes from a layer suffix or an independent interior anchor.
/// Never derive the ground truth from the labels being checked.
fn load_dxf(
  text : String,
  layers : (String, String, String),
  unit : String,
) -> DxfSurvey raise InputError {
  let (units, entities) = dxf_sections(text)
  let declared = match units {
    -1 | 0 => ""
    4 => "mm"
    5 => "cm"
    6 => "m"
    _ => raise BadInput("DXF: expected mm, cm or m in INSUNITS")
  }
  if unit != "auto" && declared != "" && declared != unit {
    raise BadInput("DXF: selected unit conflicts with INSUNITS")
  }
  let used = if unit == "auto" { declared } else { unit }
  let scale = match used {
    "mm" => 0
    "cm" => 1
    "m" => 3
    _ => raise BadInput("DXF: missing units, choose mm, cm or m")
  }
  let (rl, al, ll) = (
    layers.0.trim().to_upper().to_owned(),
    layers.1.trim().to_upper().to_owned(),
    layers.2.trim().to_upper().to_owned(),
  )
  if rl == al ||
    rl == ll ||
    al == ll ||
    [rl, al, ll].any(s => s == "" || s.contains("$")) {
    raise BadInput("DXF: use three distinct nonempty layer names without $")
  }
  let outlines : Array[Outline] = []
  let tags : Array[(String, Int32)] = []
  let labels : Array[Label] = []
  let guides : Array[(Label, Int32)] = []
  let label_rows : Map[(String, String), Int32] = Map([])
  let mut ignored = 0
  for e in entities {
    let parts = e.get(8).split("$").map(v => v.trim().to_owned()).to_array()
    let kind = parts[0].to_upper()
    if (kind != rl && kind != al && kind != ll) || e.number(67) != 0 {
      ignored += 1
      continue
    }
    if parts.length() > 3 ||
      (kind != rl && parts.length() > 2) ||
      parts.any(s => s == "") {
      raise dxf_error(e.line, "invalid layer suffix")
    }
    let sheet = if parts.length() > 1 { parts[1] } else { "F1" }
    e.plane()
    if kind == rl {
      let id = if parts.length() == 3 { parts[2] } else { "" }
      // Temporary unique identifiers make the reference lookup independent of drawing order.
      outlines.push({ sheet, id: "@\{e.line}", vertices: e.ring(scale), })
      tags.push((id, e.line))
    } else {
      let label = e.annotation(sheet, scale)
      if kind == al {
        guides.push((label, e.line))
      } else {
        let key = (sheet, label.id)
        if label_rows.contains(key) {
          raise dxf_error(e.line, "duplicate label handle")
        }
        labels.push(label)
        label_rows[key] = e.line
      }
    }
  }
  if outlines.is_empty() {
    raise BadInput("DXF: no model-space room outlines on \{rl}")
  }
  let refs : Map[String, Int32] = Map([])
  let names : Map[String, String] = Map([])
  if !guides.is_empty() {
    let base = index_validated(outlines)
    for item in guides {
      let (guide, line) = item
      match base.check(guide.sheet, "?", guide.point) {
        Misplaced(key) => {
          if names.contains(key) {
            raise dxf_error(line, "multiple reference IDs in one outline")
          }
          names[key] = guide.claim
          refs[key] = line
        }
        _ =>
          raise dxf_error(
            line, "reference must lie strictly inside exactly one room",
          )
      }
    }
  }
  let room_rows : Map[(String, String), Array[Int32]] = Map([])
  let reference_lines : Map[String, Int32] = Map([])
  for i, outline in outlines {
    let (tag, line) = tags[i]
    let name = names.get_or_default(outline.id, "")
    if tag != "" && name != "" && tag != name {
      raise dxf_error(line, "conflicting reference and layer ID")
    }
    let id = if tag != "" { tag } else { name }
    if id == "" {
      raise dxf_error(line, "room ID required from \{al} or layer suffix")
    }
    let key = (outline.sheet, id)
    if room_rows.contains(key) {
      raise dxf_error(line, "duplicate room ID on floor")
    }
    room_rows[key] = [line]
    if refs.get(outline.id) is Some(ref_line) {
      reference_lines[line.to_string()] = ref_line
    }
    outlines[i] = { ..outline, id, }
  }
  let report = index_validated(outlines).audit(labels)
  {
    report,
    outlines,
    labels: label_rows,
    rooms: room_rows,
    refs: reference_lines,
    unit: used,
    ignored,
  }
}

///|
/// Check a text DXF. Layers are (outline, reference room ID, observed label).
/// Set unit to "mm", "cm" or "m" for a drawing without INSUNITS.
/// Reject unsupported entities on selected layers instead of dropping them.
pub fn audit_dxf(
  text : String,
  layers~ : (String, String, String) = ("ROOMS", "ROOM_IDS", "LABELS"),
  unit~ : String = "auto",
) -> Report raise InputError {
  load_dxf(text, layers, unit).report
}

///|
/// DXF source numbers point to the physical group-0 line of each entity.
/// The dxf metadata distinguishes this convention from logical CSV records.
pub fn audit_dxf_json(
  text : String,
  layers~ : (String, String, String) = ("ROOMS", "ROOM_IDS", "LABELS"),
  unit~ : String = "auto",
  include_outlines~ : Bool = false,
) -> String {
  let json : Json = try {
    let s = load_dxf(text, layers, unit)
    let fields = report_fields(
      s.report,
      s.outlines,
      s.labels,
      s.rooms,
      include_outlines,
    )
    fields["dxf"] = {
      "source_kind": "entity_line",
      "drawing_unit": Json(s.unit),
      "ignored_entities": Json(s.ignored),
      "reference_lines": Json(s.refs),
      "layers": Json([layers.0, layers.1, layers.2]),
    }
    Json::object(fields)
  } catch {
    BadInput(message) => { "ok": false, "error": Json(message) }
  }
  json.stringify()
}
