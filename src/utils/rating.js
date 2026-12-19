// Thumbs up/down under an assistant answer (lexppia-anythingllm #160). Kept in
// its own files: the server sends an opaque locator per answer (`ratingId`)
// and the widget only ever sends that back with its own session.

export const RATING_VALUES = ["up", "down"];

/** Rating the visitor sees after clicking `clicked` while `current` is set. */
export function nextRating(current, clicked) {
  if (!RATING_VALUES.includes(clicked)) return current ?? null;
  return current === clicked ? null : clicked;
}

/**
 * The widget shows the thumbs unless the client hid them (data-no-rating),
 * never on an error, and only for answers the server gave a locator for
 * (so never on the greeting, the contact form or a failed message).
 */
export function canRate({ role, error, ratingId, noRating }) {
  const hidden = !!noRating && noRating !== "false";
  return role === "assistant" && !error && !!ratingId && !hidden;
}

/**
 * Attaches the locator to the latest assistant answer of the live history.
 * `unanswered` (#162) marks an answer the assistant could not give, so the
 * widget can offer to talk to a person under it.
 */
export function attachRatingId(history, ratingId, unanswered = false) {
  if (typeof ratingId !== "string" || !ratingId) return history;
  const index = history.findLastIndex((m) => m.role === "assistant");
  if (index === -1) return history;
  const next = [...history];
  next[index] = {
    ...next[index],
    ratingId,
    rating: next[index].rating ?? null,
    ...(unanswered === true ? { unanswered: true } : {}),
  };
  return next;
}
