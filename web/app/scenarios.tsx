"use client";

import type { Lang, Persona } from "@/lib/api";
import type { Scenario } from "@/lib/scenarios";
import type { Row } from "@/lib/trace";
import { personaTitle, t } from "./i18n";
import styles from "./scenarios.module.css";

export function ScenarioGrid(props: {
  lang: Lang;
  scenarios: Scenario[];
  byId: Map<string, Persona>;
  active: string | null;
  disabled: boolean;
  onPick: (scenario: Scenario) => void;
}) {
  const { lang, scenarios, byId, active, disabled, onPick } = props;
  return (
    <section aria-labelledby="scenarios-title" className={styles.section}>
      <h2 id="scenarios-title" className={styles.h2}>
        {t(lang, "scenariosTitle")}
      </h2>
      <p className={styles.lede}>{t(lang, "scenariosLede")}</p>
      <ul className={styles.grid}>
        {scenarios.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className={styles.card}
              data-active={s.id === active || undefined}
              disabled={disabled}
              onClick={() => onPick(s)}
            >
              <span className={styles.cardTitle}>{s.title[lang]}</span>
              <span className={styles.cardQuestion} lang={s.askLang ?? undefined}>
                “{s.askLang === lang || s.askLang === null ? s.ask : s.gloss}”
              </span>
              <span className={styles.people}>
                {s.personas.map((p) => (
                  <span key={p.id} className={styles.person} data-expect={p.expect}>
                    <span aria-hidden="true" className={styles.dot} />
                    {byId.get(p.id)?.name.split(" ")[0] ?? p.id}
                    <span className="sr-only">
                      {": "}
                      {t(lang, p.expect === "answer" ? "expectAnswer" : "expectNotFound")}
                    </span>
                  </span>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.legend} aria-hidden="true">
        <span className={styles.person} data-expect="answer">
          <span className={styles.dot} />
          {t(lang, "expectAnswer")}
        </span>
        <span className={styles.person} data-expect="notFound">
          <span className={styles.dot} />
          {t(lang, "expectNotFound")}
        </span>
      </p>
    </section>
  );
}

type Outcome = "answer" | "notFound" | "failed" | "pending";

function outcome(rows: Row[], personaId: string): Outcome {
  const row = rows.find((r) => r.kind === "answer" && r.phase === "first" && r.personaId === personaId);
  if (!row || row.kind !== "answer") return "pending";
  if (row.status !== "ok" || !row.answer) return "failed";
  return row.answer.not_found ? "notFound" : "answer";
}

/** The picked scenario's point and, per person, what to expect next to what happened. */
export function ScenarioBrief(props: {
  lang: Lang;
  scenario: Scenario;
  byId: Map<string, Persona>;
  rows: Row[];
}) {
  const { lang, scenario, byId, rows } = props;
  return (
    <aside className={styles.brief} aria-labelledby="brief-title">
      <h3 id="brief-title" className={styles.briefTitle}>
        {scenario.title[lang]}
      </h3>
      <p className={styles.point}>{scenario.point[lang]}</p>
      {scenario.askLang !== null && scenario.askLang !== lang && (
        <p className={styles.asked}>
          {t(lang, scenario.askLang === "es" ? "askedInSpanish" : "askedInEnglish")}{" "}
          <span lang={scenario.askLang}>“{scenario.ask}”</span>
        </p>
      )}
      <table className={styles.expect}>
        <thead>
          <tr>
            <th scope="col">{t(lang, "person")}</th>
            <th scope="col">{t(lang, "why")}</th>
            <th scope="col">{t(lang, "expected")}</th>
            <th scope="col">{t(lang, "got")}</th>
          </tr>
        </thead>
        <tbody>
          {scenario.personas.map((p) => {
            const persona = byId.get(p.id);
            const got = outcome(rows, p.id);
            const differs = got !== "pending" && got !== p.expect;
            return (
              <tr key={p.id}>
                <th scope="row">
                  <span className={styles.personName}>{persona?.name ?? p.id}</span>
                  <span className={styles.personTitle}>{persona ? personaTitle(lang, persona) : ""}</span>
                </th>
                <td>{p.why[lang]}</td>
                <td>
                  <span className={styles.person} data-expect={p.expect}>
                    <span aria-hidden="true" className={styles.dot} />
                    {t(lang, p.expect === "answer" ? "expectAnswer" : "expectNotFound")}
                  </span>
                </td>
                <td data-differs={differs || undefined}>
                  {got === "pending" ? (
                    <span className={styles.pending}>…</span>
                  ) : (
                    <span className={styles.person} data-expect={got}>
                      <span aria-hidden="true" className={styles.dot} />
                      {t(lang, got === "answer" ? "expectAnswer" : got === "notFound" ? "expectNotFound" : "gotFailed")}
                      {differs && <span className={styles.differs}> · {t(lang, "differs")}</span>}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </aside>
  );
}
