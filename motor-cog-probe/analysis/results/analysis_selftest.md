# 数据与分析自检（2026-12-01 复核）

命令：

```powershell
python scripts/selfcheck.py
python analysis/src/run_all.py
```

## 1. 静态/数据自检

`python scripts/selfcheck.py`：**15/15 项通过**。

- 交付文件齐全（20 个核心文件）。
- 前端无外链、无 `fetch` / XHR / WebSocket、无 `setTimeout` / `setInterval` 计时、无 `eval` / `new Function`。
- HTML 引用的本地脚本与样式全部存在。
- 四张 CSV 表头一致；默认数据全部为 `synthetic`；`data_version = 1.5`。
- 数据规模：24 人、3864 trials、1920 clicks、106608 轨迹点。
- 10 张 PNG 存在且为 300 dpi。
- 分析结果包含 21 个特征；Logistic AUC = 0.889，位于 0.65–0.95。
- CSV 导出包含公式注入防护；只保存浏览器内核标签；轨迹按试次批量写入；页面隐藏/退出全屏会中断任务。

## 2. 合成数据可复现性

`python scripts/generate_synthetic.py --n-subjects 24 --seed 42` 连续生成两次到不同目录，四张 CSV 的 SHA-256 完全一致：

| 文件 | SHA-256 |
|---|---|
| session_meta.csv | `5BDFC86AB021A6EBCC2B6C4638E264CB2BF656AD34F9CA74F971EC8A1322F5EB` |
| trials.csv | `C1493700CBC55A6895BD145A215737B1603BB964B672003123D2B8F88E69CE02` |
| clicks.csv | `3603DD5FB5161147B31D3DC0B29715F9A63A9C4C838B504C24052633ED77A03D` |
| trajectories.csv | `FFA8BAA7D287D5AE63AFE5BF2701D17D8F36CBD62AA8C0A74563E53457076588` |

## 3. 分析管线复核

`python analysis/src/run_all.py` 输出：

- subjects = 24，trials = 3864，clicks = 1920，trajectories = 106608。
- 去除练习 600 条；剔除 `rt_ms < 100` 21 条；正式有效试次 3243 条。
- features = 24 × 21。
- 留一法（LOO）：Logistic AUC = 0.889，Random Forest AUC = 0.882。
- 200 次置换 p = 0.005；1000 次 bootstrap 95% AUC CI = 0.727–1.000。
- 10 张图重新生成，均为 300 dpi。

## 4. 说明

历史文档中的 99/99 前端 E2E、27/27 Phase 2/3 种子验收和 60/60 自检来自 2026-11-17 的自动化脚本；这些脚本和证据目录未随仓库分发，本次修订未重跑。当前仓库以 `scripts/selfcheck.py` 与 `analysis/src/run_all.py` 作为可重复验证入口。
