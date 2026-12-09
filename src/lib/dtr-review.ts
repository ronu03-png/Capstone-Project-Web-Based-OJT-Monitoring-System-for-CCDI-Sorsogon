export type ReviewSelectionRow = { id: string; isHoliday: boolean; isUnverifiedAbsence: boolean; isComplete: boolean };
export const MAX_DTR_BATCH = 100;
export function dtrReviewCategory(record: ReviewSelectionRow) {
  return record.isHoliday ? "holiday" : record.isUnverifiedAbsence ? "absence" : "submission";
}
export function canSelectDtrReview(record: ReviewSelectionRow) {
  return record.isHoliday || record.isUnverifiedAbsence || record.isComplete;
}
export function dtrSelectionCategory(records: ReviewSelectionRow[]) {
  const categories = new Set(records.map(dtrReviewCategory));
  return categories.size > 1 ? "mixed" : records.length ? dtrReviewCategory(records[0]) : "none";
}

export function groupDtrStudents<T extends { studentId: string; studentName: string }>(records: T[]) {
  const groups = new Map<string, { studentId: string; studentName: string; records: T[] }>();
  for (const record of records) {
    const group = groups.get(record.studentId) ?? { studentId: record.studentId, studentName: record.studentName, records: [] };
    group.records.push(record);
    groups.set(record.studentId, group);
  }
  return [...groups.values()].sort((a, b) => a.studentName.localeCompare(b.studentName) || a.studentId.localeCompare(b.studentId));
}

// Select/deselect the visible records without disturbing selections in other students' views.
export function toggleVisibleDtrSelection(selected: Set<string>, visible: ReviewSelectionRow[], all: ReviewSelectionRow[]) {
  const eligible = new Set(all.filter(canSelectDtrReview).map((record) => record.id));
  const next = new Set([...selected].filter((id) => eligible.has(id)));
  const visibleIds = visible.filter(canSelectDtrReview).map((record) => record.id);
  if (visibleIds.length && visibleIds.every((id) => next.has(id))) {
    visibleIds.forEach((id) => next.delete(id));
  } else {
    for (const id of visibleIds) {
      if (next.size >= MAX_DTR_BATCH) break;
      next.add(id);
    }
  }
  return next;
}
