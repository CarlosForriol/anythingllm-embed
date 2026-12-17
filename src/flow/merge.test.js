import test from "node:test";
import assert from "node:assert/strict";
import { mergeFlow } from "./merge.js";

const ai = (n) => ({ content: `ai${n}`, role: "user" });
const bot = (text, at) => ({ role: "bot", text, at });

test("returns the history untouched without a flow", () => {
  const history = [ai(1)];
  assert.equal(mergeFlow(history, []), history);
});

test("keeps the order in which things happened", () => {
  const merged = mergeFlow(
    [ai(1), ai(2), ai(3)],
    [bot("a", 0), bot("b", 0), bot("c", 2), bot("d", 3)],
  );
  assert.deepEqual(
    merged.map((m) => m.text ?? m.content),
    ["a", "b", "ai1", "ai2", "c", "ai3", "d"],
  );
  assert.equal(merged[0].flow, true);
});

test("a flow message from a longer, cleared history goes last", () => {
  const merged = mergeFlow([ai(1)], [bot("x", 5)]);
  assert.deepEqual(
    merged.map((m) => m.text ?? m.content),
    ["ai1", "x"],
  );
});
