// node --test src/utils (sin dependencias)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeAiNotice,
  resolveAiNotice,
  normalizePrivacyUrl,
  AI_NOTICE_MAX,
} from "./aiNotice.js";

const DEFAULT = "Estás hablando con un asistente de IA.";

test("sin texto propio se usa el aviso por defecto", () => {
  assert.equal(resolveAiNotice(undefined, DEFAULT), DEFAULT);
  assert.equal(resolveAiNotice(null, DEFAULT), DEFAULT);
});

test("el aviso no se puede vaciar", () => {
  assert.equal(resolveAiNotice("", DEFAULT), DEFAULT);
  assert.equal(resolveAiNotice("    ", DEFAULT), DEFAULT);
});

test("el texto propio tiene que decir que es una IA", () => {
  assert.equal(
    resolveAiNotice("Hola, te atiende Marta del equipo", DEFAULT),
    DEFAULT
  );
  assert.equal(
    resolveAiNotice("Te atiende un asistente de IA de Acme.", DEFAULT),
    "Te atiende un asistente de IA de Acme."
  );
  assert.equal(
    normalizeAiNotice("Respuestas generadas con inteligencia artificial."),
    "Respuestas generadas con inteligencia artificial."
  );
  assert.equal(
    normalizeAiNotice("You are chatting with an AI assistant."),
    "You are chatting with an AI assistant."
  );
});

test("«ia» dentro de otra palabra no cuenta", () => {
  assert.equal(
    normalizeAiNotice("Te ayudamos vía chat con tu consulta diaria"),
    null
  );
});

test("longitud entre mínimo y máximo, espacios colapsados", () => {
  assert.equal(normalizeAiNotice("Soy una IA."), null);
  assert.equal(normalizeAiNotice(`IA ${"x".repeat(AI_NOTICE_MAX)}`), null);
  assert.equal(
    normalizeAiNotice("  Estás   hablando con\nuna IA de Acme.  "),
    "Estás hablando con una IA de Acme."
  );
});

test("la política de privacidad solo admite http(s)", () => {
  assert.equal(
    normalizePrivacyUrl("https://acme.es/privacidad"),
    "https://acme.es/privacidad"
  );
  assert.equal(normalizePrivacyUrl("javascript:alert(1)"), null);
  assert.equal(normalizePrivacyUrl("acme.es/privacidad"), null);
  assert.equal(normalizePrivacyUrl(""), null);
});
