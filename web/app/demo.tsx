"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  API_URL,
  getPersonas,
  Refused,
  stream,
  type DemoEvent,
  type Lang,
  type Persona,
  type PersonasOut,
  type Pipeline,
} from "@/lib/api";
import { groupSources } from "@/lib/answer";
import { docLang } from "@/lib/evidence";
import { SCENARIOS, type Scenario } from "@/lib/scenarios";
import { extent, initialTrace, reduce, type Notice, type Row, type Trace } from "@/lib/trace";
import {
  formatDate,
  formatSeconds,
  joinNames,
  langStore,
  list,
  personaTitle,
  t,
} from "./i18n";
import { PipelineEvidence } from "./evidence";
import { DocMatrix } from "./matrix";
import { PathLine } from "./path";
import { PipelinePicker, StepBreakdown, StepCompare } from "./pipelines";
import { ScenarioBrief, ScenarioGrid } from "./scenarios";
import styles from "./demo.module.css";

const REPO = "https://github.com/miggy-code/company-brain-demo";

/** A cold start (scale to zero, then both models load) takes 15-30 s; give it room before failing. */
const WAKE_LIMIT_MS = 120_000;
const WAKE_RETRY_MS = 3_000;
/** Under this, a load is just a load; past it, say the server is starting. */
const WAKE_NOTICE_MS = 1_500;

type Loaded =
  | { state: "loading" }
  | { state: "failed" }
  | { state: "ready"; data: PersonasOut; model: string | null };

export function Demo() {
  const lang = useSyncExternalStore(langStore.subscribe, langStore.get, langStore.server);
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [selected, setSelected] = useState<string[]>([]);
  // Empty until the backend offers pipelines; then at least its default.
  const [pipes, setPipes] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [trace, dispatch] = useReducer(reduce, initialTrace);
  const now = useClock(trace);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const load = useCallback(async () => {
    const since = Date.now();
    setLoaded({ state: "loading" });
    // A sleeping backend answers late, or with a 5xx or a dropped connection while it boots:
    // keep trying until it is up or clearly down.
    for (;;) {
      try {
        const [data, model] = await Promise.all([getPersonas(), getModel()]);
        setLoaded({ state: "ready", data, model });
        setSelected(data.defaults.slice(0, data.limits.max_personas));
        setPipes(data.pipelines?.length ? [data.default_pipeline ?? data.pipelines[0].id] : []);
        return;
      } catch (error) {
        const booting = !(error instanceof Refused) || error.status >= 500 || error.status === 429;
        if (!booting || Date.now() - since > WAKE_LIMIT_MS) {
          setLoaded({ state: "failed" });
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, WAKE_RETRY_MS));
      }
    }
  }, []);

  useEffect(() => {
    // Loading the personas is the page's one external sync, so it lives in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => abort.current?.abort();
  }, [load]);

  const toggleLang = () => langStore.set(lang === "es" ? "en" : "es");

  const run = useCallback(
    async (path: "/api/ask" | "/api/unshare", body: Parameters<typeof stream>[1]) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      const onEvent = (event: DemoEvent) =>
        dispatch({ type: "event", at: performance.now(), event });
      try {
        await stream(path, body, onEvent, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        dispatch({ type: "fail", notice: noticeFor(error) });
        return;
      }
      // A stream cut before `done` still ends the run.
      dispatch({ type: "event", at: performance.now(), event: { kind: "done" } });
    },
    [],
  );

  const ask = (
    text: string,
    personas: string[] = selected,
    picked: Scenario | null = null,
    pipelines: string[] = pipes,
  ) => {
    const trimmed = text.trim();
    if (loaded.state !== "ready" || trace.running || personas.length === 0) return;
    if (trimmed.length < loaded.data.limits.question_min_chars) return;
    setQuestion(trimmed);
    setAsked(trimmed);
    setScenario(picked);
    dispatch({ type: "ask", at: performance.now(), personas, pipelines });
    void run("/api/ask", {
      question: trimmed,
      personas,
      ...(pipelines.length > 0 && { pipelines }),
    });
  };

  const pickScenario = (picked: Scenario) => {
    if (loaded.state !== "ready") return;
    const known = new Set(loaded.data.personas.map((p) => p.id));
    const personas = picked.personas
      .map((p) => p.id)
      .filter((id) => known.has(id))
      .slice(0, loaded.data.limits.max_personas);
    // A scenario keeps its people; the pipelines give way to the per-request answer cap.
    const fit = Math.max(1, Math.floor(answerCap / Math.max(1, personas.length)));
    const pipelines = pipes.slice(0, fit);
    setSelected(personas);
    setPipes(pipelines);
    ask(picked.ask, personas, picked, pipelines);
  };

  const unshare = (itemId: string, personaId: string) => {
    if (trace.running) return;
    const personas = trace.shown;
    const pipelines = trace.pipelines;
    dispatch({ type: "unshare", at: performance.now(), personas, pipelines, itemId, personaId });
    void run("/api/unshare", {
      question: asked,
      personas,
      item_id: itemId,
      persona_id: personaId,
      ...(pipelines.length > 0 && { pipelines }),
    });
  };

  const personas = useMemo(
    () => (loaded.state === "ready" ? loaded.data.personas : []),
    [loaded],
  );
  const byId = useMemo(() => new Map(personas.map((p) => [p.id, p])), [personas]);
  const limits = loaded.state === "ready" ? loaded.data.limits : null;
  const offered = useMemo<Pipeline[]>(
    () => (loaded.state === "ready" ? (loaded.data.pipelines ?? []) : []),
    [loaded],
  );
  const pipeName = useMemo(() => {
    const names = new Map(offered.map((p) => [p.id, p.label]));
    return (id: string | null) => (id ? (names.get(id)?.[lang] ?? id) : null);
  }, [offered, lang]);
  const answerCap = limits?.max_answers ?? Number.POSITIVE_INFINITY;
  const each = Math.max(1, pipes.length);

  return (
    <>
      <p className={styles.banner} role="note">
        {t(lang, "banner")}
      </p>
      <main className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>{t(lang, "title")}</h1>
            <p className={styles.lede}>{t(lang, "lede")}</p>
          </div>
          <button
            type="button"
            className={styles.lang}
            onClick={toggleLang}
            aria-label={t(lang, "languageLabel")}
            lang={lang === "es" ? "en" : "es"}
          >
            {t(lang, "language")}
          </button>
        </header>

        {loaded.state === "ready" && (
          <ScenarioGrid
            lang={lang}
            scenarios={SCENARIOS}
            byId={byId}
            active={scenario?.id ?? null}
            disabled={trace.running}
            onPick={pickScenario}
          />
        )}

        <h2 className={styles.ownTitle}>{t(lang, "ownTitle")}</h2>
        <form
          className={styles.ask}
          onSubmit={(event) => {
            event.preventDefault();
            ask(question);
          }}
        >
          <label className="sr-only" htmlFor="question">
            {t(lang, "questionLabel")}
          </label>
          <input
            id="question"
            className={styles.input}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            minLength={limits?.question_min_chars ?? 3}
            maxLength={limits?.question_max_chars ?? 300}
            placeholder={loaded.state === "ready" ? loaded.data.questions[0]?.[lang] : ""}
            autoComplete="off"
            required
          />
          <button
            className={styles.primary}
            type="submit"
            disabled={loaded.state !== "ready" || trace.running || selected.length === 0}
          >
            {trace.running ? t(lang, "asking") : t(lang, "ask")}
          </button>
        </form>

        {loaded.state === "ready" && (
          <>
            <PersonaPicker
              lang={lang}
              personas={personas}
              selected={selected}
              max={Math.min(loaded.data.limits.max_personas, Math.floor(answerCap / each))}
              disabled={trace.running}
              onChange={setSelected}
            />
            {offered.length > 0 && (
              <PipelinePicker
                lang={lang}
                pipelines={offered}
                selected={pipes}
                defaultId={loaded.data.default_pipeline ?? null}
                max={Math.min(
                  loaded.data.limits.max_pipelines ?? 1,
                  Math.floor(answerCap / Math.max(1, selected.length)),
                )}
                disabled={trace.running}
                onChange={setPipes}
              />
            )}
            <p className={styles.limits}>
              {t(lang, "pickUpTo", { n: loaded.data.limits.max_personas })}{" "}
              {offered.length > 0 &&
                Number.isFinite(answerCap) &&
                `${t(lang, "answerCap", { n: answerCap, asked: selected.length * each })} `}
              {t(lang, "limits", { answers: loaded.data.limits.answers_per_10_min })}
            </p>
          </>
        )}
        {loaded.state === "loading" && <Waking lang={lang} />}
        {loaded.state === "failed" && (
          <p className={styles.alert} role="alert">
            {t(lang, "offline")}{" "}
            <button type="button" className={styles.linkButton} onClick={() => void load()}>
              {t(lang, "retry")}
            </button>
          </p>
        )}

        {scenario && (
          <ScenarioBrief lang={lang} scenario={scenario} byId={byId} rows={trace.rows} />
        )}

        <Waterfall
          lang={lang}
          mock={loaded.state === "ready" && loaded.model === "mock"}
          trace={trace}
          now={now}
          byId={byId}
          pipeName={offered.length > 0 ? pipeName : () => null}
          onUnshare={unshare}
        />

        {!trace.running && (
          <StepCompare lang={lang} rows={trace.rows} byId={byId} pipeName={pipeName} />
        )}

        <DocMatrix lang={lang} rows={trace.rows} byId={byId} pipeName={pipeName} />

        <PipelineEvidence lang={lang} live={offered.length > 0} />

        <footer className={styles.footer}>
          <section aria-labelledby="how">
            <h2 id="how" className={styles.h2}>
              {t(lang, "howTitle")}
            </h2>
            <ol className={styles.how}>
              {list(lang, "how").map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </section>
          <p className={styles.meta}>
            {loaded.state === "ready" && loaded.model && (
              <span>
                {t(lang, "model", {
                  model: loaded.model === "live" ? t(lang, "modelLive") : t(lang, "modelMock"),
                })}
              </span>
            )}
            <a href={REPO}>{t(lang, "source")}</a>
          </p>
        </footer>
      </main>
    </>
  );
}

/** The first load after an idle spell wakes the backend; say so, with the seconds counting. */
function Waking({ lang }: { lang: Lang }) {
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => setWaited(Date.now() - start), 500);
    return () => window.clearInterval(id);
  }, []);
  if (waited < WAKE_NOTICE_MS) return <p className={styles.muted}>{t(lang, "loading")}</p>;
  return (
    <div className={styles.waking} role="status">
      <span className={styles.wakingDot} aria-hidden="true" />
      <p>
        <strong>{t(lang, "wakingTitle")}</strong> {t(lang, "wakingBody")}
      </p>
      <span className={styles.wakingTime} aria-hidden="true">
        {Math.floor(waited / 1000)} s
      </span>
    </div>
  );
}

async function getModel(): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/api/health`);
    if (!response.ok) return null;
    const body = (await response.json()) as { model?: string };
    return body.model ?? null;
  } catch {
    return null;
  }
}

function noticeFor(error: unknown): Notice {
  if (error instanceof Refused) {
    if (error.status === 429) return { kind: "rateLimited", retryAfter: error.retryAfter };
    if (error.status === 404) return { kind: "itemNotFound" };
    return { kind: "error" };
  }
  return { kind: "offline" };
}

/** A clock that ticks while a request runs, so pending spans grow live. */
function useClock(trace: Trace): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!trace.running || trace.t0 === null) return;
    const t0 = trace.t0;
    let frame = 0;
    const tick = () => {
      setNow(performance.now() - t0);
      frame = window.setTimeout(tick, 80);
    };
    tick();
    return () => window.clearTimeout(frame);
  }, [trace.running, trace.t0]);
  return now;
}

function PersonaPicker(props: {
  lang: Lang;
  personas: Persona[];
  selected: string[];
  max: number;
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const { lang, personas, selected, max, disabled, onChange } = props;
  const toggle = (id: string) => {
    const chosen = selected.includes(id)
      ? selected.filter((p) => p !== id)
      : [...selected, id].slice(0, max);
    // Keep the people in the demo's order, whatever order they were clicked in.
    onChange(personas.map((p) => p.id).filter((p) => chosen.includes(p)));
  };
  return (
    <fieldset className={styles.picker} disabled={disabled}>
      <legend className={styles.pickerLegend}>{t(lang, "askAs")}</legend>
      <ul>
        {personas.map((p) => {
          const on = selected.includes(p.id);
          const full = !on && selected.length >= max;
          return (
            <li key={p.id}>
              <label className={styles.persona} data-on={on || undefined}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={full}
                  onChange={() => toggle(p.id)}
                />
                <span className={styles.personaName}>{p.name}</span>
                <span className={styles.personaTitle}>{personaTitle(lang, p)}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function Waterfall(props: {
  lang: Lang;
  mock: boolean;
  trace: Trace;
  now: number;
  byId: Map<string, Persona>;
  pipeName: (id: string | null) => string | null;
  onUnshare: (itemId: string, personaId: string) => void;
}) {
  const { lang, mock, trace, now, byId, pipeName, onUnshare } = props;
  const span = extent(trace, now);
  const ticks = axisTicks(span);
  const pct = (ms: number) => `${Math.min(100, (ms / span) * 100)}%`;
  const queuedOpen = trace.rows.some((r) => r.kind === "queued" && r.end === null);
  const rows = trace.rows.filter((r) => !(r.kind === "pending" && queuedOpen));
  const firstName = (id: string) => byId.get(id)?.name.split(" ")[0] ?? id;

  return (
    <section className={styles.trace} aria-labelledby="trace-title" aria-busy={trace.running}>
      <div className={styles.traceHead}>
        <h2 id="trace-title" className={styles.h2}>
          {t(lang, "traceTitle")}
        </h2>
        <div className={styles.axis} aria-hidden="true">
          {ticks.map((ms) => (
            <span key={ms} style={{ left: pct(ms) }}>
              {ms === 0 ? "0" : new Intl.NumberFormat(lang).format(ms)}
            </span>
          ))}
        </div>
        <span className={styles.axisUnit}>{t(lang, "axis")}</span>
      </div>

      {trace.notice && <NoticeLine lang={lang} notice={trace.notice} />}
      {mock && rows.length > 0 && <p className={styles.mockNote}>{t(lang, "mockNote")}</p>}

      {rows.length === 0 ? (
        <p className={styles.empty}>{t(lang, "traceEmpty")}</p>
      ) : (
        <ol className={styles.rows}>
          {rows.map((row) => (
            <RowView
              key={row.key}
              lang={lang}
              row={row}
              now={now}
              pct={pct}
              byId={byId}
              pipeName={pipeName}
              firstName={firstName}
              unshared={trace.unshared}
              canUnshare={!trace.running}
              onUnshare={onUnshare}
            />
          ))}
        </ol>
      )}
      <Announcer lang={lang} rows={trace.rows} byId={byId} />
    </section>
  );
}

function RowView(props: {
  lang: Lang;
  row: Row;
  now: number;
  pct: (ms: number) => string;
  byId: Map<string, Persona>;
  pipeName: (id: string | null) => string | null;
  firstName: (id: string) => string;
  unshared: Trace["unshared"];
  canUnshare: boolean;
  onUnshare: (itemId: string, personaId: string) => void;
}) {
  const { lang, row, now, pct, byId, pipeName, firstName, unshared, canUnshare, onUnshare } = props;

  if (row.kind === "pending" || row.kind === "queued") {
    const end = row.kind === "queued" && row.end !== null ? row.end : now;
    const persona = row.kind === "pending" && row.personaId ? byId.get(row.personaId) : null;
    const label =
      row.kind === "queued"
        ? t(lang, "queued")
        : persona
          ? persona.name
          : t(lang, "unsharing");
    return (
      <li className={styles.row} data-kind={row.kind}>
        <div className={styles.label}>
          <span className={styles.who}>{label}</span>
          {persona && row.kind === "pending" && pipeName(row.pipeline) && (
            <span className={styles.pipe}>{pipeName(row.pipeline)}</span>
          )}
          {persona && <span className={styles.role}>{t(lang, "pending")}</span>}
        </div>
        <Track>
          <span
            className={styles.bar}
            data-state={row.kind === "queued" ? "wait" : "pending"}
            style={{ left: pct(row.start), width: pct(Math.max(0, end - row.start)) }}
          />
        </Track>
        <span className={styles.time}>{ms(Math.max(0, end - row.start))}</span>
      </li>
    );
  }

  if (row.kind === "revoked" || row.kind === "restored") {
    return (
      <li className={styles.row} data-kind={row.kind}>
        <div className={styles.label}>
          <span className={styles.who}>
            {row.kind === "revoked"
              ? t(lang, "revoked", { title: row.title })
              : t(lang, "restored", { items: row.items })}
          </span>
          {row.kind === "revoked" && (
            <span className={styles.role}>
              {t(lang, "lost", { names: joinNames(lang, row.lost.map((p) => p.name)) })}
            </span>
          )}
        </div>
        <Track>
          <span className={styles.tick} data-kind={row.kind} style={{ left: pct(row.at) }} />
        </Track>
        <span className={styles.time} />
      </li>
    );
  }

  if (row.kind === "forget") {
    const confirmed = row.seconds !== null;
    return (
      <li className={styles.row} data-kind="forget">
        <div className={styles.label}>
          <span className={styles.forgetFigure}>
            {confirmed
              ? t(lang, "forgotten", { seconds: formatSeconds(lang, row.seconds ?? 0) })
              : t(lang, "notForgotten", { bound: formatSeconds(lang, row.bound) })}
          </span>
        </div>
        <Track>
          <span
            className={styles.bar}
            data-state={confirmed ? "forget" : "unconfirmed"}
            style={{ left: pct(row.start), width: pct(row.end - row.start) }}
          />
          <span
            className={styles.bound}
            style={{ left: pct(row.start + row.bound * 1000) }}
            title={formatSeconds(lang, row.bound)}
          />
        </Track>
        <span className={styles.time}>{confirmed ? ms(row.end - row.start) : "—"}</span>
        <p className={styles.forgetDetail}>
          {t(lang, "forgottenDetail", {
            applied: row.applied === null ? "—" : formatSeconds(lang, row.applied),
            bound: formatSeconds(lang, row.bound),
          })}
        </p>
      </li>
    );
  }

  const persona = byId.get(row.personaId);
  const name = persona?.name ?? row.personaId;
  const state = row.superseded ? "superseded" : row.status === "ok" ? "ok" : "failed";
  return (
    <li className={styles.row} data-kind="answer" data-state={state}>
      <div className={styles.label}>
        <span className={styles.who}>{name}</span>
        {pipeName(row.pipeline) && <span className={styles.pipe}>{pipeName(row.pipeline)}</span>}
        <span className={styles.role}>
          {persona && personaTitle(lang, persona)}
          {row.phase === "after" && ` · ${t(lang, "after")}`}
          {row.superseded && ` · ${t(lang, "superseded")}`}
        </span>
        {row.phase === "first" && persona && (
          <span className={styles.blurb}>{persona.blurb[lang]}</span>
        )}
      </div>
      <Track>
        <span
          className={styles.bar}
          data-state={state}
          style={{ left: pct(row.start), width: pct(row.end - row.start) }}
        />
      </Track>
      <span className={styles.time}>{ms(row.end - row.start)}</span>
      <div className={styles.answer}>
        {row.phase === "after" && unshared && unshared.title && (
          <p className={styles.note}>
            {t(lang, "stillSees", { name: firstName(row.personaId), title: unshared.title })}
          </p>
        )}
        <AnswerBody
          lang={lang}
          row={row}
          name={firstName(row.personaId)}
          canUnshare={canUnshare && row.phase === "first" && !row.superseded}
          onUnshare={(itemId) => onUnshare(itemId, row.personaId)}
        />
        <StepBreakdown lang={lang} steps={row.steps} elapsed={row.end - row.start} />
      </div>
    </li>
  );
}

function AnswerBody(props: {
  lang: Lang;
  row: Extract<Row, { kind: "answer" }>;
  name: string;
  canUnshare: boolean;
  onUnshare: (itemId: string) => void;
}) {
  const { lang, row, name, canUnshare, onUnshare } = props;
  if (row.status !== "ok" || !row.answer) {
    const key = row.status === "refused" ? "refused" : row.status === "budget" ? "budget" : "failed";
    return <p className={styles.failed}>{t(lang, key)}</p>;
  }
  if (row.answer.not_found) {
    return <p className={styles.notFound}>{t(lang, "notFound", { name })}</p>;
  }
  const grouped = groupSources(row.answer);
  return (
    <>
      <Clamped lang={lang} long={row.answer.text.length > LONG_ANSWER}>
        <p className={styles.text} data-struck={row.superseded || undefined}>
          {grouped.sentences.map((sentence, i) => (
            <span key={i}>
              {sentence.text}
              {sentence.refs.map((n) => (
                <sup key={n} className={styles.ref}>
                  {n}
                </sup>
              ))}{" "}
            </span>
          ))}
        </p>
      </Clamped>
      {grouped.items.length > 0 && (
        <ol className={styles.sources} aria-label={t(lang, "sources")}>
          {grouped.items.map((item) => (
            <li key={item.itemId} className={styles.source}>
              <span className={styles.sourceN}>{item.n}</span>
              <span className={styles.sourceBody}>
                <span className={styles.sourceTitle}>{item.title}</span>
                <PathLine lang={lang} locations={item.locations} doc={docLang(item.itemId)} />
                <span className={styles.sourceMeta}>
                  {t(lang, "updated", { date: formatDate(lang, item.updated) })}
                </span>
              </span>
              {canUnshare && (
                <button
                  type="button"
                  className={styles.unshare}
                  onClick={() => onUnshare(item.itemId)}
                  aria-label={t(lang, "unshareLabel", { name, title: item.title })}
                >
                  {t(lang, "unshare", { name })}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

// The mock model quotes its sources whole; past this, an answer shows five lines until opened.
const LONG_ANSWER = 360;

function Clamped(props: { lang: Lang; long: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!props.long) return <>{props.children}</>;
  return (
    <div className={styles.clamp} data-open={open || undefined}>
      {props.children}
      <button
        type="button"
        className={styles.linkButton}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t(props.lang, open ? "less" : "more")}
      </button>
    </div>
  );
}

function Track({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.track} aria-hidden="true">
      {children}
    </div>
  );
}

function NoticeLine({ lang, notice }: { lang: Lang; notice: Notice }) {
  const text =
    notice.kind === "rateLimited"
      ? t(lang, "rateLimited", {
          wait:
            notice.retryAfter === null
              ? t(lang, "minutes", { n: 10 })
              : notice.retryAfter >= 90
                ? t(lang, "minutes", { n: Math.ceil(notice.retryAfter / 60) })
                : t(lang, "seconds", { n: notice.retryAfter }),
        })
      : t(lang, notice.kind);
  return (
    <p className={styles.alert} role="alert">
      {text}
    </p>
  );
}

/** Says each finished answer and the forget time out loud, once, for screen readers. */
function Announcer({ lang, rows, byId }: { lang: Lang; rows: Row[]; byId: Map<string, Persona> }) {
  const last = [...rows].reverse().find((r) => r.kind === "answer" || r.kind === "forget");
  let text = "";
  if (last?.kind === "answer") {
    text = `${byId.get(last.personaId)?.name ?? last.personaId}: ${ms(last.end - last.start)}`;
  } else if (last?.kind === "forget" && last.seconds !== null) {
    text = t(lang, "forgotten", { seconds: formatSeconds(lang, last.seconds) });
  }
  return (
    <p className="sr-only" aria-live="polite">
      {text}
    </p>
  );
}

function ms(value: number): string {
  return `${Math.round(value).toLocaleString("en-US").replace(/,/g, " ")} ms`;
}

function axisTicks(span: number): number[] {
  const steps = [250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 30000, 60000];
  const step = steps.find((s) => span / s <= 6) ?? 60000;
  const ticks: number[] = [];
  for (let ms = 0; ms <= span; ms += step) ticks.push(ms);
  return ticks;
}
