# dsh-image-annotator

在 DeepSeek Harness 的聊天里直接标注、编辑图片。

> 当前版本：0.1.2 · 许可证：MIT

## 安装

1. 从 [Releases](https://github.com/zhaoqibo9-sudo/dsh-image-annotator/releases) 下载 `dsh-image-annotator-0.1.2.tgz`（或在本仓库 `npm pack` 自己生成）。
2. 在 DSH 会话里让智能体执行：

   ```
   plugin_manager install_bundle target="file:/绝对路径/dsh-image-annotator-0.1.2.tgz"
   ```

   或命令行（等价于 pnpm）：

   ```bash
   dsh plugin --profile <profile> add file:/绝对路径/dsh-image-annotator-0.1.2.tgz
   ```

   并把它加进 `~/.dsh/profiles/<profile>/package.json` 的 `dsh.profile.bundles`：`"dsh-image-annotator"`。
3. 刷新 / 重启 DSH。聊天图片双击或右键即用。

完整安装、升级与卸载步骤见 [INSTALL.md](INSTALL.md)。

## 怎么用

1. **双击任意聊天图片** → 直接进入标注器（全屏浮层，图片按原图尺寸载入）。
2. 或者 **右键图片 → 「标注编辑」**。

## 工具条

| 项 | 作用 |
| --- | --- |
| 画笔 / 高亮 / 矩形 / 椭圆 / 箭头 / 文字 | 六种标注工具；7 种预设颜色、3 档线宽 |
| 撤销 / 重做 | 按笔画回退，栈不设上限 |
| 清空 | 抹掉全部标注，回到原图 |
| 复制 | 把「原图 + 标注」合成 PNG 写入剪贴板，可直接粘进聊天框 |
| 保存 PNG | 导出到下载目录，文件名 `<图片名>-标注.png` |
| 关闭 | 退出标注器（Esc 同效） |

快捷键：`Esc` 关闭，`Ctrl/⌘+Z` 撤销，`Ctrl/⌘+Shift+Z` 重做。

## 行为说明

- 直接编辑原图，**不是**把标注画在聊天里的缩略图上；导出与复制走全分辨率（用 `naturalWidth/naturalHeight`）。
- `dblclick` 走 document 捕获阶段，并对 `IMG` 有 3 道过滤：原生尺寸 ≥ 64px、不在标注器自身 DOM 内、标注器未打开。普通文字双击不受影响。
- 浮层挂在 `shell.overlay` 槽位（`replaceRisk: none`，纯新增），不遮挡、不替换任何自带 UI。
- 中英文文案随 DSH 语言设置切换（`locale/zh.json`、`locale/en.json`）。

## 已知边界

- 图片没有可用 URL（纯 data URL 且无 https 来源）时，右键行会提示「这张图片没有可用的地址」。
- 只处理位图（`IMG`）；PDF、代码块、SVG 图标双击不触发。

## 兼容性

- 仅 Web 端 client 插件，不依赖 Node 端能力。
- `engines.dsh`：`>=0.2.0-rc.1`；已在 macOS 桌面版 DSH 0.4.0-rc.1 上运行验证。

## 许可证

[MIT](LICENSE)
