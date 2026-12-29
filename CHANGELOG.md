# 更新记录

## 0.2.0（2026-12-29，本地构建）

- 新增 [MoonBit DXF 导入](docs/dxf.md)。按楼层解析模型空间的闭合直线轮廓、独立基准房号和待核对文字，按实体起始行回查，支持自定义图层和精确单位换算。
- 离线页和命令行可批量比较 DXF，导出完整的静态 HTML 报告。打印时保留楼层图、复查项、缺标及失败原因。CSV 模式共享相同报告。
- 对无引号 CSV 直接切分字段，减少二次校验，优化矩形判定和包围盒建树。可同时比较首次与连续核对时相对 0.0.1 原始版及 0.1.0 的表现。见[三版性能对照](docs/verification.md#三版性能对照)。
- 增加[可复现演示](docs/walkthrough.md)、修正前后两份 DXF，以及跨后端、文件导入、导出和分页测试。

## 0.1.0（2026-12-26）

- 为每层建立[包围盒树](spatial.mbt)，保留共墙、重叠和原始记录号语义。公开 MoonBit 接口及原有单组 JSON 格式保持兼容。
- 离线页支持同一轮廓的多版标注、三组修正对照、点选聚焦、搜索、分页及 CSV 复查清单。
- 命令行新增 `--batch` 与 `--csv`。错误按组隔离，失败不会掩盖其他组的检查结果。
- 增加[公开室内轮廓对照及新旧版本基准](docs/verification.md#公开室内轮廓验证)，记录样本筛选、适用范围与小规模性能开销。

## 0.0.1 开发记录

### 2026-12-26

- 新增 [MoonBit 最小示例](examples/demo/main.mbt) 和三组可单独回放的[修正前后样例](examples/README.md)，覆盖互换、共墙和跨楼层凹角。
- 消除 CSV 轮廓导入后的第二次自交扫描，保留原始记录诊断和内存接口校验。
- 将多后端回归、公开接口检查、构建、离线页打包及归档解压复测接入 [CI](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml)。
- 补充[算法说明与几何对照](docs/verification.md)，记录边界条件、外部工具及验证结果。

### 早期实现

- [CSV 原始记录回查](https://github.com/tx-zai/layercheck/commit/301f0a7273583badaefd59487cec826ed501df4f)加入标注和顶点来源索引。
- [离线页面](https://github.com/tx-zai/layercheck/commit/c49cc3a)与[命令行](https://github.com/tx-zai/layercheck/commit/a3866ab)共用 MoonBit 引擎。
- [初始几何实现](https://github.com/tx-zai/layercheck/commit/8465e6d)支持按楼层匹配房号，并区分边界、重叠和错位。
