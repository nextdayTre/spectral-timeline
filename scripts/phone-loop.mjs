#!/usr/bin/env node
// phone-loop.mjs — stand up the Galaxy A16 browser/mic loop over USB.
//
//   node scripts/phone-loop.mjs                  # reverse + open + print scrcpy
//   node scripts/phone-loop.mjs --check          # status only, changes nothing
//   node scripts/phone-loop.mjs --page /studio/source.html
//   node scripts/phone-loop.mjs --port 4173 --demo
//   node scripts/phone-loop.mjs --mirror         # + scrcpy docked, always on top
//   node scripts/phone-loop.mjs --mirror --page /studio/spectro.html
//   node scripts/phone-loop.mjs --mirror --mirror-width 380
//   node scripts/phone-loop.mjs --serial 192.168.1.50:5555 --mirror
//
// On the A16 (Android 16), scrcpy over the USB ADB transport wedges adb:
// the device stays listed but `adb shell` stops answering. A TCP/IP device is
// therefore preferred for --mirror. Establish one while USB is still healthy:
//   adb -s <serial> tcpip 5555
//   adb connect <phone-wlan-ip>:5555
//
// Why adb reverse instead of the LAN: getUserMedia requires a secure context,
// and http://192.168.x.x is not one. `adb reverse` makes the PHONE's localhost
// forward to this machine, so the page runs at http://localhost:<port> — a
// secure context — with no certificate and no Chrome flag.
//
// The local studio server is auto-served on the requested port (must serve an
// AllWave page), or the next free port in the range if that port is taken by
// something else. No manual `review/serve.mjs` start is needed.
//
// Exit codes: 0 ok, 3 no usable device, 4 adb missing, 5 reverse failed, 6 mirror failed, 7 server failed.

import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const val = (f, d) => {
  // Last occurrence wins so `npm run phone:mirror -- --page /studio/live.html`
  // can override the page baked into the package script.
  for (let i = argv.length - 1; i >= 0; i--) {
    if (argv[i] === f && argv[i + 1]) return argv[i + 1];
  }
  return d;
};

const PORT = Number(val("--port", 4173));
const PAGE = val("--page", "/studio/live.html");
const CHECK_ONLY = has("--check");
const WITH_DEMO = has("--demo");
const WITH_MIRROR = has("--mirror");
const MIRROR_WIDTH = Number(val("--mirror-width", "0"));
const WANT_SERIAL = val("--serial", "");
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function findAdb() {
  const candidates = [];
  if (process.env.ADB) candidates.push(process.env.ADB);
  if (process.env.ANDROID_HOME) {
    candidates.push(path.join(process.env.ANDROID_HOME, "platform-tools", "adb.exe"));
  }
  if (process.env.ANDROID_SDK_ROOT) {
    candidates.push(path.join(process.env.ANDROID_SDK_ROOT, "platform-tools", "adb.exe"));
  }
  candidates.push(path.join(os.homedir(), "AppData", "Local", "Android", "Sdk", "platform-tools", "adb.exe"));
  const winget = path.join(os.homedir(), "AppData", "Local", "Microsoft", "WinGet", "Packages");
  if (fs.existsSync(winget)) {
    const found = [];
    for (const dir of fs.readdirSync(winget)) {
      const p = path.join(winget, dir);
      if (!fs.statSync(p).isDirectory()) continue;
      for (const sub of fs.readdirSync(p)) {
        const exe = path.join(p, sub, "adb.exe");
        if (fs.existsSync(exe)) found.push(exe);
      }
    }
    // Prefer Android SDK platform-tools over adb.exe copies bundled with tools
    // such as scrcpy: mixing adb builds against one server can wedge the link.
    const rank = (p) => (/platform-tools/i.test(p) ? 0 : /scrcpy/i.test(p) ? 2 : 1);
    found.sort((a, b) => rank(a) - rank(b));
    candidates.push(...found);
  }
  candidates.push("adb");
  for (const c of candidates) {
    const r = spawnSync(c, ["version"], { encoding: "utf8" });
    if (r.status === 0) return c;
  }
  return null;
}

const adb = findAdb();
if (!adb) {
  console.error("adb not found. Install it with:\n  winget install Google.PlatformTools");
  process.exit(4);
}

const run = (args, timeout = 8000) => {
  const r = spawnSync(adb, args, { encoding: "utf8", timeout });
  if (r.error && r.error.code === "ETIMEDOUT") {
    return {
      ok: false,
      out: "",
      err: "adb timed out (phone adbd wedged — on phone, toggle Settings → Developer options → USB debugging OFF then ON)",
    };
  }
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
};

function findScrcpy() {
  const candidates = [];
  if (process.env.SCRCPY) candidates.push(process.env.SCRCPY);
  const winget = path.join(os.homedir(), "AppData", "Local", "Microsoft", "WinGet", "Packages");
  if (fs.existsSync(winget)) {
    for (const dir of fs.readdirSync(winget)) {
      if (!/scrcpy/i.test(dir)) continue;
      const p = path.join(winget, dir);
      if (!fs.statSync(p).isDirectory()) continue;
      for (const sub of fs.readdirSync(p)) {
        const exe = path.join(p, sub, "scrcpy.exe");
        if (fs.existsSync(exe)) candidates.push(exe);
      }
    }
  }
  candidates.push("scrcpy");
  for (const c of candidates) {
    const r = spawnSync(c, ["--version"], { encoding: "utf8", timeout: 8000 });
    if (r.status === 0) return c;
  }
  return null;
}

// The Windows work area is the primary screen minus the taskbar, in physical
// pixels. SetProcessDPIAware keeps these coordinates aligned with scrcpy.
function primaryWorkArea() {
  if (process.platform !== "win32") return null;
  const ps = path.join(process.env.SystemRoot || "C:\\Windows", "System32",
    "WindowsPowerShell", "v1.0", "powershell.exe");
  const script = [
    "$src = @'",
    "using System;",
    "using System.Runtime.InteropServices;",
    "public static class MirrorDock {",
    "  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }",
    "  [DllImport(\"user32.dll\")] static extern bool SetProcessDPIAware();",
    "  [DllImport(\"user32.dll\")] static extern bool SystemParametersInfo(uint a, uint p, out RECT r, uint i);",
    "  public static string WorkArea() {",
    "    SetProcessDPIAware();",
    "    RECT r;",
    "    if (!SystemParametersInfo(0x0030, 0, out r, 0)) return \"\";",
    "    return r.Left + \",\" + r.Top + \",\" + (r.Right - r.Left) + \",\" + (r.Bottom - r.Top);",
    "  }",
    "}",
    "'@",
    "Add-Type -TypeDefinition $src",
    "[MirrorDock]::WorkArea()",
  ].join("\n");
  const r = spawnSync(fs.existsSync(ps) ? ps : "powershell.exe", ["-NoProfile", "-NonInteractive",
    "-ExecutionPolicy", "Bypass", "-Command", script], { encoding: "utf8", timeout: 12000 });
  if (r.status !== 0) return null;
  const m = /(-?\d+),(-?\d+),(\d+),(\d+)/.exec(r.stdout || "");
  if (!m) return null;
  return { x: Number(m[1]), y: Number(m[2]), width: Number(m[3]), height: Number(m[4]) };
}

function dockGeometry(serial) {
  const area = primaryWorkArea();
  if (!area) return null;
  let width = MIRROR_WIDTH;
  if (!(width > 0)) {
    const size = /(\d+)x(\d+)/.exec(run(["-s", serial, "shell", "wm", "size"]).out);
    const aspect = size ? Number(size[1]) / Number(size[2]) : 1080 / 2340;
    width = Math.round(area.height * 0.92 * aspect);
    width = Math.max(300, Math.min(520, width));
  }
  width = Math.min(Math.round(width), area.width);
  return { x: area.x + area.width - width, y: area.y, width };
}

function launchMirror(serial, model) {
  const scrcpy = findScrcpy();
  if (!scrcpy) {
    console.error("");
    console.error("scrcpy not found. Install it with: winget install Genymobile.scrcpy");
    process.exit(6);
  }
  const args = [
    "-s", serial,
    `--window-title=AllWave — ${model || "Android"}`,
    "--always-on-top",
    "--stay-awake",
    "--max-fps=30",
    "--video-codec=h264",
  ];
  const dock = dockGeometry(serial);
  if (dock) args.push(`--window-x=${dock.x}`, `--window-y=${dock.y}`, `--window-width=${dock.width}`);
  console.log("");
  console.log(`mirror     ${scrcpy}`);
  console.log(dock
    ? `docked     ${dock.width}px wide at (${dock.x}, ${dock.y}) · always on top`
    : "docked     position unavailable on this display · always on top");
  console.log("");
  // scrcpy obeys ADB. Pin it to the same adb that just set up the reverse
  // tunnel so one server never has to serve two different adb builds.
  const env = { ...process.env, ADB: adb };
  const r = spawnSync(scrcpy, args, { stdio: "inherit", env });
  if (r.error) {
    console.error(`scrcpy failed: ${r.error.message}`);
    process.exit(6);
  }
  process.exit(r.status || 0);
}

function isAllWaveServer(port, timeout = 700) {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port, path: "/studio/spectro.html", timeout }, (res) => {
      if (res.statusCode !== 200) { res.resume(); resolve(false); return; }
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        body += chunk;
        if (body.length > 32768) { res.destroy(); resolve(/AllWave/i.test(body)); }
      });
      res.on("end", () => resolve(/AllWave/i.test(body)));
      res.on("error", () => resolve(false));
    });
    req.on("timeout", () => { req.destroy(); resolve(false); });
    req.on("error", () => resolve(false));
  });
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, "127.0.0.1");
  });
}

async function ensureServer(requested) {
  const ports = [];
  for (let p = requested; p < requested + 12; p++) ports.push(p);
  for (const p of ports) {
    if (await isAllWaveServer(p)) return { port: p, started: false };
  }
  for (const p of ports) {
    if (!(await portIsFree(p))) continue;
    const child = spawn(process.execPath, [path.join(REPO_ROOT, "review", "serve.mjs"), String(p)], {
      cwd: REPO_ROOT, detached: true, stdio: "ignore", windowsHide: true,
    });
    child.unref();
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 100));
      if (await isAllWaveServer(p)) return { port: p, started: true };
    }
  }
  return null;
}

const devices = run(["devices"]);
const lines = devices.out.split(/\r?\n|\r/).slice(1).filter((l) => l.trim());
const stateOf = (l) => (l.trim().split(/\s+/)[1] || "").toLowerCase();
const usable = lines.filter((l) => stateOf(l) === "device");
const offline = lines.filter((l) => stateOf(l) === "offline" || stateOf(l) === "unauthorized");

console.log(`adb        ${adb}`);
console.log(`devices    ${lines.length ? lines.join("\n           ") : "(none)"}`);

if (!usable.length) {
  console.log("");
  console.log("No authorized device.");
  if (offline.length) {
    console.log(`  ${offline.length} device(s) listed but offline — replug the cable, or the`);
    console.log("  phone did not answer the authorization prompt.");
  }
  console.log("");
  console.log("On the phone, once:");
  console.log("  1. Settings → About phone → Software information → tap Build number ×7");
  console.log("  2. Settings → Developer options → USB debugging = on");
  console.log("  3. Re-plug, then tap Allow on the RSA fingerprint prompt");
  process.exit(3);
}

const usableSerials = usable.map((l) => l.split(/\s+/)[0]);
let serial = WANT_SERIAL || usableSerials[0];
if (!WANT_SERIAL && WITH_MIRROR) {
  // TCP/IP transports look like 192.168.1.50:5555; the A16's scrcpy stream
  // must not run over USB ADB (see the header comment).
  const tcpDevice = usableSerials.find((s) => s.includes(":"));
  if (tcpDevice) serial = tcpDevice;
}
if (!usableSerials.includes(serial)) {
  console.log("");
  console.log(`Requested serial ${serial} is not an online device (online: ${usableSerials.join(", ") || "none"}).`);
  process.exit(3);
}
console.log(`serial     ${serial}`);
if (WITH_MIRROR && !serial.includes(":")) {
  console.log("warning    mirror is using a USB ADB device; on the A16 this can wedge adb — enable TCP/IP (see header)");
}

if (CHECK_ONLY) {
  const model = run(["-s", serial, "shell", "getprop", "ro.product.model"]).out;
  const rel = run(["-s", serial, "shell", "getprop", "ro.build.version.release"]).out;
  const sdk = run(["-s", serial, "shell", "getprop", "ro.build.version.sdk"]).out;
  const dump = run(["-s", serial, "shell", "dumpsys", "package", "com.android.chrome"]).out;
  const ver = /versionName=(\S+)/.exec(dump);
  console.log(`model      ${model || "?"}`);
  console.log(`android    ${rel || "?"} (sdk ${sdk || "?"})`);
  console.log(`chrome     ${ver ? ver[1] : "(chrome not installed?)"}`);
  const rev = run(["-s", serial, "reverse", "--list"]).out;
  console.log(`reverse    ${rev || "(none)"}`);
  const scrcpy = findScrcpy();
  console.log(`scrcpy     ${scrcpy || "(not found — needed for --mirror)"}`);
  console.log("");
  console.log("status: ready");
  process.exit(0);
}

// Reuse a running AllWave server on the requested port or a neighbour, or start
// one on the first free port. 4173 may be taken by another local app.
const server = await ensureServer(PORT);
if (!server) {
  console.error("");
  console.error("Could not find or start the AllWave studio server (review/serve.mjs).");
  process.exit(7);
}
if (server.port !== PORT) console.log(`server     port ${PORT} is busy; using ${server.port}`);
console.log(`server     ${server.started ? "started" : "reusing"} http://127.0.0.1:${server.port}/studio/`);

// Reverse the port: phone localhost -> this machine.
const rev = run(["-s", serial, "reverse", `tcp:${server.port}`, `tcp:${server.port}`]);
if (!rev.ok) {
  console.error(`adb reverse failed: ${rev.err || rev.out}`);
  process.exit(5);
}
const listed = run(["-s", serial, "reverse", "--list"]).out;
console.log(`reverse    ${listed || `tcp:${server.port} tcp:${server.port}`}`);

const url = `http://localhost:${server.port}${PAGE}${WITH_DEMO ? "?demo=1" : ""}`;
const open = run(["-s", serial, "shell", "am", "start", "-a", "android.intent.action.VIEW",
  "-d", url, "com.android.chrome"]);
console.log(`opening    ${url}  (${open.ok ? "sent" : open.err || "failed"})`);

const model = run(["-s", serial, "shell", "getprop", "ro.product.model"]).out;
const rel = run(["-s", serial, "shell", "getprop", "ro.build.version.release"]).out;
console.log(`device     ${model || "?"} · Android ${rel || "?"}`);
console.log("");
console.log("The page is at http://localhost on the PHONE — that is what makes");
console.log("getUserMedia legal. A LAN IP would silently refuse the microphone.");
console.log("");
if (WITH_MIRROR) {
  launchMirror(serial, model);
} else {
  console.log("Mirror it on this machine with:");
  console.log("  scrcpy --video-codec=h264 --max-fps=30 --stay-awake");
  console.log("or rerun this command with --mirror (npm run phone:mirror):");
  console.log(`  node scripts/phone-loop.mjs --mirror --page ${PAGE}${WITH_DEMO ? " --demo" : ""}`);
}
