# LayerCheck

LayerCheck is an offline MoonBit library for checking whether a room label actually falls in the room it names. See the [two-floor example](examples/README.md) for the input convention and expected decisions.

[![Verify LayerCheck](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml/badge.svg)](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml)

## 先看一个能复现的错误

在[双层样例](examples/README.md)中，一层 001 和 002 的文字插入点对调了。按楼层和房号查询时，五条记录都能找到对应房间。把文字坐标也算进去，只有二层的 L4 可以直接通过。L1 与 L2 疑似互换，L3 恰好落在共墙上，L5 位于轮廓外。

## 打开离线核对页

从 [Actions](https://github.com/tx-zai/layercheck/actions/workflows/verify.yml) 选择成功的运行，下载并解压 `LayerCheck` 构建产物，再用现代浏览器打开 `LayerCheck.html`。也可以在本机从源码生成它。

本地构建需要 [MoonBit](https://www.moonbitlang.com/download/) 和 Node.js 22 以上版本。项目使用 MoonBit 标准库和 Node 内置模块，无需安装 npm 包。以下命令均在仓库根目录执行。

```sh
moon build --target js --release
node tools/viewer.mjs
```

打开 `_build/LayerCheck.html` 即可看到示例。点选 L4 切换到二层，勾选“只看待复查”查看其余四条。要检查自己的文件，选择轮廓和标注两份 CSV，再点“开始核对”。页面在本地读取文件，可导出 JSON 诊断。原文件保持不变。

## 输入约定

两份文件须在同一平面坐标系下，使用 UTF-8 和下面的字段顺序。坐标使用整数毫米，每个坐标的取值范围是 [−1000000000, 1000000000]。所有编号按原始字符串精确比较，保留前导零。楼层或图幅由 `sheet` 区分，同一层的房号和标注 ID 分别唯一。

| 文件 | 首行 | 要求 |
|---|---|---|
| [矩形轮廓](examples/rooms.csv) | `sheet,room,x1_mm,y1_mm,x2_mm,y2_mm` | 左下点到右上点，两个方向均严格递增 |
| [多边形轮廓](examples/vertices.csv) | `sheet,room,vertex,x_mm,y_mm` | 与矩形输入二选一。按房间从 1 连续编号，顺逆时针均可，可重复首点闭合 |
| [文字标注](examples/labels.csv) | `label_id,sheet,claimed_room,x_mm,y_mm` | 一行一个文字插入点。只给表头可检查所有缺标房间 |

## 命令行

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

## MoonBit 接口与限制

- 对一对 CSV 使用 `audit_csv` 获取结构化报告，或使用 `audit_json` 获取 JSON。后一种接口出错时返回带有 `ok=false` 的对象。
- 对已有轮廓使用 `prepare` 验证并复制坐标。对同一批轮廓重复调用 `Plan::check` 或 `Plan::audit`。完整类型见[公开接口](pkg.generated.mbti)。
- 每个房间是无孔简单多边形。自交、尖刺、零长度边、缺失顶点序号均会报错。每个环的自交检查耗时为 O(n²)。查询按楼层和包围盒过滤，再使用 64 位整数方向判断与半开射线规则。
- 核对范围限于文字插入点。不读取 DWG，不做坐标转换、文字框碰撞检查或自动修图。重叠仅在标注命中多个轮廓时报告。

## 复现测试

```sh
moon fmt --check
moon check --deny-warn
moon test --target wasm-gc --deny-warn
moon test --target wasm --deny-warn
moon test --target js --deny-warn
moon build --target js --release
node tools/viewer.mjs
node --test tools/check.test.mjs tools/viewer.test.mjs
```

[网格验证](lattice_test.mbt)分别用两个矩形的并集和三角形的不等式独立计算 783 个位置的期望结果。集成测试检查退出码、样例报告和离线页面内嵌的计算模块。

## Provenance

This project uses AI-assisted development with OpenAI Codex. The small drawings and test records are synthetic. No customer drawings, identity documents or bank details belong in this repository.

MIT licensed. See [LICENSE](LICENSE).
