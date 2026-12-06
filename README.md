# 勇者斗恶龙怪物仙境·图鉴

《勇者斗恶龙怪物仙境4：枯木国的碧安卡与芙萝拉》（DQM4）的辅助图鉴工具。纯前端、零依赖。

> **在线体验**：[https://abububu903.github.io/dqm4-assistant/](https://abububu903.github.io/dqm4-assistant/)（点击直接打开，无需安装）

## 功能

- **图鉴浏览**：全部怪物头像 + 编号 + 阶级，默认按稀有度排序，支持系列/阶级/类型筛选与搜索
- **怪物详情**：整合在一页——能力值六维雷达图、特性（按体型/等级）、天生特技、弱点耐性、出没地点、掉落物、配种关系
- **合成树**：流程图展示，支持展开层数、缩放、全屏拖拽平移
- **初始伙伴**：按游戏内两角色问答规则查询对应怪物
- **移动端适配**：390px 视口下良好阅读体验

## 使用方法

两种方式任选：

- **在线**：直接访问 [https://abububu903.github.io/dqm4-assistant/](https://abububu903.github.io/dqm4-assistant/)，推荐 Chrome
- **本地**：下载/克隆本仓库后双击 `index.html`（或拖入浏览器）。所有数据和图片均为本地文件，无需联网、无需服务器

## 数据来源

- 怪物数据与怪物头像：抓取自 [MetalKid's DQM4 Database](https://dev.metalkid.info/DQM4)，以本地快照形式存放于 `data/` 和 `sprites/`
- 初始伙伴数据：`dqworldcn.com`
- 人物头像与 Logo：用户提供的本地图片

`fetch_data.js` / `fetch_sprites.js` 为数据抓取脚本，`split_details.js` 把全量详情拆成单怪物分片（`data/details/`）与反向索引，`mobile-check.js` 为移动端布局验证脚本，仅开发维护时使用，运行时不加载。

详情数据按怪物分片存放，点开某只怪物时才加载对应文件，因此首屏图鉴打开很快。

## 版权声明

本工具为非官方粉丝作品，仅供个人学习与娱乐使用。游戏数据及图片版权归 SQUARE ENIX 及相应权利人所有。
