// Aviso obligatorio de interacción con una IA (art. 50.1 del Reglamento (UE)
// 2024/1689). El widget lo muestra siempre; el cliente solo puede cambiar el
// texto (`data-ai-notice`) y, si no cumple estas reglas, se usa el texto por
// defecto. Mismas reglas que server/utils/leppi/aiNotice.js del repo base.

export const AI_NOTICE_MIN = 20;
export const AI_NOTICE_MAX = 240;

// Tiene que decir que es una IA: «IA»/«AI» como palabra suelta o
// «inteligencia artificial» / «artificial intelligence».
const MENTIONS_AI =
  /(^|[^\p{L}\p{N}])(IA|AI)([^\p{L}\p{N}]|$)|inteligencia artificial|artificial intelligence/iu;

export function normalizeAiNotice(value) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < AI_NOTICE_MIN || text.length > AI_NOTICE_MAX) return null;
  if (!MENTIONS_AI.test(text)) return null;
  return text;
}

// Texto que se muestra: el del cliente si es válido, si no el por defecto.
export function resolveAiNotice(custom, fallback) {
  return normalizeAiNotice(custom) ?? fallback;
}

// Enlace a la política de privacidad del cliente: solo http(s).
export function normalizePrivacyUrl(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}
