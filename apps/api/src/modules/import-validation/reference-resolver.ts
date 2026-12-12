import type {
  CommitmentReference,
  CutoffReference,
  ExpectedReference,
  ImportReferenceResolver,
  LookupResult,
  MaterialReference,
  ReferenceSnapshot,
  SupplierReference,
  ValidationScope,
} from './types.js';

function findScoped<T extends ValidationScope>(
  values: readonly T[],
  matchesKey: (value: T) => boolean,
  scope: ValidationScope,
): LookupResult<T> {
  const matches = values.filter(matchesKey);
  if (matches.length === 0) return { status: 'NOT_FOUND' };
  const warehouseMatches = matches.filter((value) => value.warehouseId === scope.warehouseId);
  if (warehouseMatches.length === 0) return { status: 'WAREHOUSE_MISMATCH' };
  const modeMatches = warehouseMatches.filter((value) => value.mode === scope.mode);
  if (modeMatches.length === 0) return { status: 'MODE_MISMATCH' };
  if (modeMatches.length !== 1) return { status: 'AMBIGUOUS' };
  return { status: 'FOUND', value: modeMatches[0] };
}

export const snapshotReferenceResolver: ImportReferenceResolver = {
  findMaterial(snapshot: ReferenceSnapshot, code: string, scope: ValidationScope): LookupResult<MaterialReference> {
    return findScoped(snapshot.materials, (item) => item.code === code, scope);
  },
  findSupplier(snapshot: ReferenceSnapshot, code: string, scope: ValidationScope): LookupResult<SupplierReference> {
    return findScoped(snapshot.suppliers, (item) => item.code === code, scope);
  },
  findCommittedExpected(snapshot: ReferenceSnapshot, sourceRef: string, scope: ValidationScope): LookupResult<ExpectedReference> {
    const result = findScoped(snapshot.expected, (item) => item.sourceRef === sourceRef, scope);
    if (result.status !== 'FOUND') return result;
    return result.value.committed ? result : { status: 'NOT_COMMITTED' };
  },
  findCommittedCommitments(
    snapshot: ReferenceSnapshot,
    inboundSourceRef: string,
    scope: ValidationScope,
  ): LookupResult<readonly CommitmentReference[]> {
    const matchingInbound = snapshot.commitments.filter((item) => item.inboundSourceRef === inboundSourceRef);
    if (matchingInbound.length === 0) return { status: 'NOT_FOUND' };
    const warehouseMatches = matchingInbound.filter((item) => item.warehouseId === scope.warehouseId);
    if (warehouseMatches.length === 0) return { status: 'WAREHOUSE_MISMATCH' };
    const modeMatches = warehouseMatches.filter((item) => item.mode === scope.mode);
    if (modeMatches.length === 0) return { status: 'MODE_MISMATCH' };
    const committed = modeMatches.filter((item) => item.committed);
    return committed.length > 0 ? { status: 'FOUND', value: committed } : { status: 'NOT_COMMITTED' };
  },
  findCutoff(snapshot: ReferenceSnapshot, cutoffId: string, scope: ValidationScope): LookupResult<CutoffReference> {
    return findScoped(snapshot.cutoffs, (item) => item.id === cutoffId, scope);
  },
};
