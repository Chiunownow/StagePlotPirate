# StagePlotPirate

> 使用 StagePlotPro 的素材，在 draw.io 上制作舞台布局图

[English](README.md) | [简体中文](README_CN.md)

![example](src/screenshot.png)

StagePlotPro 是一款深受舞台工程师和乐队演出团队喜爱的舞台布局工具，因其简洁高效而备受推崇。不幸的是，其作者 [Albert Francis 可能已去世](https://www.reddit.com/r/livesound/comments/1700war/is_stageplotpro_dead/)（愿逝者安息），导致官方购买渠道下线，这款优秀的软件也无法继续获取。

为延续其在乐队现场演出工作中的重要作用，我们将原软件的图片素材移植到 draw.io。这一解决方案不仅让用户能够在现代化工具中继续创建专业的舞台布局图，还致敬并延续了 StagePlotPro 的卓越贡献。

---

## StagePlotPirate（独立舞台图编辑器）

仓库同时提供一个轻量级、适配手机的舞台图编辑器，无需 draw.io、账号、后端或 API 密钥。图例使用原项目的写实俯视素材，共 361 个去重图例；舞台图以紧凑 JSON 保存，并可导出为图片内嵌的独立 SVG 文件。界面支持简体中文和英文。

```sh
npm run dev
```

然后访问 [http://localhost:4173](http://localhost:4173)。画布采用直接操作：点击图形即可选中，拖动图形即可移动，拖动画布空白处即可框选；把素材拖到画布可指定位置。多个对象选中后可使用共同的角柄一起缩放，也可通过旋转柄整体旋转。按 Ctrl/⌘+G 组合，Ctrl/⌘+Shift+G 取消组合；组合保存在项目中，也可「保存组合」到图层面板，以后重复插入。对象名称始终使用英文，素材搜索支持中文关键词。选中对象后按 Ctrl/⌘+[ 或 ] 可快速下移/上移一层，配合 Shift 可直接置于底层/顶层。工具栏可添加文本框，并在属性栏设置文字颜色、背景、边框、字号、粗体、斜体、删除线和下划线。舞台宽深会按真实比例改变舞台区域，并约束对象位置。按住空格或鼠标中键可临时平移，触屏设备支持双指平移/缩放。使用 Ctrl/⌘+滚轮或工具栏缩放。侧栏提供可搜索素材库和可选择的图层列表；移动端使用固定导航切换画布、素材/图层和属性/AI 面板。通过顶部「导出」菜单下载 SVG、高清 PNG 和 JSON，或使用浏览器打印对话框另存为 PDF。JSON 文件也可重新导入。若默认端口被占用，可运行 `PORT=4174 npm run dev` 使用其他端口。

361 个常用图例已参照 PNG 重新绘制为平滑的多层明暗 SVG 路径，编辑器和导出文件不再引用 PNG。生成的 SVG 路径总计约 1.4 MB，小于该素材库使用的源 PNG 总量。重新生成素材需使用 Python 3.12 安装 OpenCV（`python3.12 -m pip install opencv-python-headless`），然后运行 `python3.12 scripts/generate-assets.py`。

### AI Agent 集成

在编辑器的「AI 助手」面板中复制 Agent 提示词，并将舞台需求交给你选择的 AI 工具。把 AI 返回的 JSON 粘贴回来，即可创建或调整舞台图。此工作流不要求应用连接模型服务，也不会发送项目数据；字段、操作和坐标约定请见 [Agent JSON 规范](app/agent-schema.json)。运行模型和验证器测试：`npm test`。

### 编辑器功能

- 361 个按朝向去重的轻量 SVG 图例，包含独立的木吉他、电吉他和不同品牌设备型号。
- 舞台名称和宽深比例编辑，尺寸会改变实际舞台区域；对象会约束在舞台内。
- 可格式化文本框：编辑文字颜色、背景色、边框色、字号、粗体、斜体、删除线和下划线。
- 设备图形保持清爽，不显示名称和颜色标签；图层列表仍可识别和管理对象。
- 默认直接选择图形、空白拖动框选；选中对象可快捷复制/删除，图层列表便于管理复杂舞台图。
- 单击选中设备后可直接拖动移动、通过角柄缩放、旋转柄旋转（按住 Shift 可按 15° 对齐）；舞台网格支持开关。
- 多选对象支持整体缩放和旋转；Ctrl/⌘+G 组合、Ctrl/⌘+Shift+G 取消组合，并可保存常用组合供重复插入。
- 图层面板支持快速上移/下移和置于顶层/底层，快捷键为 Ctrl/⌘+[、Ctrl/⌘+]，加 Shift 可直接置底/置顶。
- 所有舞台元素名称保持英文；素材库同时支持中文与英文关键词搜索。
- 支持素材拖放到指定位置、鼠标滚轮/按钮缩放、空格拖动或鼠标中键平移；方向键微移、Ctrl/⌘+D 复制、Delete 删除，撤销/重做不会抢占输入框的原生编辑快捷键。
- 简体中文/英文界面切换，偏好会保存在本机。
- 自动本地保存、撤销/重做、JSON 项目导入导出。
- 移动端画布适配屏幕宽度，提供固定底部导航和独立图形/属性/AI 抽屉，支持触控放置及拖动。
- 支持 SVG、2400 × 1560 PNG 和打印为 PDF。

## draw.io 图形库

## 使用方法

### 方法一：导入模板与图形库（适用网页版）
> 这种方法会导致 draw.io 默认模板丢失
1. 打开 [此链接](https://app.diagrams.net/#_CONFIG_NY1LCsMwDERP460X6SLrfsg60BOorhoL/AmWTHL8jguFYZ4GIY2bb26ajPOeyHiRxIjucoVHs11/4wI1OvwmFvurK7dQi3ExH2rG7h6ll3pACE+jjddUbZWGl+OUPwpEpvdgJimAtgD/N6s/cxrV8+ML) 
2. 选择使用「Stage Plot Example」模板创建新绘图。
3. 确认左侧图形库已经加载，即可新建空白模板开始使用。

### 方法二：仅导入图形库（适用网页版）
1. 打开 [此链接](https://app.diagrams.net/?clibs=Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FAcoustic%20Guitar%20Players.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FArrows%20and%20Markers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FAudio%20Devices.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FAudio%20and%20Video%20Connectors.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FBass%20Equipment.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FChoir%20and%20Risers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FDJ%20Equipment.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FDrum%20Kit.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FEffects%20Pedals.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FElectric%20Guitar%20Equipment.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FFormatting%20Icons.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FGuitar%20Stands.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FKeyboards.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FLetters%20and%20Characters.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FMicrophone%20Stands.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FMicrophones.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FMusic%20Stands.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FNumbers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPercussion%20Instruments.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPerformer%20Figures.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPianos%20and%20Organs.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPlucked%20Strings.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FPower%20Symbols.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSaxophones.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSeating.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSinger%20Figures.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSpeakers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FStage%20Gear%20and%20Rigging.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FStage%20Monitors.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FStage%20Setups.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FString%20Instruments.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FSynthesizers.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FTables%20and%20Stage%20Items.xml;Uhttps%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FChiunownow%2FStagePlotPirate%2Fscratchpad%2FWind%20Instruments.xml)
2. 左侧分类使用易读的英文标题式名称。素材名称和朝向术语统一使用英文，采用现场制作中的常见表达，也方便国际用户使用。
3. 若图形库没有自动加载，可按方法三逐个打开所需分类库。

### 方法三：手动导入图形库（适用网页版）
> 此方法图形素材托管在本仓库
1. 查看 [图形库分类索引](scratchpad/README.md)，选择所需分类的 XML 文件。
2. 打开所需 XML 文件的 Raw 链接。
3. 在 draw.io 中，前往 **文件 - 打开库 - URL**，粘贴链接并打开。

### 方法四：导入本地图形库XML（适用网页版与本地版）
> 此方法图形素材托管在本仓库
1. 打开[此链接](https://github.com/Chiunownow/StagePlotPirate/archive/refs/heads/main.zip)下载本仓库zip并解压
2. 前往 **文件 - 打开库 - 设备**，按需导入 `scratchpad` 中的细分类图形库 XML 文件。索引页列有各库说明和素材数量。
3. 导入完成后可删除下载到本地的文件

---

![StagePlotLite](src/stageplotlite.png)

或者可以试试[StagePlotLite](https://www.processon.com/view/link/6761e0c85e3c90729eb487dc?cid=6761d3a9f08dd01c527936ff)
