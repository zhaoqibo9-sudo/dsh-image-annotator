# 安装 dsh-image-annotator

适用：任何带 **Web 端插件（client half）** 的 DeepSeek Harness（DSH）安装。
插件是纯 client 包：host 半 `index.js` 是空壳，界面全在 `client.js`，挂在 `shell.overlay` 槽位。

包文件：`dsh-image-annotator-0.1.2.tgz`（`npm pack` 产物，含 `package.json` `index.js` `client.js` `cordis.patch.yml` `icon.svg` `locale/` 文档与 LICENSE）。
要求：DSH 版本满足 `>=0.2.0-rc.1`（`engines.dsh`），已在 0.4.0-rc.1 上验证。

## 方式 A：让 DSH 自己装（推荐）

在目标机器的 DSH 会话里，让智能体执行：

```
plugin_manager install_bundle  target="file:/绝对路径/dsh-image-annotator-0.1.2.tgz"
```

装完确认 `plugin_manager list_plugins` 里出现 `include:image-annotator`，且 `enabled: true`、`fiberPhase: "active"`。
若显示 `enabled: false`，再执行一次 `plugin_manager set_plugin target="include:image-annotator" enabled=true`。

## 方式 B：命令行（等价于 pnpm）

```bash
# 1) 装进 profile
dsh plugin --profile <profile> add file:/绝对路径/dsh-image-annotator-0.1.2.tgz

# 2) 注册为 bundle：编辑 ~/.dsh/profiles/<profile>/package.json
#    在 "dsh" → "profile" → "bundles" 数组里加一行：
#      "dsh-image-annotator"

# 3) 重启 DSH
```

`<profile>` 是目标 profile 名（本机为 `desktop`；桌面端与 `dsh web` 各用一个 profile）。

## 方式 C：免安装（拷目录）

```bash
cd ~/.dsh/profiles/<profile>/node_modules
tar -xzf dsh-image-annotator-0.1.2.tgz
mv package dsh-image-annotator
```

然后同样执行方式 B 的第 2、3 步。

## 从源码链接（开发者）

```bash
git clone https://github.com/zhaoqibo9-sudo/dsh-image-annotator.git
cd dsh-image-annotator && npm pack
dsh plugin --profile <profile> add link:/绝对路径/dsh-image-annotator
```

再把 `"dsh-image-annotator"` 加入 `dsh.profile.bundles`，重启后生效。

## 验证装好了

1. 重启 / 刷新后，任意聊天图片 **右键** 出现「标注编辑」一行。
2. **双击** 任意聊天图片直接打开标注器（全屏浮层，工具条在顶部）。
3. 终端可查配置是否进了组合树：

```bash
dsh --profile <profile> --dump-config | grep image-annotator
```

## 卸载

```bash
# 1) package.json 的 dsh.profile.bundles 里删掉该行
# 2) 清依赖，并重启 DSH
dsh plugin --profile <profile> remove dsh-image-annotator
```

或让智能体执行 `plugin_manager action=remove_bundle target=dsh-image-annotator`。

## 常见问题

- **右键没有「标注编辑」**：包没被 profile 的 `bundles` 收进去，或 DSH 没重启。
- **双击没反应**：图片显示边长 < 64px 的图标被刻意跳过；纯 `data:` 图片且无来源地址时无法载入原图。
- **装了但报槽位冲突**：`shell.overlay` 用的是 `replaceRisk: none` 的新增座位，正常不会冲突；若同时装了两个同名包，删掉其中一个。
