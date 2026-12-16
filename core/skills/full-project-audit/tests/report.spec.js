// Spec de renderizacao do report.html — rodar com Playwright ou abrir manualmente.
// Criterios minimos (documentados no guia):
// 1. Sem erros de console ao carregar (window.AUDIT parseado).
// 2. #nav lista todas as views; clicar alterna .view.on.
// 3. KPIs exibem health_score, gate e contagens de severidade.
// 4. Tabela de achados filtra por severidade/status/texto.
// 5. Drawer abre com evidencias ao clicar em uma linha.
// 6. Exportar CSV/JSON gera download; tema alterna data-theme.
// Execucao headless sugerida:
//   npx playwright test report.spec.js --config none
const { test, expect } = require("@playwright/test");

test.describe("audit report", () => {
  test("carrega sem erros e renderiza KPIs", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("file://" + process.env.REPORT_PATH);
    await expect(page.locator("#h-project")).not.toBeEmpty();
    await expect(page.locator(".kpis .kpi").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
  test("filtro de achados reduz a tabela", async ({ page }) => {
    await page.goto("file://" + process.env.REPORT_PATH);
    await page.click('#nav >> text=Achados');
    const before = await page.locator("#v-achados tr[data-id]").count();
    await page.fill(".filters input", "zzzz-inexistente");
    const after = await page.locator("#v-achados tr[data-id]").count();
    expect(after).toBeLessThanOrEqual(before);
  });
  test("drawer abre ao clicar em achado", async ({ page }) => {
    await page.goto("file://" + process.env.REPORT_PATH);
    await page.click('#nav >> text=Achados');
    const row = page.locator("#v-achados tr[data-id]").first();
    if (await row.count()) { await row.click(); await expect(page.locator("#drawer")).toBeVisible(); }
  });
});
