///|
/// A code/value pair, with the 1-based physical line of the group code.
priv struct DxfTag {
  code : Int32
  value : String
  line : Int32
}

///|
priv struct DxfEntity {
  kind : String
  line : Int32
  tags : Array[DxfTag]
}

///|
fn dxf_error(line : Int32, message : String) -> InputError {
  BadInput("DXF line \{line}: \{message}")
}

///|
/// A signed decimal times 10^scale. Never round a point onto or off a wall.
/// Support decimal and exponential notation, including leading zeroes.
fn scaled_number(
  s : String,
  scale : Int32,
  line : Int32,
) -> Int32 raise InputError {
  let bad = dxf_error(
    line,
    "expected an exact integer after scaling, within +/-1000000000: \{s}",
  )
  let digits : Array[Int32] = []
  let mut sign = 1
  let mut dot = false
  let mut power = scale
  let mut exp = false
  let mut exp_sign = 1
  let mut exp_digits = 0
  let mut exponent = 0
  let mut allow_sign = true
  for c in s {
    if allow_sign && (c == '+' || c == '-') {
      if c == '-' {
        if exp {
          exp_sign = -1
        } else {
          sign = -1
        }
      }
      allow_sign = false
      continue
    }
    allow_sign = false
    if !exp && c == '.' && !dot {
      dot = true
    } else if !exp && (c == 'e' || c == 'E') {
      exp = true
      allow_sign = true
    } else if c >= '0' && c <= '9' {
      let d = c.to_int() - 48
      if exp {
        if exponent > 1000 {
          raise bad
        }
        exponent = exponent * 10 + d
        exp_digits += 1
      } else {
        digits.push(d)
        if dot {
          power -= 1
        }
      }
    } else {
      raise bad
    }
  }
  if digits.is_empty() || (exp && exp_digits == 0) {
    raise bad
  }
  power += exponent * exp_sign
  let mut v = 0
  for i, d in digits {
    if i >= digits.length() + power {
      if d != 0 {
        raise bad
      }
    } else {
      if v > 100000000 || (v == 100000000 && d != 0) {
        raise bad
      }
      v = v * 10 + d
    }
  }
  if v == 0 {
    return 0
  }
  while power > 0 {
    if v > 100000000 {
      raise bad
    }
    v *= 10
    power -= 1
  }
  v * sign
}

///|
fn DxfEntity::get(
  self : DxfEntity,
  code : Int32,
  default~ : String = "",
) -> String raise InputError {
  let mut result = default
  let mut found = false
  for t in self.tags {
    if t.code == code {
      if found {
        raise dxf_error(t.line, "duplicate group \{code}")
      }
      result = t.value
      found = true
    }
  }
  result
}

///|
fn DxfEntity::number(
  self : DxfEntity,
  code : Int32,
  scale~ : Int32 = 0,
  default~ : String = "0",
) -> Int32 raise InputError {
  let value = self.get(code, default~)
  if value.is_empty() {
    raise dxf_error(self.line, "missing coordinate or group \{code}")
  }
  scaled_number(value, scale, self.line)
}

///|
fn dxf_sections(text : String) -> (Int32, Array[DxfEntity]) raise InputError {
  if text.contains_char('\u0000') {
    raise BadInput("DXF: binary input is not supported")
  }
  let lines = text.trim_start(chars="\uFEFF").split("\n").to_array()
  let mut end = lines.length()
  while end > 0 && lines[end - 1].trim().is_empty() {
    end -= 1
  }
  if end % 2 != 0 {
    raise dxf_error(end, "incomplete group pair")
  }
  let mut section = ""
  let mut units = -1
  let mut seen = false
  let mut eof = false
  let mut need_section = false
  let mut need_units = false
  let entities : Array[DxfEntity] = []
  let mut current : DxfEntity? = None
  for i in 0..<(end / 2) {
    let line = i * 2 + 1
    let code = integer(
      lines[i * 2].trim().to_owned(),
      "DXF line \{line}",
      "group code",
    )
    let value = lines[i * 2 + 1].trim().to_owned()
    if code == 999 {
      continue
    }
    if eof {
      raise dxf_error(line, "unexpected content after EOF")
    }
    if need_section {
      if code != 2 || value.is_empty() {
        raise dxf_error(line, "expected section name")
      }
      section = value.to_upper()
      if section == "ENTITIES" {
        if seen {
          raise dxf_error(line, "duplicate ENTITIES section")
        }
        seen = true
      }
      need_section = false
      continue
    }
    if need_units {
      if code != 70 || units != -1 {
        raise dxf_error(line, "invalid or repeated INSUNITS")
      }
      units = integer(value, "DXF line \{line}", "INSUNITS")
      if units < 0 {
        raise dxf_error(line, "invalid INSUNITS")
      }
      need_units = false
      continue
    }
    if code == 0 {
      current = None
      match value.to_upper() {
        "SECTION" => {
          if section != "" {
            raise dxf_error(line, "nested section")
          }
          need_section = true
        }
        "ENDSEC" => {
          if section == "" {
            raise dxf_error(line, "orphan ENDSEC")
          }
          section = ""
        }
        "EOF" => {
          if section != "" {
            raise dxf_error(line, "missing ENDSEC")
          }
          eof = true
        }
        kind => {
          if section == "" {
            raise dxf_error(line, "missing SECTION")
          }
          if section == "ENTITIES" {
            let entry : DxfEntity = { kind, line, tags: [], }
            entities.push(entry)
            current = Some(entry)
          }
        }
      }
    } else if section == "HEADER" && code == 9 && value == "$INSUNITS" {
      need_units = true
    } else if section == "ENTITIES" {
      guard current is Some(entity) else {
        raise dxf_error(line, "missing entity type")
      }
      entity.tags.push({ code, value, line, })
    }
  }
  if !eof || !seen {
    raise BadInput("DXF: complete ENTITIES section and EOF required")
  }
  (units, entities)
}

///|
fn DxfEntity::plane(self : DxfEntity) -> Unit raise InputError {
  if self.number(210) != 0 ||
    self.number(220) != 0 ||
    self.number(230, default="1") != 1 ||
    self.number(38) != 0 ||
    self.number(39) != 0 ||
    self.number(30) != 0 {
    raise dxf_error(self.line, "only flat XY entities at Z=0 are supported")
  }
}

///|
fn DxfEntity::ring(
  self : DxfEntity,
  scale : Int32,
) -> Array[(Int32, Int32)] raise InputError {
  if self.kind != "LWPOLYLINE" || (self.number(70) & 1) == 0 {
    raise dxf_error(self.line, "expected closed LWPOLYLINE on room layer")
  }
  let points : Array[(Int32, Int32)] = []
  let mut x : Int32? = None
  for t in self.tags {
    match t.code {
      10 => {
        if x is Some(_) {
          raise dxf_error(t.line, "missing vertex Y")
        }
        x = Some(scaled_number(t.value, scale, t.line))
      }
      20 => {
        guard x is Some(px) else { raise dxf_error(t.line, "missing vertex X") }
        points.push((px, scaled_number(t.value, scale, t.line)))
        x = None
      }
      42 =>
        if scaled_number(t.value, 0, t.line) != 0 {
          raise dxf_error(t.line, "arc bulge is unsupported")
        }
      _ => ()
    }
  }
  if x is Some(_) || points.length() != self.number(90, default="") {
    raise dxf_error(self.line, "vertex count mismatch")
  }
  if !simple(points) {
    raise dxf_error(self.line, "expected a simple non-degenerate room outline")
  }
  points
}

///|
fn DxfEntity::annotation(
  self : DxfEntity,
  sheet : String,
  scale : Int32,
) -> Label raise InputError {
  let mut base = 10
  if self.kind == "TEXT" {
    let h = self.number(72)
    let v = self.number(73)
    if h < 0 || h > 4 || h == 3 || v < 0 || v > 3 || (h == 4 && v != 0) {
      raise dxf_error(self.line, "unsupported TEXT alignment")
    }
    if h != 0 || v != 0 {
      base = 11
      if self.number(31) != 0 {
        raise dxf_error(self.line, "nonzero alignment Z")
      }
    }
  } else if self.kind != "MTEXT" {
    raise dxf_error(
      self.line,
      "expected TEXT or plain MTEXT on annotation layer",
    )
  }
  let x = self.number(base, scale~, default="")
  let y = self.number(base + 10, scale~, default="")
  let claim = self.get(1)
  if claim == "" ||
    claim.contains_any(chars="\\{}") ||
    claim.contains("%%") ||
    claim.contains("%<") ||
    self.get(3) != "" {
    raise dxf_error(self.line, "use a plain single-line room number")
  }
  let handle = self.get(5)
  let id = if handle == "" { "L\{self.line}" } else { handle }
  { sheet, id, claim, point: (x, y), }
}
