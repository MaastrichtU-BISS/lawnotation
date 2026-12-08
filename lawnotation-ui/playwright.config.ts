import { defineConfig, devices } from "@playwright/test";

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: "./tests",
  /* Run tests in files in parallel */
  fullyParallel: false,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: 1,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  // "list" makes it obvious in the CI log which test was retried (i.e. flaky).
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }]]
    : [["html", { open: "on-failure" }]],
  /* Flaky tests are usually assertions that give up a bit too early on CI. */
  expect: {
    timeout: 20_000,
  },
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: "http://localhost:3000",

    /* Collect trace whenever a test fails, including the first (flaky) attempt. */
    trace: "retain-on-failure",
    /* Give the dev server time to compile a route the first time it is hit. */
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    /* Use data-test (from Cypress), instead of data-testid by default */
    testIdAttribute: "data-test",
    screenshot: "only-on-failure",
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["editor auth setup"],
      testIgnore: [
        "**/setup/*.ts",
        "**/01-assignments-loggedin.spec.ts",
        "**/02-labelsets-loggedin.spec.ts",
        "**/03-projects-loggedin.spec.ts",
        "**/04-not-loggedin.spec.ts",
        "**/05-annotations-loggedin.spec.ts",
        "**/06-dashboard-loggedin.spec.ts",
      ],
    },

    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      dependencies: ["editor auth setup"],
      testIgnore: [
        "**/setup/*.ts",
        "**/01-assignments-loggedin.spec.ts",
        "**/02-labelsets-loggedin.spec.ts",
        "**/03-projects-loggedin.spec.ts",
        "**/04-not-loggedin.spec.ts",
        "**/05-annotations-loggedin.spec.ts",
        "**/06-dashboard-loggedin.spec.ts",
      ],
    },

    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      dependencies: ["editor auth setup"],
      testIgnore: [
        "**/setup/*.ts",
        "**/01-assignments-loggedin.spec.ts",
        "**/02-labelsets-loggedin.spec.ts",
        "**/03-projects-loggedin.spec.ts",
        "**/04-not-loggedin.spec.ts",
        "**/05-annotations-loggedin.spec.ts",
        "**/06-dashboard-loggedin.spec.ts",
      ],
    },
    {
      name: "db setup",
      testMatch: "**/setup/db.ts",
    },
    {
      name: "annotator auth setup",
      testMatch: "**/setup/annotator.auth.ts",
      dependencies: ["db setup"],
    },
    {
      name: "editor auth setup",
      testMatch: "**/setup/editor.auth.ts",
      dependencies: ["annotator auth setup"],
    },
    {
      name: "logged in flow",
      testMatch: [
        "**/01-assignments-loggedin.spec.ts",
        "**/02-labelsets-loggedin.spec.ts",
        "**/03-projects-loggedin.spec.ts",
        "**/05-annotations-loggedin.spec.ts",
        "**/06-dashboard-loggedin.spec.ts",
      ],
      dependencies: ["editor auth setup"],
    },
    {
      name: "not logged in flow",
      testMatch: [
        "**/04-not-loggedin.spec.ts",
      ],
    }
    // this project runs all tests except ones for logged in
    // {
    //   name: 'e2e tests',
    //   testIgnore: ['**/*loggedin.spec.ts', '**/*.setup.ts'],
    // },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    command: process.env.CI ? "pnpm dev" : "pnpm build && pnpm preview",
    env: {
      SMTP_URL: process.env.SMTP_URL ?? "smtp://127.0.0.1:54325",
    },
    // url: 'http://127.0.0.1:3000',
    // port: 3000,
    url: "http://localhost:3000",
    timeout: 10 * 60 * 1000,
    reuseExistingServer: !process.env.CI,
  },
});
