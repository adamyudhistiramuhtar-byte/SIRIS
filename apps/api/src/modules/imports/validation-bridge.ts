import { StageError, stageMetadata, type ImportKind, type StageMetadata, type StageResult } from './staging-contract.js';

/** Shape of the internal SRS-34 validator input; this module contains no business rules. */
export interface InternalValidationInput {
  batchId: string;
  kind: ImportKind;
  warehouseId: string;
  mode: 'UJI';
  contractVersion: string;
  sourceHash: string;
  metadata: Record<string, unknown>;
  rows: readonly {
    rowNumber: number;
    component: string;
    normalized: Record<string, unknown>;
  }[];
  validationVersion: string;
}

export type InternalValidator<Result> = (input: InternalValidationInput) => Promise<Result>;

/**
 * Resolver milik integration layer. Adapter version dan normalized-data contract
 * sengaja dipisahkan; tidak ada fallback atau pemetaan kontrak berdasarkan tebakan.
 */
export interface NormalizedContractResolver {
  resolve(kind: ImportKind, sourceAdapterVersion: string): string | undefined;
}

export interface ValidationBridgeInput {
  batch: StageResult;
  sourceAdapterVersion: string;
  metadata: StageMetadata;
  rows: readonly {
    row_number: number;
    component: string;
    normalized: Record<string, unknown>;
  }[];
  validationVersion: string;
}

export interface ValidationBridgeResult<Result> {
  batchId: string;
  sourceAdapterVersion: string;
  normalizedContractVersion: string;
  rowCount: number;
  validation: Result;
}

/**
 * Internal-only orchestration boundary between staged normalized rows and UC-16.
 * It performs no persistence, authorization, route registration, or status change.
 * The caller must obtain rows through the authorized staging repository before use.
 */
export function createStagedValidationBridge<Result>(dependencies: {
  resolveContract: NormalizedContractResolver;
  validate: InternalValidator<Result>;
}) {
  return {
    async validate(input: ValidationBridgeInput): Promise<ValidationBridgeResult<Result>> {
      const parsedMetadata = stageMetadata.safeParse(input.metadata);
      if (!parsedMetadata.success) throw new StageError('INVALID_METADATA');
      const metadata = parsedMetadata.data;
      const { batch } = input;

      if (
        !batch.batch_id ||
        batch.mode !== 'UJI' ||
        metadata.mode !== 'UJI' ||
        batch.kind !== metadata.kind ||
        batch.warehouse_id !== metadata.warehouse_id ||
        batch.contract_version !== metadata.contract_version ||
        batch.source_adapter_version !== input.sourceAdapterVersion ||
        !/^[0-9a-f]{64}$/.test(batch.source_hash) ||
        !input.validationVersion.trim() ||
        batch.row_count !== input.rows.length
      ) {
        throw new StageError('INVALID_METADATA');
      }

      const normalizedContractVersion = dependencies.resolveContract.resolve(
        batch.kind,
        batch.source_adapter_version,
      );
      if (!normalizedContractVersion?.trim()) throw new StageError('SOURCE_REQUIRED');

      const validationInput: InternalValidationInput = {
        batchId: batch.batch_id,
        kind: batch.kind,
        warehouseId: batch.warehouse_id,
        mode: 'UJI',
        contractVersion: normalizedContractVersion,
        sourceHash: batch.source_hash,
        metadata: { ...metadata, contract_version: normalizedContractVersion },
        rows: input.rows.map((row) => ({
          rowNumber: row.row_number,
          component: row.component,
          normalized: row.normalized,
        })),
        validationVersion: input.validationVersion,
      };

      // Errors propagate to the caller; this bridge never turns a rejected
      // validation into a success-shaped result.
      const validation = await dependencies.validate(validationInput);
      return {
        batchId: batch.batch_id,
        sourceAdapterVersion: batch.source_adapter_version,
        normalizedContractVersion,
        rowCount: input.rows.length,
        validation,
      };
    },
  };
}
