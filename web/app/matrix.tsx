"use client";

import type { Lang, Persona } from "@/lib/api";
import { docLang } from "@/lib/evidence";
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
export function DocMatrix(props: {
  lang: Lang;
  rows: Row[];
  byId: Map<string, Persona>;
  pipeName: (id: string | null) => string | null;
}) {
  const { lang, rows, byId, pipeName } = props;
  const matrix = buildMatrix(rows);
  if (!matrix || matrix.docs.length === 0) return null;
  const first = (id: string) => byId.get(id)?.name.split(" ")[0] ?? id;
  // Name the pipeline under each person only when this round compared more than one.
  const compared = new Set(matrix.columns.map((c) => c.pipeline)).size > 1;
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
              {matrix.columns.map((c, i) => (
                <th key={i} scope="col" className={styles.personCol}>
                  {first(c.personaId)}
                  {compared && <span className={styles.colPipe}>{pipeName(c.pipeline)}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.docs.map((doc) => (
              <tr key={doc.itemId}>
                <th scope="row">
                  <span className={styles.title}>{doc.title}</span>
                  <PathLine lang={lang} locations={doc.locations} doc={docLang(doc.itemId)} />
                </th>
                {matrix.cells[doc.itemId].map((cell, i) => (
                  <td key={i} className={styles.cell} data-cell={cell}>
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
