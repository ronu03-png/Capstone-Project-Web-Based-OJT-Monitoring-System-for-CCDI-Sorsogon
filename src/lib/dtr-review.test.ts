import assert from "node:assert/strict";
import test from "node:test";
import { canSelectDtrReview, dtrReviewCategory, dtrSelectionCategory, groupDtrStudents, toggleVisibleDtrSelection, MAX_DTR_BATCH } from "./dtr-review";

const base = { id: "record", isHoliday: false, isUnverifiedAbsence: false, isComplete: false };

test("generated missing attendance and holiday reviews can be selected without punches", () => {
  assert.equal(canSelectDtrReview({ ...base, isUnverifiedAbsence: true }), true);
  assert.equal(canSelectDtrReview({ ...base, isHoliday: true }), true);
  assert.equal(canSelectDtrReview(base), false);
  assert.equal(canSelectDtrReview({ ...base, isComplete: true }), true);
});

test("student groups use student IDs even when names match", () => {
  const records = [
    { ...base, id: "a1", studentId: "a", studentName: "Same Name" },
    { ...base, id: "b1", studentId: "b", studentName: "Same Name" },
    { ...base, id: "a2", studentId: "a", studentName: "Same Name" },
  ];
  const groups = groupDtrStudents(records);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].records.map((record) => record.id), ["a1", "a2"]);
  assert.equal(groups[1].studentId, "b");
});

test("selections accumulate across students and deselecting one student keeps the other", () => {
  const alice = [{ ...base, id: "a1", isComplete: true }, { ...base, id: "a2", isComplete: true }];
  const bob = [{ ...base, id: "b1", isComplete: true }];
  const all = [...alice, ...bob];
  const first = toggleVisibleDtrSelection(new Set(), alice, all);
  const combined = toggleVisibleDtrSelection(first, bob, all);
  assert.deepEqual([...combined], ["a1", "a2", "b1"]);
  assert.deepEqual([...toggleVisibleDtrSelection(combined, alice, all)], ["b1"]);
  assert.deepEqual([...first], ["a1", "a2"]); // State updates do not mutate the prior selection.
});

test("select visible skips unfinished records and discards stale selections", () => {
  const records = [{ ...base, id: "complete", isComplete: true }, { ...base, id: "incomplete" }];
  const selected = toggleVisibleDtrSelection(new Set(["already-reviewed"]), records, records);
  assert.deepEqual([...selected], ["complete"]);
});

test("selection limit applies across students while preserving earlier choices", () => {
  const previous = Array.from({ length: MAX_DTR_BATCH - 1 }, (_, index) => ({ ...base, id: `old-${index}`, isComplete: true }));
  const visible = [{ ...base, id: "new-1", isComplete: true }, { ...base, id: "new-2", isComplete: true }];
  const selected = toggleVisibleDtrSelection(new Set(previous.map((record) => record.id)), visible, [...previous, ...visible]);
  assert.equal(selected.size, MAX_DTR_BATCH);
  assert.equal(selected.has("old-0"), true);
  assert.equal(selected.has("new-1"), true);
  assert.equal(selected.has("new-2"), false);
});

test("submission approval and attendance verification remain distinct", () => {
  assert.equal(dtrReviewCategory({ ...base, isComplete: true }), "submission");
  assert.equal(dtrReviewCategory({ ...base, isUnverifiedAbsence: true }), "absence");
  assert.equal(dtrReviewCategory({ ...base, isHoliday: true }), "holiday");
  assert.equal(dtrSelectionCategory([]), "none");
  assert.equal(dtrSelectionCategory([{ ...base, isUnverifiedAbsence: true }, { ...base, id: "other", isUnverifiedAbsence: true }]), "absence");
  assert.equal(dtrSelectionCategory([{ ...base, isComplete: true }, { ...base, isUnverifiedAbsence: true }]), "mixed");
  assert.equal(dtrSelectionCategory([{ ...base, isHoliday: true }, { ...base, isUnverifiedAbsence: true }]), "mixed");
});
