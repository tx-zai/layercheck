# LayerCheck

LayerCheck 核对建筑平面图中的房号标注。系统按楼层比对文字声明的房号与插入点所在的房间，识别标注错位、重复声明和缺标，列出边界或重叠区域的候选房号，并提示疑似房号互换。

LayerCheck is a MoonBit library for validating room labels in floor plans. It accepts paired CSV files and a [documented subset of text DXF](docs/dxf.md). The offline viewer and command-line interface generate printable reports with floor plans and review findings.

[![Verify LayerCheck](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml/badge.svg)](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml)

[Mooncakes 模块](https://mooncakes.io/docs/tx-zai/layercheck) · [核对示例](examples/README.md) · [公开室内轮廓验证](docs/verification.md#公开室内轮廓验证) · [更新记录](CHANGELOG.md)

## 0.2.0 DXF 核对示例

在浏览器中打开演示包内的 `LayerCheck.html`。默认示例“DXF · 修正前后”包含[同一平面图的两个版本](examples/dxf)。选择“修正前”中的标注 `3A`，查看声明房号与候选房号，再切换至“修正后”核对统计结果。详细步骤见[验收指南](docs/walkthrough.md)。

| 图纸版本 | 房间数 | 标注数 | 待复查标注数 | 缺标房间数 | 疑似互换对数 |
|---|---:|---:|---:|---:|---:|
| 修正前 | 6 | 5 | 4 | 1 | 1 |
| 修正后 | 6 | 6 | 0 | 0 | 0 |

源码版本以 `moon.mod` 为准。复现指定版本的结果时，请使用与该版本一致的源码、构建产物或注册表模块。

## 房号标注错位判定示例

**声明房号**是标注文字所指的房号。**候选房号**由文字插入点的位置确定。同一楼层内，凡插入点位于房间内部或边界上，该房间的编号均列为候选。

[双层平面图示例](examples/README.md)中，5 条标注声明的房号均存在。结合插入点坐标后，系统判定 1 条相符、4 条待复查。

| 标注 | 楼层 | 声明房号 | 候选房号 | 判定依据 |
|---|---|---|---|---|
| L1 | F1 | 001 | 002 | 插入点位于 002 内部，与 L2 疑似互换 |
| L2 | F1 | 002 | 001 | 插入点位于 001 内部，与 L1 疑似互换 |
| L3 | F1 | 001 | 001、002 | 插入点位于两间房的共墙上 |
| L4 | F2 | 001 | 001 | 插入点位于本层声明房间内部 |
| L5 | F1 | 002 | 无 | 插入点位于本层所有房间轮廓之外 |

## MoonBit 房号互换检测示例

安装 [MoonBit](https://www.moonbitlang.com/download/) 后，在本地运行[最小示例](examples/demo/main.mbt)。示例调用 `@layercheck.audit_csv_with_sources` 获取标注来源记录号，并分别核对修正前后的标注表。运行仓库内的示例无需另行安装已发布的模块。

```sh
git clone https://github.com/tx-zai/layercheck.git
cd layercheck
moon run examples/demo
```

预期输出如下。

```text
labels #2: A claims 001, inside 002
labels #3: B claims 002, inside 001
possible swaps: 1
review before / after: 2 / 0
```

标注表第 2、3 条记录分别对应 A 和 B。A 声明 001，插入点位于 002 内部。B 声明 002，插入点位于 001 内部。系统据此报告 1 对疑似互换。修正插入点坐标后，待复查标注数由 2 降至 0。其他场景见[三组对照示例](examples/README.md)。

在其他 MoonBit 模块中集成时，可使用 `moon view tx-zai/layercheck` 查询注册表版本，运行 `moon add tx-zai/layercheck` 添加依赖，并在调用方的 `moon.pkg` 中配置[导入声明](examples/demo/moon.pkg)。

## 离线核对工具

从 [GitHub Actions](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml) 的成功运行记录中下载 `LayerCheck` 构建产物，解压后使用现代浏览器打开 `LayerCheck.html`。文件读取与核对均在本机完成。

从源码构建需要 [MoonBit](https://www.moonbitlang.com/download/) 和 Node.js 22 或更高版本。项目仅依赖 MoonBit 标准库和 Node.js 内置模块。在仓库根目录执行以下命令，生成 `_build/LayerCheck.html`。

```sh
moon build --target js --release
node tools/viewer.mjs
```

### 图纸与标注导入

- **DXF 图纸**　选择一份或多份文件，在“DXF 图层与单位设置”中确认房间轮廓、基准房号、待核对文字的图层和图纸单位。基准房号由独立的基准文字或轮廓图层名提供。目标图层存在不支持的实体时，该文件核对失败。支持范围见 [DXF 导入约定](docs/dxf.md)。
- **CSV 表格**　指定一份轮廓表和一份或多份标注表，然后选择“开始核对”。各版本共用轮廓表，系统按输入顺序区分同名文件。若各版本的轮廓不同，请使用命令行按组传入轮廓表和标注表。
- **内置示例**　选择“两层平面图”并执行“载入示例”。选择标注 L4 可定位至 F2。启用“仅显示待复查项”后，明细显示其余 4 条标注。在“共墙边界”示例中，标注 A 的候选房号由修正前的 001、002 变为修正后的 001，待复查标注数由 1 降至 0。

### 标注定位与报告导出

可按楼层、标注 ID、声明房号或候选房号检索，明细每页显示 60 条。选择图中的插入点或对应明细，使用“局部放大”查看相关房间的轮廓。橙色虚线标识缺标房间或未命中的声明房间，浅黄色填充表示缺标。“显示全层”恢复当前楼层的完整视图。

| 导出选项 | 数据范围 | 内容 |
|---|---|---|
| 当前 JSON | 当前核对成功的版本 | 完整核对结果和来源索引，不含预览用的轮廓坐标 |
| 复查清单 CSV | 全部版本 | 汇总、待复查标注、疑似互换对象、缺标房间、来源编号及失败信息 |
| 保存报告 HTML | 全部版本 | 独立的无脚本报告，含各楼层平面图、复查明细和失败原因 |
| 打印 / 存为 PDF | 全部版本 | 按版本分页的图文报告，建议选择 A4 纵向并关闭浏览器页眉和页脚 |

检索、筛选、分页和局部缩放均不改变导出范围。标注密集或坐标重合时，图中符号可能相互遮挡，判定结果以明细表为准。对外共享前请核查报告中的房号与位置数据。大批量文件建议使用命令行处理，以减少浏览器内存占用。

## CSV 来源记录回查

在“原始记录回查”中选择标注表或轮廓表，输入记录号并选择“定位”或按回车键。两张表独立编号，表头为第 1 条，数据从第 2 条开始。带引号字段内的换行不增加逻辑记录数，因此记录号可能与文件物理行号不同。

- **标注表**　选择明细可查看标注、声明房间和候选房间的来源记录号。定位被筛选条件隐藏的标注时，系统会调整筛选条件并切换至对应楼层。
- **轮廓表**　多边形的任一顶点记录均可定位至所属房间。在“两层平面图”示例中，标注表第 5 条对应 F2 的 L4，轮廓表第 5 条对应 F1 的 002。该房间的顶点记录号为 3、5、7、9。
- **重复编号**　同一楼层内出现重复的标注 ID 或矩形房号时，诊断信息列出首次出现和重复出现的记录号。

命令行与离线工具导出的 JSON 均以 `decisions[].source_record` 标识标注来源。`room_sources` 按 `sheet` 和 `room` 标识房间，`source_records` 按输入顺序列出轮廓记录号。该索引包含缺标房间。DXF 来源编号采用[实体起始行号](docs/dxf.md#标注定位与实体行号)。

## CSV 输入规范

轮廓表和标注表须使用同一平面坐标系，文件编码为 UTF-8，字段顺序见下表。坐标单位为毫米，取值为 [−1000000000, 1000000000] 范围内的整数。编号按原始字符串精确匹配，保留前导零。`sheet` 区分楼层或图幅。同一楼层内，房号和标注 ID 各自唯一。

| 文件 | 表头 | 数据约束 |
|---|---|---|
| [矩形轮廓](examples/rooms.csv) | `sheet,room,x1_mm,y1_mm,x2_mm,y2_mm` | 依次指定左下角和右上角，两个方向的坐标均须严格递增 |
| [多边形轮廓](examples/vertices.csv) | `sheet,room,vertex,x_mm,y_mm` | 与矩形轮廓二选一。各房间的顶点从 1 连续编号，支持顺时针或逆时针排列，可重复首点闭合 |
| [文字标注](examples/labels.csv) | `label_id,sheet,claimed_room,x_mm,y_mm` | 每条记录对应一个文字插入点。仅含表头时，所有房间均计为缺标 |

## 命令行核对

在仓库根目录执行以下命令。建议使用 UTF-8 环境。Windows 下建议使用 PowerShell 7.4 或更高版本，或使用 cmd 进行输出重定向。输出目录须预先创建。

```sh
moon build --target js --release
node tools/check.mjs --dxf examples/dxf/after.dxf
node tools/check.mjs --dxf --batch --html examples/dxf/before.dxf examples/dxf/after.dxf > review.html
node tools/check.mjs --dxf --batch --csv examples/dxf/before.dxf examples/dxf/after.dxf > review.csv
node tools/check.mjs --html examples/vertices.csv examples/labels.csv > csv-review.html
```

`after.dxf` 单文件核对的预期退出码为 0。其余 3 条核对命令均包含待复查项，预期退出码为 1。默认输出 JSON，`--html` 和 `--csv` 分别指定 HTML 报告和 CSV 复查清单，每次运行仅支持一种输出格式。

### 单组 CSV 核对

```sh
moon build --target js --release
node tools/check.mjs examples/vertices.csv examples/labels.csv
```

该示例的预期退出码为 **1**，`review_count` 为 4，`possible_swaps` 包含 1 对疑似互换，`unclaimed` 为空。各标注的预期结果见[人工判定表](examples/expected.csv)。

| 退出码 | 含义 | 输出行为 |
|---|---|---|
| 0 | 全部标注通过核对且无缺标房间 | 按指定格式输出报告 |
| 1 | 存在待复查标注或缺标房间 | 按指定格式输出完整报告 |
| 2 | 参数错误、文件读取或输入校验失败 | 参数错误和单组核对错误写入标准错误流，批量核对在报告中列出失败组 |

### 位置判定与复查规则

`status` 表示文字插入点与同层房间轮廓的位置关系。边界判定优先，`candidates` 保留所有包含该点或与该点接触的房间。

| `status` | 分类 | 判定条件 |
|---|---|---|
| `matched` | 相符 | 插入点仅位于声明房间内部 |
| `misplaced` | 错位 | 插入点仅位于另一房间内部 |
| `outside` | 外部 | 插入点位于所有房间轮廓之外 |
| `boundary` | 边界 | 插入点位于至少一个房间的边界上 |
| `overlap` | 重叠 | 插入点位于多个房间内部，且未接触任何边界 |

- **待复查标注**　位置不相符、声明房号不存在或同一房号被重复声明时，相关标注均须复查。每条标注在 `review_count` 中最多计入一次。
- **缺标房间**　`unclaimed` 仅列出本层没有任何标注声明其房号的房间。标注错位时，其声明房间仍有声明记录。
- **疑似互换**　`possible_swaps` 仅考虑同层且位置分类为 `matched` 或 `misplaced` 的标注。两条错位标注的声明房号与实际所在房号须反向对应。在参与判定的标注中，两个房号须各被声明一次、各被命中一次。系统仅提供复查提示，原始图纸保持不变。

### 批量核对与 CSV 导出

```sh
node tools/check.mjs --batch examples/swap/rooms.csv examples/swap/before.csv examples/swap/rooms.csv examples/swap/after.csv
node tools/check.mjs --batch --csv examples/wall/rooms.csv examples/wall/before.csv examples/notch/rooms.csv examples/notch/after.csv > review.csv
```

`--batch` 模式下，DXF 按文件独立核对，CSV 按“轮廓表、标注表”成对传入。JSON 中的 `jobs` 按输入顺序列出文件名与核对结果。`totals.files` 统计全部输入组，`totals.failed` 统计失败组，其余指标仅汇总核对成功的组。各版本独立计数，汇总值无法确定具体标注的跨版本修正情况。

单组失败不影响其余组的核对。批量退出码按 2、1、0 的优先级确定。省略 `--batch` 时，命令行按单组格式输出报告。

`--csv` 可单独使用，也可与 `--batch` 组合。复查清单采用带 BOM 的 UTF-8 编码，候选房号与对应轮廓来源按相同顺序写入 JSON 数组。无复查项的版本仍有汇总行。以公式符号开头的文本会添加单引号前缀。导入电子表格时，请将编号列设为文本以保留前导零。需无损交换数据时，请使用 JSON。

## MoonBit 接口与适用范围

| 接口 | 用途 |
|---|---|
| `audit_dxf(text)` | 核对单份 DXF，返回 `Report` |
| `audit_dxf_json(text, include_outlines=true)` | 返回包含轮廓的 JSON，图层与单位可通过[可选参数](docs/dxf.md)配置 |
| `audit_csv`、`audit_json` | 分别返回一组 CSV 的结构化报告和 JSON。`audit_json` 在输入错误时返回 `ok=false` |
| `audit_csv_with_sources` | 返回带来源索引的核对结果，`result.report` 为结构化报告 |
| `prepare`、`Plan::check`、`Plan::audit` | 验证并复制内存中的轮廓坐标，支持对同一组轮廓重复核对。`Plan::audit` 不生成 CSV 记录号 |

`result.label_record(sheet, id)` 返回标注记录号，未找到时返回 `None`。`result.room_records(sheet, room)` 返回轮廓记录号数组，未找到时返回空数组。完整类型定义见[公开接口](pkg.generated.mbti)。

每个房间须为无孔简单多边形。自交、尖刺、零长度边及顶点序号缺失均会触发输入错误。单环自交检查的时间复杂度为 O(n²)。空间查询按楼层和包围盒筛选候选轮廓，再使用 64 位整数方向判定和半开射线规则确定位置关系。

核对范围限于文字插入点。重叠判定要求插入点位于多个轮廓内部且未接触任何边界。当前版本不支持 DWG、坐标系转换、文字外框碰撞检测或自动修图。算法细节见[验证说明](docs/verification.md)。

## 测试与验证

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

[持续集成](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml)在 Ubuntu、Windows 和 macOS 上分别运行 Wasm GC、Wasm、JS 和 Native 后端的常规测试与 Release 测试。上述命令覆盖无需本地 C 编译器的三个后端。安装 C 工具链后（Windows 使用 MSVC），可执行 `moon test --target native --deny-warn`。为 `moon test` 添加 `--release` 可验证 Release 构建。

[网格验证](lattice_test.mbt)依据矩形并集和三角形区域的坐标约束独立计算预期结果，共执行 783 次位置判定。集成测试覆盖命令行退出码、示例报告及离线页面内嵌的计算模块。

在 Git 工作区中使用 Python 3.10 或更高版本执行 `python tools/verify-package.py`，可逐项比对 Mooncakes 归档与受版本管理的文件。脚本在独立目录中解压归档、运行示例、重建离线页面并执行回归测试，全程不上传文件。三个平台均执行归档验证，仅 Ubuntu 任务保留离线页面和已验证的源码包。

### 三版性能对照

在同一台计算机上连续核对包含 10,000 间房的单层模拟网格，0.0.1、0.1.0 和 0.2.0 的中位耗时分别为 2,316.83、103.31 和 78.57 毫秒。0.2.0 相对 0.0.1 和 0.1.0 的加速比分别为 29.49 和 1.31。测试范围限于从 CSV 输入到 JSON 输出的核对流程。

`node tools/benchmark.mjs` 可测量当前版本的性能。100、2,500 和 10,000 间房的测试结果、首次调用耗时及跨版本复现命令见[三版性能对照](docs/verification.md#三版性能对照)和[原始计时记录](docs/benchmarks.json)。

## Provenance

LayerCheck was developed with assistance from OpenAI Codex. The example drawings and test records are synthetic. Do not include customer drawings, identity documents or banking information in this repository.

Released under the [MIT License](LICENSE).
