import test from "node:test";
import assert from "node:assert/strict";
import {
  startRun,
  awaiting,
  chooseOption,
  answerField,
  skipField,
  answerConsent,
  goBack,
  canGoBack,
  leadSubmission,
  finish,
  checkField,
  toStorable,
  fromStorable,
  safeUrl,
} from "./runtime.js";

const flow = {
  start: "p1",
  steps: [
    {
      id: "p1",
      type: "options",
      text: "¿Qué necesitas?",
      options: [
        { id: "a", label: "Cuentas" },
        { id: "b", label: "Montar un negocio" },
      ],
    },
    {
      id: "p2",
      type: "condition",
      on: "p1",
      cases: [{ options: ["b"], next: "p3" }],
      else: "p4",
    },
    { id: "p3", type: "message", text: "Te ayudamos con el alta.", next: "p4" },
    { id: "p4", type: "field", text: "¿Nombre?", kind: "name" },
    { id: "p5", type: "field", text: "¿Teléfono?", kind: "phone" },
    {
      id: "p6",
      type: "field",
      text: "¿Algo más?",
      kind: "text",
      optional: true,
    },
    { id: "p7", type: "consent", text: "Acepto que me contacten." },
    { id: "p8", type: "end", text: "¡Gracias!", lead: true },
  ],
};

test("starts at the first question", () => {
  const run = startRun(flow);
  assert.equal(awaiting(flow, run), "options");
  assert.equal(run.current, "p1");
  assert.equal(canGoBack(run), false);
});

test("a condition sends each answer down its own road", () => {
  const a = chooseOption(flow, startRun(flow), "a");
  assert.equal(a.current, "p4");
  assert.deepEqual(
    a.transcript.map((t) => t.text),
    ["¿Qué necesitas?", "Cuentas"],
  );
  const b = chooseOption(flow, startRun(flow), "b");
  assert.equal(b.current, "p4");
  assert.deepEqual(
    b.transcript.map((t) => t.text),
    ["¿Qué necesitas?", "Montar un negocio", "Te ayudamos con el alta."],
  );
});

test("fields validate by kind and keep what was typed", () => {
  assert.equal(checkField("name", "  ").error, "empty");
  assert.equal(checkField("phone", "12").error, "invalid");
  assert.equal(checkField("phone", "abc 600 111 222").error, "invalid");
  assert.equal(checkField("phone", "+34 600 111 222").value, "+34 600 111 222");
  assert.equal(checkField("email", "no").error, "invalid");
  assert.equal(checkField("email", "a@b.es").value, "a@b.es");
  assert.equal(checkField("text", "x".repeat(501)).error, "invalid");
  const run = chooseOption(flow, startRun(flow), "a");
  assert.equal(answerField(flow, run, "").error, "empty");
  const next = answerField(flow, run, "Ana").run;
  assert.equal(next.answers.p4.value, "Ana");
  assert.equal(next.current, "p5");
});

test("only optional fields can be skipped", () => {
  let run = chooseOption(flow, startRun(flow), "a");
  run = answerField(flow, run, "Ana").run;
  assert.equal(skipField(flow, run).current, "p5");
  run = answerField(flow, run, "600111222").run;
  assert.equal(run.current, "p6");
  run = skipField(flow, run);
  assert.equal(run.current, "p7");
  assert.equal(run.transcript.at(-1).key, "skipped");
});

test("going back restores the question and what was answered before", () => {
  let run = chooseOption(flow, startRun(flow), "a");
  run = answerField(flow, run, "Ana").run;
  const back = goBack(run);
  assert.equal(back.current, "p4");
  assert.equal(back.answers.p4, undefined);
  assert.equal(back.transcript.length, 2);
  assert.equal(goBack(goBack(back)).current, "p1");
  assert.equal(canGoBack(startRun(flow)), false);
});

test("the contact is built only with consent, a name and a way to reach them", () => {
  let run = chooseOption(flow, startRun(flow), "a");
  run = answerField(flow, run, "Ana").run;
  run = answerField(flow, run, "600111222").run;
  run = skipField(flow, run);
  assert.equal(awaiting(flow, run), "consent");
  assert.equal(leadSubmission(flow, run), null);
  run = answerConsent(flow, run, true);
  assert.equal(awaiting(flow, run), "end");
  const payload = leadSubmission(flow, run);
  assert.deepEqual(payload.lead, { name: "Ana", phone: "600111222" });
  assert.deepEqual(payload.answers, [
    { stepId: "p1", value: "a" },
    { stepId: "p4", value: "Ana" },
    { stepId: "p5", value: "600111222" },
  ]);
  const closed = finish(flow, run);
  assert.equal(closed.done, true);
  assert.deepEqual(closed.answers, {});
  assert.equal(closed.transcript.at(-1).text, "¡Gracias!");
  assert.equal(leadSubmission(flow, closed), null);
});

test("refusing the consent keeps nothing", () => {
  let run = chooseOption(flow, startRun(flow), "a");
  run = answerField(flow, run, "Ana").run;
  run = answerField(flow, run, "600111222").run;
  run = skipField(flow, run);
  const declined = answerConsent(flow, run, false);
  assert.equal(declined.done, true);
  assert.equal(declined.declined, true);
  assert.deepEqual(declined.answers, {});
  assert.deepEqual(
    declined.transcript.map((t) => t.key),
    ["declined"],
  );
});

test("nothing personal is stored once the run is over", () => {
  let run = chooseOption(flow, startRun(flow), "a");
  run = answerField(flow, run, "Ana").run;
  const live = toStorable(run, 3);
  assert.equal(live.run.answers.p4.value, "Ana");
  const back = fromStorable(flow, JSON.parse(JSON.stringify(live)), 3);
  assert.equal(back.current, "p5");
  assert.equal(fromStorable(flow, live, 4), null);
  assert.equal(fromStorable(flow, { v: 3, run: { current: "zzz" } }, 3), null);

  run = answerField(flow, run, "600111222").run;
  run = skipField(flow, run);
  run = finish(flow, answerConsent(flow, run, true));
  const done = toStorable(run, 3);
  assert.deepEqual(done, { v: 3, done: true, declined: false, endId: "p8" });
  assert.equal(JSON.stringify(done).includes("Ana"), false);
  const again = fromStorable(flow, JSON.parse(JSON.stringify(done)), 3);
  assert.equal(again.done, true);
  assert.equal(again.transcript[0].text, "¡Gracias!");
  // The end the visitor reached survives a reload (its booking button).
  assert.equal(again.endId, "p8");
});

test("an end that saves nothing needs no consent", () => {
  const info = {
    steps: [
      { id: "a", type: "message", text: "Hola", next: "b" },
      { id: "b", type: "end", text: "Adiós", lead: false },
    ],
  };
  const run = startRun(info);
  assert.equal(awaiting(info, run), "end");
  assert.equal(leadSubmission(info, run), null);
  assert.equal(finish(info, run).transcript.at(-1).text, "Adiós");
});

test("only http and https links are rendered", () => {
  assert.equal(safeUrl("https://acme.es/a"), "https://acme.es/a");
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("data:text/html,x"), null);
  assert.equal(safeUrl("no es una url"), null);
});

test("a flow that loops without a visitor action stops instead of hanging", () => {
  const loop = {
    steps: [
      { id: "a", type: "message", text: "uno", next: "b" },
      { id: "b", type: "message", text: "dos", next: "a" },
    ],
  };
  const run = startRun(loop);
  assert.equal(run.done, true);
});
