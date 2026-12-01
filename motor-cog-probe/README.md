# 认知—运动行为量化原型（motor-cog-probe）

个人/课程研究项目 · **Phase 0–5 已完成**

> 本原型仅用于学习、方法演示与工程验证，**非医疗器械，不用于诊断、治疗、筛查或任何个体健康结论**。页面中的反应时、漏按、误按、RT-CV、Fitts TP、轨迹平滑度等只是行为学描述，不能单独解释为某种疾病、疲劳状态或能力结论。

本项目包含一个零依赖的浏览器实验端、一套可复现的合成数据生成器、一套 Python 分析管线、10 张 300 dpi 图，以及与智能医学工程相关的边界说明。默认数据为 **synthetic（仿真）**，不是人类被试数据。

## 1. 运行方式

### 1.1 前端（无需安装、无需联网）

图形入口：双击项目根目录的 `index.html`，选择“打开实验”；也可使用工作区根目录的 `打开运动认知实验.lnk`。

直接打开：

```text
web/index.html
```

开始实验时允许全屏。页面没有构建步骤、没有 npm、没有 CDN、没有第三方脚本、字体、图片或分析服务；数据只写入当前浏览器的 `localStorage`，导出时在本机生成 CSV。

如果浏览器对 `file://` 下载有限制，可在项目根目录启动一个本地静态服务器：

```powershell
python -m http.server 5178 --bind 127.0.0.1
```

然后打开 `http://localhost:5178/web/`。这只是静态文件服务，不改变“无后端、无上传”的设计。

### 1.2 三条核心命令（分析管线）

在项目根目录执行：

```powershell
python -m pip install -r analysis/requirements.txt
python scripts/generate_synthetic.py --n-subjects 24 --seed 42
python analysis/src/run_all.py
```

第一条安装分析依赖；第二条生成默认 24 人合成队列；第三条完成预处理、21 个特征、LOO 分类、置换检验、bootstrap、特征重要性和 10 张图。

`generate_synthetic.py` 的默认效应量为 `--effect-size 0.13`，默认随机种子为 `42`；可通过 `--out-dir` 改写输出目录。相同参数连续运行两次，四张 CSV 的 SHA-256 完全一致（已验证）。

### 1.3 输出

- `data/session_meta.csv`、`data/trials.csv`、`data/clicks.csv`、`data/trajectories.csv`：默认 24 人合成数据。
- `analysis/figures/fig01…fig10`：10 张 300 dpi PNG。
- `analysis/results/features.csv`：24 × 21 特征表。
- `analysis/results/model_summary.json`：AUC、混淆矩阵、置换检验、bootstrap、Cohen's d、RF 重要性、ROC 点。
- `analysis/results/model_predictions.csv`、`feature_importance.csv`。
- `analysis/results/final_report.md`：四章最终报告。
- `analysis/results/analysis_selftest.md`：数据/分析/静态自检。
- `report_template.md`：可复用的四章报告模板。

## 2. 数据字段

四张表的列顺序在 `web/js/storage.js`、`data/` 表头和导出 CSV 中保持一致；当前 `data_version = 1.5`。

### 2.1 `session_meta.csv`

| 列 | 含义 |
|---|---|
| `subject_id` | 被试编号；留空时前端自动生成 `SUB-XXXX` |
| `session_id` | 会话编号，`S-YYYYMMDD-HHMMSS-XXXX` |
| `started_at` | 会话开始时间（ISO 8601） |
| `screen_w` / `screen_h` | `screen.width` / `screen.height`（CSS px） |
| `dpr` | `window.devicePixelRatio` |
| `refresh_hz` | 启动时用 `requestAnimationFrame` 实测的刷新率，取整 |
| `input_device` | `mouse` 或 `touch` |
| `browser` | 浏览器内核标签（如 `Chromium 内核`），不保存完整 UA；合成数据固定为 `Chromium 内核` |
| `kss` | KSS 困倦评分 1–9 |
| `sleep_hours` | 昨夜睡眠小时 |
| `caffeine_mg` | 咖啡因摄入毫克；可为 0 |
| `data_version` | 当前为 `1.5` |
| `data_source` | 本机采集为 `real`；仿真为 `synthetic` |

### 2.2 `trials.csv`

| 列 | 含义 |
|---|---|
| `subject_id` / `session_id` | 会话标识 |
| `task` | `calibration` / `srt` / `gonogo` / `pointing` / `fitts` / `tracking` |
| `trial_index` | 任务内序号 |
| `stimulus_type` | `target` / `go` / `nogo` / `tracking` |
| `is_practice` | `1` 练习；`0` 正式 |
| `delay_ms` | 注视点消失到刺激出现的实际延迟；校准、指向、Fitts 为 0 或空 |
| `rt_ms` | 反应时或任务时间；漏按、抢按、No-Go 正确抑制、追踪为空 |
| `correct` | 该试次是否正确 |
| `premature` | 刺激出现前提前反应为 `1` |
| `miss` | 反应窗口内未按为 `1`（SRT / Go） |
| `data_source` | `real` 或 `synthetic` |
| `timestamp` | 试次完成时间（ISO 8601） |

### 2.3 `clicks.csv`

| 列 | 含义 |
|---|---|
| `subject_id` / `session_id` | 会话标识 |
| `task` | `calibration` / `pointing` / `fitts` |
| `trial_index` | 任务内序号 |
| `condition` | 校准 `calibration`；指向 `pointing`；Fitts 为 `A300_W40`、`A300_W80`、`A600_W40`、`A600_W80` |
| `target_x` / `target_y` | 目标中心坐标（CSS px） |
| `target_r` | 目标半径：校准/指向 30 px；Fitts 为 20 或 40 px |
| `click_x` / `click_y` | 点击位置 |
| `offset_x` / `offset_y` | 点击位置减目标中心 |
| `hit` | 是否落在目标内（距离 ≤ 半径） |
| `rt_ms` | 目标出现到点击的时间 |
| `movement_time_ms` | 运动时间；指向/Fitts 使用 |
| `path_length_px` | 指针路径长度；无移动为 0 |
| `data_source` | `real` 或 `synthetic` |

### 2.4 `trajectories.csv`

| 列 | 含义 |
|---|---|
| `subject_id` / `session_id` | 会话标识 |
| `task` | `pointing` / `fitts` / `tracking` / `tracking_target` |
| `trial_index` | 任务内序号；追踪固定为 1 |
| `sample_index` | 样本序号 |
| `t_ms` | 相对任务开始的时间（ms） |
| `x` / `y` | 指针或目标位置（CSS px） |
| `data_source` | `real` 或 `synthetic` |

轨迹只在 `pointermove`（含 `getCoalescedEvents()`）时记录，并按 **≥ 8 ms** 降采样式写入；不对浏览器原生采样率作超出实际的承诺。

### 2.5 数据来源与隐私

- `web/index.html` 采集的数据写入 `localStorage`，键名前缀 `mcp_`；不收集姓名、学号、联系方式。
- 不上传、不联网；页面没有第三方脚本、字体、图片或分析服务；页面声明 `referrer=no-referrer`。
- 只保存浏览器内核标签（`Chromium 内核` / `Gecko 内核` / `WebKit 内核`），不保存完整 User-Agent；屏幕尺寸、DPR、刷新率仍属于弱设备指纹信息，导出共享前请自行评估。
- 一个浏览器 profile 只保留最近一次会话；“开始新实验”会清空当前会话。完成后请立即导出 CSV。
- 存储写入失败（空间不足、隐私模式限制等）时页面会显示红色提示，请立即导出 CSV；轨迹按试次批量写入，避免长时间任务中的主线程卡顿。
- 实验进行中切换到后台标签页或退出全屏会中断当前任务；未完成的试次不会保存，已完成的试次保留。
- `data/` 中随项目提供的是 **合成数据**，不是人类数据；页面演示模式也明确显示“演示数据（仿真）”。

## 3. 方法与智能医学工程意义

### 3.1 八个任务

1. **设备校准**：5 次中心目标点击，目标半径 30 px；记录坐标、偏移、命中、时间、路径长度。
2. **简单反应时（SRT）**：5 次练习 + 30 次正式；注视点 600 ms，随机等待 800–2000 ms，绿色圆点出现后按空格；反应窗口 1500 ms。
3. **Go / No-Go**：5 次练习 + 40 次正式，正式 28 Go / 12 No-Go；绿色按空格，红色不按；记录漏按与误按。
4. **指向（Pointing）**：5 次练习 + 25 次正式；目标半径 30 px，距屏幕边缘至少 80 px；点击后立即进入下一目标；记录落点与轨迹。
5. **Fitts 指向**：5 次练习 + 40 次正式，2 个距离 A（300/600 px）× 2 个宽度 W（40/80 px），每个条件 10 次正式；起点在屏幕底部中央，目标在左右上方随机。使用 `ID = log2(A/W + 1)` 与 `TP = mean(ID/MT)`（MT 用秒），报告 MT–ID 最小二乘回归的 R²；仅统计命中且 MT ≥ 100 ms 的正式试次，并显示落空与 MT<100 ms 的剔除数。
6. **连续追踪**：目标沿 Lissajous 路径移动，周期 6 s、持续 30 s、目标半径 40 px；指针跟随。按 10 ms 时间网格计算目标内时间比例、平均距离误差，以及 X 方向互相关的峰值滞后。
7. **Stroop 色词干扰**：4 次练习 + 30 次正式；约半数一致/不一致；刺激为语义词（红/绿/蓝）配随机墨色，响应窗口 2500 ms；点按钮（红/绿/蓝）或按 1/2/3（R/G/B）；`stimulus_type` 编码为"条件-词义-墨色"，结果页报告一致/不一致平均 RT 与干扰效应。
8. **2-back 工作记忆**：4 次练习 + 24 次正式；字母逐个呈现（match 概率约 0.3），判断当前字母与往前第 2 个是否相同；窗口 2000 ms；"匹配"（M）/"不匹配"（N）按钮或按键；结果页报告正确率、平均 RT 与超时数。

所有计时使用 `requestAnimationFrame` + `performance.now()`；不使用 `setTimeout` / `setInterval` 累加计时。任务中隐藏系统光标、禁用右键。Stroop 与 2-back 为新增任务：试次行沿用 `trials.csv` 现有列结构，不改变既有 21 项特征与主管线；新任务支持触屏（按钮响应）与键盘（快捷键），适合手机完成。

### 3.2 特征

`analysis/src/features.py` 为每名被试生成 21 个特征：

`n_valid`、`rt_median`、`rt_mean`、`rt_sd`、`rt_cv`、`omission_rate`、`commission_rate`、`fatigue_slope`、`practice_slope`、`hit_rate`、`bias_mag`、`bias_angle_deg`、`radial_rms`、`fitts_tp`、`fitts_r2`、`path_efficiency`、`peak_velocity`、`reversals`、`jerk_rms`、`tracking_in_target`、`tracking_lag_ms`。

- `fatigue_slope` / `practice_slope`：SRT 正式/练习 RT 对试次序号的一元线性斜率。
- `bias_mag` / `bias_angle_deg`：指向落点平均偏移的大小与方向（0°=右，90°=下）。
- `radial_rms`：去系统偏差后的径向随机误差 RMS。
- `fitts_tp` / `fitts_r2`：Fitts 吞吐量与 MT–ID 回归 R²。
- `path_efficiency`：首尾直线距离 / 路径长度；`peak_velocity`：路径速度峰值；`reversals`：速度方向反转次数；`jerk_rms`：归一化 jerk 的均方根。
- `tracking_in_target`：追踪误差 ≤ 40 px 的时间比例；`tracking_lag_ms`：X 向互相关峰值对应的滞后。

预处理在 `analysis/src/preprocess.py`：校验四表 subject/session 一致；去除练习试次；剔除 `rt_ms < 100` 的试次并打印每类排除数；保留练习数据用于 `practice_slope`。

分组规则：`kss >= 7` 或 `sleep_hours < 6.5` 记为 `fatigue`，否则为 `normal`。这是分析脚本中的操作化定义，不是临床分类标准。

### 3.3 模型

- 主模型：`StandardScaler + LogisticRegression(C=1.0, class_weight='balanced', solver='liblinear', max_iter=5000)`，`random_state=42`，阈值 0.5；默认 L2 正则。
- 对照模型：`RandomForestClassifier(n_estimators=300, max_depth=4, min_samples_leaf=2, class_weight='balanced', random_state=42)`。
- 24 人时使用 **留一法（LOO）**；样本量 ≥ 25 时使用分层 5 折。
- 200 次标签置换检验；1000 次被试级 bootstrap 95% CI；Cohen's d 与 RF 重要性。
- 不针对测试集调参；报告 AUC、灵敏度、特异度、F1、混淆矩阵和 ROC。
- 目标 AUC 区间为 0.65–0.90；默认合成数据实测 Logistic AUC = **0.889**，RF AUC = **0.882**。

### 3.4 智能医学工程视角

本项目刻意把“行为实验端”和“分析管线”分开，这在智能医学工程中对应两个可复用的工程边界：

- **行为数字表型**：SRT、抑制控制、指向误差、Fitts 吞吐量和连续追踪误差都是可量化的行为信号，可作为睡眠/疲劳、神经运动功能或人机交互研究中的候选指标。它们需要与问卷、睡眠、环境和其他模态联合解释，不能单独作为疾病标签。
- **质量控制优先**：校准、练习、剔除规则、采样率声明、数据来源标记和可复现随机种子，比“模型分数”更重要。没有质量控制的生理/行为数据不适合进入下游模型。
- **可解释与可审计**：固定特征顺序、保存模型 JSON、记录置换与 bootstrap、输出 ROC 和混淆矩阵，使结果可复查；不把黑箱概率包装成临床结论。
- **隐私-by-design**：本地 `localStorage`、无上传、无第三方脚本、导出 CSV；从架构上减少不必要的数据外流。
- **人机协同与边界**：系统适合作为实验/教学/算法验证原型；任何临床或健康应用都需要伦理审批、医疗器械合规、外部验证和临床医生参与。本项目不提供这些。
- **可扩展方向**：与可穿戴睡眠/活动数据、眼动、语音或其他行为任务融合；在更大、更多样化的人群中做外部验证；把“疲劳/正常”的操作化分组替换为有明确构念效度的结局。

### 3.5 方法与文献

1. Fitts, P. M. (1954). The information capacity of the human motor system in controlling the amplitude of movement. *Journal of Experimental Psychology*, 47(6), 381–391.
2. MacKenzie, I. S. (1992). Fitts' law as a research and design tool in human-computer interaction. *Human-Computer Interaction*, 7(1), 91–139.
3. International Organization for Standardization. (2000). *ISO 9241-9:2000 — Ergonomic requirements for office work with visual display terminals (VDTs) — Part 9: Requirements for non-keyboard input devices*.
4. Luce, R. D. (1986). *Response Times: Their Role in Inferring Elementary Mental Organization*. Oxford University Press.
5. Dinges, D. F., & Powell, J. W. (1985). Microcomputer analyses of performance on a portable, simple visual RT task during sustained operations. *Behavior Research Methods, Instruments, & Computers*, 17(6), 652–655.
6. Åkerstedt, T., & Gillberg, M. (1990). Subjective and objective sleepiness in the active individual. *International Journal of Neuroscience*, 52(1–2), 29–37.（KSS 量表来源）

## 4. 结果与图表（合成数据）

默认合成队列：**24 人，fatigue 12 / normal 12，seed=42，effect_size=0.13**。共 3864 条 trials、1920 条 clicks、106608 条轨迹点；预处理去除 600 条练习试次，剔除 21 条 `rt_ms < 100`，保留 3243 条正式有效试次。

### 4.1 关键结果

| 指标 | 结果 |
|---|---|
| 特征数 | 21 |
| 交叉验证 | 留一法（LOO） |
| Logistic AUC | 0.889 |
| Random Forest AUC | 0.882 |
| Logistic 灵敏度 / 特异度 / F1 | 0.667 / 0.917 / 0.762 |
| 混淆矩阵（TN/FP/FN/TP） | 11 / 1 / 4 / 8 |
| 200 次置换 p | 0.005 |
| Bootstrap 95% AUC CI | 0.727–1.000 |
| Fitts TP 均值（范围） | 6.07 bit/s（5.78–6.46） |
| Fitts MT–ID 回归 R² 均值 | 0.407 |
| 指向命中率均值 | 0.982 |
| 追踪目标内时间比例均值 | 0.999 |
| 追踪平均滞后均值 | −2.5 ms |
| 自动审计 | 2026-12-02 静态/数据自检 18/18、分析端单元测试 14/14、前端逻辑测试 11/11、展示页测试 11/11；历史 E2E 99/99、Phase 2/3 27/27、自检 60/60（原始脚本未随仓库分发，待复核） |

这些数字来自仿真数据，仅用于验证管线和报告模板；不能外推为真实人群的效应量，也不能作为临床证据。

### 4.2 十张图

1. [fig01_rt_boxplot.png](analysis/figures/fig01_rt_boxplot.png)：SRT / Go-No-Go RT 箱线图。
2. [fig02_rt_curve.png](analysis/figures/fig02_rt_curve.png)：正式 SRT 试次 RT 曲线（均值 ± SEM）。
3. [fig03_roc.png](analysis/figures/fig03_roc.png)：Logistic 与 RF ROC。
4. [fig04_feature_correlation.png](analysis/figures/fig04_feature_correlation.png)：21 特征相关热图。
5. [fig05_pointing_scatter.png](analysis/figures/fig05_pointing_scatter.png)：指向落点散点与 2σ 椭圆。
6. [fig06_pointing_kde.png](analysis/figures/fig06_pointing_kde.png)：按组 Gaussian KDE 落点密度。
7. [fig07_fitts_mtid.png](analysis/figures/fig07_fitts_mtid.png)：Fitts MT–ID 散点、回归、TP/R²。
8. [fig08_trajectories.png](analysis/figures/fig08_trajectories.png)：指向/Fitts 典型轨迹（按组）。
9. [fig09_tracking_error.png](analysis/figures/fig09_tracking_error.png)：追踪误差 300 ms 滑动平均 ± SEM。
10. [fig10_radar.png](analysis/figures/fig10_radar.png)：六维相对画像（样本内归一化）。

## 5. 合规声明与局限

- **非医疗器械**：本项目不是医疗器械，不用于诊断、治疗、筛查、监护或任何临床决策；不提供医学建议。
- **无商业名称**：应用页面、文档和报告不使用第三方商业软件、游戏平台或训练应用的名称/商标/缩写；浏览器按内核统称为 `Chromium 内核` / `Gecko 内核` / `WebKit 内核`，不显示厂商 Logo 或具体产品名。
- **无外部依赖**：前端不使用框架、CDN、外链、远程字体、图片、音频或分析服务；任务计时不依赖 `setTimeout` / `setInterval`；页面无 `fetch` / XHR / WebSocket。
- **素材合规**：界面全部为 CSS/Canvas 程序化绘制；项目内的 PNG 仅为分析管线生成的 300 dpi 图表，不是采集素材或第三方素材。
- **数据合规**：默认数据为合成数据；真实采集只在本机 `localStorage`，不上传、不联网；导出 CSV 由用户主动触发。
- **统计边界**：24 人、12/12 分组、LOO、单一随机种子、合成效应量；AUC 与 p 值只描述这次仿真；没有外部验证，没有多重比较校正，不能作因果推断。
- **测量边界**：浏览器计时受刷新率、输入设备、指针事件合并和系统负载影响；轨迹采样率不等于硬件采样率；Fitts TP 与追踪指标需要与设备条件一起解释。
- **指标边界**：`tracking_in_target` 在本合成数据中接近天花板（约 0.999），对个体差异不敏感；`fitts_r2` 受试次噪声和条件覆盖影响；这些都需要在真实数据中重新评估。
- **智能医学工程边界**：本项目可以作为行为数据采集、质量控制、特征工程和可解释建模的教学/研究原型；任何临床或健康用途都需要伦理审批、医疗器械合规、外部验证与专业人员参与。

### 5.1 可复现性与测试

- 合成数据两次独立生成的四张 CSV SHA-256 一致（`--seed 42`，结果见 `analysis/results/analysis_selftest.md`）。
- 当前仓库提供可重复执行的静态/数据自检：`python scripts/selfcheck.py`（18 项），检查离线约束、CSV 导出头、合成数据来源、300 dpi 图表、分析结果范围、前端 helper 去重与 PWA（manifest/SW cache-first）约束。
- 结果仪表盘：`python analysis/src/make_dashboard.py` 读取 `model_summary.json` 与 `features.csv`，生成单文件交互页 `analysis/results/dashboard.html`（数据内嵌、零外部资源、无动画）。
- 附属页面：`portfolio/index.html`（作品集）与 `simulator/index.html`（Fitts 定律与追踪的教学模拟器），均为离线单文件；入口页（根 `index.html`）提供 6 张可点击卡片导航。
- PWA 离线实验：实验端（`web/`）提供 `manifest.json` 与 `sw.js`（cache-first、版本化缓存、仅同源资产），可安装到桌面/主屏并在离线状态下完整运行；修改前端资产后需递增 `sw.js` 中的 `CACHE` 版本号。
- 分析端单元测试：`python scripts/test_units.py`（14 项），覆盖条件名解析、斜率拟合、Fitts 统计、轨迹指标、分类指标、Cohen's d 与特征清单。
- 前端逻辑测试：`python scripts/test_frontend_logic.py`（11 项），在嵌入式 JS 引擎中执行真实前端代码，覆盖 CSV 注入防护、轨迹批量写入、存储清理、单条件 Fitts R² 与内核标签；依赖 `py-mini-racer`（可选，未安装则跳过）。
- 展示页测试：`python scripts/test_showcase.py`（11 项），覆盖 simulator 内嵌 JS 语法与数学逻辑（Lissajous 路径周期、Fitts 最小二乘拟合）与 portfolio 静态完整性（零 JS、零外链、本地链接目标存在）；依赖 `esprima`/`py-mini-racer`（可选，未安装则跳过）。
- CI：`.github/workflows/ci.yml` 在每次 push/PR 时自动运行全部四套质量门（selfcheck、单元测试、前端逻辑测试、展示页测试），Python 3.12/3.13 双版本矩阵；依赖见 `requirements-dev.txt`。
- 历史记录：2026-11-17 曾完成前端全链路 E2E **99/99**、Phase 2/3 种子验收 **27/27**、数据/分析/静态/图表自检 **60/60**。这些数字来自当时的自动化脚本与证据目录；本次修订未包含原始 E2E 脚本，因此不把历史数字当作本次修订的实测结果。
- 最终报告：[final_report.md](analysis/results/final_report.md)。
- 报告模板：[report_template.md](report_template.md)。
- 合规自检：[compliance.md](analysis/results/compliance.md)。
- 测试汇总：[test_summary.md](analysis/results/test_summary.md)。

### 5.2 许可

见 [LICENSE.txt](LICENSE.txt)。仅用于学习、研究与演示；不得作为医疗器械或临床服务使用。

### 5.3 知识产权与第三方声明

- **代码原创性**：前端 HTML/CSS/JavaScript 与 Python 分析代码为本项目独立实现；前端无第三方框架、组件库、图标库、字体文件或 CDN 资源。
- **分析方法**：Fitts 定律、Shannon 形式 ID、Go/No-Go 范式、Lissajous 追踪与 KSS 均为公开发表的研究方法。本项目独立实现计算，并在 §3.5 引用原始文献；不复制任何论文、量表或标准的受版权保护文本。
- **标准引用**：ISO 9241-9:2000 仅作为文献引用，未复制标准正文或图表。如需在正式研究中使用该标准，请通过合法渠道获取标准文本。
- **商标**：`Chromium`、`Gecko`、`WebKit` 仅作为浏览器内核的通用描述性称谓使用，不表示与相应项目或厂商存在隶属、赞助或背书关系；界面不使用第三方 Logo。
- **素材**：界面全部由 CSS/Canvas 程序化绘制；`analysis/figures/` 的 PNG 由本项目分析管线生成，不含第三方图片、音频或视频素材。
- **数据**：默认数据为合成数据；`data_source` 字段区分 `synthetic` 与 `real`，避免把仿真结果冒充人类数据。
- **边界**：以上为工程层面的自查，不构成法律意见。若用于商业发布、临床研究或器械注册，请另行完成知识产权检索、伦理审查与合规评估。

### 5.4 修订记录

- **2026-12-01 / 扩展**：新增两项实验任务——Stroop 色词干扰（30 正式）与 2-back 工作记忆（24 正式），完整接入任务序列、准备页、进度、结果页与触屏/键盘响应，试次沿用 trials.csv 列结构，既有 21 项特征与主管线不变；新增结果仪表盘生成器（analysis/src/make_dashboard.py → dashboard.html，内嵌数据、零外部资源）；新增附属单文件页面 portfolio/（作品集）与 simulator/（Fitts/追踪教学模拟器）；根入口页扩展为 6 张导航卡片。
- **2026-12-01 / 移动端适配**：实验端与入口页适配手机——新增 ≤480px 竖屏断点（单列设备信息、收紧面板与任务区、图表高度 200px）；输入框固定 16px 防 iOS 聚焦缩放；全局 `touch-action: manipulation` 防双击缩放（任务舞台仍为 `none`）；`100dvh` 回退与刘海屏安全区 padding；任务舞台禁用长按呼出菜单；窗口尺寸变化（如旋转屏幕）时中断任务以保护刺激几何一致（与退出全屏同策略）。交互仍为 Pointer Events，鼠标与触摸共用同一套代码；元素 id、任务参数与数据格式均不变。
- **2026-12-01 / 入口页简化**：根入口页改为极简落地页（4 张可点击卡片跳转实验、报告、说明与测试，其余信息移入对应文档）；移除指标网格、徽章、打包说明与冗余页脚；与实验端视觉语言统一且保持无动画、零外部资源。
- **2026-12-02 / PWA 离线实验 + CI + 展示页测试**：实验端新增 `manifest.json` 与 `sw.js`（cache-first、版本化缓存、仅同源资产，无定时器/eval/外链），可安装、可离线运行；自检新增 SW 约束、manifest 有效性与注册挂载 3 项（15→18）。新增 `scripts/test_showcase.py`（11 项：simulator 内嵌 JS 语法、Lissajous 路径数学、Fitts 最小二乘拟合、portfolio 静态完整性）与 CI 工作流 `.github/workflows/ci.yml`（push/PR 自动跑全部四套质量门）。页面元素 id、数据格式与任务逻辑不变。
- **2026-12-01 / 简洁化清理**：删除全屏控制 helper 在 main.js 与 tasks.js 中的逐字重复（改为共享 `global.UI`）；删除构建缓存目录；全屏授权被拒的静默处理补充边界注释；自检增加"helper 去重"检查（14→15 项）。行为与数据格式无变化。
- **2026-12-01 / data_version 1.5**：修复 CSV 公式注入；轨迹改为按试次批量写入；增加存储失败提示；只保存浏览器内核标签；Fitts 目标改为在可用区域内按 5°–65° 搜索，避免越界；抑制双击误采；页面切后台/退出全屏时中断任务；修复单条件 Fitts R²；补充自检脚本、KSS 引用与知识产权声明；更新历史测试记录的适用范围。
- **2026-12-01 / 界面 v2（数据格式仍为 1.5）**：重新设计前端界面（"Obsidian Lab" 视觉方案：深空面板、仪器网格底纹、翡翠色强调系统；仍为系统字体、零外部资源、无动画过渡）；新增分析端单元测试 14 项与前端逻辑测试 11 项；全部元素 id 与交互逻辑保持不变。

