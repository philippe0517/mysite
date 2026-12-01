# 合规自检

复核日期：2026-12-01。范围：`README.md`、`report_template.md`、`analysis/results/final_report.md`、`web/`、`analysis/src/`、`scripts/`、`data/`、`analysis/figures/`、`analysis/requirements.txt`、`LICENSE.txt`。

## 1. 检查表

| 项目 | 结果 | 证据/说明 |
|---|---|---|
| 页面/文档无第三方商业软件、游戏平台、训练应用名称 | PASS | 商业名称扫描无命中；浏览器按内核统称为 Chromium / Gecko / WebKit |
| 无商业字体名 | PASS | 前端使用 `system-ui, sans-serif` 系统字体栈 |
| 无外链、CDN、fetch、XHR、WebSocket | PASS | `scripts/selfcheck.py` 静态扫描通过；页面声明 `referrer=no-referrer` |
| 无 `setTimeout` / `setInterval` 计时 | PASS | 前端静态扫描无命中；任务使用 `requestAnimationFrame` + `performance.now()` |
| 无第三方前端框架/库 | PASS | `web/` 只有原生 HTML/CSS/JS；无 npm/打包产物 |
| 无二进制源素材 | PASS | 仅 `analysis/figures/` 的 10 张分析生成 PNG；无图片/图标/字体/音频源素材 |
| Python 依赖在允许范围 | PASS | `analysis/requirements.txt` 仅 pandas、numpy、scikit-learn、matplotlib，并带上下界 |
| 数据来源标记 | PASS | 四表均有 `data_source`；默认交付数据全部为 `synthetic`；演示模式显示“演示数据（仿真）” |
| 数据版本一致 | PASS | 前端、CSV、自检均为 `data_version = 1.5` |
| 非医疗器械/不诊断/不治疗 | PASS | README、报告模板、最终报告均有明确声明；未出现诊断/治疗结论 |
| 方法引用 | PASS | README §3.5 含 Fitts 1954、MacKenzie 1992、ISO 9241-9:2000、Luce 1986、Dinges & Powell 1985、KSS 来源 |
| README 五节 | PASS | 运行方式、数据字段、方法与智能医学工程意义、结果与图表、合规声明与局限 |
| 报告模板四章 | PASS | 系统实现、实验验证、结果讨论、局限与医学用途/AI 边界 |
| 三条核心命令 | PASS | 安装依赖、生成合成数据、运行分析管线 |
| 隐私-by-design | PASS | `localStorage` 本机存储、无上传、无第三方脚本、主动导出 CSV；不保存完整 UA |
| CSV 公式注入防护 | PASS | `csvCell` 对以 `= + - @` 开头的字符串字段加前缀；数值字段不受影响 |
| 轨迹写入性能 | PASS | 按试次批量写入 `localStorage`，避免逐点重写整张表 |
| 任务中断保护 | PASS | 页面切后台或退出全屏时中断当前任务，未完成试次不保存 |
| 当前静态/数据自检 | PASS | `python scripts/selfcheck.py`：15/15 项通过 |
| 历史 E2E 记录 | 待复核 | 2026-11-17 的 99/99、27/27、60/60 缺少随仓库分发的原始脚本，本次不重复声明为实测结果 |
| 合成数据可复现性 | PASS | `--seed 42` 两次独立生成的四张 CSV SHA-256 一致 |
| 智能医学工程内容 | PASS | README 3.4、最终报告 3.3、报告模板 3.3；包含行为数字表型、质量控制、可解释、隐私、人机协同与转化边界 |
| 知识产权声明 | PASS | README §5.3 说明代码原创、方法引用、标准引用、商标描述性使用与素材来源 |

## 2. 免责声明

本项目仅用于学习、方法演示与工程验证，**非医疗器械，不用于诊断、治疗、筛查、监护或临床决策**。页面中的反应时、漏按、误按、RT-CV、Fitts TP、轨迹平滑度、追踪误差等只是行为学描述，不能单独解释为疾病、疲劳程度或能力结论。

合成数据不是人类数据；AUC、p 值、TP、追踪指标只描述本次仿真，不能外推。真实采集只在本机 `localStorage`，`session_meta.browser` 只保存浏览器内核标签。

## 3. 残余风险

- 浏览器计时受刷新率、输入设备、指针事件合并和系统负载影响；轨迹采样率不等于硬件采样率。
- 24 人、12/12、LOO、单一随机种子、无外部验证；统计不确定性较大。
- `tracking_in_target` 在本次合成数据中接近天花板；Fitts R² 受条件覆盖和测试等待影响。
- 屏幕尺寸、DPR、刷新率与内核标签组合仍可能构成弱设备指纹；共享 CSV 前应评估再识别风险。
- 智能医学工程相关内容是方法/工程讨论，不构成临床建议或产品注册证据。
- 知识产权自查不构成法律意见；商业发布、临床研究或器械注册前应另行完成正式检索与审查。
