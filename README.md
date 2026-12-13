# Codex Fast Switch

[English](README.en.md)

让使用 **API Key 或中转服务** 的 Codex 桌面端也能使用原生 **Standard / Fast** 开关，包括设置页和会话内的模型菜单。支持 macOS、Windows，以及 App 更新后的兼容补丁自动应用。

补丁开启的是客户端已有的控件，不提供 OAuth 登录、订阅或优先处理额度。Fast 请求发送 `service_tier: "priority"`，实际速度和费用取决于模型与服务商支持。

新 Rspack 版本还支持原生 **Ultrafast** 菜单，发送 `service_tier: "ultrafast"`。补丁同步本地 API Key 后端的速度元数据，避免旧后端把这个参数丢弃；适用于 GPT-6.1 Sol、GPT-6 Astra，以及在 `config.toml` 中选择的 GPT-6.2 Sol / Astra。其他未选择的新模型保持隐藏，OAuth 和已有自定义模型目录保持原有处理方式。服务商是否接受及实际处理档位仍由服务端决定。[官方 Ultrafast 说明](https://developers.openai.com/api/docs/guides/ultrafast-mode)

Windows build 29803、30866 和 38863 原生提供 GPT-6.2 Sol / Astra。使用对应或更新的补丁（29803 对应 revision 15，30866 对应 revision 16，38863 对应 revision 17），可在 **设置 → 常规 → 速度** 选择 **Ultrafast**。

## 界面预览

原生 Speed 菜单、展开的模型与推理强度菜单，以及收起后的会话模型控件：

<img src="docs/assets/fast-speed-menu.png" alt="Codex 设置页的原生 Standard / Fast 速度菜单" width="780">

<p>
  <img src="docs/assets/fast-model-menu.png" alt="展开的会话模型菜单：6 Astra、Ultra 推理强度、Fast 开关和推理强度滑块" width="245" align="middle">
  &nbsp;&nbsp;
  <img src="docs/assets/fast-model-control.png" alt="实心 Fast 闪电、完整模型名和紫色 Ultra 标识" width="180" align="middle">
</p>

## 一键安装

先安装官方 Codex 桌面端。以下命令用于安装或升级，会自动应用补丁、开启更新监控，并在需要时正常退出和重开 App。

一键入口跟随 `main` 的最新通过 CI 的构建，不需要发布 Release。每次运行 `install` 都会在线检查最新提交、校验下载包并安装；相同版本会检查和修复现有安装。推送后等待 CI 构建和发布完成即可，检查失败时继续提供上一份通过的构建。只有运行脚本时才检查 Fast Switch 工具更新。

以前从 Release 下载的 `install.cmd` 内嵌固定版本，需要从下面的链接重新下载一次。新脚本保存后可反复使用，每次都会检查最新版；Release ZIP 仍可用于安装固定版本。

### macOS

在终端执行：

```sh
curl -fsSL https://infinityf4p.github.io/codex-fast-switch/install.sh | /bin/sh
```

这就是补丁和后续更新的固定入口：不需要克隆仓库、修改本地脚本或安装 npm 依赖。每次执行都会下载最新通过 CI 的工具包，识别当前官方 App，应用对应版本的补丁并重新打开原来的 App。若 App 没有响应正常退出，手动执行这条命令会在等待后发送一次系统退出信号，再继续替换；自动更新监控仍会先保留原版并在失败时停止。

安装后继续从原来的 App 图标启动。首次切换到本地签名时，若出现 `Codex Storage Key` 钥匙串提示，请选择“始终允许”。后续补丁复用同一张本机证书。[签名说明](docs/local-signing.md)

补丁安装成功后，工具只保留最近一份 App 回滚备份。后台工具升级成功后也只保留上一版。新备份使用 `.noindex` 后缀，避免在聚焦搜索中显示重名应用。正在运行或仍待恢复的副本会跳过清理。

### Windows

在 PowerShell 执行：

```powershell
& { $fastInstaller = Join-Path $env:TEMP 'codex-fast-install.cmd'; Invoke-WebRequest 'https://infinityf4p.github.io/codex-fast-switch/install.cmd' -OutFile $fastInstaller -UseBasicParsing -ErrorAction Stop; & $fastInstaller }
```

也可以直接下载并双击 [install.cmd](https://infinityf4p.github.io/codex-fast-switch/install.cmd)，无需手动解压或安装 npm 依赖。

**更新 Codex** 时，直接在 **Codex Fast** 里点更新。若 Microsoft Store 已在后台更新原版，正常退出 Fast 后会自动同步，直接重开也会检查。兼容的新版本会自动应用已有规则，无需每次运行安装脚本。仅时间戳变化时不重打补丁。

**更新 Fast Switch 工具** 时，运行一次最新的 `install.cmd`。后台不会自行下载新版工具。若新版 Codex 改动了速度逻辑或更新接口，兼容性检查会保留当前副本，等工具适配后再运行脚本。

Windows 会保护[商店应用的安装文件](https://learn.microsoft.com/zh-cn/windows/msix/desktop/desktop-to-uwp-behind-the-scenes)。Fast Switch 保留官方安装，只在本地副本中修改程序和资源。新版启动且上一版通过校验后，后台保留上一份副本用于回滚，跳过使用中或无法确认归属的副本。

Windows 的补丁副本位于 `%LOCALAPPDATA%\Codex Fast Switch\versions\<id>\app`。安装后使用固定的 **Codex Fast** 开始菜单入口或 ZIP 包中的 `Open Codex Fast.cmd`；启动器读取当前版本记录，启动前检查是否需要同步本机官方新版。

默认安装会把当前用户桌面、开始菜单及任务栏快捷方式目录中，可识别的原版和旧副本 `.lnk` 统一接到补丁启动器。监控器也会纠正 App 启动后重新写入的版本路径。原版快捷方式先备份，卸载时恢复；带自定义参数或由所有用户共用的快捷方式保留。商店自动生成的应用入口仍打开原版，固定的是商店入口时需取消固定并改为固定 **Codex Fast**。退出时使用 `Ctrl+Q` 或托盘菜单的 Quit，关闭窗口可能只是最小化到托盘。

需要开机启动时，在 Windows **设置 → 应用 → 启动**中启用 **Codex Fast**，并关闭官方 **Codex / ChatGPT** 项。支持原生后台启动的版本（包括 App 26.1013.40934）会直接驻留托盘，不弹出窗口。此项默认关闭，与补丁更新监控独立；升级副本时保留你的开关设置，卸载时移除。

Windows 补丁 revision 10 复用 App 原生的更新按钮。点击一次即可从官方更新源下载 **ChatGPT（Codex）** 的签名安装包、更新官方 App，再检查补丁兼容性，通过后正常退出、制作新版补丁副本并重新打开。下载使用 Windows 系统代理，进度显示在原生更新界面中，不再需要先去商店手动更新。安装包含后台服务的官方包时，Windows 可能要求确认管理员权限。下载或兼容性检查失败时当前 App 保持运行；补丁安装失败保留旧副本。

本机版本每分钟检查一次，优先查询 App 自身使用的官方更新源，无法查询时回退到 Microsoft Store 目录。成功结果缓存 30 分钟；手动检查更新会立即重新联网。联网失败会显示“暂时无法检查官方更新”，已发现的新版提示会保留，不会把本机两个旧版本相同误报为官方最新版。首次启用完整自动升级需要运行一键安装入口升级到 revision 10。仅检查更新不会下载或安装官方包。

revision 13 处理官方更新信息已发布、安装包却返回 404/410 的情况：自动尝试通过 WinGet 更新对应的 Microsoft Store 产品，并核实实际安装版本。商店也尚未提供新版时显示“官方更新正在发布”，保留当前版本，五分钟后可重试；本地补丁升级仍可继续。该版同时适配 Windows 后端的 Ultrafast 元数据格式。

更新完成会自动打开新版补丁副本，沿用更新前的用户目录。更新助手独立于 App 运行；若助手在副本发布后中断，已启用的监控器会接续重开。已经手动打开时不会重复启动，普通退出、取消更新或超过 30 分钟的旧请求不会自动重开。已有安装重新运行一次最新 `install.cmd` 即可更新这个助手，无需等待新 Release。

已有安装先运行一次包含 revision 10 的 `install.cmd` 更新工具。后续常规更新不再要求逐版本添加运行时哈希：脚本检查 OpenAI 签名、运行时版本配对和更新器接口结构；只有不兼容的样式项回退到原生显示，仍兼容的完整模型名与实心 Fast 标识会保留；Fast 功能仍必须通过校验。旧工具的 `Cannot identify ... ASAR integrity resource` 报错不需要重装官方 App 或清理个人数据。Fast 请求逻辑或更新接口发生不兼容改动时，仍可能需要新版脚本。

revision 10 适配 App 26.1013.40934 的新版请求结构：按稳定的 Fast 认证片段及输入输出关系识别，同时校验主进程和界面进程，减少无关请求字段变化导致的更新失败。该版紧凑栏布局与颜色使用原生显示，完整模型名和实心 Fast 标识继续保留。

revision 7 新增独立的 `compact-colors` 结构适配：收起模型栏的 Ultra 使用原生紫色 `--color-chart-purple`；实心 Fast 标识与模型名使用主文字色 `--color-text`，浅色主题为深灰，深色主题为浅灰。完整布局无法适配时，只要颜色结构仍可识别，就保留这两项颜色修正；未知颜色结构单独回退到原生显示，不会因此阻止核心功能仍兼容的更新。

## 怎么切换 Fast

| 操作位置 | 生效范围 |
| --- | --- |
| Settings > General > Speed | 设置新会话的默认速度，已有会话保持原选择 |
| 当前会话的模型菜单 | 开关该会话的 Fast，下一条消息生效，其他会话不受影响 |
| 回复正在生成时切换 | 已提交的请求保持原档位，下一条消息使用新选择 |

部分版本的会话内开关显示为 **More usage**。关闭 Fast 后，请求省略 `service_tier`，由服务商的默认策略决定处理档位。

上述会话行为依据 2026-09-05 的 Windows App **26.901.41600 (7982)**、补丁 revision 2、`gpt-6-astra` 九次普通回复测试，包括一次生成中切换；尚未覆盖工具调用回合中的后续模型请求，也不代表速度或计费保证。

## 其他安装方式

从 [Releases](https://github.com/infinityf4p/codex-fast-switch/releases/latest) 下载对应平台的 ZIP，解压后运行：

- **macOS：** `Install or Update.command`。
- **Windows：** 根目录的 `install.cmd`。

辅助脚本位于 `launchers/macos` 或 `launchers/windows`；旧版发布包放在根目录。`Apply and Restart` 用于单次应用并重开，`Check Status` 查看状态，`Disable Automatic Fast` 停止自动监控并保留已安装的补丁。

## 源码安装与编译

需要 Git、Node.js **22.12+**。macOS 还需 Xcode Command Line Tools（`xcode-select --install`）；Windows 无需另外安装编译器。

```sh
git clone https://github.com/infinityf4p/codex-fast-switch.git
cd codex-fast-switch
npm ci --ignore-scripts
npm run build
node cli.cjs setup
```

`node cli.cjs doctor` 只检查兼容性，`node cli.cjs status` 查看状态。自定义安装位置可使用 `node cli.cjs setup --app "应用路径"`。

检查、测试和生成当前平台的发布包：

```sh
npm run check
npm test
npm run package
```

## 卸载

### macOS

先用 **Command-Q** 完全退出 Codex，再在终端执行：

```sh
curl -fsSL https://infinityf4p.github.io/codex-fast-switch/uninstall.sh | /bin/sh
```

脚本调用已安装的恢复程序，停用自动监控并恢复原 App，随后可从原图标打开。保留 Codex 的个人配置、会话，以及补丁的恢复记录和本地签名证书，便于恢复或以后重装时复用签名。不要在恢复成功前删除备份。

ZIP 安装也可运行 `Restore Original App.command`；源码安装可执行 `node cli.cjs restore`。自定义状态目录使用 `sh uninstall.sh --state "目录"`，自定义 App 使用 `--app "应用路径"`。

### Windows

在 PowerShell 执行，或直接下载并双击 [uninstall.cmd](https://infinityf4p.github.io/codex-fast-switch/uninstall.cmd)：

```powershell
& { $fastUninstaller = Join-Path $env:TEMP 'codex-fast-uninstall.cmd'; Invoke-WebRequest 'https://infinityf4p.github.io/codex-fast-switch/uninstall.cmd' -OutFile $fastUninstaller -UseBasicParsing -ErrorAction Stop; & $fastUninstaller }
```

正常退出补丁副本，还原本工具改动的原版快捷方式，移除监控和补丁安装文件，保留 Codex 的个人配置和会话。源码安装也可执行 `node cli.cjs uninstall`。

## App 版本支持

官方更新会替换应用文件，后台工具会自动给兼容的新版本重新应用补丁。模块改名或请求增加无关字段时，工具会核对速度选择逻辑和请求字段。遇到不兼容的图标或模型标签时，保留对应的原生外观。若核心逻辑无法确认，工具会停止并提示。等适配发布后，再运行上方安装命令即可更新工具。

部分[测试记录](docs/tested-builds.md)如下。

| 平台 | 已测试的 App 版本 | 验证范围 |
| --- | --- | --- |
| Windows x64 | **26.1209.41427 (40556)** | 官方归档与后端数据、模拟退出与重开。另用 27194、29803、30866、38863 验证模块和更新器识别。40556 尚未实测 Windows 桌面启动 |
| macOS Apple Silicon | **26.1209.32027 (39845)** | 隔离副本自动应用、签名及时间戳变化。另用 25471、29030、29803、30866、39845 的官方文件验证模块编号变化 |
| macOS Apple Silicon | **26.901.41600 (7982)** | 补丁 v0.2.4：Fast/Standard 请求、原生模型控件、本地签名和恢复原版 |
| macOS Apple Silicon | **26.901.41123 (7942)** | 补丁 v0.1.0：Fast/Standard 请求、自动监控和恢复原版 |
| Windows x64 | **26.901.41600 (7982)**，Store 包 **26.901.5280.0** | 本地副本、Fast/Standard 请求；revision 2 另有已有会话切换测试 |
| Windows x64 | **26.901.51231 (8109)**，Store 包 **26.901.6511.0** | revision 3 原生更新按钮、同版本源切换、补丁副本制作和保留配置重启；隔离副本实测 |
| Windows x64 | **26.908.40834 (8881)**，Store 包 **26.908.4834.0** | revision 4：从 8109 的独立 Fast 副本点击原生按钮升级，保留配置重启与官方 EXE 签名；Fast/Standard 请求和紧凑模型控件通过 |
| Windows x64 | **26.911.61220 (9647)**，Store 包 **26.911.7940.0** | 原生按钮隔离升级已验证；revision 7：保留 GPT-6 Astra 完整名称，Ultra 紫色与实心 Fast 主文字色通过深浅主题验证，Fast/Standard 请求通过 |

Windows 还检查官方签名、运行时配对和已有的嵌入式 ASAR 清单。兼容性检查失败时，Windows 保留可用副本，macOS 保留或恢复该版本的官方原版，不会降级官方 App。Intel Mac 和 Windows ARM64 尚未实测。可运行 `node cli.cjs doctor` 检查本机版本是否可识别。

系统要求：macOS 13+ 和支持克隆的 APFS；Windows 10 2004+ / 11 及 Owl 客户端。官方 App 自身的系统要求仍然适用，Linux 不支持安装。macOS 使用本地证书重签名；Windows 旧运行时的补丁 EXE 未签名，已验证的新 Owl 运行时则保留官方 EXE 签名。系统权限或应用控制策略仍可能限制副本运行。

以上为对应补丁版本的测试记录，不代表每次文档或目录调整都重新完成了 App 集成测试。安装和卸载不调用模型 API，也不修改中转站配置。

更多说明：[Windows](docs/windows.md) · [验证方式](docs/validation.md) · [测试记录](docs/tested-builds.md) · [安全说明](SECURITY.md)。

本项目由 infinityf4p 维护，采用 [MIT](LICENSE) 协议，与 OpenAI 无隶属关系。[第三方许可](THIRD_PARTY_NOTICES.md)
