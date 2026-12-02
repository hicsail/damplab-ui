import React, { useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, InputAdornment, Switch, TextField, Typography } from '@mui/material';
import {
  SowVersionInputs,
  SowVersionService,
  applyLineOverrides,
  formatCurrency,
  formatMultiplier,
  isOverriddenLine,
  lineOverridePatch,
  linePriceEditability,
  pairLiveLines,
  serviceMultiplier,
  serviceUnitCost,
  setLineOverride
} from './sowTypes';
import { equipmentEstimateNote } from '../../utils/equipmentBilling';

const labelSx = { display: 'block', mb: 0.5, color: 'text.secondary', fontWeight: 500 } as const;

export interface SowServiceLinesProps {
  inputs: SowVersionInputs;
  /** What the job prices these lines at now, for the "Job now" comparison caption. */
  liveServices?: SowVersionService[] | null;
  disabled?: boolean;
  onChange: (patch: Partial<SowVersionInputs>) => void;
}

/** Presentational: the switch state is a prop, so both states render under renderToStaticMarkup. */
export function SowServiceLines({
  inputs,
  liveServices,
  disabled,
  onChange,
  editing,
  onEditingChange
}: SowServiceLinesProps & { editing: boolean; onEditingChange: (next: boolean) => void }): React.JSX.Element {
  const services = inputs.services ?? [];
  const jobNow = pairLiveLines(services, applyLineOverrides(liveServices, inputs.lineOverrides));
  const setPrice = (nodeId: string, unitCost: number | null): void =>
    onChange(lineOverridePatch(inputs, setLineOverride(inputs.lineOverrides, nodeId, unitCost)));

  return (
    <>
      <FormControlLabel control={<Switch checked={editing} disabled={disabled} onChange={(e) => onEditingChange(e.target.checked)} />} label="Edit line prices" />
      {editing && (
        <Alert severity="warning" sx={{ mb: 1 }}>
          Prices typed here apply to this SOW only. They replace the catalog price for this job, are what the customer signs, and are what the invoice bills. The catalog and the job are not changed.
        </Alert>
      )}
      <Typography variant="caption" sx={labelSx}>
        Service costs — calculated from the job spec unless edited here. This document keeps the figures it was written with; Recalculate above pulls in the job&apos;s current ones and keeps any edited price. To change what it
        bills without touching the job, edit a line price or add an adjustment below.
      </Typography>
      {services.map((s, i) => {
        const multiplier = serviceMultiplier(s);
        const unitCost = serviceUnitCost(s);
        const live = jobNow[i];
        const edited = isOverriddenLine(s);
        const editability = linePriceEditability(s);
        return (
          <Box key={s.nodeId || s.serviceId || i} sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography variant="body2" noWrap title={s.name} sx={{ minWidth: 0 }}>
                {s.name}
              </Typography>
              {edited && <Chip size="small" label="Edited price" color="warning" variant="outlined" />}
            </Box>
            <Box sx={{ textAlign: 'right', minWidth: 180 }}>
              {editing && editability !== 'equipment' && (
                <TextField
                  size="small"
                  type="number"
                  label="Unit price"
                  value={unitCost}
                  disabled={disabled || editability === 'needs-recalculate'}
                  helperText={editability === 'needs-recalculate' ? 'Recalculate to edit this price' : undefined}
                  InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
                  inputProps={{ min: 0, step: 'any', 'aria-label': `Unit price for ${s.name}` }}
                  onChange={(e) => setPrice(s.nodeId!, Math.max(0, Number(e.target.value) || 0))}
                  sx={{ mb: 0.5, width: 140 }}
                />
              )}
              {editing && editability === 'equipment' && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Billed from bookings
                </Typography>
              )}
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                {multiplier === 1 ? formatCurrency(s.cost) : `${formatCurrency(unitCost)} × ${formatMultiplier(multiplier)} = ${formatCurrency(s.cost)}`}
              </Typography>
              {equipmentEstimateNote(s.description) && (
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap', display: 'block' }}>
                  {equipmentEstimateNote(s.description)}
                </Typography>
              )}
              {editing && edited && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {`Catalog: ${formatCurrency(Number(s.catalogUnitCost))} / unit`}{' '}
                  <Button size="small" disabled={disabled} onClick={() => setPrice(s.nodeId!, null)}>
                    Reset
                  </Button>
                </Typography>
              )}
              {live && Number(live.cost) !== Number(s.cost) && (
                <Typography variant="caption" color="warning.main" sx={{ whiteSpace: 'nowrap' }}>
                  Job now: {formatCurrency(Number(live.cost))}
                </Typography>
              )}
            </Box>
          </Box>
        );
      })}
    </>
  );
}

/**
 * Stateful wrapper: the switch starts on when the loaded inputs carry any line price. Turning it off
 * hides the fields and removes nothing (behaviour 3). It is its own file because hooks cannot live in
 * the parent's `switch`.
 */
export default function SowServiceLinesEditor(props: SowServiceLinesProps): React.JSX.Element {
  const [editing, setEditing] = useState(() => (props.inputs.lineOverrides ?? []).length > 0);
  return <SowServiceLines {...props} editing={editing} onEditingChange={setEditing} />;
}
