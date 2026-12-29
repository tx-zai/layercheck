///|
#export_name("audit_json")
pub fn run(rooms : String, labels : String) -> String {
  @layercheck.audit_json(rooms, labels)
}

///|
#export_name("preview_json")
pub fn preview(rooms : String, labels : String) -> String {
  @layercheck.audit_json(rooms, labels, include_outlines=true)
}

///|
#export_name("dxf_json")
pub fn dxf(
  text : String,
  room_layer : String,
  reference_layer : String,
  label_layer : String,
  unit : String,
  preview : Bool,
) -> String {
  @layercheck.audit_dxf_json(
    text,
    layers=(room_layer, reference_layer, label_layer),
    unit~,
    include_outlines=preview,
  )
}
