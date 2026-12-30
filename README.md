# LayerCheck

LayerCheck checks whether each floor-plan label falls inside the room it names. The MoonBit engine accepts CSV pairs and a [documented text DXF subset](docs/dxf.md). The offline viewer and CLI export illustrated, printable reports.

[![Verify LayerCheck](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml/badge.svg)](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml)

[Mooncakes 模块](https://mooncakes.io/docs/tx-zai/layercheck) · [三组对照样例](examples/README.md) · [公开轮廓验证与性能数据](docs/verification.md#公开室内轮廓验证)

## 0.2.0 快速体验

本版可直接核对 [DXF 图纸](docs/dxf.md)，也保留双表 CSV 工作流。解压演示包后双击 `LayerCheck.html`，初始示例为两份不同修订的 DXF。点“修正前”中的 3A，再切换“修正后”。第一版有 4 条待复查标注、1 间缺标房间和 1 对疑似互换，第二版三项均为 0。见[两份原图](examples/dxf)和[验收演示步骤](docs/walkthrough.md)。

`moon.mod` 中的版本适用于当前源码。要使用某个版本的功能，请确认下载的源代码、构建产物或注册表版本一致。

## 先看一个能复现的错误

在[双层样例](examples/README.md)中，一层 001 和 002 的文字插入点对调了。按楼层和房号查询时，五条记录都能找到对应房间。把文字坐标也算进去，只有二层的 L4 可以直接通过。L1 与 L2 疑似互换，L3 恰好落在共墙上，L5 位于轮廓外。

## 只用 MoonBit 复现一次互换

安装 [MoonBit](https://www.moonbitlang.com/download/) 后，从源码运行[最小示例](examples/demo/main.mbt)。这个示例单独导入库，调用 `@layercheck.audit_csv_with_sources` 定位记录，再用修正后的标注复查。

```sh
git clone https://github.com/tx-zai/layercheck.git
cd layercheck
moon run examples/demo
```

```text
labels #2: A claims 001, inside 002
labels #3: B claims 002, inside 001
possible swaps: 1
review before / after: 2 / 0
```

第 2、3 条记录的插入点互换。修正坐标后，两条都通过。另有[三组修正前后对照](examples/README.md)、[算法与验证结果](docs/verification.md)和[更新记录](CHANGELOG.md)。

在其他 MoonBit 模块中使用时，可先用 `moon view tx-zai/layercheck` 确认注册表中的可用版本，再运行 `moon add tx-zai/layercheck`。在调用包的 `moon.pkg` 中加入[示例中的导入声明](examples/demo/moon.pkg)。直接运行上面的源码示例无需安装已发布的包。

## 打开离线核对页

从 [Actions](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml) 选择成功的运行，下载并解压 `LayerCheck` 构建产物，再用现代浏览器打开 `LayerCheck.html`。也可以在本机从源码生成它。

本地构建需要 [MoonBit](https://www.moonbitlang.com/download/) 和 Node.js 22 以上版本。项目使用 MoonBit 标准库和 Node 内置模块，无需安装 npm 包。以下命令均在仓库根目录执行。

```sh
moon build --target js --release
node tools/viewer.mjs
```

打开 `_build/LayerCheck.html` 即可看到 DXF 示例。切到“两层平面图”并点“载入示例”可以回到原有的 CSV 演示。点选 L4 切换到二层，勾选“只看待复查”查看其余四条。页面只读取本地文件。

### 导入 DXF 与输出报告

选择“DXF 图纸”，可选一份或多份文件。展开设置，确认轮廓、基准房号、待核对文字的图层和图纸单位。基准房号可用独立参考文字或轮廓层后缀提供。图层、单位、文字对齐和限制见[导入说明](docs/dxf.md)。不支持的目标实体会报错，该文件不会产生局部通过的结论。

“保存报告 HTML”导出独立无脚本文件。“打印 / 存为 PDF”按版本分页，包含全楼层图、复查原因、缺标、来源与失败说明。选择 A4 纵向，关闭浏览器自带页眉页脚。图中颜色和虚线辅助定位，详细结论以表格为准。密集点或同一坐标的点可能遮挡。筛选、翻页与聚焦均不改变完整报告。报告含房号和位置，分享前请检查内容。

### 核对修正前后的两版标注

1. 在内置示例菜单选“共墙边界”，点“载入示例”。修正前标注 A 位于共墙，候选为 001 和 002。点“修正后”，同一条记录只命中 001，待复查数从 1 降至 0。
2. 使用自己的文件时，选择一份轮廓和一份或多份标注 CSV，再点“开始核对”。每版独立核对，名称相同的文件也按序号区分。如果轮廓也改了，请使用下方命令行成对输入。
3. 搜索楼层、标注 ID 或房号。明细每页 60 条。点图上的插入点或明细，选择“聚焦选中”可查看命中的局部房间。橙色虚线表示声明的房间未命中。“显示全层”恢复视野。
4. “当前 JSON”保留当前版本完整结果。“复查清单 CSV”汇总所有版本，包括失败项、待复查标注、缺标房间、互换对象和来源记录号。搜索和筛选不改变导出范围。大批量处理建议使用命令行，避免在浏览器同时保留多份报告和大量图形。

## 按 CSV 原始记录号回查

在“原始记录回查”选择标注表或轮廓表，输入记录号后点“定位”或按回车。两份表各自从 1 开始计数，表头为第 1 条，第一条数据是第 2 条。引号内的换行属于同一条记录，文本编辑器的物理行号可能不同。

- 选择标注明细可看到该标注、声明房间以及候选房间的原始记录号。筛选不会改变编号。直接查找被隐藏的标注会取消“只看待复查”，并切到对应楼层。
- 在内置的多边形示例中，标注表第 5 条指向二层 L4，轮廓表第 5 条则属于一层 002。该房间的顶点分散在第 3、5、7、9 条，输入其中任一编号都会高亮同一个房间。
- 标注 ID 或矩形房号在同一层重复时，错误消息会给出首次出现和重复出现的记录号。

命令行与离线页导出的 JSON 均保留原有字段。每条标注的 `decisions[].source_record` 对应标注表编号。`room_sources` 为每个房间保存 `sheet`、`room` 和 `source_records`，按原始文件顺序列出全部轮廓记录，包含缺标房间。用楼层与房号一起查询，避免混入其他楼层的同号房间。

## 输入约定

两份文件须在同一平面坐标系下，使用 UTF-8 和下面的字段顺序。坐标使用整数毫米，每个坐标的取值范围是 [−1000000000, 1000000000]。所有编号按原始字符串精确比较，保留前导零。楼层或图幅由 `sheet` 区分，同一层的房号和标注 ID 分别唯一。

| 文件 | 首行 | 要求 |
|---|---|---|
| [矩形轮廓](examples/rooms.csv) | `sheet,room,x1_mm,y1_mm,x2_mm,y2_mm` | 左下点到右上点，两个方向均严格递增 |
| [多边形轮廓](examples/vertices.csv) | `sheet,room,vertex,x_mm,y_mm` | 与矩形输入二选一。按房间从 1 连续编号，顺逆时针均可，可重复首点闭合 |
| [文字标注](examples/labels.csv) | `label_id,sheet,claimed_room,x_mm,y_mm` | 一行一个文字插入点。只给表头可检查所有缺标房间 |

## 命令行

在终端运行以下命令。建议使用 UTF-8 环境，Windows 重定向建议使用 PowerShell 7.4 以上或 cmd。命令不会自动创建输出目录。

```sh
moon build --target js --release
node tools/check.mjs --dxf examples/dxf/after.dxf
node tools/check.mjs --dxf --batch --html examples/dxf/before.dxf examples/dxf/after.dxf > review.html
node tools/check.mjs --dxf --batch --csv examples/dxf/before.dxf examples/dxf/after.dxf > review.csv
node tools/check.mjs --html examples/vertices.csv examples/labels.csv > csv-review.html
```

第二行应以 0 退出，后三行因包含待复查数据而以 1 退出。每次选择 HTML、CSV 或默认 JSON 中的一种。批量 DXF 每份文件独立核对，批量 CSV 按轮廓与标注两两配对。失败文件不会阻断其余版本，批量有任何错误时返回 2。

### 核对一对 CSV

```sh
moon build --target js --release
node tools/check.mjs examples/vertices.csv examples/labels.csv
```

示例预计返回退出码 **1**，报告中的 `review_count` 为 4，`possible_swaps` 有一对，`unclaimed` 为空。运行结果可与[手工判定表](examples/expected.csv)逐条对照。

| 退出码 | 含义 |
|---|---|
| 0 | 所有标注通过且没有缺标房间 |
| 1 | 需要复查，完整 JSON 写入标准输出 |
| 2 | 文件读取、格式、编号或几何错误，诊断写入标准错误 |

`status` 描述位置关系，取值为 `matched`、`misplaced`、`outside`、`boundary` 或 `overlap`。边界优先，所有接触或包含该点的房间都保留在 `candidates` 中。即使位置正确，重复声明同一房号也要复查，单条标注最多计数一次。缺标仅指无人声明该房号。互换只提示两条方向相反且两端没有竞争的内部标注，永远不会自动改图。

### 多组文件与复查清单

```sh
node tools/check.mjs --batch examples/swap/rooms.csv examples/swap/before.csv examples/swap/rooms.csv examples/swap/after.csv
node tools/check.mjs --batch --csv examples/wall/rooms.csv examples/wall/before.csv examples/notch/rooms.csv examples/notch/after.csv > review.csv
```

`--batch` 后按“轮廓、标注”成对传入路径。JSON 的 `jobs` 按输入顺序列出每组文件名与报告，`totals` 仅汇总成功核对的记录，`failed` 单独统计失败组数。同一标注在两版中分别计数，不能据此推断不同版本中哪些具体错误已修正。退出码按 2、1、0 的优先级返回，某组输入失败不影响其他组。单组未加 `--batch` 时沿用原有 JSON 和出错行为。

`--csv` 可单用或与 `--batch` 组合。清单使用带 BOM 的 UTF-8。候选及其轮廓记录按相同顺序列为 JSON 数组，汇总行也保留零问题版本。文本以公式符号开头时会添加单引号。建议将编号列按文本导入，避免前导零丢失。无损交换请用 JSON。

## MoonBit 接口与限制

单份图纸用 `audit_dxf(text)` 获取 `Report`，或用 `audit_dxf_json(text, include_outlines=true)` 获取带轮廓的 JSON。图层和单位可通过可选参数配置。详见 [DXF API](docs/dxf.md)。

使用 `audit_csv_with_sources` 获取带记录索引的核对结果。`result.report` 提供原报告，`result.label_record(sheet, id)` 返回标注记录号，未找到时返回 `None`，`result.room_records(sheet, room)` 返回轮廓记录号数组，未找到时返回空数组。直接使用内存坐标的 `Plan::audit` 不生成 CSV 编号。

- 对一对 CSV 使用 `audit_csv` 获取结构化报告，或使用 `audit_json` 获取 JSON。后一种接口出错时返回带有 `ok=false` 的对象。
- 对已有轮廓使用 `prepare` 验证并复制坐标。对同一批轮廓重复调用 `Plan::check` 或 `Plan::audit`。完整类型见[公开接口](pkg.generated.mbti)。
- 每个房间是无孔简单多边形。自交、尖刺、零长度边、缺失顶点序号均会报错。每个环的自交检查耗时为 O(n²)。查询按楼层和包围盒过滤，再使用 64 位整数方向判断与半开射线规则。
- 核对范围限于文字插入点。不读取 DWG，不做坐标转换、文字框碰撞检查或自动修图。重叠仅在标注命中多个轮廓时报告。

## 复现测试

```sh
moon fmt --check
moon check --deny-warn
moon doc
moon test --target wasm-gc --deny-warn
moon test --target wasm --deny-warn
moon test --target js --deny-warn
moon run examples/demo
moon coverage analyze
moon coverage report -f full_summary
moon build --target js --release
node tools/viewer.mjs
node --test tools/check.test.mjs tools/viewer.test.mjs
```

[持续集成](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml)在 Ubuntu、Windows 和 macOS 上分别运行 Wasm GC、Wasm、JS 和 Native 的常规与 Release 测试。上面的命令适用于无需本地 C 编译器的三个后端。若已安装 C 工具链（Windows 使用 MSVC），可运行 `moon test --target native --deny-warn`。给任一 `moon test` 命令加上 `--release` 即可复测 Release 模式。

[网格验证](lattice_test.mbt)分别用两个矩形的并集和三角形的不等式独立计算 783 个位置的期望结果。集成测试检查退出码、样例报告和离线页面内嵌的计算模块。

在 Git 工作区可用 Python 3.10 以上运行 `python tools/verify-package.py`。它将 Mooncakes 归档逐项与受版本管理的文件核对，并在独立目录中解压、运行示例、重建离线页面及复测。此步骤不上传文件。CI 在三个系统上执行打包复测，仅从 Ubuntu 任务保留离线页面和验证过的源码包。

### 三版性能对照

同机单层模拟网格中，连续核对 10,000 间房的中位耗时分别为原始版 0.0.1 的 2,316.83 毫秒、0.1.0 的 103.31 毫秒和 0.2.0 的 78.57 毫秒。新版本在这一场景下相对原始版和上版的速度分别为 29.49 倍和 1.31 倍。此结果限于 CSV 至 JSON 的核对流程。

用 `node tools/benchmark.mjs` 可单测当前版本。完整的 100、2,500 和 10,000 间网格数据、首次调用计时与三版命令见[三版性能对照](docs/verification.md#三版性能对照)和[原始计时记录](docs/benchmarks.json)。

## Provenance

This project uses AI-assisted development with OpenAI Codex. The small drawings and test records are synthetic. No customer drawings, identity documents or bank details belong in this repository.

MIT licensed. See [LICENSE](LICENSE).
