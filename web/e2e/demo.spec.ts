import { expect, test } from "@playwright/test";

// Keyword form: offline, the fake embedder and the mock model match on content words.
const QUESTION = "precio de lista 803 Mirador";
const PRICE_LIST = "Lista de precios Mirador del Parque";

test("ask as two personas, unshare a cited source, watch it be forgotten, switch language", async ({
  page,
}) => {
  await page.addInitScript(() => window.localStorage.setItem("lang", "es"));
  await page.goto("/");

  await expect(page.getByRole("note")).toContainText("Datos sintéticos");
  const picker = page.getByRole("group", { name: "Preguntar como" });
  await expect(picker.getByRole("checkbox", { name: /Rosa/ })).toBeChecked();
  for (const name of [/Martín/, /Jorge/]) await picker.getByRole("checkbox", { name }).uncheck();

  await page.getByLabel("Pregunta").fill(QUESTION);
  await page.getByRole("button", { name: "Preguntar", exact: true }).click();

  const trace = page.getByRole("region", { name: "Traza" });
  const answers = trace.locator('li[data-kind="answer"]');
  await expect(answers).toHaveCount(2, { timeout: 60_000 });
  await expect(answers.nth(0)).toContainText("Rosa");
  await expect(answers.nth(1)).toContainText("Lucía");
  await expect(answers.nth(1).getByText(PRICE_LIST, { exact: true })).toBeVisible();

  await answers
    .nth(1)
    .getByRole("button", { name: new RegExp(`Retirar el acceso de Lucía a «${PRICE_LIST}»`) })
    .click();

  await expect(trace.getByText(`Acceso retirado: «${PRICE_LIST}»`)).toBeVisible({ timeout: 60_000 });
  await expect(trace.locator("li[data-kind=forget]").getByText(/Olvidado en \d+[.,]\d+ s/)).toBeVisible();
  await expect(trace.getByText(/Acceso restituido/)).toBeVisible({ timeout: 60_000 });
  const after = trace.locator('li[data-kind="answer"]').last();
  await expect(after).toContainText("después de retirar");
  await expect(after.getByText(PRICE_LIST, { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Ver en inglés" }).click();
  await expect(page.getByRole("note")).toContainText("Synthetic data");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
