import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SowServiceLinesEditor, { SowServiceLines } from './SowServiceLines';
import { applyLineOverrides, withLinkedNodeIds, type SowVersionInputs } from './sowTypes';

const pcr = { serviceId: 'svc-a', nodeId: 'node-1', name: 'PCR', description: '', cost: 200, unitCost: 50, multiplier: 4 };
const confocal = { serviceId: 'svc-eq', nodeId: 'node-eq', name: 'Confocal', description: 'Confocal — 10 hrs/wk x 2 wks (estimate; billed on actual hours)', cost: 600, unitCost: 30, multiplier: 20 };
const legacy = { serviceId: 'svc-c', name: 'Gel', description: '', cost: 75 };
const WARNING = 'Prices typed here apply to this SOW only. They replace the catalog price for this job, are what the customer signs, and are what the invoice bills. The catalog and the job are not changed.';

const inputsWith = (lineOverrides: Array<{ nodeId: string; unitCost: number }> = []): SowVersionInputs =>
  ({ services: applyLineOverrides([pcr, confocal, legacy], lineOverrides), adjustments: [], lineOverrides } as unknown as SowVersionInputs);

const html = (inputs: SowVersionInputs, editing: boolean): string =>
  renderToStaticMarkup(<SowServiceLines inputs={inputs} editing={editing} onEditingChange={() => undefined} onChange={() => undefined} />);
const text = (markup: string): string => markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const switchInput = (markup: string): string => markup.match(/<input[^>]*MuiSwitch-input[^>]*>/)?.[0] ?? '';

describe('SowServiceLines', () => {
  it('shows no price fields and no warning while Edit line prices is off (1, 2)', () => {
    const m = html(inputsWith(), false);
    expect(text(m)).toContain('Edit line prices');
    expect(switchInput(m)).not.toContain('checked=""');
    expect(m).not.toContain('aria-label="Unit price for PCR"');
    expect(text(m)).not.toContain(WARNING);
  });

  it('shows a field on each job-priced line, none on equipment, and the warning, while it is on (1, 2)', () => {
    const m = html(inputsWith(), true);
    expect(text(m)).toContain(WARNING);
    expect(m).toContain('aria-label="Unit price for PCR"');
    expect(m).not.toContain('aria-label="Unit price for Confocal"');
    expect(text(m)).toContain('Billed from bookings');
  });

  it('offers a disabled field on a line written before node ids, saying to Recalculate (17)', () => {
    const m = html(inputsWith(), true);
    const field = m.match(/<input[^>]*aria-label="Unit price for Gel"[^>]*>/)?.[0] ?? '';
    expect(field).toContain('disabled');
    expect(text(m)).toContain('Recalculate to edit this price');
  });

  it('shows the catalog price and Reset on an edited line while on, and only the chip while off (3, 7)', () => {
    const on = text(html(inputsWith([{ nodeId: 'node-1', unitCost: 40 }]), true));
    expect(on).toContain('Catalog: $50.00 / unit');
    expect(on).toContain('Reset');
    expect(on).toContain('Edited price');
    expect(on).toContain('$40.00 × 4 = $160.00');
    const off = text(html(inputsWith([{ nodeId: 'node-1', unitCost: 40 }]), false));
    expect(off).toContain('Edited price');
    expect(off).not.toContain('Catalog:');
    expect(off).not.toContain('Reset');
  });

  it('starts switched on when the loaded inputs carry a line price (3)', () => {
    const m = renderToStaticMarkup(<SowServiceLinesEditor inputs={inputsWith([{ nodeId: 'node-1', unitCost: 40 }])} onChange={() => undefined} />);
    expect(switchInput(m)).toContain('checked=""');
    expect(switchInput(renderToStaticMarkup(<SowServiceLinesEditor inputs={inputsWith()} onChange={() => undefined} />))).not.toContain('checked=""');
  });

  it('compares "Job now" with the same step, by node id (18)', () => {
    const m = renderToStaticMarkup(
      <SowServiceLines inputs={inputsWith()} liveServices={[{ ...confocal }, { ...pcr, cost: 260, multiplier: 5.2 }, legacy] as any} editing={false} onEditingChange={() => undefined} onChange={() => undefined} />
    );
    expect(text(m)).toContain('Job now: $260.00');
    expect(text(m)).not.toContain('Job now: $600.00');
  });

  it('gives an old line the editor linked a price field, and keeps the disabled one where it could not (17, A1)', () => {
    const oldLines = [
      { serviceId: 'svc-a', name: 'PCR', description: '', cost: 200, unitCost: 50, multiplier: 4 },
      { serviceId: 'svc-g', name: 'Gel A', description: '', cost: 20, unitCost: 20, multiplier: 1 },
      { serviceId: 'svc-g', name: 'Gel B', description: '', cost: 30, unitCost: 30, multiplier: 1 }
    ];
    const live = [pcr, { ...oldLines[1], nodeId: 'node-g1' }, { ...oldLines[2], nodeId: 'node-g2' }];
    const inputs = withLinkedNodeIds({ services: oldLines, adjustments: [] } as unknown as SowVersionInputs, live as any);
    const m = renderToStaticMarkup(<SowServiceLines inputs={inputs} liveServices={live as any} editing onEditingChange={() => undefined} onChange={() => undefined} />);
    const field = (name: string): string => m.match(new RegExp(`<input[^>]*aria-label="Unit price for ${name}"[^>]*>`))?.[0] ?? '';
    expect(field('PCR')).not.toContain('disabled');
    expect(field('Gel A')).toContain('disabled');
    expect(field('Gel B')).toContain('disabled');
  });
});
