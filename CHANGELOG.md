# 更新记录

## 0.2.0（2026-12-29，本地构建）

- 新增 [MoonBit DXF 导入接口](docs/dxf.md)。支持按楼层解析模型空间中的闭合直线多段线、独立基准房号和待核对文字，提供自定义图层、精确单位换算及实体起始行号回查功能。
- 离线核对工具与命令行新增 DXF 批量核对功能。DXF 和 CSV 共用静态 HTML 报告格式，打印内容包括各楼层平面图、复查明细、缺标房间及核对失败原因。
- 优化无引号 CSV 的字段解析、矩形位置判定和包围盒树构建，减少重复校验。新增 0.0.1、0.1.0 与 0.2.0 的[首次调用及连续核对性能基准](docs/verification.md#三版性能对照)。
- 新增[核对与验收指南](docs/walkthrough.md)及两份修正前后对照图纸，扩展跨后端测试、文件导入、报告导出与分页测试。

## 0.1.0（2026-12-26）

- 按楼层构建[包围盒树](spatial.mbt)，保持共墙和重叠判定规则及原始记录编号不变。公开 MoonBit 接口与单组 JSON 格式向后兼容。
- 离线核对工具支持基于同一轮廓表核对多个标注版本，新增三组对照示例、局部视图、检索、分页和 CSV 复查清单导出功能。
- 命令行新增 `--batch` 和 `--csv` 选项。各输入组独立处理，单组失败时保留其余组的核对结果。
- 新增[公开室内轮廓验证和跨版本性能测试](docs/verification.md#公开室内轮廓验证)，记录样本筛选方法、验证范围及小规模输入的性能开销。

## 0.0.1 开发记录

### 2026-12-26

- 新增 [MoonBit 最小示例](examples/demo/main.mbt)和三组可独立运行的[修正前后对照示例](examples/README.md)，覆盖房号互换、共墙边界与跨层凹角。
- 消除 CSV 轮廓导入后的重复自交检查，保留原始记录诊断和内存接口校验。
- 将多后端回归测试、公开接口检查、构建、离线页面打包与归档解压验证纳入[持续集成流程](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml)。
- 补充[算法说明与几何验证记录](docs/verification.md)，列明边界条件、外部验证工具及测试结果。

### 初始实现

- [CSV 来源记录回查](https://github.com/tx-zai/layercheck/commit/301f0a7273583badaefd59487cec826ed501df4f)支持按标注和顶点的原始记录号定位。
- [离线核对工具](https://github.com/tx-zai/layercheck/commit/c49cc3a)与[命令行](https://github.com/tx-zai/layercheck/commit/a3866ab)共用 MoonBit 核对引擎。
- [几何判定模块](https://github.com/tx-zai/layercheck/commit/8465e6d)支持按楼层匹配房号，区分边界、重叠和错位等位置关系。
