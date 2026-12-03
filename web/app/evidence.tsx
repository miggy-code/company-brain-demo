"use client";

/** Claim evidence, inline in an answer: each sentence gets a toggle naming its claim check,
 * and an open toggle shows the check and the content it was decided against.
 *
 * One lifecycle: the panel reads every assessed chunk again from the backend, as the
 * answer's persona, by item and content revision, each time it opens and again after an
 * unshare episode ends. What the source held (its values, title, rows) is shown only while that
 * exact revision can still be opened; after an edit it says the source changed, once access
 * is gone that it is not available, and shows none of it. A read answers only the request
 * that asked it: results for another persona, answer or access state are dropped. */

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  getEvidence,
  Refused,
  type AskOut,
  type Claim,
  type ClaimEvidence,
  type ClaimRole,
  type ClaimStatus,
  type FieldCheck,
  type Lang,
} from "@/lib/api";
import {
  answerIdentity,
  cellMarks,
  chunkText,
  claimsBySentence,
  currencyFor,
  rowCells,
  shownCheck,
  toRead,
  type EvidenceRead,
  type ShownResult,
} from "@/lib/claims";
import { formatDate, formatFigure, t, type Key } from "./i18n";
import styles from "./evidence.module.css";

const STATUS: Record<ClaimStatus, Key> = {
  verified: "claimVerified",
  stale: "claimStale",
  partial: "claimPartial",
  mismatch: "claimMismatch",
  unchecked: "claimUnchecked",
};
const EXPLAIN: Record<ClaimStatus, Key> = {
  verified: "explainVerified",
  stale: "explainStale",
  partial: "explainPartial",
  mismatch: "explainMismatch",
  unchecked: "explainUnchecked",
};
const FIELD: Record<FieldCheck["field"], Key> = {
  unit: "fieldUnit",
  amount: "fieldAmount",
  currency: "fieldCurrency",
  date: "fieldDate",
};
const ROLE: Record<ClaimRole, Key> = {
  price: "rolePrice",
  deposit: "roleDeposit",
  deadline: "roleDeadline",
  reserved_on: "roleReservedOn",
};
const RESULT: Record<ShownResult, Key> = {
  match: "matches",
  differs: "differs",
  unchecked: "resultUnchecked",
  loading: "resultLoading",
  changed: "resultChanged",
  unavailable: "resultUnavailable",
  failed: "resultLoading",
};
// Line form as well as colour: each status has its own mark and border.
const GLYPH: Record<ClaimStatus, string> = {
  verified: "✓",
  stale: "↺",
  partial: "◐",
  mismatch: "≠",
  unchecked: "·",
};

type Sentence = { text: string; refs: number[] };

type Props = {
  lang: Lang;
  answer: AskOut;
  sentences: Sentence[];
  personaId: string;
  name: string;
  // Changes whenever access may have changed (after an unshare episode): an open panel reads
  // its sources again.
  accessEpoch: number;
  textClass: string;
  refClass: string;
  struck: boolean;
  wrap: (paragraph: ReactNode) => ReactNode;
};

/** The answer's sentences with their claim toggles, then the open sentence's evidence. Keyed
 * by the answer object, so a new answer in the same trace row starts closed. */
export function ClaimedSentences(props: Props) {
  return <Sentences key={answerIdentity(props.answer)} {...props} />;
}

function Sentences(props: Props) {
  const { lang, answer, sentences, personaId, name, accessEpoch } = props;
  const claims = claimsBySentence(answer);
  const [open, setOpen] = useState<number | null>(null);
  const toggles = useRef(new Map<number, HTMLButtonElement>());
  const panelId = useId();

  const close = () => {
    const at = open;
    setOpen(null);
    if (at !== null) toggles.current.get(at)?.focus();
  };

  const paragraph = (
    <p className={props.textClass} data-struck={props.struck || undefined}>
      {sentences.map((sentence, i) => {
        const claim = claims[i];
        return (
          <span key={i}>
            {sentence.text}
            {sentence.refs.map((n) => (
              <sup key={n} className={props.refClass}>
                {n}
              </sup>
            ))}
            {claim && (
              <button
                type="button"
                ref={(el) => {
                  if (el) toggles.current.set(i, el);
                  else toggles.current.delete(i);
                }}
                className={styles.toggle}
                data-status={claim.status}
                aria-expanded={open === i}
                aria-controls={open === i ? panelId : undefined}
                aria-label={t(lang, "claimToggle", {
                  n: i + 1,
                  status: t(lang, STATUS[claim.status]),
                })}
                onClick={() => setOpen(open === i ? null : i)}
              >
                <span aria-hidden="true" className={styles.glyph}>
                  {GLYPH[claim.status]}
                </span>
                {t(lang, STATUS[claim.status])}
              </button>
            )}{" "}
          </span>
        );
      })}
    </p>
  );

  const claim = open !== null ? claims[open] : null;
  return (
    <>
      {props.wrap(paragraph)}
      {open !== null && claim && (
        <EvidencePanel
          key={open}
          id={panelId}
          lang={lang}
          n={open + 1}
          claim={claim}
          personaId={personaId}
          name={name}
          accessEpoch={accessEpoch}
          onClose={close}
        />
      )}
    </>
  );
}

type Reads = { request: string; byChunk: Record<string, EvidenceRead> };

/** Every assessed chunk of `claim`, read for one request (persona, access state, retry);
 * a result that arrives for an earlier request is dropped. */
function useReads(claim: Claim, personaId: string, accessEpoch: number) {
  const [attempt, setAttempt] = useState(0);
  const request = `${personaId}|${accessEpoch}|${attempt}`;
  const [reads, setReads] = useState<Reads>({ request: "", byChunk: {} });

  useEffect(() => {
    const controller = new AbortController();
    const settle = (chunkId: string, read: EvidenceRead) => {
      if (controller.signal.aborted) return;
      setReads((prev) => ({
        request,
        byChunk: { ...(prev.request === request ? prev.byChunk : {}), [chunkId]: read },
      }));
    };
    for (const evidence of claim.evidence) {
      getEvidence(personaId, evidence.item_id, evidence.revision, controller.signal).then(
        (out) => settle(evidence.chunk_id, toRead(out, evidence.revision)),
        (error: unknown) =>
          settle(evidence.chunk_id, {
            state: "failed",
            status: error instanceof Refused ? error.status : null,
          }),
      );
    }
    return () => controller.abort();
  }, [claim, personaId, request]);

  const current = reads.request === request ? reads.byChunk : {};
  const readOf = (chunkId: string): EvidenceRead => current[chunkId] ?? { state: "loading" };
  return { readOf, retry: () => setAttempt((n) => n + 1) };
}

function EvidencePanel(props: {
  id: string;
  lang: Lang;
  n: number;
  claim: Claim;
  personaId: string;
  name: string;
  accessEpoch: number;
  onClose: () => void;
}) {
  const { id, lang, n, claim, personaId, name, accessEpoch, onClose } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = `${id}-title`;
  const { readOf, retry } = useReads(claim, personaId, accessEpoch);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section
      id={id}
      className={styles.panel}
      data-status={claim.status}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className={styles.head}>
        <h3 id={titleId} ref={heading} tabIndex={-1} className={styles.title}>
          {t(lang, "evidenceTitle", { n })}
          <span className={styles.status} data-status={claim.status}>
            <span aria-hidden="true">{GLYPH[claim.status]} </span>
            {t(lang, STATUS[claim.status])}
          </span>
        </h3>
        <button type="button" className={styles.close} onClick={onClose}>
          {t(lang, "close")}
        </button>
      </div>
      <p className={styles.explain}>{t(lang, EXPLAIN[claim.status])}</p>
      {claim.checks.length > 0 && (
        <>
          <Checks lang={lang} checks={claim.checks} readOf={readOf} />
          <p className={styles.scope}>{t(lang, "checkedScope")}</p>
        </>
      )}
      <ol className={styles.rows} aria-live="polite">
        {claim.evidence.map((evidence, i) => (
          <EvidenceRow
            key={evidence.chunk_id}
            lang={lang}
            n={i + 1}
            evidence={evidence}
            checks={claim.checks}
            read={readOf(evidence.chunk_id)}
            name={name}
            onRetry={retry}
          />
        ))}
      </ol>
    </section>
  );
}

function Checks(props: {
  lang: Lang;
  checks: FieldCheck[];
  readOf: (chunkId: string) => EvidenceRead;
}) {
  const { lang, checks, readOf } = props;
  return (
    <table className={styles.checks}>
      <caption className={styles.tableCaption}>{t(lang, "checkedWhen")}</caption>
      <thead>
        <tr>
          <th scope="col">{t(lang, "colField")}</th>
          <th scope="col">{t(lang, "colStated")}</th>
          <th scope="col">{t(lang, "colFound")}</th>
          <th scope="col">{t(lang, "colResult")}</th>
        </tr>
      </thead>
      <tbody>
        {checks.map((check, i) => {
          const shown = shownCheck(check, readOf);
          const currency = currencyFor(checks, i);
          const foundCurrency = currency ? shownCheck(currency, readOf).found : null;
          return (
            <tr key={i} data-result={shown.result}>
              <th scope="row">
                {t(lang, FIELD[check.field])}
                {check.role && check.field !== "currency" && (
                  <span className={styles.role}> · {t(lang, ROLE[check.role])}</span>
                )}
              </th>
              <td className={styles.figure}>
                {check.field === "unit" && check.stated === ""
                  ? t(lang, "unitNotStated")
                  : formatFigure(lang, check.field, check.stated, currency?.stated)}
              </td>
              <td className={styles.figure}>
                {shown.found === null
                  ? "—"
                  : formatFigure(lang, check.field, shown.found, foundCurrency)}
              </td>
              <td className={styles.result} data-result={shown.result}>
                <span aria-hidden="true">{RESULT_GLYPH[shown.result]}</span>
                {t(lang, RESULT[shown.result])}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const RESULT_GLYPH: Record<ShownResult, string> = {
  match: "✓ ",
  differs: "≠ ",
  unchecked: "· ",
  loading: "… ",
  changed: "↺ ",
  unavailable: "× ",
  failed: "… ",
};

function EvidenceRow(props: {
  lang: Lang;
  n: number;
  evidence: ClaimEvidence;
  checks: FieldCheck[];
  read: EvidenceRead;
  name: string;
  onRetry: () => void;
}) {
  const { lang, n, evidence, checks, read, name, onRetry } = props;
  if (read.state === "loading") {
    return (
      <li className={styles.row}>
        <p className={styles.muted}>{t(lang, "evidenceChecking", { name })}</p>
      </li>
    );
  }
  if (read.state === "unavailable") {
    // Nothing of the source, not even its title: the persona may no longer open it.
    return (
      <li className={styles.row}>
        <p className={styles.gone} role="status">
          {t(lang, "evidenceSource", { n })}: {t(lang, "evidenceGone", { name })}
        </p>
      </li>
    );
  }
  if (read.state === "changed") {
    return (
      <li className={styles.row}>
        <p className={styles.source}>
          <span className={styles.sourceTitle}>{evidence.title}</span>
        </p>
        <p className={styles.changed} role="status">
          {t(lang, "evidenceChanged")}
        </p>
      </li>
    );
  }
  if (read.state === "failed") {
    const key: Key =
      read.status === 429
        ? "evidenceRateLimited"
        : read.status === 503
          ? "busy"
          : read.status === 404
            ? "itemNotFound"
            : read.status === null
              ? "offline"
              : "error";
    return (
      <li className={styles.row}>
        <p className={styles.gone} role="status">
          {t(lang, key)}{" "}
          <button type="button" className={styles.again} onClick={onRetry}>
            {t(lang, "checkAgain")}
          </button>
        </p>
      </li>
    );
  }
  const chunk = read.chunk;
  const cells = rowCells(chunk.text);
  const marks = cellMarks(checks, evidence.chunk_id);
  return (
    <li className={styles.row}>
      <p className={styles.source}>
        <span className={styles.sourceTitle}>{chunk.title}</span>
        <span className={styles.meta}>
          {chunk.item_location} / {chunk.location} ·{" "}
          {t(lang, "versionOf", { date: formatDate(lang, chunk.updated) })}
        </span>
      </p>
      {chunk.chunk_id !== evidence.chunk_id && (
        <p className={styles.muted}>{t(lang, "evidenceMoved", { location: chunk.location })}</p>
      )}
      {chunk.newer && (
        <p className={styles.newer}>
          {t(lang, "newerVersion", {
            title: chunk.newer.title,
            date: formatDate(lang, chunk.newer.updated),
          })}
        </p>
      )}
      <figure className={styles.chunk}>
        <figcaption className={styles.caption}>
          {t(lang, cells ? "citedRow" : "citedPassage")} · {t(lang, "evidenceLive", { name })}
        </figcaption>
        {cells ? (
          <dl className={styles.cells}>
            {cells.map(([column, value]) => {
              const mark = marks.get(column);
              return (
                <div key={column} className={styles.cell} data-mark={mark}>
                  <dt>{column}</dt>
                  <dd>
                    {value}
                    {mark && (
                      <span className="sr-only">
                        {" "}
                        ({t(lang, mark === "match" ? "checkedCell" : "differs")})
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <blockquote className={styles.passage}>{chunkText(chunk.text)}</blockquote>
        )}
      </figure>
    </li>
  );
}
