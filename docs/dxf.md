# DXF 导入约定

LayerCheck 支持 UTF-8 编码的文本 DXF，按楼层核对模型空间中的房间轮廓、基准房号与房号标注。运行时无需 Python 或 CAD 软件。

[修正前图纸](../examples/dxf/before.dxf)与[修正后图纸](../examples/dxf/after.dxf)均为双层平面图合成示例，使用 ezdxf 1.4.5 生成。两份文件经重新读取后均通过结构检查。预期核对结果见[验收指南](walkthrough.md)。

## 图层配置与房号基准

每个房间须有独立于待核对标注的基准房号。若使用同一条文字同时确定房间编号和声明房号，系统将无法识别房号互换。

| 默认图层名 | 实体及约束 | F2 示例 |
|---|---|---|
| `ROOMS` | 房间轮廓。每个房间对应一条闭合的二维 `LWPOLYLINE`，仅含直线段，构成无孔简单多边形 | `ROOMS$F2` |
| `ROOM_IDS` | 基准文字。未在轮廓图层名中指定房号的房间须有且仅有一条基准文字，定位点须严格位于唯一房间内部 | `ROOM_IDS$F2` 中的 `001` |
| `LABELS` | 待核对文字。文字内容为声明房号 | `LABELS$F2` 中的 `001` |

**图层命名**　默认楼层为 `F1`，其他楼层通过 `$楼层` 后缀指定。三个基础图层名可自定义，匹配时忽略大小写。名称须非空、互不相同且不含 `$`。楼层和房号去除首尾空白后保留大小写和前导零。

**房号来源**　除基准文字外，也可在轮廓图层名中指定房号。例如，`ROOMS$F2$001` 表示 F2 的 001。两种来源同时存在时，房号必须一致。两种来源均缺失、同一轮廓内存在多条基准文字，或基准点位于边界、重叠区或轮廓外时，整份文件核对失败。仅使用图层后缀时，基准图层名可保留默认值。

**实体范围**　仅处理 `ENTITIES` 段中位于模型空间且直接属于目标图层的实体。其他图层和图纸空间中的实体计入 `dxf.ignored_entities`。系统不展开块参照。若房号位于块内，请在图纸副本中展开并核实图层与实体数量。未读取到待核对文字时，所有房间均计为缺标，此时应核实标注图层名及标注总数。

## 文件格式与坐标单位

- **编码与换行**　支持带或不带 BOM 的 UTF-8 文本，以及 LF 和 CRLF 换行。二进制 DXF 和 DWG 须预先转换。
- **几何与文字**　按 XY 平面计算。含圆弧的多段线、旧式 `POLYLINE`、非默认法向或标高、孔洞、拟合或拉伸对齐的 `TEXT` 以及带格式控制码的 `MTEXT` 均须预处理。建议保留原图，在副本中完成转换。
- **图纸单位**　`$INSUNITS` 支持 4（毫米）、5（厘米）和 6（米）。声明缺失或为 0 时须手动指定单位。手动选择的单位与图纸声明冲突时，导入失败。
- **坐标精度**　支持十进制和科学计数法。换算后的坐标须为绝对值不超过 1,000,000,000 的整数毫米。无法精确换算时，系统报告输入错误，以免取整改变边界判定。

## 标注定位与实体行号

| 文字实体 | 定位依据 | X、Y 组码 |
|---|---|---|
| 默认对齐的 `TEXT` | 第一对齐点 | `10`、`20` |
| 支持的非默认对齐 `TEXT` | 第二对齐点 | `11`、`21` |
| 单行纯文本 `MTEXT` | 插入点 | `10`、`20` |

位置判定仅使用上述定位点，忽略文字外框、旋转角度和线宽。标注 ID 优先采用实体句柄。缺少句柄时，使用前缀 `L` 与实体起始行号组成标注 ID。

DXF 报告中的 `dxf.source_kind` 为 `entity_line`。行号从 1 开始，指原始文件中实体起始组码 `0` 所在的物理行。

| JSON 字段 | 来源 |
|---|---|
| `decisions[].source_record` | 标注实体起始行号 |
| `room_sources[].source_records` | 房间轮廓实体起始行号数组 |
| `dxf.reference_lines` | 轮廓实体起始行号到基准文字实体起始行号的映射，仅适用于使用基准文字的房间 |

在“DXF 实体回查”中选择“标注实体”或“轮廓实体”，输入对应行号并选择“定位”。另存图纸可能改变实体行号，回查时须使用生成报告的原始文件。CSV 输入采用从表头开始计数的逻辑记录号。

## 自定义图层与单位

### 命令行

`--layers` 后依次指定房间轮廓、基准房号和待核对文字的基础图层名。`--unit mm` 指定图纸单位为毫米。

```sh
node tools/check.mjs --dxf --unit mm --layers 房间轮廓 房号基准 房间标注 drawing.dxf
```

### MoonBit 接口

在已导入 `tx-zai/layercheck` 的包中，可通过 `layers` 和 `unit` 配置图层与单位。省略这两个参数时，系统使用默认图层名并读取图纸中的单位声明。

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

`audit_dxf` 在输入错误时抛出 `InputError`。`audit_dxf_json` 返回包含 `ok=false` 和错误说明的 JSON 对象。命令行单文件模式将诊断写入标准错误流，批量模式按文件记录失败信息并继续核对其余图纸。

## 格式参考

实体和组码定义见 Autodesk DXF Reference 中的 [LWPOLYLINE](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-748FC305-F3F2-4F74-825A-61F04D757A50.htm)、[TEXT](https://help.autodesk.com/cloudhelp/2023/ENU/AutoCAD-DXF/files/GUID-62E5383D-8A14-47B4-BFC4-35824CAE8363.htm)、[MTEXT](https://help.autodesk.com/cloudhelp/2017/ENU/AutoCAD-DXF/files/GUID-5E5DB93B-F8D3-4433-ADF7-E92E250D2BAB.htm) 和 [HEADER](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm)。图层命名与基准房号规则由 LayerCheck 定义。
