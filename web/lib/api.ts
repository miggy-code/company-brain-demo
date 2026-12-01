/** The backend's contract (06a, `brain web`): types and the two calls the page makes. */

import { SseParser } from "./sse";

export type Lang = "es" | "en";
export type Copy = Record<Lang, string>;

export type Persona = { id: string; name: string; title: string; role: string; blurb: Copy };

export type Limits = {
  max_personas: number;
  /** Present once the backend offers pipelines (see docs/latency.md). */
  max_pipelines?: number;
  /** Personas × pipelines per request. */
  max_answers?: number;
  question_min_chars: number;
  question_max_chars: number;
  answers_per_10_min: number;
  answers_per_day: number;
  unshares_per_10_min: number;
};

/** A search pipeline the backend can answer with, fastest first. */
export type Pipeline = { id: string; label: Copy; about: Copy };

export type PersonasOut = {
  business: string;
  personas: Persona[];
  defaults: string[];
  questions: Copy[];
  limits: Limits;
  /** Absent on a backend without pipelines; the page then hides the choice. */
  pipelines?: Pipeline[];
  default_pipeline?: string;
};

/** Where an answer's time went, by fixed step name. Steps overlap nothing and leave out glue
 * code, so they sum to less than `elapsed_ms`. */
export type Step = { name: string; ms: number };

export type Source = {
  chunk_id: string;
  item_id: string;
  title: string;
  location: string;
  updated: string;
};

export type AskOut = {
  text: string;
  sentences: { text: string; citations: string[] }[];
  sources: Source[];
  not_found: boolean;
  language: string;
};

export type Status = "ok" | "refused" | "budget" | "error";

export type DemoEvent =
  | { kind: "queued" }
  | {
      kind: "answer";
      persona_id: string;
      status: Status;
      answer: AskOut | null;
      elapsed_ms: number;
      pipeline?: string;
      steps?: Step[];
    }
  | { kind: "revoked"; item_id: string; title: string; lost: { id: string; name: string }[] }
  | {
      kind: "forgotten";
      seconds: number | null;
      applied_seconds: number | null;
      poll_interval: number;
      bound_seconds: number;
    }
  | { kind: "restored"; items: number }
  | { kind: "error"; code: "not_found" | "busy" | "error" }
  | { kind: "done" };

/** A request the backend refused before streaming (limits, validation, unknown persona). */
export class Refused extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter: number | null,
  ) {
    super(`refused (${status})`);
  }
}

export const API_URL = (process.env.NEXT_PUBLIC_BRAIN_API_URL ?? "http://127.0.0.1:8000").replace(
  /\/$/,
  "",
);

export async function getPersonas(signal?: AbortSignal): Promise<PersonasOut> {
  const response = await fetch(`${API_URL}/api/personas`, { signal });
  if (!response.ok) throw new Refused(response.status, null);
  return (await response.json()) as PersonasOut;
}

export type AskBody = { question: string; personas: string[]; pipelines?: string[] };
export type UnshareBody = AskBody & { item_id: string; persona_id: string };

/** POST and hand each streamed event to `onEvent` as it arrives; resolves after `done`. */
export async function stream(
  path: "/api/ask" | "/api/unshare",
  body: AskBody | UnshareBody,
  onEvent: (event: DemoEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) {
    const retry = Number(response.headers.get("retry-after"));
    throw new Refused(response.status, Number.isFinite(retry) && retry > 0 ? retry : null);
  }
  const parser = new SseParser();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    for (const raw of parser.push(value)) {
      const event = { kind: raw.event, ...(raw.data as object) } as DemoEvent;
      onEvent(event);
      if (event.kind === "done") return;
    }
  }
}
