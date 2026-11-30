"use client";

import type { Copy, Lang, Pipeline, Step } from "@/lib/api";
import { t } from "./i18n";
import demo from "./demo.module.css";
import styles from "./pipelines.module.css";

/** Which pipelines to answer through. Shown only when the backend offers a choice. */
export function PipelinePicker(props: {
  lang: Lang;
  pipelines: Pipeline[];
  selected: string[];
  defaultId: string | null;
  max: number;
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const { lang, pipelines, selected, defaultId, max, disabled, onChange } = props;
  const toggle = (id: string) => {
    const on = selected.includes(id);
    // Always at least one: the backend needs a pipeline to answer with.
    if (on && selected.length === 1) return;
    const chosen = on ? selected.filter((p) => p !== id) : [...selected, id];
    onChange(pipelines.map((p) => p.id).filter((p) => chosen.includes(p)));
  };
  return (
    <fieldset className={demo.picker} disabled={disabled}>
      <legend className={demo.pickerLegend}>{t(lang, "pipelinesLegend")}</legend>
      <ul>
        {pipelines.map((p) => {
          const on = selected.includes(p.id);
          const full = !on && selected.length >= max;
          const last = on && selected.length === 1;
          return (
            <li key={p.id}>
              <label className={demo.persona} data-on={on || undefined} title={p.about[lang]}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={full || last}
                  onChange={() => toggle(p.id)}
                />
                <span className={demo.personaName}>{p.label[lang]}</span>
                {p.id === defaultId && <span className={styles.default}>{t(lang, "pipelineDefault")}</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <p className={styles.about}>
        {pipelines
          .filter((p) => selected.includes(p.id))
          .map((p) => (
            <span key={p.id}>
              <strong>{p.label[lang]}:</strong> {p.about[lang]}
            </span>
          ))}
      </p>
    </fieldset>
  );
}

type Group = "search" | "rerank" | "model" | "gate" | "other";

const GROUP: Record<string, Group> = {
  keyword: "search",
  embed: "search",
  vector: "search",
  fetch: "search",
  "rerank:light": "rerank",
  "rerank:index": "rerank",
  "agentgate:model_proxy": "model",
  permissions: "gate",
  "agentgate:run_start": "gate",
  "agentgate:decide": "gate",
  "agentgate:run_end": "gate",
  count: "gate",
  "panoptes:audit": "gate",
};

const GROUPS: Group[] = ["search", "rerank", "model", "gate", "other"];

const GROUP_NAME: Record<Group, Copy> = {
  search: { en: "Search", es: "Búsqueda" },
  rerank: { en: "Reranking", es: "Reordenado" },
  model: { en: "Answer model", es: "Modelo" },
  gate: { en: "Permissions and audit", es: "Permisos y auditoría" },
  other: { en: "Other", es: "Otros" },
};

const STEP_NAME: Record<string, Copy> = {
  permissions: { en: "persona's principals", es: "principales de la persona" },
  "agentgate:run_start": { en: "agentgate: verify assertion, start run", es: "agentgate: verifica aserción, inicia" },
  keyword: { en: "BM25F over permitted chunks", es: "BM25F sobre fragmentos permitidos" },
  embed: { en: "BGE-M3 embeds the question", es: "BGE-M3 vectoriza la pregunta" },
  vector: { en: "pgvector over permitted chunks", es: "pgvector sobre fragmentos permitidos" },
  fetch: { en: "fetch candidates, permission check again", es: "trae candidatos, revisa permisos otra vez" },
  "rerank:light": { en: "mMiniLMv2 reranker", es: "reranker mMiniLMv2" },
  "rerank:index": { en: "bge-reranker-v2-m3", es: "bge-reranker-v2-m3" },
  count: { en: "permitted count, for the audit log", es: "conteo permitido, para la auditoría" },
  "agentgate:decide": { en: "agentgate re-decides each result", es: "agentgate decide cada resultado" },
  "panoptes:audit": { en: "hash-chained audit events", es: "eventos de auditoría encadenados" },
  "agentgate:model_proxy": { en: "answer model, via agentgate proxy", es: "modelo, vía el proxy de agentgate" },
  "agentgate:run_end": { en: "agentgate ends run, revokes token", es: "agentgate cierra y revoca el token" },
};

function fmt(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

/** Where one answer's time went: the backend's named steps, grouped, plus the unattributed rest. */
export function StepBreakdown({ lang, steps, elapsed }: { lang: Lang; steps: Step[]; elapsed: number }) {
  if (steps.length === 0) return null;
  const totals: Record<Group, number> = { search: 0, rerank: 0, model: 0, gate: 0, other: 0 };
  for (const s of steps) totals[GROUP[s.name] ?? "other"] += s.ms;
  const named = steps.reduce((sum, s) => sum + s.ms, 0);
  totals.other += Math.max(0, elapsed - named);
  const whole = Math.max(elapsed, named, 1);
  const shown = GROUPS.filter((g) => totals[g] > 0);
  return (
    <details className={styles.steps}>
      <summary>
        <span className={styles.bar} aria-hidden="true">
          {shown.map((g) => (
            <span key={g} data-group={g} style={{ width: `${(totals[g] / whole) * 100}%` }} />
          ))}
        </span>
        <span className={styles.legend}>
          {shown.map((g) => (
            <span key={g} data-group={g}>
              <i aria-hidden="true" />
              {GROUP_NAME[g][lang]} {fmt(totals[g])}
            </span>
          ))}
        </span>
      </summary>
      <ol className={styles.list}>
        {steps.map((s) => (
          <li key={s.name} data-group={GROUP[s.name] ?? "other"}>
            <code>{s.name}</code>
            <span>{STEP_NAME[s.name]?.[lang] ?? ""}</span>
            <span className={styles.ms}>{fmt(s.ms)}</span>
          </li>
        ))}
        <li data-group="other">
          <code>—</code>
          <span>{t(lang, "stepsOther")}</span>
          <span className={styles.ms}>{fmt(Math.max(0, elapsed - named))}</span>
        </li>
      </ol>
    </details>
  );
}
