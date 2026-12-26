///|
pub suberror InputError {
  BadInput(String)
}

///|
priv enum Mode {
  Start
  Plain
  Quoted
  Closed
}

///|
/// Read logical records without inferring types, normalizing whitespace
/// or converting leading zeroes. Embedded line breaks stay in the field.
pub fn parse_csv(text : String) -> Array[Array[String]] raise InputError {
  let rows : Array[Array[String]] = []
  let mut row : Array[String] = []
  let field = StringBuilder()
  let mut state = Start
  let mut skip_lf = false
  let mut first = true
  for c in text {
    if first {
      first = false
      if c == '\uFEFF' {
        continue
      }
    }
    if skip_lf {
      skip_lf = false
      if c == '\n' {
        continue
      }
    }
    if state is Quoted {
      if c == '"' {
        state = Closed
      } else {
        field.write_char(c)
      }
      continue
    }
    match c {
      ',' | '\r' | '\n' => {
        row.push(field.to_string())
        field.reset()
        state = Start
        if c != ',' {
          rows.push(row)
          row = []
          skip_lf = c == '\r'
        }
      }
      '"' =>
        match state {
          Start => state = Quoted
          Closed => {
            field.write_char('"')
            state = Quoted
          }
          _ => raise BadInput("record \{rows.length()+1}: unexpected quote")
        }
      _ => {
        if state is Closed {
          raise BadInput("record \{rows.length()+1}: text after closing quote")
        }
        field.write_char(c)
        state = Plain
      }
    }
  }
  if state is Quoted {
    raise BadInput("record \{rows.length()+1}: unclosed quote")
  }
  if row.length() > 0 || !(state is Start) {
    row.push(field.to_string())
    rows.push(row)
  }
  rows
}

///|
test "spreadsheet quoting, Unicode, BOM, and trailing empty cells" {
  let data = "\uFEFFa,b,c,d\r\n楼层,\"L,\"\"1\"\"\",\"a\r\nb\",\r\n,001,,"
  assert_true(
    parse_csv(data) ==
    [
      ["a", "b", "c", "d"],
      ["楼层", "L,\"1\"", "a\r\nb", ""],
      ["", "001", "", ""],
    ],
  )
  assert_true(parse_csv("a\rb\n\"\"") == [["a"], ["b"], [""]])
  assert_true(parse_csv("") == [])
}

///|
test "reject malformed quoting instead of shifting columns" {
  for text in ["ab\"c", "\"abc\"d", "x,\"abc\n"] {
    let result = Some(parse_csv(text)) catch { _ => None }
    assert_true(result is None)
  }
}
