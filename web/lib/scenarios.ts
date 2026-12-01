/** Curated scenarios: a question and up to four people picked so their answers differ for a
 * reason a viewer can name. The expectations were observed on 2026-11-30 against `brain web
 * --model mock` on the BGE index (the hosted demo's setup); the page shows them as what to
 * look for, and the live answers below are what actually happened.
 *
 * Offline, the mock model cites a passage only if it holds every content word of the
 * question, so most questions use the documents' own Spanish wording; each carries an English
 * gloss. The Whitfield offer is an English email, so it is asked in English. A name reads the
 * same in both languages, so "Hannah Kowalski" shows one search citing a Spanish and an English
 * document at once. */

import type { Copy, Lang } from "./api";

export type Expect = "answer" | "notFound";

export type Scenario = {
  id: string;
  title: Copy;
  /** What the outcome shows, in a sentence. */
  point: Copy;
  /** The text sent to the backend. */
  ask: string;
  /** null: the same in both languages (a name). */
  askLang: Lang | null;
  /** The question in the other language, for display only. */
  gloss: string;
  personas: { id: string; expect: Expect; why: Copy }[];
};

export const SCENARIOS: Scenario[] = [
  {
    id: "price-list",
    title: { en: "Sales sees prices; rentals doesn't", es: "Ventas ve precios; alquileres no" },
    point: {
      en: "The price list is shared with the sales and management groups only. Unshare it from Lucía to time how fast the brain forgets it.",
      es: "La lista de precios se comparte solo con ventas y gerencia. Retírasela a Lucía para medir cuánto tarda el cerebro en olvidarla.",
    },
    ask: "¿Cuál es el precio de lista del 803 en Mirador?",
    askLang: "es",
    gloss: "What is the list price of unit 803 at Mirador?",
    personas: [
      { id: "cp-rosa", expect: "answer", why: { en: "management group", es: "grupo gerencia" } },
      { id: "cp-lucia", expect: "answer", why: { en: "sales group", es: "grupo ventas" } },
      { id: "cp-martin", expect: "notFound", why: { en: "rentals only", es: "solo alquileres" } },
      { id: "cp-jorge", expect: "notFound", why: { en: "outside contractor", es: "contratista externo" } },
    ],
  },
  {
    id: "work-order",
    title: {
      en: "The outside technician sees what sales can't",
      es: "El técnico externo ve lo que ventas no",
    },
    point: {
      en: "Access follows sharing, not rank: the Torre Alameda folder is shared with Jorge's contractor account, not with the sales team.",
      es: "El acceso sigue a lo compartido, no al cargo: la carpeta de Torre Alameda se comparte con la cuenta del contratista, no con ventas.",
    },
    ask: "¿Cómo va la orden de trabajo de la bomba de agua en Alameda?",
    askLang: "es",
    gloss: "How is the Alameda water pump work order going?",
    personas: [
      { id: "cp-diego", expect: "notFound", why: { en: "sales manager", es: "gerente comercial" } },
      { id: "cp-lucia", expect: "notFound", why: { en: "sales agent", es: "asesora de ventas" } },
      { id: "cp-carla", expect: "answer", why: { en: "runs the buildings", es: "administra edificios" } },
      { id: "cp-jorge", expect: "answer", why: { en: "folder shared with him", es: "carpeta compartida con él" } },
    ],
  },
  {
    id: "fees",
    title: { en: "Same folder, narrower policy", es: "Misma carpeta, política más estrecha" },
    point: {
      en: "Jorge can open the building folder, but the business policy narrows a contractor to work orders, so the fee statements stay out of his search.",
      es: "Jorge puede abrir la carpeta del edificio, pero la política limita a un contratista a órdenes de trabajo; los estados de cuotas no entran en su búsqueda.",
    },
    ask: "¿Quién debe cuotas de mantenimiento de octubre en Alameda?",
    askLang: "es",
    gloss: "Who owes October maintenance fees at Alameda?",
    personas: [
      { id: "cp-rosa", expect: "answer", why: { en: "management group", es: "grupo gerencia" } },
      { id: "cp-carla", expect: "answer", why: { en: "administration group", es: "grupo administración" } },
      { id: "cp-jorge", expect: "notFound", why: { en: "policy: work orders only", es: "política: solo órdenes" } },
      { id: "cp-diego", expect: "notFound", why: { en: "not shared with sales", es: "no compartido con ventas" } },
    ],
  },
  {
    id: "two-languages",
    title: { en: "One tenant, two languages", es: "Una inquilina, dos idiomas" },
    point: {
      en: "One search covers both languages: her name finds the Spanish screening in Drive and the English CRM note in HubSpot. The screening is shared with Rosa and Martín by name, the note with HubSpot's rentals team; Diego and Carla have neither.",
      es: "Una búsqueda cubre los dos idiomas: su nombre encuentra la evaluación en español en Drive y la nota en inglés en HubSpot. La evaluación se comparte con Rosa y Martín por nombre; la nota, con el equipo de alquileres en HubSpot. Diego y Carla no tienen ninguna.",
    },
    ask: "Hannah Kowalski",
    askLang: null,
    gloss: "Hannah Kowalski",
    personas: [
      { id: "cp-rosa", expect: "answer", why: { en: "named + rentals team", es: "por nombre + equipo de alquileres" } },
      { id: "cp-martin", expect: "answer", why: { en: "named + rentals team", es: "por nombre + equipo de alquileres" } },
      { id: "cp-diego", expect: "notFound", why: { en: "sales teams only", es: "solo equipos de ventas" } },
      { id: "cp-carla", expect: "notFound", why: { en: "no HubSpot, not named", es: "sin HubSpot ni nombre" } },
    ],
  },
  {
    id: "inbox",
    title: { en: "Even the owner can't read every inbox", es: "Ni la dueña lee todos los correos" },
    point: {
      en: "The buyer's offer sits in Lucía's own mailbox. Being the owner doesn't widen what the source shared with Rosa.",
      es: "La oferta del comprador está en el buzón de Lucía. Ser dueña no amplía lo que la fuente compartió con Rosa.",
    },
    ask: "What did Whitfield offer for Las Gardenias?",
    askLang: "en",
    gloss: "¿Cuánto ofreció Whitfield por Las Gardenias?",
    personas: [
      { id: "cp-rosa", expect: "notFound", why: { en: "not her mailbox", es: "no es su buzón" } },
      { id: "cp-diego", expect: "notFound", why: { en: "not his mailbox", es: "no es su buzón" } },
      { id: "cp-lucia", expect: "answer", why: { en: "her own mailbox", es: "su propio buzón" } },
      { id: "cp-martin", expect: "notFound", why: { en: "rentals only", es: "solo alquileres" } },
    ],
  },
  {
    id: "reservation",
    title: { en: "Same question, different sources", es: "Misma pregunta, otras fuentes" },
    point: {
      en: "Diego and Lucía can also search the shared sales inbox; Rosa isn't in that group, so her answer rests on the reservations register alone.",
      es: "Diego y Lucía también buscan en la bandeja compartida de ventas; Rosa no está en ese grupo y su respuesta usa solo el registro de separaciones.",
    },
    ask: "¿Cómo va la separación del 502 en Mirador?",
    askLang: "es",
    gloss: "How is the reservation for unit 502 at Mirador going?",
    personas: [
      { id: "cp-rosa", expect: "answer", why: { en: "register only", es: "solo el registro" } },
      { id: "cp-diego", expect: "answer", why: { en: "register + sales inbox", es: "registro + bandeja" } },
      { id: "cp-lucia", expect: "answer", why: { en: "register + sales inbox", es: "registro + bandeja" } },
      { id: "cp-martin", expect: "notFound", why: { en: "rentals only", es: "solo alquileres" } },
    ],
  },
];
