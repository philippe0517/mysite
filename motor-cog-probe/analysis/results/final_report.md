# 认知—运动行为量化原型：最终报告

> 数据来源：**synthetic（仿真）**。默认队列 24 人、12/12 分组、seed=42、effect_size=0.13。本文所有数字仅用于验证管线和展示报告结构，不是人类被试结果，不能外推为人群效应，也不能作为诊断、治疗、筛查或医疗器械证据。

## 1. 系统实现

### 1.1 目标与边界

本项目在无后端、无第三方前端依赖的浏览器环境中，完成从知情同意、设备校准、简单反应时（SRT）、Go/No-Go、指向、Fitts 指向到 30 秒连续追踪的行为采集，并把数据导出为四张 CSV；随后用 Python 管线完成预处理、21 个特征、留一法分类、置换检验、bootstrap 和 10 张图。

系统的定位是**行为实验端 + 数据管线原型**，不是临床产品。页面中的反应时、漏按、误按、RT-CV、Fitts TP、轨迹平滑度等只是行为学描述；项目不提供诊断、治疗、筛查或健康建议。

### 1.2 前端实现

- `web/index.html`、`web/js/{stats,storage,pointing,fitts,tracking,tasks,main}.js`、`web/styles.css`。
- 原生 HTML/CSS/JS；无框架、无 CDN、无远程字体/图片/音频；界面由 CSS/Canvas 绘制。
- 计时使用 `requestAnimationFrame` + `performance.now()`；不使用 `setTimeout` / `setInterval` 累加计时。
- 轨迹使用 `pointermove` 与 `getCoalescedEvents()`，按 ≥ 8 ms 降采样写入 `trajectories.csv`。
- `localStorage` 持久化，刷新后继续；四表 CSV 在本机导出；页面无 `fetch` / XHR / WebSocket。
- 全屏、隐藏系统光标、禁用右键；演示模式显示“演示数据（仿真）”，不写入本机会话。

### 1.3 任务与数据

| 任务 | 练习 | 正式 | 关键参数 |
|---|---:|---:|---|
| 设备校准 | — | 5 | 中心目标，半径 30 px |
| SRT | 5 | 30 | 注视 600 ms，随机等待 800–2000 ms，反应窗 1500 ms |
| Go/No-Go | 5 | 40 | 28 Go / 12 No-Go |
| 指向 | 5 | 25 | 目标半径 30 px，距边缘 ≥80 px |
| Fitts | 5 | 40 | A=300/600，W=40/80，10/条件 |
| 连续追踪 | — | 1 | Lissajous，周期 6 s，30 s，目标半径 40 px |

四张表：

- `session_meta.csv`：被试/会话、设备、KSS、睡眠、咖啡因、`data_version=1.5`、`data_source`。
- `trials.csv`：试次级任务、刺激、练习标记、延迟、RT、正确性、抢按/漏按。
- `clicks.csv`：校准/指向/Fitts 的目标、点击、偏移、命中、MT、路径长度。
- `trajectories.csv`：指向/Fitts/追踪/追踪目标的坐标序列。

### 1.4 复现

```powershell
python -m pip install -r analysis/requirements.txt
python scripts/generate_synthetic.py --n-subjects 24 --seed 42
python analysis/src/run_all.py
```

前端直接打开 `web/index.html`；如浏览器限制 `file://` 下载，可在项目根目录运行 `python -m http.server 5178 --bind 127.0.0.1` 后打开 `http://localhost:5178/web/`（只监听本机，避免局域网暴露）。

## 2. 实验验证

### 2.1 合成队列与预处理

- 24 人，fatigue 12 / normal 12；seed=42；effect_size=0.13。
- 3864 条 trials、1920 条 clicks、106608 条轨迹点。
- 去练习 600 条；剔除 `rt_ms < 100` 21 条；正式有效 3243 条。
- 分组操作化定义：`kss >= 7` 或 `sleep_hours < 6.5` 记为 fatigue，否则 normal。该定义只用于分析脚本，不是临床分类标准。

### 2.2 特征

21 个特征：`n_valid`、`rt_median`、`rt_mean`、`rt_sd`、`rt_cv`、`omission_rate`、`commission_rate`、`fatigue_slope`、`practice_slope`、`hit_rate`、`bias_mag`、`bias_angle_deg`、`radial_rms`、`fitts_tp`、`fitts_r2`、`path_efficiency`、`peak_velocity`、`reversals`、`jerk_rms`、`tracking_in_target`、`tracking_lag_ms`。

特征覆盖反应时水平与变异、抑制控制、时间漂移、指向系统/随机误差、Fitts 吞吐量与拟合、轨迹效率/速度/反转/平滑度、追踪命中与滞后。预处理校验四表 subject/session 一致，保留练习数据用于 `practice_slope`，其余分析去除练习。

### 2.3 模型与验证

- 主模型：`StandardScaler + LogisticRegression(C=1.0, class_weight='balanced', solver='liblinear', max_iter=5000)`；默认 L2；`random_state=42`；阈值 0.5。
- 对照：`RandomForestClassifier(n_estimators=300, max_depth=4, min_samples_leaf=2, class_weight='balanced')`。
- 24 人使用 LOO；≥25 人使用分层 5 折。
- 200 次标签置换；1000 次被试级 bootstrap；Cohen's d；RF 重要性；不针对测试集调参。

### 2.4 结果

| 指标 | 结果 |
|---|---|
| Logistic AUC | 0.889 |
| RF AUC | 0.882 |
| Logistic 灵敏度 / 特异度 / F1 | 0.667 / 0.917 / 0.762 |
| 混淆矩阵 TN/FP/FN/TP | 11 / 1 / 4 / 8 |
| 置换 p（200 次） | 0.005 |
| Bootstrap 95% AUC CI | 0.727–1.000 |
| Fitts TP 均值（范围） | 6.07 bit/s（5.78–6.46） |
| Fitts MT–ID R² 均值 | 0.407 |
| 指向命中率均值 | 0.982 |
| 追踪目标内比例均值 | 0.999 |
| 追踪滞后均值 | −2.5 ms |

Cohen's d 绝对值最大的特征包括 `tracking_in_target`、`path_efficiency`、`jerk_rms`、`radial_rms`、`reversals`、`tracking_lag_ms`；RF 重要性最高的是 `tracking_in_target`、`jerk_rms`、`path_efficiency`、`radial_rms`、`fitts_r2`。这些排序只描述本次合成队列，不是稳定生物标志物。

![SRT 与 Go/No-Go RT 箱线图](../figures/fig01_rt_boxplot.png)

![正式 SRT RT 曲线](../figures/fig02_rt_curve.png)

![ROC](../figures/fig03_roc.png)

![特征相关热图](../figures/fig04_feature_correlation.png)

![指向落点与 2σ 椭圆](../figures/fig05_pointing_scatter.png)

![按组 Gaussian KDE](../figures/fig06_pointing_kde.png)

![Fitts MT–ID 回归](../figures/fig07_fitts_mtid.png)

![典型轨迹](../figures/fig08_trajectories.png)

![追踪误差曲线](../figures/fig09_tracking_error.png)

![六维相对画像](../figures/fig10_radar.png)

## 3. 结果讨论

### 3.1 行为指标

在本次合成数据中，Fitts TP 稳定在 5.78–6.46 bit/s，MT–ID 回归 R² 均值为 0.407；说明管线能够按条件聚合 MT/ID、剔除落空与短 RT，并输出可复算的 TP/R²。指向命中率均值 0.982，系统偏差与随机误差被分开报告，避免把“偏得远”与“抖得大”混为一个指标。

追踪目标内比例接近 0.999，滞后均值 −2.5 ms。这个结果提示：在目标半径 40 px、误差约 11 px 的设定下，`tracking_in_target` 存在明显天花板效应，不能单独作为敏感指标；实际研究应同时报告平均距离误差、误差分布和滞后，或增大目标难度/缩小半径。

### 3.2 模型解释

Logistic 与 RF 的 LOO AUC 分别为 0.889 与 0.882，置换 p=0.005，bootstrap 95% CI 为 0.727–1.000。置信区间较宽，反映了 24 人小样本和 LOO 的不稳定性；不能把点估计 AUC 当作总体准确率。

混淆矩阵显示 4 个 fatigue 被漏判、1 个 normal 被误判（阈值 0.5）；灵敏度 0.667、特异度 0.917。对健康/疲劳相关应用而言，漏判与误判的代价不同，阈值应按具体场景预先定义，而不是事后挑选。

### 3.3 智能医学工程意义

- **行为数字表型**：SRT、抑制控制、指向误差、Fitts 吞吐量和追踪误差是可量化的行为信号，可与睡眠、问卷、环境、可穿戴数据联合建模。单个指标不构成疾病标签。
- **质量控制优先**：校准、练习、剔除规则、采样率声明、数据来源、随机种子和版本号，比模型分数更基础。没有质量控制的生理/行为数据不适合进入下游模型。
- **可解释与可审计**：固定特征顺序、保存模型 JSON、输出 ROC/混淆矩阵/置换/bootstrap，使结果可复查；不把黑箱概率包装成临床结论。
- **隐私-by-design**：本地 `localStorage`、无上传、无第三方脚本、主动导出 CSV；从架构上减少不必要的数据外流。
- **人机协同与转化边界**：系统适合作为实验/教学/算法验证原型；临床或健康应用需要伦理审批、医疗器械合规、外部验证和临床医生参与。本项目不提供这些。
- **可扩展方向**：与可穿戴睡眠/活动、眼动、语音或其他行为任务融合；在更大、更多样化人群中做外部验证；把“疲劳/正常”的操作化分组替换为有明确构念效度的结局。

### 3.4 与已有工作的关系

任务设计参考 Fitts 定律、反应时方法、ISO 9241-9 的非键盘输入设备要求，以及睡眠/疲劳研究中的简单视觉 RT 范式。项目没有复制任何商业软件、游戏平台或训练应用的界面、名称或素材。

## 4. 局限与医学用途 / AI 边界

### 4.1 局限

- **样本**：24 人、12/12、合成数据；没有真实人群、外部验证或跨设备验证。AUC、p 值和效应量不能外推。
- **测量**：浏览器刷新率、输入设备、指针事件合并、系统负载会影响 RT 与轨迹；轨迹采样率不等于硬件采样率；Fitts 与追踪结果需要与设备条件一起解释。
- **统计**：LOO 小样本、单一随机种子、未做多重比较校正；bootstrap CI 较宽；AUC 不是临床准确率。
- **指标**：`tracking_in_target` 在本次合成数据中接近天花板；`fitts_r2` 受条件覆盖与噪声影响；需要在真实数据中重新评估。
- **分组**：`kss >= 7` 或 `sleep_hours < 6.5` 只是分析操作化定义，不是临床分类标准；不能据此判断“疲劳程度”或疾病。
- **自动化测试的 Fitts TP**：全链路 E2E 使用约 520 ms 的脚本等待来模拟人类运动，得到 5.93 bit/s，仅用于验证结果页计算；与 Python 合成分析的 6.07 bit/s 不是同一批数据。

### 4.2 医学用途边界

本项目**不是医疗器械**，不用于诊断、治疗、筛查、监护或临床决策；不提供医学建议。任何临床或健康相关用途都必须经过伦理审批、适用法规/器械合规、外部验证与专业人员参与。

### 4.3 AI 边界

模型输出是统计概率，不是疾病标签；不得用单个概率对个人作出健康、就业、教育或其他高影响决定。若未来引入大语言模型或自动化解释，必须保留人工复核、数据来源标记、失败模式说明与可追溯记录。

### 4.4 测试与复现证据

- 2026-12-01 复核：`python scripts/selfcheck.py` **15/15** 项通过；`python analysis/src/run_all.py` 重跑得到 Logistic AUC = 0.889、RF AUC = 0.882。
- 2026-12-02 修订：`python scripts/selfcheck.py` **18/18** 项通过（新增 PWA/SW 约束 3 项）；新增 `scripts/test_showcase.py` **11/11** 通过；实验端新增 PWA 离线缓存（manifest + cache-first SW）与 CI 工作流。分析结论与数字无变化。
- 合成数据两次独立生成的四张 CSV SHA-256 一致（seed=42）。
- 历史记录：2026-11-17 的前端全链路 E2E 99/99、Phase 2/3 种子验收 27/27、数据/分析/静态/图表自检 60/60。原始 E2E 脚本与证据目录未随仓库分发，本次未重跑，不应视为本次修订的实测结果。
- 详见 `analysis_selftest.md`、`test_summary.md`、`compliance.md`。

### 4.5 参考文献

1. Fitts, P. M. (1954). The information capacity of the human motor system in controlling the amplitude of movement. *Journal of Experimental Psychology*, 47(6), 381–391.
2. MacKenzie, I. S. (1992). Fitts' law as a research and design tool in human-computer interaction. *Human-Computer Interaction*, 7(1), 91–139.
3. International Organization for Standardization. (2000). *ISO 9241-9:2000 — Ergonomic requirements for office work with visual display terminals (VDTs) — Part 9: Requirements for non-keyboard input devices*.
4. Luce, R. D. (1986). *Response Times: Their Role in Inferring Elementary Mental Organization*. Oxford University Press.
5. Dinges, D. F., & Powell, J. W. (1985). Microcomputer analyses of performance on a portable, simple visual RT task during sustained operations. *Behavior Research Methods, Instruments, & Computers*, 17(6), 652–655.

