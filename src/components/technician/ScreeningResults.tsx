import React from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Link as MuiLink, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ScreeningResultCard from './ScreeningResultCard';
import { BIOSECURITY_SCREENING_GROUPS } from './biosecurityStatus';
import type { JobKyc, ScreeningRunCard } from './screeningRunTypes';
import { aclidResultLegs, homologyCardView, kycCardView, PLANNED_FEATURE_TEXT, type KycQueryState } from './screeningRunView';

const KYC_WAITING_LINE = 'Waiting on Aclid. Press Refresh results.';
const GROUP_HEADING_SX = { mb: 1, textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary' } as const;

/** The newest run's real results: Homology and KYC cards, and the planned screenings collapsed below. */
export default function ScreeningResults({ run, kyc, kycQuery }: { run: ScreeningRunCard | null; kyc?: JobKyc | null; kycQuery?: KycQueryState }): React.JSX.Element {
  const [primary, additional] = BIOSECURITY_SCREENING_GROUPS;
  const aclidLegs = aclidResultLegs(run, kyc ?? null);
  const views = { HOMOLOGY: homologyCardView(run), CUSTOMER: kycCardView(kyc ?? null, kycQuery) } as const;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Box>
        <Typography variant="subtitle2" fontWeight={700} sx={GROUP_HEADING_SX}>
          {primary.label}
        </Typography>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: `repeat(${primary.screenings.length}, minmax(0, 1fr))` } }}>
          {primary.screenings.map((s) => {
            const view = views[s.key as keyof typeof views];
            const isKyc = s.key === 'CUSTOMER';
            const fromJob = isKyc ? views.CUSTOMER.fromJob : null;
            // A KYC is never in flight on its own; it waits for a Refresh, so it gets a line, not a progress bar.
            const lines = isKyc && view.status === 'IN_PROGRESS' ? [KYC_WAITING_LINE, ...view.lines] : view.lines;
            return (
              <ScreeningResultCard
                key={s.key}
                title={s.label}
                provider={aclidLegs[s.key as keyof typeof aclidLegs] ? 'aclid' : null}
                status={view.status}
                statusText={view.statusText}
                running={!isKyc && view.status === 'IN_PROGRESS' ? 'Waiting for the screening to finish…' : undefined}
                lines={lines}
                footer={
                  fromJob ? (
                    <Typography variant="body2" color="text.secondary">
                      From{' '}
                      <MuiLink component={RouterLink} to={`/technician_view/${fromJob.id}`}>
                        {fromJob.name}
                      </MuiLink>
                    </Typography>
                  ) : undefined
                }
              />
            );
          })}
        </Box>
      </Box>

      <Accordion disableGutters>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary' }}>
            {additional.label}
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: `repeat(${additional.screenings.length}, minmax(0, 1fr))` } }}>
            {additional.screenings.map((s) => (
              <ScreeningResultCard key={s.key} title={s.label} provider="damplab" status="UNAVAILABLE" statusText="" lines={[PLANNED_FEATURE_TEXT]} />
            ))}
          </Box>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
}
