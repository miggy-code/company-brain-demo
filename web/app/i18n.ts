/** Every word the page shows, in Spanish and English. */

import type { Lang } from "@/lib/api";

export type { Lang };

type Vars = Record<string, string | number>;

const copy = {
  es: {
    banner:
      "Datos sintéticos. Casa Prado, su gente, sus edificios y sus cifras son inventados para esta demostración.",
    title: "Casa Prado · cerebro de empresa",
    lede: "Haz una pregunta como varias personas de la empresa. Cada respuesta cita sus fuentes y usa solo lo que esa persona ya puede abrir.",
    language: "English",
    languageLabel: "Ver en inglés",
    questionLabel: "Pregunta",
    ask: "Preguntar",
    asking: "Preguntando…",
    suggested: "Prueba con",
    askAs: "Preguntar como",
    pickUpTo: "Elige de 1 a {n}.",
    limits: "Cada visitante tiene {answers} respuestas cada 10 minutos.",
    traceTitle: "Traza",
    traceEmpty: "Las respuestas aparecen aquí, una persona a la vez, en una sola línea de tiempo.",
    axis: "ms, sin contar tus pausas",
    pending: "respondiendo…",
    queued: "Otro visitante está usando la demo. Esperando turno…",
    notFound: "No encontré eso en lo que {name} puede abrir.",
    refused: "agentgate rechazó esta ejecución.",
    budget: "Se agotó el presupuesto de modelo de hoy. Vuelve mañana.",
    failed: "Esta respuesta falló.",
    sources: "Fuentes",
    more: "Ver respuesta completa",
    less: "Ver menos",
    updated: "actualizada {date}",
    unshare: "Retirar a {name}",
    unshareLabel: "Retirar el acceso de {name} a «{title}» y medir cuánto tarda el cerebro en olvidarlo",
    unsharing: "Retirando acceso…",
    revoked: "Acceso retirado: «{title}»",
    lost: "Lo perdieron: {names}.",
    forgotten: "Olvidado en {seconds}",
    forgottenDetail:
      "Desde el cambio hasta que el filtro de permisos dejó de mostrarlo a quienes lo perdieron. Aplicado en la base en {applied}. Límite {bound}.",
    notForgotten: "No se confirmó dentro del límite de {bound}.",
    after: "después de retirar",
    stillSees: "{name} ya no ve «{title}». La nueva respuesta usa solo lo que aún puede abrir.",
    superseded: "antes de retirar",
    restored: "Acceso restituido ({items}), para que el próximo visitante empiece igual.",
    busy: "La demo está ocupada. Intenta de nuevo en un minuto.",
    itemNotFound: "Esa fuente ya no está disponible para esa persona.",
    error: "Algo falló en el servidor. Intenta de nuevo.",
    rateLimited: "Llegaste al límite de respuestas. Intenta de nuevo en {wait}.",
    offline: "No se pudo contactar al backend de la demo.",
    retry: "Reintentar",
    loading: "Cargando personas…",
    model: "Modelo: {model}",
    modelMock: "simulado (cita las fuentes tal cual; sin gasto)",
    modelLive: "DeepSeek, a través del proxy de agentgate",
    howTitle: "Cómo funciona",
    how: [
      "Cada respuesta corre como esa persona: el backend firma una aserción de un solo uso y agentgate verifica la identidad antes de iniciar la ejecución.",
      "La búsqueda se recorta al techo de permisos de la persona antes de que el modelo vea nada, y cada oración cita lo que usó.",
      "Retirar publica un cambio de permisos en el feed de cambios; un worker lo aplica y la página mide cuándo deja de verse.",
      "Después, los permisos vuelven a su estado original para el siguiente visitante.",
    ],
    source: "Código y pruebas",
    seconds: "{n} s",
    minutes: "{n} min",
    claimVerified: "verificada",
    claimStale: "versión anterior",
    claimMismatch: "no coincide",
    claimUnchecked: "solo citada",
    claimPartial: "en parte",
    explainPartial:
      "Algunas cifras están en la fuente con el mismo papel; otras no se pudieron comprobar. La oración no está verificada.",
    rolePrice: "precio",
    roleDeposit: "separación",
    roleDeadline: "vencimiento",
    roleReservedOn: "fecha de separación",
    resultUnchecked: "sin comprobar",
    unitNotStated: "no lo dice",
    resultLoading: "comprobando…",
    resultChanged: "la fuente cambió",
    resultUnavailable: "no disponible",
    checkedWhen: "Comprobado contra la fuente tal como estaba al responder.",
    evidenceSource: "Fuente {n}",
    evidenceChanged:
      "Esta fuente cambió después de la respuesta: la comprobación ya no la describe, así que no se muestra.",
    evidenceMoved: "La fila se movió desde la respuesta; ahora está en {location}.",
    claimToggle: "Evidencia de la oración {n}: {status}",
    evidenceTitle: "Evidencia de la oración {n}",
    explainVerified:
      "Cada cifra de la oración está en la fila o el pasaje que cita, con el mismo papel (precio, separación, fecha).",
    explainStale:
      "Las cifras están en la fila citada, pero es una versión anterior del documento.",
    explainMismatch:
      "La fuente sobre la misma unidad dice otra cosa para alguna cifra, o la fila citada es de otra unidad. Revisa la fuente antes de usarla.",
    explainUnchecked:
      "La oración cita una fuente, pero ninguna cifra se pudo comparar con una fuente que la tenga con el mismo papel. La cita sola no la verifica.",
    checkedScope: "Se comparan unidad, monto, moneda y fecha con la misma fila; el resto del texto no.",
    fieldUnit: "Unidad",
    fieldAmount: "Monto",
    fieldCurrency: "Moneda",
    fieldDate: "Fecha",
    colField: "Dato",
    colStated: "La oración dice",
    colFound: "La fuente dice",
    colResult: "Resultado",
    matches: "coincide",
    differs: "no coincide",
    versionOf: "versión del {date}",
    newerVersion: "Hay una versión más reciente: «{title}», del {date}.",
    evidenceChecking: "Comprobando el acceso de {name}…",
    evidenceLive: "Leída ahora como {name}.",
    evidenceGone:
      "{name} no puede abrir esta fuente ahora: se retiró su acceso o ya no existe.",
    citedRow: "Fila citada",
    citedPassage: "Pasaje citado",
    checkedCell: "comprobado",
    checkAgain: "Volver a comprobar",
    evidenceRateLimited: "Llegaste al límite de lecturas de evidencia. Intenta de nuevo en unos minutos.",
    close: "Cerrar",
  },
  en: {
    banner:
      "Synthetic data. Casa Prado, its people, buildings and figures are invented for this demo.",
    title: "Casa Prado · company brain",
    lede: "Ask one question as several people at the company. Each answer cites its sources and uses only what that person can already open.",
    language: "Español",
    languageLabel: "Ver en español",
    questionLabel: "Question",
    ask: "Ask",
    asking: "Asking…",
    suggested: "Try",
    askAs: "Ask as",
    pickUpTo: "Pick 1 to {n}.",
    limits: "Each visitor gets {answers} answers every 10 minutes.",
    traceTitle: "Trace",
    traceEmpty: "Answers appear here one person at a time, on a single timeline.",
    axis: "ms, your pauses left out",
    pending: "answering…",
    queued: "Another visitor is using the demo. Waiting for a turn…",
    notFound: "I couldn't find that in what {name} can open.",
    refused: "agentgate refused this run.",
    budget: "Today's model budget is used up. Come back tomorrow.",
    failed: "This answer failed.",
    sources: "Sources",
    more: "Show the whole answer",
    less: "Show less",
    updated: "updated {date}",
    unshare: "Unshare from {name}",
    unshareLabel: "Take {name}'s access to “{title}” away and time how long the brain takes to forget it",
    unsharing: "Unsharing…",
    revoked: "Access withdrawn: “{title}”",
    lost: "Lost by: {names}.",
    forgotten: "Forgotten in {seconds}",
    forgottenDetail:
      "From the change until the permission filter stopped showing it to everyone who lost it. Applied in the database in {applied}. Bound {bound}.",
    notForgotten: "Not confirmed within the {bound} bound.",
    after: "after unsharing",
    stillSees: "{name} no longer sees “{title}”. The new answer uses only what they can still open.",
    superseded: "before unsharing",
    restored: "Access restored ({items}), so the next visitor starts the same.",
    busy: "The demo is busy. Try again in a minute.",
    itemNotFound: "That source is no longer available to that person.",
    error: "Something failed on the server. Try again.",
    rateLimited: "You reached the answer limit. Try again in {wait}.",
    offline: "Couldn't reach the demo's backend.",
    retry: "Retry",
    loading: "Loading personas…",
    model: "Model: {model}",
    modelMock: "simulated (quotes the sources verbatim; no spend)",
    modelLive: "DeepSeek, through the agentgate proxy",
    howTitle: "How it works",
    how: [
      "Each answer runs as that person: the backend signs a single-use assertion and agentgate verifies the identity before the run starts.",
      "Search is cut to the person's permission ceiling before the model sees anything, and every sentence cites what it used.",
      "Unsharing publishes a permission change to the change feed; a worker applies it and the page measures when it stops being visible.",
      "Afterwards permissions go back to their original state for the next visitor.",
    ],
    source: "Code and tests",
    seconds: "{n} s",
    minutes: "{n} min",
    claimVerified: "checked",
    claimStale: "older version",
    claimMismatch: "doesn't match",
    claimUnchecked: "cited only",
    claimPartial: "partly checked",
    explainPartial:
      "Some figures are in the source in the same role; others could not be checked. The sentence is not verified.",
    rolePrice: "price",
    roleDeposit: "deposit",
    roleDeadline: "deadline",
    roleReservedOn: "reserved on",
    resultUnchecked: "not checked",
    unitNotStated: "not stated",
    resultLoading: "checking…",
    resultChanged: "source changed",
    resultUnavailable: "not available",
    checkedWhen: "Checked against the source as it was when the answer was given.",
    evidenceSource: "Source {n}",
    evidenceChanged:
      "This source changed after the answer: the check no longer describes it, so it isn't shown.",
    evidenceMoved: "The row moved since the answer; it is now at {location}.",
    claimToggle: "Evidence for sentence {n}: {status}",
    evidenceTitle: "Evidence for sentence {n}",
    explainVerified:
      "Every figure in the sentence is in the row or passage it cites, in the same role (price, deposit, date).",
    explainStale: "The figures are in the cited row, but it is an older version of the document.",
    explainMismatch:
      "The source about the same unit says something else for a figure, or the cited row is another unit's. Check the source before using it.",
    explainUnchecked:
      "The sentence cites a source, but none of its figures could be compared with a source holding it in the same role. The citation alone doesn't verify it.",
    checkedScope: "Unit, amount, currency and date are compared with the same row; the rest of the text is not.",
    fieldUnit: "Unit",
    fieldAmount: "Amount",
    fieldCurrency: "Currency",
    fieldDate: "Date",
    colField: "Field",
    colStated: "Sentence says",
    colFound: "Source says",
    colResult: "Result",
    matches: "matches",
    differs: "differs",
    versionOf: "version of {date}",
    newerVersion: "A newer version exists: “{title}”, of {date}.",
    evidenceChecking: "Checking {name}'s access…",
    evidenceLive: "Read just now as {name}.",
    evidenceGone: "{name} can't open this source now: their access was withdrawn or it no longer exists.",
    citedRow: "Cited row",
    citedPassage: "Cited passage",
    checkedCell: "checked",
    checkAgain: "Check again",
    evidenceRateLimited: "You reached the evidence limit. Try again in a few minutes.",
    close: "Close",
  },
} as const;

export type Key = { [K in keyof (typeof copy)["es"]]: (typeof copy)["es"][K] extends string ? K : never }[keyof (typeof copy)["es"]];

export function t(lang: Lang, key: Key, vars: Vars = {}): string {
  const text: string = copy[lang][key];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}

export function list(lang: Lang, key: "how"): readonly string[] {
  return copy[lang][key];
}

export function formatSeconds(lang: Lang, seconds: number): string {
  const digits = seconds < 10 ? 2 : 1;
  return new Intl.NumberFormat(lang === "es" ? "es-PE" : "en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(seconds) + " s";
}

export function formatDate(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(lang === "es" ? "es-PE" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** A checked figure as the sentence states it: an amount ("189500.00"), a date
 * ("2026-11-25", or "--11-25" without its year) or a unit, as is. */
export function formatFigure(
  lang: Lang,
  field: "unit" | "amount" | "currency" | "date",
  value: string,
  currency?: string | null,
): string {
  const locale = lang === "es" ? "es-PE" : "en-US";
  if (field === "amount") {
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(
      Number(value),
    );
    return currency ? `${currency} ${number}` : number;
  }
  if (field === "date") {
    const yearless = value.startsWith("--");
    const iso = yearless ? `2000${value.slice(1)}` : value;
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      ...(yearless ? {} : { year: "numeric" }),
      timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`));
  }
  return value;
}

export function joinNames(lang: Lang, names: string[]): string {
  return new Intl.ListFormat(lang === "es" ? "es" : "en", { type: "conjunction" }).format(names);
}

function storedLang(): Lang {
  try {
    const saved = window.localStorage.getItem("lang");
    if (saved === "es" || saved === "en") return saved;
  } catch {
    // Storage can be blocked; the browser's language decides.
  }
  const preferred = navigator.languages?.find((l) => /^(es|en)\b/i.test(l)) ?? "es";
  return preferred.toLowerCase().startsWith("en") ? "en" : "es";
}

/** The page language as an external store, for useSyncExternalStore: Spanish on the server,
 * then the saved choice or the browser's language on the client. */
let current: Lang | null = null;
const listeners = new Set<() => void>();

export const langStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get(): Lang {
    current ??= storedLang();
    return current;
  },
  server(): Lang {
    return "es";
  },
  set(lang: Lang): void {
    current = lang;
    try {
      window.localStorage.setItem("lang", lang);
    } catch {
      // Not saved; the toggle still works for this visit.
    }
    for (const listener of listeners) listener();
  },
};
