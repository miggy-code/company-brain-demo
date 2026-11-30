"use client";

import type { Lang, Persona } from "@/lib/api";
import { buildMatrix, type Cell } from "@/lib/matrix";
import type { Row } from "@/lib/trace";
import { t } from "./i18n";
import { PathLine } from "./path";
import styles from "./matrix.module.css";

const LABEL: Record<Cell, "cellCited" | "cellNotCited" | "cellNotFound" | "cellFailed"> = {
  cited: "cellCited",
  notCited: "cellNotCited",
  notFound: "cellNotFound",
  failed: "cellFailed",
};

const MARK: Record<Cell, string> = { cited: "●", notCited: "–", notFound: "○", failed: "×" };

/** Which documents each person's answer stood on, side by side. */
export function DocMatrix({ lang, rows, byId }: { lang: Lang; rows: Row[]; byId: Map<string, Persona> }) {
  const matrix = buildMatrix(rows);
  if (!matrix || matrix.docs.length === 0) return null;
  const first = (id: string) => byId.get(id)?.name.split(" ")[0] ?? id;
  return (
    <section className={styles.section} aria-labelledby="matrix-title">
      <h2 id="matrix-title" className={styles.h2}>
        {t(lang, "matrixTitle")}
      </h2>
      <p className={styles.lede}>{t(lang, "matrixLede")}</p>
      <div className={styles.wrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{t(lang, "document")}</th>
              {matrix.personas.map((p) => (
                <th key={p} scope="col" className={styles.personCol}>
                  {first(p)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.docs.map((doc) => (
              <tr key={doc.itemId}>
                <th scope="row">
                  <span className={styles.title}>{doc.title}</span>
                  <PathLine lang={lang} locations={doc.locations} />
                </th>
                {matrix.cells[doc.itemId].map((cell, i) => (
                  <td key={matrix.personas[i]} className={styles.cell} data-cell={cell}>
                    <span aria-hidden="true">{MARK[cell]}</span>
                    <span className="sr-only">{t(lang, LABEL[cell])}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.legend}>
        {(["cited", "notCited", "notFound", "failed"] as Cell[]).map((c) => (
          <span key={c} data-cell={c}>
            <span aria-hidden="true" className={styles.mark}>
              {MARK[c]}
            </span>{" "}
            {t(lang, LABEL[c])}
          </span>
        ))}
      </p>
      <p className={styles.caveat}>{t(lang, "matrixCaveat")}</p>
    </section>
  );
}
