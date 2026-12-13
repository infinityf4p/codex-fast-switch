# Windows

The Windows implementation prepares a separate local Codex copy. Newer Owl runtimes require a Windows package identity, so the copy is registered locally as `CodexFast.Switch` and activated through that identity. Patches modify only the copy; official upgrades use signed MSIX deployment through Windows. Use the stable **Codex Fast** Start menu shortcut or `launchers/windows/Open Codex Fast.cmd` for the patched copy. Protocol handlers and file associations continue to belong to the original installation.

The one-click commands install the latest successfully tested main build, including the identity support described here; fixed v0.2.5 Release installers predate it. This is a local manifest registration using `Add-AppxPackage -Register`, not an external-location sparse package. Only one Fast installation can own this identity per Windows user. A second state directory is rejected while another installation owns it. Activation through `IApplicationActivationManager` preserves an explicit user-data directory. A stopped current generation also checks its identity before launch, even when no patch update is needed.

Each update publishes a new directory under `versions` and changes `windows-active.json` to select it. Stable shortcuts read this record when opened. A repaired legacy `ChatGPT.lnk` also opens the active Fast copy, while the Store-registered ChatGPT entry opens the official app. The copy normally shares the original app's personal profile and conversations.

New installations record the previous active copy for rollback. The idle monitor checks that the new copy is running and both copies match their recorded hashes before pruning older installations. Pending handoffs and running older copies postpone cleanup. Unrecognized directories and copies without matching records or markers are preserved. Existing installations gain this rollback link on their next successful copy update.

## Native Update Button

Run the current installer once to refresh the monitor. A healthy revision 17 copy stays on revision 17. Compatible updates can move Rspack modules, reorder updater options or change log messages. The two reviewed initialization and install signatures remain paired. Changes to callback targets, argument forwarding, update policy or core speed logic still stop installation before Quit.

The update helper prepares the archive edits, updater binding and backend catalog before requesting Quit. It keeps the plan in memory for one installation in the same state directory. After Quit it verifies the official source again and compares file hashes. A different path or changed content triggers fresh analysis. The monitor also checks the installed marker and file contents after timestamp changes so it can refresh its baseline while the app is running.

Revision 17 supports app 26.1209.22210 (38863). Windows now ships the main process and renderer in separate ASAR files. The patch verifies and updates both archives together, clears stale bytecode for edited main-process modules and recognizes the revised Windows updater interface.

Revision 16 supports app 26.1120.50957 (30866). The Windows app-server host now contains standalone request and saved-speed functions. The patch verifies those functions when the recognized main modules are absent and checks the revised Windows updater interface. The GPT-6.2 model selection still uses the native catalog.

Revision 15 adds the speed catalog to the separate app-server host used by app 26.1117.41037 (29803). This restores **Ultrafast** in **Settings → General → Speed** for the bundled API-key backend, even when the official app is already on the same build. The updater offers revision 15 as a local patch update.

Revision 14 recognizes app 26.1117.41037 (29803) and its updater's idle-install callback. The new request preparers look up saved speed by conversation ID, retaining the native provider selection and configuration handling. Both process scopes and all lazy UI copies are checked. The native GPT-6.2 Sol / Astra model entries, their capabilities and the model query stay unchanged; the separate backend catalog only gains Ultrafast speed metadata. Updated icon module aliases retain the filled Fast glyph and native compact picker.

Revision 13 handles HTTP 404/410 from the official package URL by invoking the registered Microsoft App Installer's WinGet for product `9PLM9XGG6VKS` only. It never uninstalls the existing app first or upgrades unrelated packages. The helper verifies the actual registered version after WinGet returns; a zero exit code alone does not establish success. When the Store also has no applicable update, the current official package is retained and the dialog reports pending publication. That target is retried after five minutes; another target or a local patch update remains eligible immediately. Signature, network and deployment errors remain failures.

Revision 10 accepts the changed request preparers in app 26.1013.40934 (20770). The adapter verifies the small service-tier selector, its client and submission-option bindings, saved-speed delegation, and its resume/start/steer outputs. Both main and renderer copies must be unique and recognized for a new layout; previously reviewed single-process layouts remain supported. Added request metadata and renamed bundled imports outside this contract do not require new whole-function hashes. Each modern selector runs a 14-case check before installation. The new native selected-model catalog is recognized without edits. In this build the compact layout and color structures fall back to native rendering; full model names and the filled Fast icon still match.

Patch revision 5 recognizes the Windows updater by its interface as well as the previously reviewed whole-method fingerprints. The structural check requires unique instance methods, readiness state storage and notifications, lifecycle callbacks, public check/install delegation, and a consistently initialized native updater binding. Internal implementation changes and renamed variables can therefore be accepted without adding each build's hash. The renderer's update button, status labels, menu handlers and confirmation UI remain intact. The injected adapter feeds readiness and lifecycle events back to the existing update manager. Missing or ambiguous interfaces stop installation before any generation is published.

The adapter checks at startup and every minute whether the registered official installation differs from the running generation, including when an old shortcut bypasses the active pointer. File timestamp changes are confirmed against the original content hashes before an update is offered, so runtime metadata changes cannot repeatedly offer the same build. Only files whose metadata changed are hashed; older records without a usable stamp receive a complete content comparison.

Revision 9 queries the production app's `https://persistent.oaistatic.com/codex-app-prod/windows-store-update.json` feed first. If it cannot be read or recognized, detection falls back to Microsoft's HTTPS Store catalog for product `9PLM9XGG6VKS`, filtering the family, architecture, market and supported Windows version. Checks match the selected source to the registered official app and compare four-part MSIX versions, separate from internal app build numbering. Successful queries are cached for 30 minutes, failures retry after two minutes, and manual checks bypass the cache. Windows proxy settings apply. A failed query is unknown rather than up-to-date, and previously observed newer releases remain indicated while offline. Changes to the installed package invalidate cached results. The cache is included in owned uninstall cleanup.

Online releases light the native indicator. Clicking Update downloads the architecture-specific MSIX from the same official HTTPS release host used by the native updater. The helper checks manifest identity, publisher, version and architecture, plus size/hash when provided. `Add-AppxPackage` validates the full signature and updates the official registration; it can stop the target package's service without stopping the independent Fast identity. A running official app window must be closed first. Packages requiring elevation prompt through Windows UAC for the same account. Downloads show native progress, hold the shared installation lock and leave the current copy open. A failure stops before quitting. No Store login or proxy configuration changes are required by this path.

After Windows confirms the new registration, the same click continues through the patch handoff below. Downloads and installation never run merely because a background check finds an update. Custom, unregistered sources retain local-only checks. The official feed and catalog may publish at different times; a catalog-only version without a released download remains pending. Unknown feed formats, unavailable downloads or Windows deployment restrictions can still require a retry or a newer installer. Official versions are never downgraded. Owned download files and progress state are removed during uninstall.

Clicking Update starts a Node helper through Windows Explorer. A directly spawned detached child did not survive Owl shutdown in real-app testing. A unique, atomically written handoff file carries readiness and approval between the app and the independent helper. The helper acquires the installer lock, validates the source and running copy, and completes Fast/updater compatibility checks before acknowledging readiness. Incompatible updates leave the current app running. The app then uses its existing preparation and Quit callbacks. The helper waits for actual process exit, rediscovers the official source, installs the patched generation, repairs shortcuts and reopens the app with the same user-data directory. It restores the app's profile and home environment, including `CODEX_HOME`, without copying API keys or Node injection variables into the handoff. Cancellation before handoff leaves the app running; failures after exit attempt to reopen the previous verified copy. A persisted failure is reported in a native dialog on the next check.

Workers now obtain `ShellExecute` from the desktop's automation object. A newly created `Shell.Application` object alone did not give the worker Explorer as its parent. Before signaling readiness, the helper verifies that its parent is the desktop Explorer and that it has no app package identity. Confirmed restart requests are saved before copy installation. Under the installation lock, the enabled monitor can finish registration, shortcuts and profile-preserving activation of a verified published generation after an interrupted helper. It acknowledges an already opened new generation without activating it again. Other running Codex generations, modified copies, failed or cancelled jobs, unpublished generations and intents older than 30 minutes never cause an automatic recovery launch. Ordinary background patching does not create a restart request. Monitor layout 2 migrates the independent worker launch path without requiring a new archive patch revision.

The Start menu shortcut launches the installed worker at its stable path and uses the official app icon with all resolutions and transparency preserved. Regular shortcut maintenance selects the light or dark icon for the Windows system theme; content-based filenames avoid reusing Explorer's cached icon after a theme or app update. Older apps fall back to their bundled icon or executable icon. Default-state installation redirects recognized original-app and direct-copy `.lnk` files in the user's Start menu, Desktop and pinned-shortcut folders, including implicit taskbar shortcuts. Recognition uses executable paths and Store application identities, not shortcut names. Links with additional app arguments are preserved. Custom state directories repair only their own copy links. The worker synchronizes a stopped copy before launch, so immediately reopening the app no longer relies on the background monitor winning a polling race.

Original links are backed up under `agent/shortcut-backups` before replacement. Uninstall restores their exact bytes when they still point to Fast; it preserves subsequent user changes to unrelated targets. The monitor repairs shortcuts rewritten by app startup during its regular checks and leaves unchanged links untouched. Shared all-user shortcuts and Store-generated application registrations are outside this per-user shortcut operation. A pin to the packaged Store entry needs to be replaced with the Codex Fast shortcut; changing a `.lnk` does not replace that package registration.

Locally registered copies also need a PRI resource index so Windows can select the official light/dark, target-size and unplated PNG variants. `identity.cjs` prepares these images and the bundled `package-icons.pri` before registration; unchanged resources are retained without rewriting them. The index contains 35 relative image paths and no artwork. Its readable input is `package-icons.json`; developers can regenerate it with `node scripts/build-windows-icons.cjs <absolute-path-to-makepri.exe>`. The generator validates the package name, paths and theme/size qualifiers. Users do not need the Windows SDK. If the official package removes an indexed variant, installation keeps the basic official logos without using an index that would point to a missing file.

Run a revision-8 `install.cmd` once to migrate older tools. Compatible future official builds can then use the same installed helper. Microsoft Store downloads remain separate from the local copy update. See [tested builds](tested-builds.md) for real update and request checks and their limitations.

## Fast UI

Revision 13 reads the Windows bundled backend's CRLF metadata as well as LF metadata and validates it during compatibility checks, before asking the app to quit. Reviewed Rspack builds reuse the shared native Ultrafast menu and local API-key backend catalog adapter. An explicitly configured `gpt-6.2-sol` or `gpt-6.2-astra` can use hidden compatibility metadata derived from the preceding model family; this does not reproduce all capabilities of newer native model metadata. The signed backend executable is unchanged. OAuth, custom CLI launch commands and explicit user catalogs keep their existing handling.

The Fast UI uses the same transformations as macOS v0.2.4 (`87060bb`), including the compact control introduced in v0.2.3 (`6d7b55f`). The collapsed model picker keeps full model names, uses the bundled filled Fast glyph, shows Ultra effort in purple, and includes the native dropdown chevron. Both recognized picker layouts retain their model, effort and service-tier selections.

Revision 4 adds reviewed fingerprints for the reorganized picker and nested model settings in app 8881. The new shared request path also permits API-key accounts to read the saved speed; its main-process and renderer copies must both match their reviewed function fingerprint. Existing Fast policy restrictions, Copilot selection and personal-access-token restrictions remain in place. It retains the same Fast glyph, full model label and compact-control transformations for older builds. Run **install.cmd** or **Apply and Restart.cmd** to update an older patch and its enabled monitor.

Starting with revision 5, cosmetic recognition is optional on Windows. Revision 6 falls back only for the incompatible feature: a changed compact layout no longer discards recognized full model names, filled Fast icons or Default model presets. On build 9647, this preserves **GPT-6 Astra** and the bundled solid Fast glyph using the same transformations as macOS, while retaining the new native layout. The script replans the original archive and still requires all Fast gate and request checks. `doctor` and the installed generation's `compatibility.nativeAppearanceFeatures` list identify which features use native appearance. Missing or ambiguous core Fast logic still stops installation. macOS retains its existing appearance requirements.

Revision 7 adds the independent `compact-colors` transform when the full compact layout is unrecognized. It structurally matches the collapsed model/effort row and its reasoning selection, then uses the native `--color-chart-purple` for Ultra and `--color-text` for the model name and filled Fast icon. The icon is dark gray in light themes and light gray in dark themes. The transform preserves model, effort and service-tier selections, menu behavior and native spacing. It can retain these color fixes without recognizing the entire layout; an unknown or ambiguous color structure falls back separately to native colors without blocking an otherwise compatible core update. `compatibility.compactColors` records whether this color transform was applied.

## Requirements

- Windows 10 build 19041 or later, or Windows 11, subject to the official app's requirements.
- A production Codex app using the Owl runtime, with no external MSIX runtime dependencies. Traditional Electron-only layouts are rejected until independently tested.
- Node.js 22.12 or later, from the system or the app's `resources/cua_node/bin/node.exe`.
- Space for a complete app copy on each compatible update. No administrator rights or separately installed compiler are required; Windows PowerShell builds the small window helper using the included .NET Framework.
- x64 is verified locally. ARM64 layouts are accepted by the same checks but execution on ARM64 has not been verified.

## Commands

The online **install.cmd** and **uninstall.cmd** are small downloaders. Every run reads the latest tested commit from the project's download site, fetches that commit's Windows package with bundled npm dependencies, verifies SHA-256 and the embedded build identity, validates archive paths and runs the extracted launcher. A concurrent deployment triggers one retry with fresh metadata. Download or verification failures leave the existing installation intact. Temporary downloads are removed afterward. `--help` works without network access. The launcher uses Node.js 22.12+ from Codex, the installed worker or the system; Git and npm are not needed by the online scripts.

The standalone scripts attached to numbered Releases still embed a fixed Windows package and verify its SHA-256 before extraction. Existing old scripts cannot update their own embedded payload: download the online script once to switch to checking the latest build on every run.

**install.cmd** runs `setup`: prepare or upgrade the local copy, install or update automatic monitoring, and open Codex. Setup and manual restart check compatibility before requesting Quit. A current copy is not restarted when the original app is closed. **uninstall.cmd** runs `uninstall`: request normal Quit for local copies, disable the monitor, remove the Startup entry, unregister the owned local package identity, delete all owned installation files, and return to the official app. The launcher uses a temporary Node copy during uninstall so an installed worker runtime does not prevent its own removal.

If the previous copy or official app reopens after the new generation is published, setup finishes monitor migration and reports `restartRequired: true`. Quit that reopened app and use Codex Fast to select the new generation. Normal launch also activates an already running copy and repairs an enabled monitor left on an older revision or directory layout, without restarting the app.

The README's fixed URLs use GitHub Pages at `https://infinityf4p.github.io/codex-fast-switch/`. A push to `main` builds both platform packages; after all six CI checks succeed, the download job publishes `latest.json`, ZIPs under the source commit, and the four online scripts. A build that has been superseded on main is not published. No Release, tag or version bump is needed. Updates to the Fast Switch tools are checked when an online installer is run; the existing background monitor still handles changes to the locally installed official app.

In an extracted Windows ZIP, the root `install.cmd` and `uninstall.cmd` run the bundled fixed version. The root scripts in a source checkout are the online downloaders; use `node cli.cjs setup` or `node cli.cjs uninstall` to run the local source after `npm ci --ignore-scripts`. Other scripts are in `launchers/windows` alongside their PowerShell runner. Packages include dependencies.

| File | Effect |
| --- | --- |
| install.cmd | Install or update the copy and automatic monitoring, then open Codex |
| uninstall.cmd | Quit local copies, remove all Fast Switch installation files, and open the original app |
| Check Compatibility.cmd | Check publisher signatures, recognized runtime integrity, gate fingerprints, Fast glyph and compact picker layouts |
| Apply Once.cmd | Prepare a local copy; the original may remain open |
| Apply and Restart.cmd | Restore the main window, request Quit with Ctrl+Q, wait for exit, prepare and open the copy |
| Open Codex Fast.cmd | Verify the copy, synchronize a newer local official version when stopped, and open it |
| Enable Automatic Fast.cmd | Register and start a per-user Startup monitor |
| Disable Automatic Fast.cmd | Disable the monitor; preserve the active copy |
| Restore Original App.cmd | Disable the monitor and clear the local launch target |
| Check Status.cmd | Report source, active generation and last operation |

The original and local copy normally share Codex's existing user profile. Exit the original before opening the copy. Restart identifies the running application by executable path and uses its Ctrl+Q Quit command. If only the tray remains, it reactivates the same executable and preserves an explicit `--user-data-dir`, parsed with the Windows command-line API. It ignores tool windows and verifies the target PID and foreground window before sending the shortcut. If focus is blocked or quitting needs confirmation, use Ctrl+Q or Quit in the tray menu and retry. Closing a window can leave the app running. App settings, credentials and conversation files are never edited by the installer.

The equivalent CLI commands work through `node cli.cjs`. `--app` accepts a directory, Store package root, or executable path. An explicit path is pinned; omit `--app` to rediscover the registered Store package after updates. If the native Update action upgrades a selected registered official package, it also advances that configured path to Windows' new version directory. `--state` selects an independent state directory and must be reused for every subsequent command. Do not place it inside the source app or place the source inside the state directory.

## Integrity and Recovery

1. Verify the original `ChatGPT.exe`, `chrome.dll` and backend `codex.exe` Authenticode signatures against OpenAI. Older Owl runtimes must also have a matching embedded ASAR header hash. Without that resource, require production Owl app metadata and equal, nonempty EXE/DLL file versions and product names. Binary hashes are recorded for source/copy consistency, not used as a per-version allowlist.
2. Match and transform the shared gate/model functions. Newer apps also require the saved-speed request gate in both process bundles. Check all 12 authentication, policy and loading combinations and transformed fingerprints. Missing or duplicate core functions stop installation; unrecognized cosmetic changes retain the native appearance.
3. Copy the complete app using ordinary file reads, which also handle MSIX-backed source files. Reject symlinks and junctions within the source tree.
4. Patch archive entries and hashes. For an embedded manifest, use `resedit` to update the archive hashes in the executable's `INTEGRITY` / `ELECTRONASAR` resource and verify every unrelated resource and non-resource PE section. Regenerating the copy's executable removes its invalid signature. Electron continues to validate the embedded hashes. The signed Owl layout without this manifest retains the original EXE, DLL and signatures. Invalid or duplicate manifests remain errors. [Electron integrity resource format](https://www.electronjs.org/docs/latest/tutorial/asar-integrity)
5. Recheck the original and candidate, then publish the complete generation by renaming a flushed JSON record. A failed or interrupted preparation cannot replace the previous target. Launch verifies the recorded hashes before opening the copy.

The older layout produces an unsigned local executable; the reviewed newer Owl layout preserves the signed executable. No certificate is installed and no system verification policy is changed. Windows application-control policies may block local copies. Native update UI connects official signed MSIX deployment to Fast Switch's copy updater. File associations, notifications, OAuth callbacks and sandbox setup can differ outside the package and are not all validated by the Fast workflow test.

App 26.908.40834 (8881) removed the old embedded resource. Revision-3 tools rejected the missing resource, while revision 4 required a reviewed EXE/DLL hash pair and rejected later builds such as 9647. Update the Fast Switch tools with a revision-5 `install.cmd`; no original-app repair or removal of Codex user data is needed. Routine signed runtime changes no longer require adding hashes, but incompatible runtime layouts or core request/update interfaces can still require newer tools.

Restore does not copy an older version over a newer official update. **Restore Original App.cmd** unregisters the owned package identity and clears the local launch target while retaining local generations. **uninstall.cmd** validates generation records, unregisters matching local package entries before deleting their files, waits for the monitor to exit, and removes `versions`, `agent`, configuration, logs and the empty state directory. Unregistration is limited to the local package name and publisher at exact validated generation paths; the official package and registrations owned by another state are untouched. A failed removal stops before deleting copies or clearing their launch pointer, so the operation can be retried. Cleanup stays inside the recorded installation directory and rejects unexpected items or redirected paths. It does not depend on the active launch pointer being intact. The original app and its personal profile remain unchanged.

When switching generations, registration validates the old generation's ownership and requires its app to have exited. If new registration fails, it attempts to re-register the old manifest. The launcher also restores the previous active record if registration or shortcut setup fails. If activation itself reports an error after installation, the launch/update paths first confirm that related apps have stopped, then restore the previous record and identity before reopening the previous generation with its profile. Existing generation resources are used for recovery, so it does not require an older official source directory to still exist. Recovery errors remain visible alongside the initial failure. This handles activation-call errors, not a process that starts successfully and crashes later.

## Monitoring and Storage

State is in `%LOCALAPPDATA%\Codex Fast Switch` by default:

```text
windows.json          configuration
windows-active.json   active local generation
windows-status.json   last check / operation
windows-update.json   in-app update handoff and result
windows-monitor.log   unexpected worker errors
versions/<id>/app/    complete local copies
agent/                stable worker code and copied Node runtime
```

The Startup shortcut has a name derived from the state path. It starts the worker hidden at login. The worker polls every 10 seconds and waits until the source and current copy are both closed. Unrecognized patch or updater structures are rejected until their files or the patch revision change, or monitoring is enabled again. Other failures retry with exponential backoff from 30 seconds to 15 minutes. Failed staging copies are removed while their recovery records remain. A live installer lock excludes another installer; a separate worker lock prevents duplicate monitors. Disable takes effect by the next poll.

The local package also registers **Codex Fast** in Windows **Settings → Apps → Startup**. Enable it to start the patched app at login; disable the official **Codex / ChatGPT** entry there to avoid opening both. This is separate from the monitor and is off by default. Runtimes with native background startup support (including app 26.1013.40934) receive Windows `startup-task` activation and stay in the tray without opening a window. The current user's enabled/disabled choice is preserved when generations are replaced or registration rolls back; Windows policy remains authoritative. A saved `launchAtLogin: true` in `windows.json` opts in when first registering the startup task. Full uninstall removes the local package's startup entry.

Worker code is under `agent/src`, with the copied runtime still at `agent/node.exe`. Setup rewrites older Startup entries to `agent/src/platforms/windows/native.ps1`. Both setup and uninstall recognize the earlier `agent/windows/native.ps1` entry. A separate `workerLayout` field refreshes an enabled monitor after a directory-layout change even when the app patch revision is unchanged. Existing generations, state paths and personal Codex data retain their locations; full uninstall also removes older files remaining under `agent`.

Failed operations record their phase, error code and message in `windows-status.json`; in-app updates also keep `windows-update.json`. Native Windows errors are returned as structured data so the CLI can show the actual cause. Full uninstall removes the update record, the stable launcher and matching copy shortcuts along with the other owned installation files.

Backups and state must remain trusted and local. Local generations consume disk space until **uninstall.cmd** removes the installation. Backups are not needed afterward because a reinstall copies the official app again. The package itself contains only this project's code and npm dependencies; official application binaries are copied from the user's installation at runtime.

## Development

The implementation is in `src/platforms/windows`; patching and Fast UI rules are shared through `src/core`. The standalone installer template is `scripts/windows-standalone.ps1`. See the [README](../README.en.md#development) for source setup, checks and release packaging. Release ZIPs contain the shared runtime and Windows implementation; development tools and tests are available in the source checkout.

## Validation

Core tests use synthetic archives and PE resources. They cover unchanged source data, independent generations, invalid records, tampering, updates during preparation, normal-close cancellation, retry suppression and real child-process exit before publication. The Windows CI job builds and validates the ZIP without downloading the official app. See [tested builds](tested-builds.md) for local app verification.

Optional local integration test (keep the original app running, and use an isolated state directory):

For builds requiring the local package identity, use a separate Windows user or VM when a personal Fast installation is already registered. A separate state/profile alone does not provide a second package identity; registration now refuses to replace the personal installation.

```powershell
npm run test:windows:integration -- "C:\temporary\fast-switch-test"
```

The native update test creates and removes its own app copies, Codex home and browser profile. The selected official source must be stopped; a personal Fast copy may keep running. It retains screenshots and a JSON report in the supplied artifact directory:

```powershell
node test/integration/windows/updates.cjs "C:\path\to\official\app" "C:\temporary\update-test-results"
```

By default, this tests a same-version source change through the real native button and installer. Add the previous Fast installation's state directory as the third argument to test a cross-version upgrade. The harness copies that installed app into a disposable generation and changes only its updater binding to the test state; it never launches the personal profile. This mode also probes Fast/Standard requests after the upgrade. It does not download or install a Store package. Normal background initialization is allowed; model configuration uses a dummy key and loopback mock. Cleanup targets only executables inside the freshly created test directory and checks the existing personal installation afterward.

It prepares a copy, registers a temporary Startup worker, checks waiting-for-exit and worker replacement, disables the worker, removes its shortcut and restores the original launch target. It never requests that the original app quit.

`node test/integration/windows/quit.cjs "C:\path\to\prepared\app" --close-to-tray` verifies window-close-to-tray behavior, restores the test window and requests normal Quit. It requires a stopped patched copy and a running original; only the copy uses temporary credentials and a separate profile. It checks that the original remains running.

The separate UI test accepts a prepared copy: `node test/support/health.cjs "C:\path\to\prepared\app"`. It uses temporary Codex credentials, a separate browser profile and a loopback model provider. The Windows test selects the documented unelevated sandbox in read-only mode. The app itself can still contact its normal initialization services and download runtime/plugins; the probe is not a network sandbox. Do not run it against an active personal profile.
