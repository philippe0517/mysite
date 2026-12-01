# 认知—运动行为量化原型：报告模板

> 使用说明：本模板用于课程/个人项目的四章报告。把 `{{...}}` 替换为实际值；若使用合成数据，必须保留“演示数据（仿真）/非人类数据”说明。不得把结果写成诊断、治疗、筛查或医疗器械结论。

## 1. 系统实现

### 1.1 研究/工程目标

说明本项目要解决的问题：在无后端、无第三方依赖的浏览器环境中，采集简单反应时、抑制控制、指向、Fitts 指向和连续追踪行为，并形成可复现的 CSV 与 Python 分析管线。明确边界：这是行为学与工程原型，不是临床系统。

- 目标人群/使用场景：{{课程演示 / 方法验证 / 实验室预实验}}
- 不适用场景：{{诊断、治疗、筛查、监护、健康建议}}
- 数据来源：{{real / synthetic}}；若为 synthetic，说明生成参数与随机种子。

### 1.2 系统结构

- 前端：`web/index.html`、`web/js/*.js`、`web/styles.css`；原生 HTML/CSS/JS；`requestAnimationFrame` + `performance.now()`；`pointermove` + `getCoalescedEvents()`；`localStorage`；四表 CSV。
- 数据层：`session_meta.csv`、`trials.csv`、`clicks.csv`、`trajectories.csv`；`data_version = {{1.5}}`；`data_source`。
- 分析层：`analysis/src/preprocess.py`、`features.py`、`model.py`、`plots.py`、`run_all.py`。
- 输出：特征表、模型 JSON、10 张 300 dpi 图、报告与自检。

### 1.3 任务与质量控制

- 校准：{{5 次}}；SRT：{{5 练习 + 30 正式}}；Go/No-Go：{{5 + 40，28 Go / 12 No-Go}}；指向：{{5 + 25}}；Fitts：{{5 + 40，2×2 条件，10/条件}}；追踪：{{30 s，6 s 周期，目标半径 40 px}}。
- 质量控制：练习剔除、`rt_ms < 100` 剔除、命中/落点规则、轨迹 ≥ {{8}} ms 降采样、数据来源标记、演示模式隔离。
- 隐私：本机 `localStorage`、无上传、无第三方脚本；导出由用户主动触发。

### 1.4 复现方式

```powershell
python -m pip install -r analysis/requirements.txt
python scripts/generate_synthetic.py --n-subjects {{24}} --seed {{42}}
python analysis/src/run_all.py
```

## 2. 实验验证

### 2.1 数据

- 样本：{{24}} 人；{{fatigue 12 / normal 12}}；数据来源：{{synthetic}}。
- 记录量：trials {{3864}}；clicks {{1920}}；trajectory points {{106608}}。
- 预处理：去除练习 {{600}} 条；剔除 `rt_ms < 100` {{21}} 条；正式有效 {{3243}} 条。
- 分组操作化定义：`kss >= 7` 或 `sleep_hours < 6.5` 记为 fatigue；否则 normal。说明这不是临床分类。

### 2.2 特征与模型

- 21 个特征：{{逐项列出 features.py 的 FEATURES}}。
- 主模型：{{StandardScaler + LogisticRegression，L2，C=1.0，class_weight=balanced}}；对照：{{RandomForest}}。
- 验证：{{LOO（n<25）/ 分层 5 折}}；{{200}} 次置换；{{1000}} 次 bootstrap；固定 `random_state=42`；不针对测试集调参。
- 指标：AUC、灵敏度、特异度、F1、混淆矩阵、ROC；报告 95% CI 与 p 值。

### 2.3 结果表

| 指标 | 结果 |
|---|---|
| Logistic AUC | {{0.889}} |
| RF AUC | {{0.882}} |
| 灵敏度 / 特异度 / F1 | {{0.667 / 0.917 / 0.762}} |
| 混淆矩阵 TN/FP/FN/TP | {{11 / 1 / 4 / 8}} |
| 置换 p | {{0.005}} |
| Bootstrap 95% CI | {{0.727–1.000}} |
| Fitts TP（范围） | {{6.07（5.78–6.46）bit/s}} |
| Fitts R² 均值 | {{0.407}} |
| 追踪在目标内比例 | {{0.999}} |
| 追踪滞后 | {{−2.5 ms}} |

### 2.4 图表

- 图 1：SRT / Go-No-Go RT 箱线图。
- 图 2：正式 SRT RT 曲线。
- 图 3：ROC。
- 图 4：特征相关热图。
- 图 5：指向落点与 2σ 椭圆。
- 图 6：按组 Gaussian KDE。
- 图 7：Fitts MT–ID 回归。
- 图 8：典型轨迹。
- 图 9：追踪误差曲线。
- 图 10：六维相对画像（样本内归一化）。

## 3. 结果讨论

### 3.1 行为指标

围绕 {{RT 中位数、RT-CV、漏按/误按、指向偏差与随机误差、Fitts TP/R²、路径效率、追踪误差/滞后}} 解释结果。区分描述性结果与推断性结果；不要用单个指标给个体贴标签。

### 3.2 模型解释

讨论 {{AUC、灵敏度/特异度、置换 p、bootstrap CI、Cohen's d、RF 重要性}}。说明：小样本、合成数据、特征相关和 LOO 可能造成乐观或波动；AUC 不是临床准确率。

### 3.3 智能医学工程意义

- 行为数字表型：把反应时、抑制控制、指向和追踪作为可量化的行为信号；需要与睡眠、问卷、环境和其他模态联合解释。
- 质量控制：校准、练习、剔除规则、采样率声明、数据来源和随机种子优先于模型分数。
- 可解释与可审计：固定特征顺序、保存模型 JSON、输出 ROC/混淆矩阵/置换结果。
- 隐私-by-design：本地存储、无上传、无第三方依赖。
- 人机协同：系统适合作为实验/教学/算法验证原型；临床或健康应用需要伦理审批、器械合规、外部验证和专业人员参与。

### 3.4 与已有工作的关系

用 Fitts 定律、反应时方法、ISO 9241-9 和睡眠/疲劳研究解释任务设计；明确本项目没有复制某个商业产品或训练应用。

## 4. 局限与医学用途 / AI 边界

### 4.1 局限

- 样本：{{24 人，12/12，合成数据}}；无外部验证，不能外推到真实人群。
- 测量：浏览器刷新率、指针事件合并、输入设备、系统负载会影响 RT 与轨迹；轨迹采样率不等于硬件采样率。
- 统计：LOO 小样本、单一随机种子、未做多重比较校正；AUC 与 p 值只描述本次数据。
- 指标：{{追踪在目标内比例接近天花板；Fitts R² 受条件覆盖与噪声影响}}；需要在真实数据中重新评估。
- 分组：`kss/sleep` 操作化定义不是临床分类标准；不能据此判断“疲劳程度”或疾病。

### 4.2 医学用途边界

本项目**不是医疗器械**，不用于诊断、治疗、筛查、监护或临床决策；不提供医学建议。任何临床或健康相关用途都必须经过伦理审批、适用法规/器械合规、外部验证与专业人员参与。

### 4.3 AI 边界

模型输出是统计概率，不是疾病标签；不得用单个概率对个人作出健康、就业、教育或其他高影响决定。若未来引入大模型或自动化解释，必须保留人工复核、数据来源标记、失败模式说明与可追溯记录。

### 4.4 参考文献

1. Fitts, P. M. (1954). The information capacity of the human motor system in controlling the amplitude of movement. *Journal of Experimental Psychology*, 47(6), 381–391.
2. MacKenzie, I. S. (1992). Fitts' law as a research and design tool in human-computer interaction. *Human-Computer Interaction*, 7(1), 91–139.
3. International Organization for Standardization. (2000). *ISO 9241-9:2000 — Ergonomic requirements for office work with visual display terminals (VDTs) — Part 9: Requirements for non-keyboard input devices*.
4. Luce, R. D. (1986). *Response Times: Their Role in Inferring Elementary Mental Organization*. Oxford University Press.
5. Dinges, D. F., & Powell, J. W. (1985). Microcomputer analyses of performance on a portable, simple visual RT task during sustained operations. *Behavior Research Methods, Instruments, & Computers*, 17(6), 652–655.

