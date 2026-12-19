# Mobile MCP — AllWave's device bridge

A configuration-only DSH bundle that connects
[mobile-next/mobile-mcp](https://github.com/mobile-next/mobile-mcp) `1.0.23` to this
profile over stdio. It is the agent's side of the A16 loop; `npm run phone:mirror`
is the human's side (reverse tunnel + scrcpy window).

## What it adds

- Tools under the `mobile` namespace: `mcp__mobile__<rawName>`.
- On-demand tool loading: the tools are not in every request. Call
  `mcp__mobile__load_tools` first; the loader only accepts names from this server.
  Useful tools for AllWave: `mobile_list_available_devices`,
  `mobile_save_screenshot`, `mobile_take_screenshot`,
  `mobile_list_elements_on_screen`, `mobile_click_on_screen_at_coordinates`,
  `mobile_swipe_on_screen`, `mobile_type_keys`, `mobile_press_button`,
  `mobile_open_url`, `mobile_get_device_logs`, `mobile_batch_commands`.

## Requirements

- Node.js (invoked as `C:\Program Files\nodejs\node.exe`; npx through npm's
  `npx-cli.js`).
- Android Platform Tools, installed here by WinGet at
  `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Google.PlatformTools_Microsoft.Winget.Source_8wekyb3d8bbwe\platform-tools`.
  The bundle prepends that folder to the server's `PATH`; `adb` is not on the
  system PATH.
- A device with USB debugging authorized. `adb devices` should show it as
  `device`, not `unauthorized` or `offline`.

## Limits

- `getUserMedia` and `AudioWorklet` need a secure context. Open AllWave through
  `adb reverse` (see `scripts/phone-loop.mjs`) at `http://localhost:4173`, not via
  a LAN IP.
- The AllWave spectrogram is canvas, so it has no accessibility nodes. Use
  screenshots for the display and the accessibility tree for buttons and text.
- Device actions are real taps, typing and app launches. Telemetry is disabled
  (`MOBILEMCP_DISABLE_TELEMETRY=1`, `DO_NOT_TRACK=1`); the server still runs
  locally and talks only to connected devices.
- Every `tools/call` is bounded at 120 s by the bridge. An occasional first
  screenshot has timed out inside mobilecli; retrying after the phone wakes works.

## Verify

In DSH: load the tools, then call `mcp__mobile__mobile_list_available_devices`.
It returns `Jacob's A16` when the phone is online. A saved screenshot is written
to an absolute path ending in `.png`; read that file to see the device screen.

From a terminal, the independent probe that established the connection was
`node` + `npx-cli.js` with the adb folder on `PATH`, `initialize`, `tools/list`
(36 tools), `mobile_list_available_devices`, and `mobile_save_screenshot`.

## Install

Authored here in the AllWave workspace; install it with DSH's
**Plugins → Add plugin** (the absolute directory `dsh\mobile-mcp`) or the
`plugin_manager` `install_bundle` action. Turning it off leaves the devices,
their data and this checkout untouched.
