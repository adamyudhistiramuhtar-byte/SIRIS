export interface DuplicateRow {
  rowNumber: number;
  component?: string;
}

export interface DuplicateGroup<T extends DuplicateRow> {
  key: string;
  rows: readonly T[];
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Groups candidates deterministically; the caller decides whether an unapproved key is a warning or error. */
export function findDuplicateGroups<T extends DuplicateRow>(
  rows: readonly T[],
  keyFor: (row: T) => string | null,
): DuplicateGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyFor(row);
    if (key === null) continue;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return [...groups.entries()]
    .filter(([, group]) => group.length > 1)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, group]) => ({
      key,
      rows: [...group].sort((left, right) => left.rowNumber - right.rowNumber || compareText(left.component ?? '', right.component ?? '')),
    }));
}
