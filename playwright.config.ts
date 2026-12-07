import { defineConfig } from "@playwright/test";

const port = 4174;
const url = `http://127.0.0.1:${port}`;
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH;
const engine = process.env.ASTERISM_BROWSER;
const browserName =
  engine === "webkit" || engine === "firefox" ? engine : "chromium";

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: url,
    browserName,
    channel:
      browserName === "chromium" && !executablePath ? "chrome" : undefined,
    launchOptions: {
      executablePath: browserName === "chromium" ? executablePath : undefined,
    },
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url,
    timeout: 15000,
  },
});
