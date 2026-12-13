# Changelog

## Unreleased

- Windows patch revision 17 supports app 26.1209.22210 (38863). Patch and verify both `app.asar` and `webview.asar`, invalidate cached bytecode for edited main-process modules, and recognize the revised native updater, speed controls and filled Fast icon.

- Windows patch revision 16 supports app 26.1120.50957 (30866). Apply the speed request and saved-speed transforms in the standalone app-server host when the main chunk no longer contains those modules. Recognize the revised native updater contract and retain the native model catalog.

- Windows patch revision 15 applies the Ultrafast catalog adapter to the separate app-server host in build 29803. The desktop Speed menu can display and save Ultrafast for the two native GPT-6.2 models.

- Support macOS app 26.1117.41037 (29803). Recognize the macOS request modules and preserve thread-based saved speed and the native GPT-6.2 model query.

- Windows patch revision 14 supports Store package 26.1117.4957.0 / app 26.1117.41037 (29803). Recognize the reorganized backend, both request scopes, native picker and updater interface. Preserve conversation-based saved-speed lookup and the native GPT-6.2 model query and metadata; only add Ultrafast speed metadata to the existing models.

- Recognize macOS app 26.1111.71704 (29030), whose main-process request and saved-speed module moved to `22423`. Retain the reviewed full-function fingerprints and existing Ultrafast, native picker and signing behavior.

- Windows patch revision 13 reads both LF and CRLF bundled model metadata, checks it before the update handoff, and reuses the shared Ultrafast adapters. On official CDN HTTP 404/410, try the registered Microsoft Store product through WinGet, then confirm Windows' actual package version. If neither channel has published the target, preserve the installed version and report pending publication, with a five-minute retry interval that does not block local patch updates.

- macOS revision 14 / Windows revision 12 add Ultrafast support for reviewed Rspack builds. Supply a separate speed catalog only to bundled local API-key backends, preserving OAuth, custom CLI commands and explicit catalogs. Keep the visible model list unchanged except for the model explicitly selected in configuration. Hidden GPT-6.2 metadata uses the bundled preceding-family template until native metadata is available. Verify that requested Ultrafast survives the renderer, main process and backend instead of being silently omitted.

- Windows patch revision 11 supports Store package 26.1111.2228.0 / app 26.1111.21308 (27194). Reuse the Rspack UI adapter and add reviewed Windows main-process request and saved-speed variants. Recognize the newer native updater's complete interface, preserve its readiness and operation arguments, and return explicit install success/failure. Keep the native compact picker, full model names, Default presets and filled Fast icons.

- macOS patch revision 13 supports apps 26.1103.32239 (25471) and 26.1111.21308 (27194). Recognize the new Rspack module layout, patch every lazy copy of the Fast gate and both request scopes, and retain the native picker with full model names, Default presets and a filled Fast icon. Unknown or inconsistent module copies stop preparation before the installed app is changed.

- macOS patch revision 12 recognizes app 26.1023.50603 (22391): accept the added `amazonBedrock` provider branch in the Fast gates, request selector and saved-speed reader, while retaining the native model catalog and compact control. The revised archive passed temporary deep-signature validation without changing the installed app.

- Register an optional native Windows login task for Codex Fast. Supported runtimes start in the tray through `startup-task` activation. Preserve the user's enabled/disabled choice across copy replacements and registration recovery; default to disabled for new installations and remove the entry with the local package on uninstall.

- Keep Windows update workers independent through the desktop Explorer automation object and verify their parent and package context before allowing Quit. Persist confirmed restart requests so the monitor can finish registration and reopen a published copy after an interrupted helper, preserving the profile and recognizing an already reopened app. Normal exits, cancelled/failed updates and requests older than 30 minutes do not trigger recovery. Include registration, shortcut and reopening phases in update status.

- Windows patch revision 10 supports app 26.1013.40934 (20770). Recognize the reviewed service-tier selector and verify its input, saved-default delegate and resume/start/steer outputs independently of unrelated request fields or bundled import names. Patch both main and renderer preparers, retain reviewed older single-process layouts, and execute authentication/Standard/Fast checks for each modern selector. Recognize the new app's existing selected-model catalog support without rewriting it. Native-only model recognition now works in a separate chunk. Changed compact layout and colors retain native rendering while model names and the filled Fast icon remain applied.

- Windows patch revision 9 completes official download, signed MSIX installation and patch handoff from one native Update click. Prefer the production app's release feed over the sometimes delayed Store catalog, use Windows proxy settings, display native download progress and verify Windows registration before preparing the copy. Handle the official background service through target-package deployment and request UAC only when Windows requires elevation. Download or compatibility failures keep the current app open; never downgrade official packages. Uninstall also cleans owned download and progress files.
- Windows patch revision 8 checks Microsoft's online Store catalog as well as the installed official app. Published official updates feed the native update indicator before local installation; the action opens the official Store, then resumes the existing patch handoff after the official package updates. Respect architecture, Windows requirements and regional catalog; cache background queries, force manual refresh, retain known updates offline, and report failed checks without claiming the official app is current. Remove the query cache during uninstall.

- Disable Electron's embedded ASAR integrity slot after rewriting the archive hash, then re-sign the changed framework before signing the patched app. This prevents the 0.7-second startup crash introduced by newer Electron frameworks.
- Publish complete macOS and Windows downloads automatically after all main-branch CI checks pass. The one-click commands use a fixed download site, resolve the latest tested Git commit on each run, validate archive checksums and embedded build identities, and retry a concurrent deployment with fresh metadata. Saved online Windows scripts check for updates on every run; fixed Release ZIPs and bundled scripts remain available. No new background tool-update task is added.
- Prepare the local package identity required by newer Windows Owl runtimes and activate the registered copy through Windows package activation.
- Preserve official Windows package icon variants with a local PRI index. Copy theme and target-size assets before registration, refresh changed resources, retain pending refreshes after failed registration, and keep the basic official logos when a future asset layout cannot use the index. The index contains only relative image paths; installation does not require the Windows SDK.
- Unregister owned Windows package identities before uninstall deletes their files, and remove activation entries when restoring the original app. Registration/removal failures retain the files and launch records needed for retry. Validate generation ownership, reject registration conflicts with another installation, and restore the previous registration and launch target if an update cannot finish registration, shortcut setup or activation. Activation rollback checks that the related apps have stopped before changing their identities.
- Preserve explicit user-data directories during package activation, and initialize missing identities when opening an otherwise current stopped copy.

- macOS patch revision 12 recognizes app 26.924.22138 (11645): adapt the updated Fast permission gates, service-tier persistence, model query and picker layout while retaining the filled native Fast glyph and fail-closed structure checks.
- macOS patch revision 11 supports app 26.915.31029 (9771): recognize both updated compact controls and the refactored Default preset selector, preserving the native button size, tooltip state, chevron and animation keys. Keep earlier reviewed layouts and the existing fixed Storage helper.

## 0.2.5 — 2026-09-20

- Windows patch revision 7 adds an independent structural `compact-colors` transform for the collapsed model picker: Ultra uses native purple (`--color-chart-purple`), and the filled Fast icon follows the model's primary text color (`--color-text`), dark gray in light themes and light gray in dark themes. Recognized colors remain corrected when the full layout is unsupported; unknown color structures fall back independently without blocking compatible core updates.
- Windows patch revision 6 preserves the macOS model-name and filled Fast-icon transforms when only the compact layout is unrecognized. Appearance features now fall back independently, keeping full labels such as GPT-6 Astra and the solid glyph on build 9647 without blocking compatible updates.
- Windows patch revision 5 tolerates routine runtime, updater and appearance changes: validate official signatures and matching runtime versions instead of a per-build EXE/DLL hash list, recognize compatible updater interfaces structurally, and retain native appearance when cosmetic recipes no longer match. Fast request and policy checks remain mandatory. Native updates complete compatibility checks before asking the running app to quit.
- Windows patch revision 4 supports app 26.908.40834 (8881): recognize the reviewed Owl runtime without an embedded ASAR manifest, preserve its signed executable, and adapt the changed model-settings, compact picker and Windows updater functions. Include API-key accounts when the new shared request path reads the saved speed, in both main and renderer bundles, while retaining the existing policy and other authentication restrictions. Older runtimes still require their embedded ASAR hash; unknown runtime pairs are rejected.
- Windows patch revision 3 reuses the native update button and confirmation UI with an independent copy-update helper, atomic handoff, profile preservation and failure recovery. Real-app testing caught a detached child exiting with Owl; the helper now starts through Windows Explorer. The isolated update flow passed on app 26.901.51231 (8109) using a same-version official source change. Official package downloads remain in Microsoft Store and were not exercised by this test.
- Add a stable Codex Fast shortcut, repair direct copy shortcuts, synchronize stopped copies before launch, and retry temporary monitor failures with backoff while removing incomplete staging data.
- Finish monitor migration when Codex reopens after a new generation has already been published, reporting that another restart is needed instead of failing the completed installation. Normal launch activates an existing window and repairs an enabled monitor left on an older revision or layout.
- Redirect recognized per-user official-app and copy shortcuts through the stable Fast launcher, retain original shortcut backups for uninstall, and repair version-specific shortcuts recreated by app startup. Preserve custom launch arguments, unrelated targets, shared shortcuts and Store package registrations.
- Recognize the moved compact model controls in app 26.908.40834 (8881). macOS patch revision 10 retains the fixed Storage helper and earlier build recipes.
- Preserve older builds that have no shared saved-speed reader. When that reader is present, require recognized copies in both main and renderer bundles and reject unknown or incomplete implementations.
- Defer route initialization for the reviewed 8690 and 8720 bundles, avoiding an upstream circular-import startup error. macOS patch revision 9 upgrades revision 8 while retaining the fixed Storage helper.
- Wait for Sparkle to finish replacing the bundle before reading app metadata in the restart handoff.
- Recognize the moved native compact-picker controls in app 26.908.31457 (8690), using reviewed paths for each layout while retaining earlier builds.
- Keep GPT-prefixed model names throughout the native picker. Without account-provided presets, use Terra Light, Sol Light, Sol Medium, Astra Light and Astra Medium for Default, filtered by available models and reasoning efforts. Preserve the native slider and Fast animations.
- Recognize the reviewed model-settings and compact-picker structures in macOS app 26.903.71938 (8576), preserving its native per-session tier handling and preferred-model selection.
- Preserve successful installation state when updating the macOS worker. Recover update detection from the previous installed build if an older worker erased that state, while retaining cancelled-restart and rejected-build guards.
- Hand off Sparkle 2.9.1's automatic reopen to an acknowledged background worker: finish the official update, apply Fast, then open the same app. Keep normal update behavior if the worker cannot start or the Sparkle interface is unsupported.
- Remove duplicate whole-chunk parsing and duplicate deep signature verification during preparation. Retain structural matching, final signature verification and rollback.
- Remove CPU and I/O background throttling from the macOS monitor so update preparation can run promptly, and record the actual time of each patch phase.
- Clarify that persistent local signing does not prevent Keychain prompts when an existing item also restricts access by the app's changing code hash.
- Prepare macOS updates before requesting quit, then activate and reopen immediately. Wake on app launch or replacement and briefly check every 250 ms while an update finishes.
- Re-sign Sparkle Autoupdate, Updater and XPC services with the same local identity so official auto-updates are not rejected for a team-ID mismatch. Wait for Autoupdate to finish, then re-apply Fast if Sparkle already relaunched the new official app.
- Upgrade existing macOS patches to revision 6. Scope update detection to the selected app, check compatibility before automatic restart, and preserve failure notifications and per-build retry records.
- Add a macOS one-command uninstaller that uses the installed recovery CLI, stops monitoring and restores the original app while retaining personal data, recovery records and the local signing identity.
- Separate uninstall instructions and app-version compatibility in both READMEs.
- Organize shared code under src/core and platform implementations under src/platforms; group auxiliary launchers, unit tests, integration flows and test support separately.
- Keep the root CLI and one-click install/uninstall entry points stable, recognize legacy Windows Startup paths during upgrades and uninstall, and track worker layout separately from app patch revisions.
- Share a runtime file list between installed workers and release packaging, rebuild clean staging directories, and keep development tools, tests and the other platform out of release packages. macOS helper binaries now live under build/macos.
- Rename the standalone Windows installer to install.cmd and add uninstall.cmd, with matching download links and one-command PowerShell entries in both READMEs.
- Combine Windows installation, monitor setup and app launch; avoid restarting a current local copy unnecessarily.
- Add complete Windows uninstall: normal Quit, Startup removal, worker shutdown, owned-file cleanup and return to the original app. Preserve Codex's personal profile. These changes have not been tested locally.
- Sync the Windows Fast UI with macOS v0.2.4: filled Fast glyph, full model names, purple Ultra effort and native compact picker spacing and chevron.
- Track Windows patch revisions so the updated installer upgrades existing copies and enabled monitors without requiring an official app update. This UI revision has not been tested locally.
- Add Windows Owl runtime support with automatic Store discovery, local app copies, normal close/reopen, and double-click commands.
- Add a standalone one-click Windows script with an embedded, hash-checked package and automatic temporary extraction.
- Fix Windows restart timeouts caused by close-to-tray behavior: restore the same application profile and invoke Ctrl+Q after process and focus checks. Record failed operation details for diagnosis.
- Update the Windows PE integrity resource through resedit, preserve other resources and executable sections, and remove the copy's invalid Authenticode signature.
- Keep the original Store installation unchanged; publish complete local generations through an atomic launch-target record.
- Add optional per-user Startup monitoring, Windows packaging and CI, interruption tests, and an isolated Windows UI probe.
- Fix Windows ASAR entry separators and directory-fsync incompatibility in shared core code.

## 0.2.4

- Keep a persistent local signing identity so subsequent patches retain the same Keychain identity instead of changing with each ad-hoc signature.
- Prepare signing before quitting the app, preserve the identity across worker updates, and refuse silent certificate replacement if its files are lost or damaged.
- Add an isolated Keychain test proving authorization reuse across different builds and rejection of another certificate. The first migration still requires the user's macOS authorization.

## 0.2.3

- Match the native compact model control with full model names, a filled Fast icon, purple Ultra effort and a dropdown chevron.
- Preserve the selected model, effort and service tier across both compact control variants.

## 0.2.2

- Add an online one-command installer that downloads the latest release and checks its SHA-256 digest.
- Add Install or Update.command and `setup` to enable automatic patching, apply the patch, and reopen the app in one operation.
- Preserve the existing no-restart behavior when the current patch is already installed.

## 0.2.1

- Use the app's filled lightning glyph for Fast in both collapsed model-picker layouts.
- Upgrade existing patches through their original backup when the patch revision changes.
- Include the fix that prevents repeated restart commands from bouncing an already patched app.

## 0.2.0

- Add Apply and Restart.command: normal quit, patch, and reopen the existing app.
- Remove the fixed update-stability wait and automatic temporary-app UI verification.
- Listen for macOS app-exit events, with a 10-second fallback poll.
- Preserve original backups and interruption recovery; reopen the original after a failed restart operation when recovery is complete.
- Keep UI verification as an explicit developer test. Recognize app 26.901.41600 (7982).

## 0.1.0

- Enable native Fast controls and priority request forwarding for API-key authentication.
- Match reviewed whole-function structures across compatible bundler changes.
- Verify real Speed UI behavior against a local mock with isolated credentials.
- Discover the app executable and a compatible verification model from the installed app.
- Support one-time patching, automatic monitoring, atomic replacement, interruption recovery and restoration.
- Include universal macOS helper source, independent core tests and opt-in app-copy integration tests.
