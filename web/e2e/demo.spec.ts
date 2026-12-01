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
  // The page waits out a backend that is still starting, so the personas can take a while.
  await expect(picker.getByRole("checkbox", { name: /Rosa/ })).toBeChecked({ timeout: 60_000 });
  for (const name of [/Martín/, /Jorge/]) await picker.getByRole("checkbox", { name }).uncheck();

  await page.getByLabel("Pregunta", { exact: true }).fill(QUESTION);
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

// Outcomes depend on the index (CI runs fake models), so this checks the flow, not who sees what.
test("run a scenario in English, compare expected with got, walk the recorded rankings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.addInitScript(() => window.localStorage.setItem("lang", "en"));
  await page.goto("/");

  await page.getByRole("button", { name: /One tenant, two languages/ }).click();
  const brief = page.getByRole("complementary", { name: "One tenant, two languages" });
  await expect(brief.getByRole("row")).toHaveCount(5);
  const trace = page.getByRole("region", { name: "Trace" });
  await expect(trace.locator('li[data-kind="answer"]')).toHaveCount(4, { timeout: 60_000 });
  await expect(brief.getByText("…")).toHaveCount(0);
  await expect(trace.getByText("Rentals agent").first()).toBeVisible();

  const pipelines = page.getByRole("region", { name: /Search pipelines/ });
  const results = pipelines.getByRole("table", { name: /Eval results per ranking/ });
  await expect(results.getByRole("row", { name: /Hybrid \+ rerank/ })).toContainText("in the demo");
  await pipelines.getByRole("tab", { name: /g54/ }).click();
  await expect(pipelines.getByRole("tabpanel")).toContainText("Where reranking loses");
  await expect(
    pipelines.getByRole("table", { name: "Asked in one language, filed in the other" }).getByRole("row"),
  ).toHaveCount(5);

  // Nothing on the page may scroll sideways at phone width.
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});

test("compare two pipelines live: one answer per person and pipeline, each with its steps", async ({
  page,
}) => {
  await page.addInitScript(() => window.localStorage.setItem("lang", "en"));
  await page.goto("/");

  const people = page.getByRole("group", { name: "Ask as" });
  // Untick everyone first (once the personas have loaded): with four people, a second
  // pipeline would pass the per-request answer cap, so its box stays disabled.
  await expect(people.getByRole("checkbox").first()).toBeVisible();
  const ticked = people.getByRole("checkbox", { checked: true });
  while ((await ticked.count()) > 0) await ticked.first().uncheck();
  await people.getByRole("checkbox", { name: /Rosa/ }).check();
  await people.getByRole("checkbox", { name: /Martín/ }).check();
  const pipes = page.getByRole("group", { name: "Search pipeline" });
  await expect(pipes.getByRole("checkbox", { checked: true })).toHaveCount(1);
  await pipes.getByRole("checkbox", { name: /Hybrid, no reranker/ }).check();

  await page.getByRole("textbox", { name: /question/i }).fill("Hannah Kowalski");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const trace = page.getByRole("region", { name: "Trace" });
  const answers = trace.locator('li[data-kind="answer"]');
  await expect(answers).toHaveCount(4, { timeout: 60_000 });
  await expect(answers.nth(0)).toContainText("Hybrid, no reranker");
  await expect(answers.nth(1)).toContainText("Large reranker (production)");
  // Each answer says where its time went, by the backend's fixed step names.
  await expect(answers.nth(0)).toContainText("Search");
  await expect(answers.nth(1)).toContainText("Reranking");
  await expect(answers.nth(0)).not.toContainText("Reranking");

  // Side by side: every answer from zero on one scale, pipeline named under each person.
  const compare = page.getByRole("region", { name: /side by side/ });
  await expect(compare.getByRole("listitem")).toHaveCount(4);
  await expect(compare.getByText("Hybrid, no reranker")).toHaveCount(2);
});
