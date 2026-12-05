// Testes de ponta a ponta do app web contra o Firebase Emulator.
// Rode com: npm run test:e2e (sobe emuladores + hosting local e executa).
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false, // emulador compartilhado: um teste por vez
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "tests/.resultados",
  use: {
    baseURL: "http://127.0.0.1:5000",
    ...devices["Pixel 7"],
    serviceWorkers: "block", // sem cache antigo atrapalhando
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "android-chromium" }],
});
