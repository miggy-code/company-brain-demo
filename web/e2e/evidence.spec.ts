import { expect, test } from "@playwright/test";

// Keyword form, as demo.spec.ts: offline, the mock model quotes whole rows. Lucía sees both
// Mirador price lists, so the answer holds the October row (checked) and the July one (an
// older version).
const QUESTION = "precio de lista 502 Mirador";

test("open a claim's evidence from the keyboard, in Spanish and English", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("lang", "es"));
  await page.goto("/");

  const picker = page.getByRole("group", { name: "Preguntar como" });
  for (const name of [/Rosa/, /Martín/, /Jorge/]) await picker.getByRole("checkbox", { name }).uncheck();
  await page.getByLabel("Pregunta").fill(QUESTION);
  await page.getByRole("button", { name: "Preguntar", exact: true }).click();

  const trace = page.getByRole("region", { name: "Traza" });
  const answer = trace.locator('li[data-kind="answer"]').first();
  await expect(answer).toContainText("Lucía", { timeout: 60_000 });

  // The 502 row of the current list: the toggle names the sentence and its check.
  const checked = answer.getByRole("button", { name: /Evidencia de la oración \d+: verificada/ });
  await expect(checked.first()).toBeVisible();
  const row502 = answer
    .locator("span", { hasText: "Unidad: 502" })
    .filter({ hasText: "189,500" })
    .getByRole("button", { name: /verificada/ });
  await row502.focus();
  await page.keyboard.press("Enter");
  await expect(row502).toHaveAttribute("aria-expanded", "true");

  const panel = answer.getByRole("region", { name: /Evidencia de la oración/ });
  await expect(panel.getByRole("heading")).toBeFocused();
  await expect(panel.getByRole("table")).toContainText("USD 189,500");
  await expect(panel.getByText("Leída ahora como Lucía", { exact: false })).toBeVisible();
  await expect(panel.locator("dd", { hasText: /^502/ })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(row502).toBeFocused();

  // The same unit in the July list: an older version, naming the newer one.
  const july = answer
    .locator("span", { hasText: "Unidad: 502" })
    .filter({ hasText: "182,000" })
    .getByRole("button", { name: /versión anterior/ });
  await july.click();
  const stale = answer.getByRole("region", { name: /Evidencia de la oración/ });
  await expect(stale.getByText(/Hay una versión más reciente: «Lista de precios Mirador del Parque»/).first()).toBeVisible();

  // The trace region is renamed too, so the open panel is found from the page.
  await page.getByRole("button", { name: "Ver en inglés" }).click();
  const english = page.getByRole("region", { name: /Evidence for sentence \d+/ });
  await expect(english.getByRole("heading")).toContainText("older version");
  await expect(english.getByText(/A newer version exists/).first()).toBeVisible();
  await expect(english.getByRole("button", { name: "Close" })).toBeVisible();
  // The stale row's checks show the source's figures: the persona can still open it.
  await expect(english.getByRole("table")).toContainText("USD 182,000");
  await expect(english.getByRole("table")).toContainText("matches");

  // A new answer in the same trace row starts with its evidence closed: nothing of the
  // previous answer's panel or reads carries over.
  await page.getByLabel("Question").fill("separación 502 Mirador");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const next = page.locator('li[data-kind="answer"]').first();
  await expect(next.getByRole("button", { name: /Evidence for sentence \d+: checked/ }).first()).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole("region", { name: /Evidence for sentence/ })).toHaveCount(0);
  await expect(next.getByRole("button", { expanded: true })).toHaveCount(0);
});
