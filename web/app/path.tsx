import type { Lang } from "@/lib/api";
import { docPath } from "@/lib/paths";
import { t } from "./i18n";
import styles from "./path.module.css";

/** A cited document's path: source system › folder, mailbox or channel › cited passages. */
export function PathLine({ lang, locations }: { lang: Lang; locations: string[] }) {
  const path = docPath(locations);
  const shown = path.passages.slice(0, 3);
  const more = path.passages.length - shown.length;
  return (
    <span className={styles.path}>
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
