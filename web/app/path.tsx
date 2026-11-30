import type { Lang } from "@/lib/api";
import { docPath } from "@/lib/paths";
import { t } from "./i18n";
import styles from "./path.module.css";

/** A document's language as a small tag: the brain searches both, so it is worth seeing. */
export function LangTag({ lang, doc }: { lang: Lang; doc: Lang | null }) {
  if (!doc) return null;
  return (
    <span className={styles.lang} data-doc-lang={doc} title={t(lang, doc === "es" ? "docEs" : "docEn")}>
      <span aria-hidden="true">{doc.toUpperCase()}</span>
      <span className="sr-only">{t(lang, doc === "es" ? "docEs" : "docEn")}</span>
    </span>
  );
}

/** A cited document's path: language · source system › folder, mailbox or channel › cited
 * passages. */
export function PathLine(props: { lang: Lang; locations: string[]; doc?: Lang | null }) {
  const { lang, locations, doc = null } = props;
  const path = docPath(locations);
  const shown = path.passages.slice(0, 3);
  const more = path.passages.length - shown.length;
  return (
    <span className={styles.path}>
      <LangTag lang={lang} doc={doc} />
      <span className={styles.system} data-system={path.system}>
        {path.systemName}
      </span>
      {path.container.map((part, i) => (
        <span key={i} className={styles.part}>
          <span aria-hidden="true" className={styles.sep}>
            ›
          </span>
          {part}
        </span>
      ))}
      {shown.length > 0 && (
        <span className={styles.passages}>
          <span aria-hidden="true" className={styles.sep}>
            ›
          </span>
          {t(lang, "passages", { list: shown.join(", ") })}
          {more > 0 && ` +${more}`}
        </span>
      )}
    </span>
  );
}
