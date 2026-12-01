# 测试汇总

> 2026-12-01 复核：当前仓库新增 `scripts/selfcheck.py`，实测 **15/15** 项通过；分析管线重跑后 Logistic AUC = 0.889、RF AUC = 0.882，与下表一致。下表中的 99/99、27/27、60/60 为 2026-11-17 的历史记录，原始 E2E 脚本与证据目录未随仓库分发，本次未重跑，不应视为本次修订的实测结果。
>
> 2026-12-01 界面 v2 修订补充：新增 `scripts/test_units.py`（分析端单元测试 **14/14** 通过）与 `scripts/test_frontend_logic.py`（前端逻辑测试 **11/11** 通过，嵌入式 JS 引擎执行真实前端代码；依赖可选的 `py-mini-racer`）。两项测试随仓库分发、可重复执行。

> 2026-12-02 PWA 与展示页修订补充：自检扩充至 **18/18**（新增 SW 离线约束、PWA manifest 有效性、实验端注册挂载 3 项）；新增 `scripts/test_showcase.py`（展示页测试 **11/11** 通过：simulator 内嵌 JS 语法、Lissajous 路径数学与周期、Fitts 最小二乘拟合、portfolio 静态完整性；依赖可选的 `esprima`/`py-mini-racer`）。实验端新增 PWA（`manifest.json` + `sw.js` cache-first 离线缓存），CI 工作流 `.github/workflows/ci.yml` 自动运行全部四套质量门。

## 3.1 新增测试明细（2026-12-01）

| 脚本 | 项数 | 覆盖 |
|---|---:|---|
| `scripts/test_units.py` | **14/14** | Fitts 条件名解析（含非法输入拒绝）、斜率拟合（含 NaN 掩码与退化输入）、单条件 Fitts R² 未定义、落空/超短试次剔除、绘图端条件名校验、分类指标、Cohen's d、直线轨迹指标、退化轨迹跳过、21 项特征清单 |
| `scripts/test_frontend_logic.py` | **11/11** | CSV 公式注入防护、数值列不转义、轨迹批量写入、存储可用性探测、`mcp_` 前缀清理、单条件 Fitts R² 为 null、双条件 R² 数值、浏览器内核标签（Gecko/Chromium/WebKit/未知） |
| `scripts/selfcheck.py` | **18/18** | 文件齐全、离线约束、本地资源、SW 离线约束、PWA manifest、注册挂载、CSV 表头、合成数据、data_version、数据规模、300 dpi 图表、特征数量、AUC 范围、CSV 注入防护、无完整 UA、批量轨迹写入、中断处理、全屏 helper 去重 |
| `scripts/test_showcase.py` | **11/11** | simulator 内嵌 JS 语法（esprima）、无外链/定时器、Lissajous 轨迹界内与周期（y 以 period、x 以 2×period）、Fitts 最小二乘拟合（斜率/截距）、portfolio 零 JS/零外链/charset/viewport/本地链接目标存在 |

运行日期：2026-11-17。所有测试由助手在本地自动化完成，没有要求用户提供数据或手工操作。

## 1. 最终验收

| 测试 | 结果 | 覆盖 |
|---|---:|---|
| 最终全链路 E2E | **99/99** | 知情同意 → 校准 → SRT → Go/No-Go → 指向 → Fitts → 30 秒追踪 → 结果 → 四表导出 → 刷新回看 → 演示模式隔离 |
| Phase 2/3 种子验收 | **27/27** | Fitts 45 次、2×2 条件、TP/R²、追踪 30 秒、轨迹写入、结果页、CSV、控制台/网络 |
| 数据/分析/静态/图表自检 | **60/60** | 四表计数、特征、模型、10 图 300 dpi、前端无外链/无定时器、版本 |
| 合成数据可复现性 | **4/4** | 两次独立生成的四张 CSV SHA-256 完全一致 |

最终 E2E 的证据：

- `results.json` 与 `evidence.json`：`.deepworks/tmp/final-audit/`
- 截图：`.deepworks/tmp/final-audit/shots/`
- 日志：`.deepworks/tmp/final_e2e.log`
- 导出 CSV：`.deepworks/tmp/final-audit/downloads/`

Phase 2/3 种子证据：`.deepworks/tmp/phase23-audit/`。

最终 E2E 的 Fitts 运动由脚本等待约 520 ms 模拟，TP = 5.93 bit/s；这只是验证结果页计算，不是人类数据。Python 合成分析的 Fitts TP = 6.07 bit/s（5.78–6.46）。

## 2. 历史阶段测试

这些是最终 E2E 之前的阶段测试，保留作追溯：

| 阶段 | 测试 | 结果 |
|---|---|---:|
| Phase 0 | 静态检查 | 54/54 |
| Phase 0 | 全流程 E2E | 69/69 |
| Phase 0 | CSV 深检 | 53/53 |
| Phase 0 | UI 冒烟 | 7/7 |
| Phase 1 | Phase 0+1 E2E | 81/81 |
| Phase 1 | 指向种子测试 | 72/72 |
| Phase 1 | UI 冒烟 | 7/7 |
| Phase 2/3 | Fitts/追踪种子测试（修复后） | 27/27 |

旧 Phase 0/1 脚本在新增 Fitts/追踪后不再是“最终全链路”；最终 99/99 的 E2E 已覆盖从零到结果页的完整路径。旧 Phase 0/1 脚本与中间证据已清理，不进入最终交付目录；历史测试数字保留在本表。

## 3. 关键断言

- `trials = 161`（5 校准 + 35 SRT + 45 GNG + 30 指向 + 45 Fitts + 1 追踪）。
- `clicks = 80`（5 校准 + 30 指向 + 45 Fitts）。
- Fitts 正式 40 / 练习 5；四个条件各 10 次正式。
- 追踪 1 次，30 秒；轨迹与目标轨迹均写入。
- CSV `data_version = 1.5`；`data_source` 一致。
- 结果页包含 SRT、GNG、指向、Fitts、追踪指标；Fitts 有两张图；追踪有误差图。
- 刷新后可回看结果；演示模式标注 synthetic、隐藏导出、不污染真实 trials。
- 控制台无 error/warning；27 个请求全部为本地 file 请求，外部请求为 0。
- 最终数据自检 60/60；10 张图均存在且为 300 dpi。
- 两次生成的 4 张 CSV 哈希一致。

## 4. 已知限制

- 自动化 E2E 的点击/移动与人类运动不同，Fitts R² 在固定等待下接近 0；不要用测试数据解释行为效应。
- 合成队列 24 人、12/12，不是人类样本；AUC、p 值、TP、追踪指标均不可外推。
- 页面设备信息与 CSV 的 `browser` 字段只保存内核标签（Chromium / Gecko / WebKit），不保存完整 User-Agent。
