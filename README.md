# Phone 18 Concept · 概念网页模拟器

一个纯前端、**非官方**、可交互的概念手机网页模拟器：锁屏、主屏、灵动岛、控制中心、通知中心与 18 款应用（信息、电话、邮件、时钟、地图、文件、健康、钱包、商店、相机、相册、设置、音乐、天气、日历、计算器、备忘录、浏览器）及多任务切换，全部真实可操作，数据只存浏览器 localStorage。

> **非官方声明**：本项目是非官方概念设计，不代表 Apple 或任何厂商的真实产品、规格、价格与发布日期；不使用 Apple Logo、商标、官方图标/字体/壁纸/素材；不宣称与 Apple 有任何关联、授权或合作。界面中性标识为 “Phone 18 Concept / Concept Phone”。

在线演示：https://jk1186439-dotcom.github.io/iphone18-web-concept/

![桌面截图](docs/screenshot-desktop.png)
![移动端截图](docs/screenshot-mobile.png)

## 功能亮点
- 锁屏上滑解锁、通知卡片、手电/相机快捷；主屏 18 个自制图标、Dock、左右切页、长按抖动、搜索
- 灵动岛 6 种活动状态（空闲/音乐/计时器/录音/导航/通话），点击展开、滑动切换
- 控制中心下拉、亮度/音量滑块、8 个开关；通知中心展开/清除/空状态
- 相机 Canvas 模拟取景、快门入相册；相册大图/缩放/收藏/多选；音乐唱片旋转与真实进度
- 天气粒子与多城市、日历新建事件、计算器（含键盘与除零）、备忘录增删改撤销、浏览器 Mock 标签页
- 多任务卡片堆叠、上滑关闭、点击恢复；手势条回主屏/多任务
- 主题 light / dark / glass（液态玻璃）/ OLED，动效速度 0.5x/1x/1.5x，减少动态效果，音效开关，低帧自动 eco
- 可安装 PWA（manifest + 自制图标，含 maskable / apple-touch-icon），service worker 离线壳：导航 network-first 防旧版粘滞、静态资源 cache-first，离线可打开；theme-color 跟随四主题
- 设置页存储用量 + 备份导出/导入（白名单校验、原子回滚）；全部状态载入逐字段校验自愈，脏数据不崩页
- 键盘快捷键：Ctrl/⌘+K 全局搜索、Ctrl/⌘+Shift+H 回主屏、Esc 返回（锁屏/浮层/输入框不触发，设置页有指南）
- 主屏小组件（天气/日历/健康/音乐）、6 张壁纸、通知分组点按深链、全局内容搜索
- hash 路由恢复状态（`#/lock`、`#/home`、`#/app/camera`、`#/control-center`，可带 `?theme=glass&speed=1.5`）

## 本地运行
```bash
npm install
npm run dev
```

## 测试
```bash
npm run typecheck
npm run test        # Vitest 单元测试
npm run build
npm run test:e2e    # Playwright E2E（自动构建+预览）
npm run report      # 生成 TEST-REPORT.md
```

## 部署
Vite `base` 已设为 `/iphone18-web-concept/`，hash 路由避免刷新 404。推送到 GitHub 后用 GitHub Actions（`.github/workflows/deploy.yml`）或 `gh-pages` 分支部署到 GitHub Pages。

## 目录结构
```
src/
  app.ts            壳层编排与全部屏幕渲染/交互
  shell/registry.ts 应用注册表（18 个应用元数据）
  styles/           tokens/base/layout/components/glass/motion
  motion/           动效库（弹簧/手势/涟漪/toast/骨架屏/进度）
  lib/              storage/router/calc/audio/perf/a11y/image/state/backup/maps/files/health/wallet/store/search/widgets/notifs/shortcuts 等纯函数
public/             manifest.webmanifest、sw.js 离线壳、自制 icons
  tests/unit|e2e    Vitest + Playwright
```

## 如何新增屏幕/应用
1. 在 `src/shell/registry.ts` 的 `APPS` 增加一条元数据（id/name/icon/hue/page）。
2. 在 `src/app.ts` 的 `appHTML()` 增加对应 `case` 渲染，在 `bindApps()` 绑定交互。
3. 状态存 `phone18:` 命名空间；补一条 E2E 用例。

## 素材版权
所有图标为 emoji + CSS 渐变自制；壁纸为 CSS 多层渐变；相册图片为代码生成的渐变图；相机取景为 Canvas 绘制；音效为 Web Audio 合成。无第三方版权素材、无外部大图/音频/字体。

## License
MIT
