// Guided conversation runtime (lexppia-anythingllm #161). Pure functions, no
// imports and no DOM: the widget runs a published flow with them and the
// settings panel of the base repo runs the same file for its live preview
// (frontend/src/utils/flowRuntime.js is a verbatim copy, kept in step by
// scripts/build-embed-bundle.sh). A run is never mutated: every function
// returns a new one.
//
// run = {
//   current: stepId,           the step waiting for the visitor (or an end)
//   answers: { [stepId]: { value, label? } },
//   consent: boolean,
//   transcript: [{ role: "bot"|"user", text?, key?, link?, at }],
//   past: [snapshot],          one per visitor action, for "go back"
//   done: boolean, declined: boolean
// }

const MAX_PAST = 60;
const MAX_HOPS = 200;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

export const FIELD_LIMITS = {
  name: 100,
  phone: 30,
  email: 254,
  business: 120,
  text: 500,
};

const indexById = (flow, id) => flow.steps.findIndex((step) => step.id === id);
export const stepById = (flow, id) => flow.steps.find((step) => step.id === id);
const followingOf = (flow, id) => flow.steps[indexById(flow, id) + 1]?.id;

function nextOf(flow, step) {
  return step.next || followingOf(flow, step.id);
}

function pushText(run, entry) {
  return { ...run, transcript: [...run.transcript, entry] };
}

// The question stays in the conversation once it has been answered.
function pushAnswer(run, step, entry, at) {
  return pushText(pushText(run, { role: "bot", text: step.text, at }), {
    ...entry,
    at,
  });
}

// Walks the steps that need nothing from the visitor (messages, conditions)
// until one asks something or the flow ends.
function settle(flow, run, at) {
  let next = run;
  for (let hops = 0; hops < MAX_HOPS; hops++) {
    const step = stepById(flow, next.current);
    if (!step) return { ...next, done: true };
    if (step.type === "message") {
      next = pushText(next, {
        role: "bot",
        text: step.text,
        ...(step.link ? { link: step.link } : {}),
        at,
      });
      const target = nextOf(flow, step);
      if (!target) return { ...next, done: true };
      next = { ...next, current: target };
      continue;
    }
    if (step.type === "condition") {
      const answered = next.answers[step.on]?.value;
      const hit = step.cases.find((item) => item.options.includes(answered));
      const target = hit?.next || step.else || followingOf(flow, step.id);
      if (!target) return { ...next, done: true };
      next = { ...next, current: target };
      continue;
    }
    return next;
  }
  return { ...next, done: true };
}

const snapshot = (run) => ({
  current: run.current,
  answers: run.answers,
  consent: run.consent,
  transcript: run.transcript,
});

function remember(run) {
  return { ...run, past: [...run.past, snapshot(run)].slice(-MAX_PAST) };
}

export function startRun(flow, at = 0) {
  const start = flow.start || flow.steps[0]?.id;
  return settle(
    flow,
    {
      current: start,
      answers: {},
      consent: false,
      transcript: [],
      past: [],
      done: false,
      declined: false,
    },
    at,
  );
}

export const currentStep = (flow, run) => stepById(flow, run.current) ?? null;

/** What the widget shows next: options, field, consent, end or done. */
export function awaiting(flow, run) {
  if (run.done) return "done";
  const step = currentStep(flow, run);
  return step ? step.type : "done";
}

export function chooseOption(flow, run, optionId, at = 0) {
  const step = currentStep(flow, run);
  if (step?.type !== "options") return run;
  const option = step.options.find((item) => item.id === optionId);
  if (!option) return run;
  let next = remember(run);
  next = pushAnswer(next, step, { role: "user", text: option.label }, at);
  next = {
    ...next,
    answers: {
      ...next.answers,
      [step.id]: { value: option.id, label: option.label },
    },
    current: option.next || followingOf(flow, step.id) || step.id,
  };
  return settle(flow, next, at);
}

/** @returns {{error: "empty"|"invalid"}|{value: string}} */
export function checkField(kind, raw) {
  const value = String(raw ?? "").trim();
  if (!value) return { error: "empty" };
  if (value.length > FIELD_LIMITS[kind]) return { error: "invalid" };
  if (kind === "email" && !EMAIL.test(value)) return { error: "invalid" };
  if (kind === "phone") {
    const digits = value.replace(/\D/g, "").length;
    if (!/^\+?[\d\s().-]+$/.test(value) || digits < 9 || digits > 15)
      return { error: "invalid" };
  }
  return { value };
}

/** @returns {{run: object}|{error: "empty"|"invalid"}} */
export function answerField(flow, run, raw, at = 0) {
  const step = currentStep(flow, run);
  if (step?.type !== "field") return { run };
  const checked = checkField(step.kind, raw);
  if (checked.error) return { error: checked.error };
  let next = remember(run);
  next = pushAnswer(next, step, { role: "user", text: checked.value }, at);
  next = {
    ...next,
    answers: { ...next.answers, [step.id]: { value: checked.value } },
    current: nextOf(flow, step) || step.id,
  };
  return { run: settle(flow, next, at) };
}

export function skipField(flow, run, at = 0) {
  const step = currentStep(flow, run);
  if (step?.type !== "field" || !step.optional) return run;
  let next = remember(run);
  next = pushAnswer(next, step, { role: "user", key: "skipped" }, at);
  next = { ...next, current: nextOf(flow, step) || step.id };
  return settle(flow, next, at);
}

export function answerConsent(flow, run, accepted, at = 0) {
  const step = currentStep(flow, run);
  if (step?.type !== "consent") return run;
  if (!accepted) {
    // Nothing the visitor typed is kept when they refuse.
    return {
      ...run,
      answers: {},
      consent: false,
      past: [],
      transcript: [{ role: "bot", key: "declined", at }],
      done: true,
      declined: true,
    };
  }
  let next = remember(run);
  next = pushAnswer(next, step, { role: "user", key: "consent-yes" }, at);
  next = {
    ...next,
    consent: true,
    current: nextOf(flow, step) || step.id,
  };
  return settle(flow, next, at);
}

export const canGoBack = (run) => run.past.length > 0 && !run.done;

export function goBack(run) {
  if (!canGoBack(run)) return run;
  const last = run.past[run.past.length - 1];
  return { ...run, ...last, past: run.past.slice(0, -1) };
}

/**
 * What to send when the run is at an end that saves a contact; null when the
 * end saves nothing or the visitor never gave a name and a way to reach them.
 */
export function leadSubmission(flow, run) {
  const step = currentStep(flow, run);
  if (run.done || step?.type !== "end" || !step.lead || !run.consent)
    return null;
  const lead = {};
  const answers = [];
  for (const [stepId, answer] of Object.entries(run.answers)) {
    const source = stepById(flow, stepId);
    if (!source) continue;
    answers.push({ stepId, value: answer.value });
    if (source.type === "field" && source.kind !== "text")
      lead[source.kind] = answer.value;
  }
  if (!lead.name || (!lead.phone && !lead.email)) return null;
  return { lead, answers };
}

/** Shows the end step and closes the run. */
export function finish(flow, run, at = 0) {
  const step = currentStep(flow, run);
  if (run.done || step?.type !== "end") return run;
  const next = pushText(run, {
    role: "bot",
    text: step.text,
    ...(step.link ? { link: step.link } : {}),
    at,
  });
  return {
    ...next,
    answers: {},
    consent: false,
    past: [],
    done: true,
    endId: step.id,
  };
}

/** The run as it is kept between reloads: nothing once the flow is over. */
export function toStorable(run, flowVersion) {
  if (run.done)
    return {
      v: flowVersion,
      done: true,
      declined: run.declined,
      endId: run.endId ?? null,
    };
  return { v: flowVersion, run };
}

/** Rebuilds a run from what toStorable wrote, or null when it is stale. */
export function fromStorable(flow, stored, flowVersion, at = 0) {
  if (!stored || stored.v !== flowVersion) return null;
  if (stored.done) {
    if (stored.declined)
      return {
        ...startRun(flow, at),
        transcript: [{ role: "bot", key: "declined", at }],
        done: true,
        declined: true,
      };
    const end = stepById(flow, stored.endId);
    return {
      ...startRun(flow, at),
      endId: end ? end.id : undefined,
      transcript: end
        ? [
            {
              role: "bot",
              text: end.text,
              ...(end.link ? { link: end.link } : {}),
              at,
            },
          ]
        : [],
      done: true,
    };
  }
  const run = stored.run;
  if (
    !run ||
    typeof run.current !== "string" ||
    !stepById(flow, run.current) ||
    !Array.isArray(run.transcript) ||
    !Array.isArray(run.past) ||
    typeof run.answers !== "object"
  )
    return null;
  return run;
}

/** Only http(s) links are ever rendered. */
export function safeUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}
