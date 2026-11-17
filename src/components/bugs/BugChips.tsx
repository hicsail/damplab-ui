import { Chip } from '@mui/material';
import { BugSeverity, BugStatus } from '../../gql/graphql';
import { IMPORTANCE_LABEL, STATUS_LABEL } from '../../utils/bugFilters';

const IMPORTANCE_COLOR: Record<BugSeverity, 'error' | 'warning' | 'info' | 'default'> = {
  [BugSeverity.Blocker]: 'error', [BugSeverity.Major]: 'warning', [BugSeverity.Minor]: 'info', [BugSeverity.Cosmetic]: 'default'
};
const STATUS_COLOR: Record<BugStatus, 'default' | 'primary' | 'warning' | 'error' | 'secondary' | 'success'> = {
  [BugStatus.Open]: 'primary', [BugStatus.OnHold]: 'default', [BugStatus.InProgress]: 'warning',
  [BugStatus.Blocked]: 'error', [BugStatus.Review]: 'secondary', [BugStatus.Closed]: 'success'
};

export function ImportanceChip({ value }: { value?: BugSeverity | null }) {
  return value ? <Chip size="small" label={IMPORTANCE_LABEL[value]} color={IMPORTANCE_COLOR[value]} /> : null;
}
export function StatusChip({ value }: { value: BugStatus }) {
  return <Chip size="small" variant="outlined" label={STATUS_LABEL[value]} color={STATUS_COLOR[value]} />;
}
