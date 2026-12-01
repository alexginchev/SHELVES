import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewWorkIdentities } from "../server/work-review.ts";

test("work review reports conflicting and missing links without merging books", () => {
  const report = reviewWorkIdentities([
    { id: "a", title: "The Night Garden", author: "M. Vale", workId: "OL1W" },
    { id: "b", title: "The Night Garden", author: "M. Vale", workId: null },
    { id: "c", title: "The Night Garden", author: "M. Vale", workId: "OL2W" },
    { id: "d", title: "The Salt Archive", author: "I. Gray", workId: "OL3W" },
    { id: "e", title: "The Salt Archive", author: "I. Gray", workId: null },
  ]);
  assert.deepEqual(report.conflictingWorkIds[0].workIds, ["OL1W", "OL2W"]);
  assert.deepEqual(report.missingWorkLinks, [
    {
      bookIds: ["d", "e"],
      titles: ["The Salt Archive"],
      authors: ["I. Gray"],
      suggestedWorkId: "OL3W",
    },
  ]);
  assert.equal(report.scanned, 5);
});

test("work review surfaces translations and numbered series gaps as review cues", () => {
  const report = reviewWorkIdentities([
    { id: "en", title: "The Night Garden", author: "M. Vale", workId: "OL1W" },
    { id: "bg", title: "Нощната градина", author: "М. Вейл", workId: "OL1W" },
    { id: "three", title: "Tidebound Book 3", author: "I. Gray", workId: null },
  ]);
  assert.deepEqual(report.sharedWorkDifferentCredits[0].bookIds, ["bg", "en"]);
  assert.deepEqual(report.seriesGaps[0].missingEarlierPositions, [1, 2]);
  assert.equal(report.missingWorkLinks.length, 0);
});
