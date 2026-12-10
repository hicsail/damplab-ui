import React from 'react';
import { Box, Link as MuiLink, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import type { ScreeningAcceptance } from './screeningRunTypes';
import { acceptanceRecordView } from './screeningRunView';

/** The screening each acceptance of this job rested on, newest first. Renders nothing before the first acceptance. */
export default function ScreeningAcceptanceRecords({ records }: { records: ScreeningAcceptance[] }): React.JSX.Element | null {
  if (records.length === 0) return null;
  return (
    <Box>
      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1, textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary' }}>
        Accepted on
      </Typography>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {records.map((record) => {
          const view = acceptanceRecordView(record);
          return (
            <Box component="li" key={view.id}>
              <Typography variant="body2" fontWeight={600}>{view.accepted}</Typography>
              {view.overrideMessage && <Typography variant="body2" color="text.secondary">{view.overrideMessage}</Typography>}
              <Typography variant="body2">{view.homology}</Typography>
              <Typography variant="body2">
                {view.kyc}
                {view.kycFromJob && (
                  <>
                    , from{' '}
                    <MuiLink component={RouterLink} to={`/technician_view/${view.kycFromJob.id}`}>
                      {view.kycFromJob.name}
                    </MuiLink>
                  </>
                )}
                {view.kycCovered && ` · ${view.kycCovered}`}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
