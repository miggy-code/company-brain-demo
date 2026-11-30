"use client";

import { useState } from "react";
import type { Copy, Lang } from "@/lib/api";
import { docLang, EVIDENCE, positions, RANKINGS, type Interval, type Ranking } from "@/lib/evidence";
import { t } from "./i18n";
import { LangTag } from "./path";
import styles from "./evidence.module.css";

const REPO = "https://github.com/miggy-code/company-brain-demo";

const NAMES: Record<Ranking, Copy> = {
  keyword: { en: "Keyword", es: "Palabras clave" },
  vector: { en: "Vector", es: "Vectores" },
  hybrid: { en: "Hybrid", es: "Híbrida" },
  hybrid_rerank: { en: "Hybrid + rerank", es: "Híbrida + reordenado" },
};

const HOW: Record<Ranking, Copy> = {
  keyword: {
    en: "BM25F scored in SQL, with term statistics from permitted rows only.",
    es: "BM25F calculado en SQL, con estadísticas solo de filas permitidas.",
  },
  vector: {
    en: "BGE-M3 embeddings in pgvector, run in-process. Matches meaning across languages.",
    es: "Embeddings BGE-M3 en pgvector, en el mismo proceso. Une significados entre idiomas.",
  },
  hybrid: {
    en: "Both lists fused by reciprocal rank fusion.",
    es: "Ambas listas fusionadas por reciprocal rank fusion.",
  },
  hybrid_rerank: {
    en: "The fused list reordered by bge-reranker-v2-m3. What the live demo runs.",
    es: "La lista fusionada, reordenada por bge-reranker-v2-m3. Lo que corre la demo.",
  },
};

// One line per walked question, written from its recorded rows (see lib/evidence.json).
const CAPTIONS: Record<string, Copy> = {
  g02: {
    en: "An English question about a Spanish fee statement. Keyword search shares no words with it and misses it. Vectors match across languages; fusion drags it down to 6th; the reranker brings it back to 1st.",
    es: "Una pregunta en inglés sobre un estado de cuotas en español. Las palabras clave no coinciden y no lo encuentran. Los vectores cruzan idiomas; la fusión lo baja al 6.º; el reordenado lo devuelve al 1.º.",
  },
  g01: {
    en: "Spanish question, Spanish work order. Keyword search ranks it 1st; vectors and fusion prefer an older pump order; the reranker restores it.",
    es: "Pregunta y orden de trabajo en español. Las palabras clave la ponen 1.ª; vectores y fusión prefieren una orden anterior; el reordenado la recupera.",
  },
  g09: {
    en: "Two documents needed. Keyword search finds the quotes at 6th and misses the meeting minutes. Every other pipeline finds both.",
    es: "Hacen falta dos documentos. Las palabras clave encuentran las cotizaciones en 6.º y no el acta. Las demás encuentran ambos.",
  },
  g54: {
    en: "Where reranking loses: keyword search has both the listing and the offer email. After reranking, the published listing falls out of the top 8.",
    es: "Donde el reordenado pierde: las palabras clave tienen el aviso y el correo con la oferta. Tras reordenar, el aviso publicado sale del top 8.",
  },
  g24: {
    en: "Reranking puts a passage of the archived July price list above the current list, so the expected document drops to 2nd.",
    es: "El reordenado pone un pasaje de la lista archivada de julio sobre la vigente; el documento esperado baja al 2.º.",
  },
};

function pct(x: number): string {
  return x.toFixed(2);
}

/** A mean with its 95% interval, drawn on a 0–1 scale. */
function IntervalCell({ value }: { value: Interval }) {
  return (
    <td className={styles.num}>
      <span className={styles.mean}>{pct(value.mean)}</span>
      <span className={styles.ci}>
        {pct(value.low)}–{pct(value.high)}
      </span>
      <span className={styles.meter} aria-hidden="true">
        <span style={{ left: `${value.low * 100}%`, width: `${(value.high - value.low) * 100}%` }} />
        <i style={{ left: `${value.mean * 100}%` }} />
      </span>
    </td>
  );
}

export function PipelineEvidence({ lang, live }: { lang: Lang; live: boolean }) {
  const [picked, setPicked] = useState(EVIDENCE.questions[0].id);
  const q = EVIDENCE.questions.find((x) => x.id === picked) ?? EVIDENCE.questions[0];
  const commit = EVIDENCE.commit.slice(0, 7);
  const rerun = EVIDENCE.rerun;

  return (
    <section className={styles.section} aria-labelledby="pipelines">
      <h2 id="pipelines" className={styles.h2}>
        {t(lang, "pipeTitle")}
      </h2>
      <p className={styles.lede}>
        {t(lang, "pipeLede", {
          n: EVIDENCE.questions_total,
          repeats: EVIDENCE.repeats,
          model: EVIDENCE.answer_model,
        })}
      </p>
      <p className={styles.provenance}>
        {t(lang, "pipeRecorded", { date: EVIDENCE.date })}{" "}
        <a href={`${REPO}/blob/main/${EVIDENCE.report}`}>{EVIDENCE.report}</a> ·{" "}
        <code>{commit}</code>
      </p>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="sr-only">{t(lang, "pipeCaption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t(lang, "pipeCol")}</th>
              <th scope="col" title={t(lang, "recallHelp")}>
                {t(lang, "recall")}
              </th>
              <th scope="col" title={t(lang, "mrrHelp")}>
                MRR
              </th>
              <th scope="col">{t(lang, "correct")}</th>
              <th scope="col">{t(lang, "falseNotFound")}</th>
              <th scope="col">{t(lang, "searchP50")}</th>
            </tr>
          </thead>
          <tbody>
            {RANKINGS.map((r) => {
              const s = EVIDENCE.rankings[r];
              return (
                <tr key={r} data-production={r === "hybrid_rerank" || undefined}>
                  <th scope="row">
                    <span className={styles.pipeName}>{NAMES[r][lang]}</span>
                    {r === "hybrid_rerank" && <span className={styles.badge}>{t(lang, "inDemo")}</span>}
                    <span className={styles.pipeHow}>{HOW[r][lang]}</span>
                  </th>
                  <IntervalCell value={s.recall_at_8} />
                  <IntervalCell value={s.mrr} />
                  <IntervalCell value={s.correctness} />
                  <IntervalCell value={s.false_not_found} />
                  <td className={styles.num}>
                    <span className={styles.mean}>
                      {new Intl.NumberFormat(lang === "es" ? "es-PE" : "en-US").format(s.search_p50_ms)} ms
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={styles.footnote}>
        {t(lang, "pipeFootnote")}{" "}
        {t(lang, "rerunNote", {
          date: rerun.date,
          mrr: pct(rerun.mrr.mean),
          correct: pct(rerun.correctness.mean),
          before: EVIDENCE.rankings.hybrid_rerank.usd_per_answer,
          after: rerun.usd_per_answer,
        })}
      </p>

      <CrossLanguage lang={lang} />

      <h3 className={styles.h3}>{t(lang, "walkTitle")}</h3>
      <p className={styles.lede}>{t(lang, "walkLede")}</p>
      <div className={styles.tabs} role="tablist" aria-label={t(lang, "walkTitle")}>
        {EVIDENCE.questions.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={`tab-${x.id}`}
            aria-selected={x.id === q.id}
            aria-controls="walk-panel"
            className={styles.tab}
            onClick={() => setPicked(x.id)}
          >
            {x.id}
            {x.cross_language && <span className={styles.tabTag}>{t(lang, "crossLang")}</span>}
          </button>
        ))}
      </div>
      <div id="walk-panel" role="tabpanel" aria-labelledby={`tab-${q.id}`} className={styles.panel}>
        <p className={styles.question} lang={q.language}>
          “{q.question}”
        </p>
        <p className={styles.asker}>
          {t(lang, "askedAs", { name: q.asker.name })}
          {q.language !== lang && ` · ${t(lang, q.language === "es" ? "inSpanish" : "inEnglish")}`}
        </p>
        <p className={styles.caption}>{CAPTIONS[q.id]?.[lang]}</p>
        <div className={styles.columns}>
          {RANKINGS.map((r) => {
            const pos = positions(q, r);
            return (
              <div key={r} className={styles.column} data-production={r === "hybrid_rerank" || undefined}>
                <h4 className={styles.colHead}>
                  {NAMES[r][lang]}
                  <span className={styles.colScore}>
                    {pos.map((p) => (p === null ? t(lang, "missing") : `#${p}`)).join(" · ")}
                  </span>
                </h4>
                <ol className={styles.ranked}>
                  {q.results[r].items.map((id, i) => {
                    const expected = q.expected.includes(id);
                    const item = EVIDENCE.items[id];
                    return (
                      <li key={i} data-expected={expected || undefined}>
                        <span className={styles.rank}>{i + 1}</span>
                        <LangTag lang={lang} doc={docLang(id)} />
                        <span className={styles.itemTitle} title={item?.location}>
                          {item?.title ?? id}
                        </span>
                        {expected && <span className="sr-only">{t(lang, "expected")}</span>}
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
        <p className={styles.footnote}>{t(lang, live ? "walkFootnoteLive" : "walkFootnote")}</p>
      </div>
    </section>
  );
}

/** The same recorded runs, split by whether the question is in its documents' language. */
function CrossLanguage({ lang }: { lang: Lang }) {
  const n = EVIDENCE.by_language.keyword;
  const en = Object.values(EVIDENCE.languages).filter((l) => l === "en").length;
  return (
    <>
      <h3 className={styles.h3}>{t(lang, "crossTitle")}</h3>
      <p className={styles.lede}>
        {t(lang, "crossLede", { en, total: Object.keys(EVIDENCE.languages).length, cross: n.cross.recall_at_8.n })}
      </p>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="sr-only">{t(lang, "crossTitle")}</caption>
          <thead>
            <tr>
              <th scope="col">{t(lang, "pipeCol")}</th>
              <th scope="col">{t(lang, "crossSame", { n: n.same.recall_at_8.n })}</th>
              <th scope="col">{t(lang, "crossRecall", { n: n.cross.recall_at_8.n })}</th>
              <th scope="col">{t(lang, "crossMrr")}</th>
              <th scope="col">{t(lang, "crossFnf")}</th>
            </tr>
          </thead>
          <tbody>
            {RANKINGS.map((r) => {
              const s = EVIDENCE.by_language[r];
              return (
                <tr key={r} data-production={r === "hybrid_rerank" || undefined}>
                  <th scope="row">
                    <span className={styles.pipeName}>{NAMES[r][lang]}</span>
                    {r === "hybrid_rerank" && <span className={styles.badge}>{t(lang, "inDemo")}</span>}
                    <span className={styles.pipeHow}>{CROSS[r][lang]}</span>
                  </th>
                  <IntervalCell value={s.same.recall_at_8} />
                  <IntervalCell value={s.cross.recall_at_8} />
                  <IntervalCell value={s.cross.mrr} />
                  <IntervalCell value={s.cross.false_not_found} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={styles.footnote}>{t(lang, "crossFootnote")}</p>
    </>
  );
}

// What each ranking does with a question in the other language, read from the table's rows.
const CROSS: Record<Ranking, Copy> = {
  keyword: {
    en: "Shares few words with the other language: a third of the expected documents miss the top 8.",
    es: "Comparte pocas palabras con el otro idioma: un tercio de los documentos esperados queda fuera del top 8.",
  },
  vector: {
    en: "BGE-M3 puts both languages in one space, so meaning matches across them.",
    es: "BGE-M3 pone ambos idiomas en un mismo espacio; el significado coincide entre ellos.",
  },
  hybrid: {
    en: "Finds every document, but keyword noise pushes the right one down.",
    es: "Encuentra todos los documentos, pero el ruido de palabras clave baja el correcto.",
  },
  hybrid_rerank: {
    en: "The multilingual reranker reads question and passage together and restores the order.",
    es: "El reranker multilingüe lee pregunta y pasaje juntos y recupera el orden.",
  },
};
