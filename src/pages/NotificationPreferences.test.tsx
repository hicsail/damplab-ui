import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MandatorySwitch } from './NotificationPreferences';
import { NOTIFICATION_EVENT_TYPES } from '../constants/notificationEventTypes';

describe('mandatory billing notices (A5)', () => {
  it('lists the three billing events as mandatory, email-capable', () => {
    const rows = NOTIFICATION_EVENT_TYPES.filter((e) => e.mandatory);
    expect(rows.map((r) => [r.eventType, r.label, r.supportsEmail])).toEqual([
      ['INVOICE_ISSUED', 'Invoice Issued', true], ['INVOICE_VOIDED', 'Invoice Voided', true], ['PAYMENT_RECORDED', 'Payment Recorded', true]]);
  });
  it('renders the switch checked and disabled with the tooltip label', () => {
    const out = renderToStaticMarkup(<MandatorySwitch />);
    expect(out).toMatch(/checked/);
    expect(out).toMatch(/Mui-disabled/);
    expect(out).toContain('Billing notices are always sent');
  });
});
