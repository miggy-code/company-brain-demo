/** Every word the page shows, in Spanish and English. */

import type { Lang } from "@/lib/api";

export type { Lang };

type Vars = Record<string, string | number>;

const copy = {
  es: {
    banner:
      "Datos sintéticos. Casa Prado, su gente, sus edificios y sus cifras son inventados para esta demostración.",
    title: "Cerebro de empresa de Casa Prado",
    lede: "Haz una pregunta como hasta cuatro personas de una inmobiliaria sintética. Cada respuesta cita sus fuentes y usa solo lo que esa persona ya puede abrir.",
    language: "English",
    languageLabel: "Ver en inglés",
    questionLabel: "Pregunta",
    ask: "Preguntar",
    asking: "Preguntando…",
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
    compareTitle: "Tiempo por respuesta, lado a lado",
    compareLede:
      "Cada respuesta empieza en cero y todas comparten la misma escala, para comparar pipelines y personas. La línea de tiempo de arriba muestra las mismas respuestas en el orden en que corrieron, una tras otra. La primera respuesta tras un arranque paga un calentamiento único.",
    wakingTitle: "Arrancando el servidor…",
    wakingBody:
      "El backend se apaga cuando nadie lo usa y, al despertar, carga sus modelos de búsqueda antes de responder. Suele tardar unos 30 segundos.",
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
    scenariosTitle: "Escenarios",
    scenariosLede: "Cada uno hace una pregunta como personas elegidas para que sus respuestas difieran por una razón concreta. Elige uno y mira las respuestas en vivo.",
    expectAnswer: "responde con fuentes",
    expectNotFound: "no encontrado",
    gotFailed: "falló",
    differs: "distinto de lo esperado",
    person: "Persona",
    why: "Acceso",
    expected: "Esperado",
    got: "Resultado",
    askedInSpanish: "Preguntado en español, el idioma de los documentos:",
    askedInEnglish: "Preguntado en inglés, el idioma del correo:",
    ownTitle: "O pregunta lo tuyo",
    mockNote: "Modelo simulado: cita los pasajes tal cual, en el idioma de cada documento, y solo cuando contienen todas las palabras de la pregunta, así que no cruza idiomas aunque la búsqueda sí lo haga. El modelo real responde en el idioma de la pregunta.",
    passages: "{list}",
    matrixTitle: "Documentos detrás de estas respuestas",
    matrixLede: "Cada fila es un documento citado; cada columna, una persona. La ruta muestra dónde vive el documento y qué pasajes se citaron.",
    matrixCaveat: "Construido solo con lo que devolvieron las respuestas: un guion significa que la respuesta de esa persona no lo citó, no por qué.",
    document: "Documento",
    cellCited: "citado",
    cellNotCited: "no citado",
    cellNotFound: "respuesta no encontrada",
    cellFailed: "la respuesta falló",
    pipeTitle: "Pipelines de búsqueda, comparados en ejecuciones grabadas",
    pipeLede: "Por defecto, la demo de arriba usa búsqueda híbrida con reordenado. La suite de evaluación compara cuatro rankings con {n} preguntas sintéticas ({repeats} repeticiones, modelo {model} en vivo), cada una hecha como una persona que puede ver las fuentes esperadas. Todos buscan dentro del mismo filtro de permisos.",
    pipeRecorded: "Grabado el {date}; no se vuelve a ejecutar aquí:",
    pipeCaption: "Resultados de evaluación por ranking, con intervalos de 95 %",
    pipeCol: "Ranking",
    recall: "Recall@8",
    recallHelp: "Parte de las fuentes esperadas que aparecen en los 8 primeros resultados",
    mrrHelp: "Media del inverso de la posición de la primera fuente esperada",
    correct: "Correctas",
    falseNotFound: "Falso «no encontrado»",
    searchP50: "Búsqueda p50",
    inDemo: "en la demo",
    pipeFootnote: "Medias con intervalos bootstrap del 95 % sobre preguntas. La corrección la califica el mismo modelo, así que puede preferirse a sí mismo. La búsqueda por palabras clave mide solo SQL; las otras incluyen los modelos BGE en CPU.",
    rerunNote: "Repetido el {date} tras actualizar a agentgate 0.3, solo híbrida + reordenado: MRR {mrr}, correctas {correct}, USD por respuesta {before} → {after}.",
    walkTitle: "Una pregunta, cuatro rankings",
    walkLede: "Los 8 primeros pasajes que cada ranking dio a la misma pregunta, como se grabaron. Un documento puede ocupar varios puestos. Las fuentes esperadas van resaltadas.",
    crossLang: "cruza idiomas",
    pipelinesLegend: "Pipeline de búsqueda",
    pipelineDefault: "por defecto",
    answerCap: "Hasta {n} respuestas por pregunta (personas × pipelines; ahora {asked}).",
    stepsOther: "resto, sin paso con nombre",
    walkFootnoteLive: "Arriba puedes comparar los pipelines en vivo con tu propia pregunta (híbrida, rerankers ligero y grande, cascada). Estas son filas de la evaluación grabada, con otro conjunto de rankings.",
    crossTitle: "Preguntas en un idioma, documentos en el otro",
    crossLede: "{en} de los {total} documentos están en inglés (correos de compradores e inversionistas extranjeros, notas del CRM, el folleto en inglés); el resto, en español. Un tercio de las preguntas de evaluación se hacen en el otro idioma: {cross} preguntas cruzadas, mismas ejecuciones grabadas.",
    crossSame: "Recall@8, mismo idioma (n={n})",
    crossRecall: "Recall@8, cruzado (n={n})",
    crossMrr: "MRR, cruzado",
    crossFnf: "Falso no encontrado, cruzado",
    crossFootnote: "Calculado por web/scripts/evidence.py a partir de las filas del mismo informe; intervalos bootstrap del 95 % sobre preguntas, semilla fija. Mismo idioma: la pregunta está en el idioma de sus documentos. Cruzado: no lo está (25 en inglés sobre documentos en español, 2 al revés).",
    docEs: "documento en español",
    docEn: "documento en inglés",
    askedAs: "Preguntado como {name}",
    inSpanish: "en español",
    inEnglish: "en inglés",
    missing: "fuera del top 8",
    walkFootnote: "Comparar pipelines con tu propia pregunta todavía no está en la demo en vivo; estas son filas de la evaluación grabada.",
    source: "Código y pruebas",
    seconds: "{n} s",
    minutes: "{n} min",
  },
  en: {
    banner:
      "Synthetic data. Casa Prado, its people, buildings and figures are invented for this demo.",
    title: "Casa Prado company brain",
    lede: "Ask one question as up to four people at a synthetic real estate company. Each answer cites its sources and uses only what that person can already open.",
    language: "Español",
    languageLabel: "Ver en español",
    questionLabel: "Question",
    ask: "Ask",
    asking: "Asking…",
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
    compareTitle: "Time per answer, side by side",
    compareLede:
      "Every answer starts at zero on the same scale, so pipelines and people compare directly. The timeline above shows the same answers in the order they ran, one after another. The first answer after a start pays a one-off warm-up.",
    wakingTitle: "Starting the server…",
    wakingBody:
      "The backend sleeps when nobody is using it and loads its search models before it answers. This usually takes about 30 seconds.",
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
    scenariosTitle: "Scenarios",
    scenariosLede: "Each asks one question as people picked so their answers differ for a reason you can name. Pick one and watch the live answers.",
    expectAnswer: "answers with sources",
    expectNotFound: "not found",
    gotFailed: "failed",
    differs: "not what we saw",
    person: "Person",
    why: "Access",
    expected: "Expected",
    got: "Got",
    askedInSpanish: "Asked in Spanish, the documents' language:",
    askedInEnglish: "Asked in English, the email's language:",
    ownTitle: "Or ask your own",
    mockNote: "Simulated model: it quotes passages verbatim, in each document's language, and only when they hold every word of the question, so it can't answer across languages even though search can. The live model answers in the question's language.",
    passages: "{list}",
    matrixTitle: "Documents behind these answers",
    matrixLede: "Each row is a cited document; each column, a person. The path shows where the document lives and which passages were cited.",
    matrixCaveat: "Built only from what the answers returned: a dash means that person's answer did not cite it, not why.",
    document: "Document",
    cellCited: "cited",
    cellNotCited: "not cited",
    cellNotFound: "answer not found",
    cellFailed: "answer failed",
    pipeTitle: "Search pipelines, compared on recorded runs",
    pipeLede: "By default the demo above runs hybrid search with reranking. The eval suite compares four rankings on {n} synthetic questions ({repeats} repeats, {model} live), each asked as a person allowed to see the expected sources. All four search inside the same permission filter.",
    pipeRecorded: "Recorded {date}; not re-run here:",
    pipeCaption: "Eval results per ranking, with 95% intervals",
    pipeCol: "Ranking",
    recall: "Recall@8",
    recallHelp: "Share of expected sources found in the top 8 results",
    mrrHelp: "Mean reciprocal rank of the first expected source",
    correct: "Correct",
    falseNotFound: "False not-found",
    searchP50: "Search p50",
    inDemo: "in the demo",
    pipeFootnote: "Means with 95% bootstrap intervals over questions. Correctness is graded by the answer model itself, so it may favor its own answers. Keyword search times SQL alone; the others include the BGE models on CPU.",
    rerunNote: "Re-run {date} after upgrading to agentgate 0.3, hybrid + rerank only: MRR {mrr}, correct {correct}, USD per answer {before} → {after}.",
    walkTitle: "One question, four rankings",
    walkLede: "The top 8 passages each ranking returned for the same question, as recorded. One document can hold several places. Expected sources are highlighted.",
    crossLang: "cross-language",
    pipelinesLegend: "Search pipeline",
    pipelineDefault: "default",
    answerCap: "Up to {n} answers per question (people × pipelines; now {asked}).",
    stepsOther: "the rest, in no named step",
    walkFootnoteLive: "You can compare pipelines live on your own question above (hybrid, light and large rerankers, cascade). These are rows from the recorded eval, which compared a different set of rankings.",
    crossTitle: "Asked in one language, filed in the other",
    crossLede: "{en} of the {total} documents are in English (foreign buyers' and investors' emails, CRM notes, the English brochure); the rest are Spanish. A third of the eval questions are asked in the other language: {cross} cross-language questions, from the same recorded runs.",
    crossSame: "Recall@8, same language (n={n})",
    crossRecall: "Recall@8, cross-language (n={n})",
    crossMrr: "MRR, cross-language",
    crossFnf: "False not-found, cross-language",
    crossFootnote: "Computed by web/scripts/evidence.py from the same report's rows; 95% bootstrap intervals over questions, fixed seed. Same language: the question is in its documents' language. Cross-language: it isn't (25 English questions about Spanish documents, 2 the other way).",
    docEs: "Spanish document",
    docEn: "English document",
    askedAs: "Asked as {name}",
    inSpanish: "in Spanish",
    inEnglish: "in English",
    missing: "not in top 8",
    walkFootnote: "Comparing pipelines on your own question isn't in the live demo yet; these are rows from the recorded eval.",
    source: "Code and tests",
    seconds: "{n} s",
    minutes: "{n} min",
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
  const preferred = navigator.languages?.find((l) => /^(es|en)\b/i.test(l)) ?? "en";
  return preferred.toLowerCase().startsWith("es") ? "es" : "en";
}

/** The page language as an external store, for useSyncExternalStore: English on the server,
 * then the saved choice or the browser's language on the client. English by default. */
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
    return "en";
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

// The directory's titles are in Spanish; these are their English forms, by persona id.
const TITLES_EN: Record<string, string> = {
  "cp-rosa": "General manager",
  "cp-diego": "Sales manager (projects and resale)",
  "cp-lucia": "Sales agent",
  "cp-martin": "Rentals agent",
  "cp-carla": "Building administrator",
  "cp-jorge": "Maintenance technician (Servitec Andino)",
};

export function personaTitle(lang: Lang, persona: { id: string; title: string }): string {
  return lang === "en" ? (TITLES_EN[persona.id] ?? persona.title) : persona.title;
}
