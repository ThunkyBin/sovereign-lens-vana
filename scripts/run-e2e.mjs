import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const nextCli = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const playwrightCli = fileURLToPath(new URL("../node_modules/@playwright/test/cli.js", import.meta.url));
const baseUrl = "http://127.0.0.1:3100";
const env = {
  ...process.env,
  APP_URL: baseUrl,
  NEXT_PUBLIC_APP_URL: baseUrl,
  FIXTURE_MODE: "true",
  ALLOW_DEMO_MODE: "true",
};

let serverLog = "";
const server = spawn(process.execPath, [nextCli, "dev", "--hostname", "127.0.0.1", "--port", "3100"], {
  cwd: root,
  env,
  shell: false,
  windowsHide: true,
  stdio: ["ignore", "pipe", "pipe"],
});

for (const stream of [server.stdout, server.stderr]) {
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    serverLog = `${serverLog}${chunk}`.slice(-12_000);
  });
}

async function waitUntilReady() {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Fixture server exited early.\n${serverLog}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(2_000) });
      const health = await response.json();
      if (response.ok && health.status === "ok") return;
    } catch {
      // Compilation can take a moment on a clean machine.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Fixture server did not become ready.\n${serverLog}`);
}

async function stopServer() {
  if (server.exitCode !== null) return;
  server.kill();
  await Promise.race([
    new Promise((resolve) => server.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 3_000)),
  ]);
  if (server.exitCode === null) server.kill("SIGKILL");
}

let exitCode = 1;
try {
  await waitUntilReady();
  const tests = spawn(process.execPath, [playwrightCli, "test", "--workers=2", "--reporter=line"], {
    cwd: root,
    env: { ...env, PLAYWRIGHT_EXTERNAL_SERVER: "1" },
    shell: false,
    windowsHide: true,
    stdio: "inherit",
  });
  exitCode = await new Promise((resolve, reject) => {
    tests.once("error", reject);
    tests.once("exit", (code) => resolve(code ?? 1));
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  await stopServer();
}

process.exitCode = exitCode;
