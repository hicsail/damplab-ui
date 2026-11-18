import { Box, Card, CardActionArea, CardContent, Stack, Typography } from '@mui/material';
import type { BugItem } from '../../gql/graphql';
import { groupByStatus, STATUS_LABEL, STATUS_ORDER } from '../../utils/bugFilters';
import { ImportanceChip } from './BugChips';

export default function BugBoard({ items, onOpen }: { items: BugItem[]; onOpen: (id: string) => void }) {
  const groups = groupByStatus(items);
  return (
    <Box sx={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(220px, 1fr)', gap: 1.5, overflowX: 'auto', pb: 1 }}>
      {STATUS_ORDER.map((status) => (
        <Box key={status} sx={{ bgcolor: 'action.hover', borderRadius: 1, p: 1, minHeight: 200 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>{STATUS_LABEL[status]} · {groups[status].length}</Typography>
          <Stack spacing={1}>
            {groups[status].map((i) => (
              <Card key={i.id} variant="outlined">
                <CardActionArea onClick={() => onOpen(i.id)}>
                  <CardContent sx={{ p: 1.25, '&:last-child': { pb: 1.25 } }}>
                    <Typography variant="body2" sx={{ fontWeight: 500, mb: 0.5 }}>{i.name}</Typography>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <ImportanceChip value={i.importance} />
                      {i.areas.length > 0 && <Typography variant="caption" color="text.secondary">{i.areas.join(', ')}</Typography>}
                    </Stack>
                  </CardContent>
                </CardActionArea>
              </Card>
            ))}
          </Stack>
        </Box>
      ))}
    </Box>
  );
}
