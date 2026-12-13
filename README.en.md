# Codex Fast Switch

[简体中文](README.md)

Enable Codex's native **Standard / Fast** controls when using an **API key or relay**, both in settings and in each conversation's model menu. Supports macOS, Windows, and automatic reapplication after compatible app updates.

The patch exposes controls already in the app. It does not provide OAuth access, a subscription, or priority capacity. Fast sends `service_tier: "priority"`; actual speed and pricing depend on the model and provider.

New Rspack builds also support the native **Ultrafast** menu, sending `service_tier: "ultrafast"`. The patch supplies local API-key backends with speed metadata so older backends do not discard the requested tier. This covers GPT-6.1 Sol, GPT-6 Astra, and GPT-6.2 Sol / Astra selected in `config.toml`. Unselected new models stay hidden; OAuth and explicit custom catalogs retain their existing handling. Provider acceptance and the effective processing tier remain server-controlled. [Official Ultrafast guide](https://developers.openai.com/api/docs/guides/ultrafast-mode)

Windows builds 29803, 30866 and 38863 include native GPT-6.2 Sol / Astra. Use patch revision 15 for 29803, revision 16 for 30866, or revision 17 for 38863, or use a later patch revision. Select **Ultrafast** under **Settings → General → Speed**.

## Preview

Native Speed settings, expanded model and reasoning controls, and the collapsed conversation model picker:

<img src="docs/assets/fast-speed-menu.png" alt="Codex settings with the native Standard / Fast speed menu" width="780">

<p>
  <img src="docs/assets/fast-model-menu.png" alt="Expanded conversation model menu with 6 Astra, Ultra reasoning effort, a Fast toggle, and an effort slider" width="245" align="middle">
  &nbsp;&nbsp;
  <img src="docs/assets/fast-model-control.png" alt="Filled Fast lightning icon, full model name, and purple Ultra label" width="180" align="middle">
</p>

## One-Click Installation

Install the official Codex desktop app first. These commands install or update the patch, enable update monitoring, and normally quit and reopen the app when needed.

The one-click endpoints follow the latest successful CI build of `main`; no Release is required. Every run of `install` checks the latest commit, verifies the download and installs it, or checks and repairs an already-current installation. A push becomes available after CI builds and publishes it. Failed builds leave the last successful download available. Fast Switch tool updates are checked only when the script runs.

Older `install.cmd` files downloaded from Releases embed a fixed version. Download the new script below once; saved copies of the new script check for updates on every run. Release ZIPs remain available for installing a fixed version.

### macOS

Run in Terminal:

```sh
curl -fsSL https://infinityf4p.github.io/codex-fast-switch/install.sh | /bin/sh
```

Keep opening the usual app icon. On the first switch to local signing, choose **Always Allow** if macOS asks for `Codex Storage Key` access. Later patches reuse the same local certificate. [Signing details](docs/local-signing.md)

After a successful patch, Fast Switch keeps the latest app backup for rollback. A successful worker update also keeps just the previous worker. New backups use the `.noindex` suffix to keep duplicate apps out of Spotlight. Cleanup skips running copies and pending recovery records.

### Windows

Run in PowerShell:

```powershell
& { $fastInstaller = Join-Path $env:TEMP 'codex-fast-install.cmd'; Invoke-WebRequest 'https://infinityf4p.github.io/codex-fast-switch/install.cmd' -OutFile $fastInstaller -UseBasicParsing -ErrorAction Stop; & $fastInstaller }
```

Or download and double-click [install.cmd](https://infinityf4p.github.io/codex-fast-switch/install.cmd). No manual extraction or npm dependency installation is required.

**To update Codex**, use Update inside **Codex Fast**. After a Microsoft Store update, the monitor syncs the copy on normal exit. Opening it again also checks for changes. Compatible builds use the installed rules automatically. Timestamp changes alone do not trigger a new copy.

**To update Fast Switch**, run the current `install.cmd` once. The monitor never downloads new tools in the background. If a new Codex build changes the speed logic or updater interface incompatibly, the current copy stays available until you install compatible tools.

Windows protects [Store application files](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes). Fast Switch leaves those files intact and edits a local copy. Once the new copy is running and its predecessor passes verification, the monitor keeps that predecessor for rollback and skips copies in use or with unclear ownership.

Windows keeps patched copies in `%LOCALAPPDATA%\Codex Fast Switch\versions\<id>\app`. Use the stable **Codex Fast** Start menu shortcut or `Open Codex Fast.cmd` from the ZIP; the launcher reads the active generation and checks for a newer installed official version before opening a stopped copy.

Default installation redirects recognized original and older-copy `.lnk` files in the current user's Desktop, Start menu and taskbar shortcut directories to the patched launcher. Monitoring also repairs version-specific links rewritten when the app starts. Original links are backed up and restored on uninstall; custom arguments and shared all-user shortcuts are preserved. Store-generated application entries still open the original app. Replace a pin to that Store entry with **Codex Fast**. Quit with **Ctrl+Q** or the tray's Quit command; closing a window may leave the app running in the tray.

For login startup, enable **Codex Fast** in Windows **Settings → Apps → Startup** and disable the official **Codex / ChatGPT** entry. Runtimes with native background startup support (including app 26.1013.40934) stay in the tray without opening a window. This option is off by default and separate from patch monitoring. Copy updates preserve your choice; uninstall removes the entry.

Windows patch revision 10 reuses the app's native update button. One click downloads the signed **ChatGPT (Codex)** package from the official release feed, updates the official app, checks patch compatibility, then normally quits, prepares the patched copy and reopens it. Downloads use Windows proxy settings and the native progress UI. A separate manual Store update is no longer required. Windows may request administrator consent for an official package containing background services. Download or compatibility failures leave the current app running; patch installation failures preserve the previous copy.

Local versions are checked every minute. Online checks prefer the app's own official release feed and fall back to Microsoft's Store catalog. Successful queries are cached for 30 minutes; manual checks always refresh online. Network failures report that official updates could not be checked, while previously discovered updates remain visible. Run the one-click installer once to enable revision 10 on an older installation. Checking alone never downloads or installs an official package.

Revision 13 handles official packages returning HTTP 404/410 after a release is announced: try the matching Microsoft Store product through WinGet and verify the installed version. If the Store has not published it either, report pending publication, preserve the current version and retry after five minutes; local patch updates remain available. This revision also recognizes Windows backend metadata for Ultrafast.

Completed updates automatically reopen the patched copy with the previous user-data directory. The update helper runs independently of the app; the enabled monitor can finish reopening a published copy if that helper is interrupted. An already reopened app is acknowledged without another activation. Ordinary exits, cancelled updates and restart requests older than 30 minutes do not trigger reopening. Run the latest `install.cmd` once to update this helper; no new Release is required.

Run an `install.cmd` containing revision 10 once to update existing tools. Routine updates no longer need a per-build runtime hash: the script checks OpenAI signatures, matching runtime versions and the updater interface. Only incompatible appearance features fall back to native rendering; matching full model names and filled Fast icons remain applied. Fast behavior must still pass validation. An older tool's `Cannot identify ... ASAR integrity resource` error does not require reinstalling the official app or clearing personal data. Incompatible Fast request logic or updater interfaces can still require a newer script.

Revision 10 supports the request structure in app 26.1013.40934. It verifies the stable Fast authentication selector and its input/output bindings in both main and renderer processes, avoiding failures caused by unrelated request metadata. This build uses native compact layout and colors while retaining full model names and the filled Fast icon.

Revision 7 adds an independent structural `compact-colors` transform. In the collapsed model picker, Ultra uses the native purple `--color-chart-purple`; the filled Fast icon shares the model name's primary text color, `--color-text`: dark gray in light themes and light gray in dark themes. These color fixes remain available when the full layout is unrecognized but its color structure still matches. Unknown color structures fall back separately to native rendering without blocking an otherwise compatible core update.

## Switching Fast

| Control | Effect |
| --- | --- |
| Settings > General > Speed | Sets the default for new conversations; existing conversations keep their selections |
| Model menu inside a conversation | Changes that conversation's Fast setting for its next message; other conversations are unaffected |
| Switching while a reply is streaming | Leaves the submitted request unchanged; the next message uses the new setting |

Some builds label the conversation toggle **More usage**. Disabling Fast omits `service_tier`, leaving the processing tier to the provider's default policy.

These observations come from a 2026-09-05 Windows test on app **26.901.41600 (7982)**, patch revision 2, and `gpt-6-astra`: nine ordinary replies, including a switch during one held stream. Follow-up model requests within a tool-using turn were not covered. This does not establish provider speed or billing.

## Other Installation Options

Download your platform's ZIP from [Releases](https://github.com/infinityf4p/codex-fast-switch/releases/latest), extract it, and run:

- **macOS:** `Install or Update.command`.
- **Windows:** `install.cmd` in the package root.

Helper scripts are in `launchers/macos` or `launchers/windows`, or the package root in older releases. `Apply and Restart` applies once and reopens the app, `Check Status` reports the installation state, and `Disable Automatic Fast` stops monitoring while keeping the installed patch.

## Development

Requires Git and Node.js **22.12+**. macOS also needs Xcode Command Line Tools (`xcode-select --install`). Windows needs no separately installed compiler.

```sh
git clone https://github.com/infinityf4p/codex-fast-switch.git
cd codex-fast-switch
npm ci --ignore-scripts
npm run build
node cli.cjs setup
```

`node cli.cjs doctor` checks compatibility without patching; `node cli.cjs status` reports the current state. Use `node cli.cjs setup --app "app path"` for a custom installation location.

Check, test, and package for the current platform:

```sh
npm run check
npm test
npm run package
```

## Uninstall

### macOS

Fully quit Codex with **Command-Q**, then run in Terminal:

```sh
curl -fsSL https://infinityf4p.github.io/codex-fast-switch/uninstall.sh | /bin/sh
```

The script uses the installed recovery program to stop monitoring and restore the original app. Reopen it using the usual icon. Codex's personal settings and conversations are kept, along with patch recovery records and the local signing identity for recovery or later reinstallation. Keep the backup until restoration succeeds.

ZIP users can also run `Restore Original App.command`; source users can run `node cli.cjs restore`. Use `sh uninstall.sh --state "directory"` for a custom state directory, or `--app "app path"` for a custom app location.

### Windows

Run in PowerShell, or download and double-click [uninstall.cmd](https://infinityf4p.github.io/codex-fast-switch/uninstall.cmd):

```powershell
& { $fastUninstaller = Join-Path $env:TEMP 'codex-fast-uninstall.cmd'; Invoke-WebRequest 'https://infinityf4p.github.io/codex-fast-switch/uninstall.cmd' -OutFile $fastUninstaller -UseBasicParsing -ErrorAction Stop; & $fastUninstaller }
```

This normally quits the patched copy, restores original shortcuts changed by this tool, and removes monitoring and patch installation files, keeping Codex's personal settings and conversations. Source users can also run `node cli.cjs uninstall`.

## Supported App Versions

Official updates replace app files. The worker reapplies compatible patches automatically. When module IDs or unrelated request fields change, it checks the speed selector and its request bindings. Unsupported icon or label changes keep their native appearance. If a core check fails, the worker stops and notifies you. Run the installer again when support is published.

Selected [test results](docs/tested-builds.md) follow.

| Platform | Tested app version | Coverage |
| --- | --- | --- |
| Windows x64 | **26.1209.41427 (40556)** | Official archives and backend data with simulated quit and reopen. Module and updater checks also covered 27194, 29803, 30866 and 38863. Windows desktop launch on 40556 remains unverified |
| macOS Apple Silicon | **26.1209.32027 (39845)** | Automatic application, signing and timestamp reconciliation on an isolated copy. Module relocation checks on stock builds 25471, 29030, 29803, 30866 and 39845 |
| macOS Apple Silicon | **26.901.41600 (7982)** | Patch v0.2.4: Fast/Standard requests, native model control, local signing, and restoration |
| macOS Apple Silicon | **26.901.41123 (7942)** | Patch v0.1.0: Fast/Standard requests, monitoring, and restoration |
| Windows x64 | **26.901.41600 (7982)**, Store package **26.901.5280.0** | Local copy and Fast/Standard requests; separate existing-session switching tests on revision 2 |
| Windows x64 | **26.901.51231 (8109)**, Store package **26.901.6511.0** | Revision 3 native update button, same-version source change, patched generation creation and relaunch with the same profile in an isolated real app |
| Windows x64 | **26.908.40834 (8881)**, Store package **26.908.4834.0** | Revision 4 upgrade from an isolated 8109 Fast copy through the native button, preserving its profile and the new official EXE signature; Fast/Standard requests and compact control passed |
| Windows x64 | **26.911.61220 (9647)**, Store package **26.911.7940.0** | Isolated native-button updates verified; revision 7 retains GPT-6 Astra labels, with purple Ultra and a filled Fast glyph in the primary text color verified in both themes; Fast/Standard requests passed |

Windows also checks official signatures, matching runtime versions and any embedded ASAR manifest. If compatibility checks fail, Windows preserves the previous usable copy and macOS keeps or restores that version's official app. The official app is never downgraded. Intel Mac and Windows ARM64 are unverified. Run `node cli.cjs doctor` to check whether your installed build is recognized.

System requirements: macOS 13+ with APFS clone support, or Windows 10 2004+ / 11 with the Owl client. The official app's own requirements still apply. Linux installation is unsupported. macOS uses a local signing certificate. Older Windows runtimes need an unsigned patched EXE; reviewed newer Owl runtimes retain the official EXE signature. System permissions or application-control policies may still restrict local copies.

These records apply to the patch revisions tested; documentation or layout changes do not imply a fresh app integration run. Installation and uninstall make no model API calls and do not change relay configuration.

More details: [Windows](docs/windows.md), [validation](docs/validation.md), [tested builds](docs/tested-builds.md), and [security](SECURITY.md).

Maintained by infinityf4p. [MIT license](LICENSE). Not affiliated with OpenAI. [Third-party notices](THIRD_PARTY_NOTICES.md).
