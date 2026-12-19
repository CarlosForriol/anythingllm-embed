import test from "node:test";
import assert from "node:assert/strict";
import { nextRating, canRate, attachRatingId } from "./rating.js";

test("clicking the active thumb clears it, the other one switches", () => {
  assert.equal(nextRating(null, "up"), "up");
  assert.equal(nextRating("up", "up"), null);
  assert.equal(nextRating("up", "down"), "down");
  assert.equal(nextRating("up", "bogus"), "up");
});

test("only real answers with a locator can be rated", () => {
  const ok = {
    role: "assistant",
    error: false,
    ratingId: "x",
    noRating: false,
  };
  assert.equal(canRate(ok), true);
  assert.equal(canRate({ ...ok, role: "user" }), false);
  assert.equal(canRate({ ...ok, error: "boom" }), false);
  assert.equal(canRate({ ...ok, ratingId: undefined }), false);
  assert.equal(canRate({ ...ok, noRating: true }), false);
});

test("the locator goes on the latest assistant answer only", () => {
  const history = [
    { role: "user", content: "a" },
    { role: "assistant", content: "b" },
    { role: "user", content: "c" },
    { role: "assistant", content: "d" },
  ];
  const next = attachRatingId(history, "tok");
  assert.equal(next[3].ratingId, "tok");
  assert.equal(next[1].ratingId, undefined);
  assert.equal(history[3].ratingId, undefined);
  assert.equal(attachRatingId(history, ""), history);
});

test("an unanswered answer is marked so the widget can offer a person", () => {
  const history = [{ role: "user" }, { role: "assistant", content: "No sé" }];
  const marked = attachRatingId(history, "abc", true);
  assert.equal(marked[1].unanswered, true);
  assert.equal(attachRatingId(history, "abc")[1].unanswered, undefined);
  assert.equal(attachRatingId(history, "abc", false)[1].unanswered, undefined);
});
