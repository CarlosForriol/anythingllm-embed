// Cloudflare Turnstile (#158). Everything here is inert unless the server's
// history reply carries a site key: then the script loads (when the chat is
// opened, never before) and a token is asked for the first message of a
// session and for every contact. The honeypot works without any of it.
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TIMEOUT_MS = 10000;

const state = { siteKey: null, script: null };

// Hidden field real people never fill in (see LeadForm and FlowStep).
export const honeypot = { value: "" };
export const OFFSCREEN = {
  position: "absolute",
  left: "-9999px",
  width: "1px",
  height: "1px",
  opacity: 0,
};

export function setAntibot(config) {
  state.siteKey = config?.siteKey || null;
  if (state.siteKey) loadScript();
}

export const antibotOn = () => Boolean(state.siteKey);

function loadScript() {
  if (state.script) return state.script;
  state.script = new Promise((resolve) => {
    if (window.turnstile) return resolve(true);
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.async = true;
    el.onload = () => resolve(true);
    el.onerror = () => resolve(false);
    document.head.appendChild(el);
    setTimeout(() => resolve(false), TIMEOUT_MS);
  });
  return state.script;
}

/** A fresh single-use token, or null (blocked script, timeout...). */
export async function getToken(action) {
  if (!state.siteKey) return null;
  if (!(await loadScript()) || !window.turnstile) return null;
  return new Promise((resolve) => {
    // Shown only if Cloudflare needs the person to interact.
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;left:16px;bottom:16px;z-index:2147483647";
    document.body.appendChild(box);
    let widgetId;
    const done = (token) => {
      try {
        window.turnstile.remove(widgetId);
      } catch {}
      box.remove();
      resolve(token || null);
    };
    const timer = setTimeout(() => done(null), TIMEOUT_MS * 2);
    try {
      widgetId = window.turnstile.render(box, {
        sitekey: state.siteKey,
        action,
        appearance: "interaction-only",
        callback: (token) => {
          clearTimeout(timer);
          done(token);
        },
        "error-callback": () => {
          clearTimeout(timer);
          done(null);
        },
      });
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

const proofKey = (embedId, sessionId) => `allm_${embedId}_${sessionId}_ab`;

export function readProof(embedId, sessionId) {
  try {
    return window.sessionStorage.getItem(proofKey(embedId, sessionId));
  } catch {
    return null;
  }
}

export function writeProof(embedId, sessionId, proof) {
  try {
    if (proof) window.sessionStorage.setItem(proofKey(embedId, sessionId), proof);
    else window.sessionStorage.removeItem(proofKey(embedId, sessionId));
  } catch {}
}
