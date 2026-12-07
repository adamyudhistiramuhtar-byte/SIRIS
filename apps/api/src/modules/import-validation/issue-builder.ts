import { createHash } from 'node:crypto';
import type { BusinessValidationIssue, DecisionStatus, ValidationDiagnosticOrigin, ValidationSeverity } from './types.js';

export interface IssueInput {
  batchId: string;
  kind: string;
  warehouseId: string;
  mode: string;
  component?: string;
  rowNumbers?: readonly number[];
  businessKey?: string;
  businessKeyValue?: string;
  field?: string;
  code: string;
  severity: ValidationSeverity;
  message: string;
  reason: string;
  decisionStatus: DecisionStatus;
  diagnosticOrigin?: ValidationDiagnosticOrigin;
}

export function buildIssue(input: IssueInput): BusinessValidationIssue {
  const affectedRowNumbers = [...new Set(input.rowNumbers ?? [])].sort((a, b) => a - b);
  const component = input.component ?? 'file';
  const scopeKey = `${input.kind}|warehouse:${input.warehouseId}|mode:${input.mode}`;
  const identityParts = [
    input.batchId,
    input.kind,
    scopeKey,
    component,
    input.severity,
    input.code,
    input.businessKey ?? '',
    input.businessKeyValue ?? '',
    affectedRowNumbers.join(','),
    input.field ?? '',
  ];
  if (input.diagnosticOrigin) identityParts.push(`origin:${input.diagnosticOrigin}`);
  const identity = identityParts.join('|');
  const prefix = input.severity === 'WARNING' ? 'warn_' : 'err_';
  const id = `${prefix}${createHash('sha1').update(identity).digest('hex').slice(0, 16)}`;
  return {
    id,
    severity: input.severity,
    code: input.code,
    message: input.message,
    ...(affectedRowNumbers[0] !== undefined ? { rowNumber: affectedRowNumbers[0] } : {}),
    ...(input.field ? { field: input.field } : {}),
    affectedRowNumbers,
    ...(input.businessKey ? { businessKey: input.businessKey } : {}),
    scopeKey,
    reason: input.reason,
    decisionStatus: input.decisionStatus,
    component,
    ...(input.diagnosticOrigin ? { diagnosticOrigin: input.diagnosticOrigin } : {}),
  };
}

export function orderIssues(issues: readonly BusinessValidationIssue[]): BusinessValidationIssue[] {
  return [...issues].sort((left, right) =>
    compareText(left.component, right.component) ||
    (left.rowNumber ?? 0) - (right.rowNumber ?? 0) ||
    compareText(left.code, right.code) ||
    compareText(left.id, right.id),
  );
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
