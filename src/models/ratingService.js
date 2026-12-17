// Public rating call of the widget (lexppia-anythingllm #160).
const RatingService = {
  /** @returns {Promise<{ok: boolean, value?: "up"|"down"|null}>} */
  rate: async function (embedSettings, sessionId, ratingId, value) {
    const { baseApiUrl, embedId } = embedSettings;
    try {
      const res = await fetch(`${baseApiUrl}/${embedId}/rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, ratingId, value }),
      });
      if (!res.ok) return { ok: false };
      const body = await res.json().catch(() => ({}));
      return { ok: true, value: body.value ?? null };
    } catch {
      return { ok: false };
    }
  },
};

export default RatingService;
