# DXF 导入约定

先用 [before.dxf](../examples/dxf/before.dxf) 和 [after.dxf](../examples/dxf/after.dxf) 试运行。两份文件均为自制的双层平面样例。图形由 ezdxf 1.4.5 生成，重新读取后各自通过其结构检查。应用运行无需 Python 或 CAD 软件。

## 需要哪些图层

每个房间都要有独立的基准编号。待检查文字不能同时提供基准，否则把 001 与 002 标反的错误会被掩盖。

| 默认图层名 | 含义 | 示例 |
|---|---|---|
| `ROOMS` | 闭合直线轻量多段线，每个房间一个无孔简单环 | `ROOMS$F2` |
| `ROOM_IDS` | 基准文字，每个未命名的房间有且只有一个，须严格在唯一轮廓内 | `ROOM_IDS$F2` 内的 `001` |
| `LABELS` | 要复查的文字，内容为声明的房号 | `LABELS$F2` 内的 `001` |

- 没有楼层后缀时归入 F1。另一种做法是在轮廓图层名里直接提供房号，例如 `ROOMS$F2$001`。两种来源同时存在时必须一致。基准文字位于边界、重叠区、轮廓外、重复或缺失时会拒绝该文件。
- 离线页可修改三个基础图层名。基础名忽略大小写，必须互不相同且不含 `$`。楼层后缀、房号保留大小写和前导零，去掉首尾空白。基准层不需要时仍可保留默认设置。
- 仅解析模型空间 ENTITIES 中所选图层的直接实体，按 XY 平面计算。其他层和图纸空间实体计入 `ignored_entities`。不会展开块。若图纸使用块内文字，请先在副本中展开，确认图层和数量。没有待核对文字时仍会列出所有缺标房间。请核实实际标注数，避免误选图层。
- 只接受 UTF-8 文本 DXF，支持 LF、CRLF 和 BOM。二进制 DXF、DWG、带圆弧的多段线、老式 POLYLINE、非默认法向或标高、孔洞、拟合或拉伸对齐的 TEXT、带格式控制码的 MTEXT 均需预处理。建议将 CAD 文件另存为副本并保留原图。
- 图纸单位来自 `$INSUNITS`，支持毫米、厘米和米。单位缺失或为 0 时要求手动选择。手选值与声明冲突会报错。坐标接受十进制和科学计数法，换算后必须恰为整数毫米且在 ±10 亿以内，不对边界附近的点静默取整。

## 定位依据

普通 TEXT 取第一个对齐点，非默认对齐时取第二个对齐点。单行纯文本 MTEXT 使用插入点。仅核对点，忽略字符外框、文字旋转和线宽。文字标注 ID 优先取实体句柄，缺少时使用 L 加实体起始行号。

DXF 结果的 `dxf.source_kind` 为 `entity_line`。标注的 `source_record` 与房间的 `source_records` 存储实体起始组码 0 的物理行号，从第 1 行起算。若使用基准文字，`dxf.reference_lines` 将轮廓行号映射到基准文字行号。用“DXF 实体回查”选择标注或轮廓后输入行号。这些行号只针对原始版本，另存后可能改变。CSV 输入继续使用从表头计数的逻辑记录号。

## 自定义运行

```sh
node tools/check.mjs --dxf --unit mm --layers 房间轮廓 房号基准 房间标注 drawing.dxf
```

在已导入 `tx-zai/layercheck` 的 MoonBit 包中可直接调用下面的函数。省略参数时使用三个默认层名和图纸内声明的单位。

```moonbit
fn review(text : String) -> String {
  @layercheck.audit_dxf_json(
    text,
    layers=("房间轮廓", "房号基准", "房间标注"),
    unit="mm",
    include_outlines=true,
  )
}
```

结构化接口 `audit_dxf` 抛出 `InputError`。JSON 接口失败时只返回 `ok=false` 和错误说明。命令行单文件失败时错误写至标准错误，批量模式单独记录失败文件。

## 格式参考

参考 Autodesk DXF Reference 的 [LWPOLYLINE](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-748FC305-F3F2-4F74-825A-61F04D757A50.htm)、[TEXT](https://help.autodesk.com/cloudhelp/2023/ENU/AutoCAD-DXF/files/GUID-62E5383D-8A14-47B4-BFC4-35824CAE8363.htm)、[MTEXT](https://help.autodesk.com/cloudhelp/2017/ENU/AutoCAD-DXF/files/GUID-5E5DB93B-F8D3-4433-ADF7-E92E250D2BAB.htm) 和 [HEADER](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm)。层名与基准约定由 LayerCheck 定义。
