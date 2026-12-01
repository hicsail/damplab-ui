import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Link, Typography } from '@mui/material';
import type { BugItem } from '../../gql/graphql';
import { ENV_LABEL, formatBugDate } from '../../utils/bugFilters';
import { ImportanceChip, StatusChip } from './BugChips';

export default function BugTable({ items, staff, onOpen }: { items: BugItem[]; staff: boolean; onOpen: (id: string) => void }) {
  if (!items.length) return <Typography color="text.secondary" sx={{ py: 3 }}>Nothing matches these filters.</Typography>;
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell><TableCell>Status</TableCell><TableCell>Importance</TableCell><TableCell>Type</TableCell>
            <TableCell>Area</TableCell><TableCell>Reporter</TableCell><TableCell>Reported</TableCell><TableCell align="right">Occurrences</TableCell>
            {staff && <TableCell>Env / Ver</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((i) => (
            <TableRow key={i.id} hover sx={{ cursor: 'pointer' }} onClick={() => onOpen(i.id)}>
              <TableCell sx={{ fontWeight: i.isMine ? 600 : undefined }}>
                <Link component="button" type="button" underline="hover" color="inherit" sx={{ fontWeight: 'inherit', textAlign: 'left' }}
                  onClick={(e) => { e.stopPropagation(); onOpen(i.id); }}>{i.name}</Link>
              </TableCell>
              <TableCell><StatusChip value={i.status} /></TableCell>
              {/* A7: a merged parent shows name, status and occurrences; every other cell is withheld and reads as a dash. */}
              <TableCell>{i.mergedParent ? '—' : <ImportanceChip value={i.importance} />}</TableCell>
              <TableCell>{!i.mergedParent && i.type === 'FEATURE' ? 'Feature' : !i.mergedParent && i.type === 'BUG' ? 'Bug' : '—'}</TableCell>
              <TableCell>{!i.mergedParent && i.areas?.length ? i.areas.join(', ') : '—'}</TableCell>
              <TableCell>{(!i.mergedParent && i.reporterName) || '—'}</TableCell>
              <TableCell>{i.mergedParent ? '—' : formatBugDate(i.reportedOn)}</TableCell>
              <TableCell align="right">{i.occurrences}</TableCell>
              {staff && <TableCell>{i.mergedParent ? '—' : <>{i.canvasEnv ? ENV_LABEL[i.canvasEnv] : '—'}{i.canvasVersion ? ` · ${i.canvasVersion}` : ''}</>}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
