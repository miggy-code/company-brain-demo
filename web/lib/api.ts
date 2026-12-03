/** The backend's contract (06a, `brain web`): types and the two calls the page makes. */

import { SseParser } from "./sse";

export type Lang = "es" | "en";
export type Copy = Record<Lang, string>;

export type Persona = { id: string; name: string; title: string; role: string; blurb: Copy };

export type Limits = {
  max_personas: number;
  question_min_chars: number;
  question_max_chars: number;
  answers_per_10_min: number;
  answers_per_day: number;
  unshares_per_10_min: number;
};

export type PersonasOut = {
  business: string;
  personas: Persona[];
  defaults: string[];
  questions: Copy[];
  limits: Limits;
};

export type Source = {
  chunk_id: string;
  item_id: string;
  title: string;
  location: string;
  updated: string;
};

export type ClaimStatus = "verified" | "stale" | "partial" | "mismatch" | "unchecked";
export type ClaimField = "unit" | "amount" | "currency" | "date";
export type ClaimRole = "price" | "deposit" | "deadline" | "reserved_on";
export type CheckResult = "match" | "differs" | "unchecked";

/** One figure the sentence states, in a role, decided against one cited chunk (and, for a
 * row, one column of it). `found` is what that chunk held when the answer was checked. */
export type FieldCheck = {
  field: ClaimField;
  role: ClaimRole | null;
  stated: string;
  found: string | null;
  result: CheckResult;
  chunk_id: string | null;
  cell: string | null;
};

export type NewerVersion = { item_id: string; title: string; updated: string };

/** A row or passage a claim was decided against, as it was then: `revision` is its content's
 * hash, which the viewer asks for, so it shows only exactly what was checked. */
export type ClaimEvidence = {
  chunk_id: string;
  item_id: string;
  title: string;
  location: string;
  revision: string;
  updated: string;
  series: string | null;
  newer: NewerVersion | null;
};

export type Claim = {
  sentence: number;
  kind: "price" | "reservation" | "other";
  status: ClaimStatus;
  checks: FieldCheck[];
  evidence: ClaimEvidence[];
};

export type AskOut = {
  text: string;
  sentences: { text: string; citations: string[] }[];
  sources: Source[];
  not_found: boolean;
  language: string;
  // One per sentence. Missing from a backend older than the claim checks.
  claims?: Claim[];
};

/** A cited chunk, read again as the persona (`POST /api/evidence`). */
export type ChunkDetail = {
  chunk_id: string;
  item_id: string;
  title: string;
  source: string;
  kind: string;
  item_location: string;
  location: string;
  revision: string;
  updated: string;
  series: string | null;
  newer: NewerVersion | null;
  text: string;
};

/** `found`: the same content (perhaps at another row now); `changed`: the persona may open
 * the item but that content is gone, and none of it is sent; `unavailable`: the persona may
 * not open it, or it does not exist. */
export type EvidenceOut =
  | { status: "found"; chunk: ChunkDetail }
  | { status: "changed" | "unavailable"; chunk: null };

export type Status = "ok" | "refused" | "budget" | "error";

export type DemoEvent =
  | { kind: "queued" }
  | { kind: "answer"; persona_id: string; status: Status; answer: AskOut | null; elapsed_ms: number }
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

/** The content a claim was checked against (`itemId` at `revision`), if `personaId` may
 * open it now. Access is checked on every call, never answered from a copy. */
export async function getEvidence(
  personaId: string,
  itemId: string,
  revision: string,
  signal?: AbortSignal,
): Promise<EvidenceOut> {
  const response = await fetch(`${API_URL}/api/evidence`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ persona_id: personaId, item_id: itemId, revision }),
    signal,
  });
  if (!response.ok) {
    const retry = Number(response.headers.get("retry-after"));
    throw new Refused(response.status, Number.isFinite(retry) && retry > 0 ? retry : null);
  }
  return (await response.json()) as EvidenceOut;
}

export type AskBody = { question: string; personas: string[] };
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
