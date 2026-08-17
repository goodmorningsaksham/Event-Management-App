import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    channel: "msedge",
    headless: true,
  },
  projects: [
    {
      name: "edge",
      use: {
        channel: "msedge",
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
