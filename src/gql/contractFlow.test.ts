import { print } from 'graphql';
import { describe, expect, it } from 'vitest';
import { RESPOND_TO_JOB_REVIEW, REVIEW_JOB, RESTORE_SOW_SIGNED_VERSION } from './mutations';
import { ACTIVITY_EVENTS, GET_JOB_BY_ID, GET_OWN_JOB_BY_ID, GET_SOW_BY_JOB_ID, GET_SOW_EDITOR_STATE, SOW_VERSION_FIELDS } from './queries';

const compact = (document: Parameters<typeof print>[0]): string => print(document).replace(/\s+/g, ' ').trim();

describe('job review GraphQL contracts', () => {
  it('sends each command through its backend input type and returns the authoritative job fields', () => {
    const expectedFields = [
      'id',
      'state',
      'customerActionRequired',
      'acceptedJobVersionNumber',
      'acceptedBillingFingerprint'
    ];
    const review = compact(REVIEW_JOB);
    const response = compact(RESPOND_TO_JOB_REVIEW);

    expect(review).toContain('mutation ReviewJob($input: ReviewJobInput!)');
    expect(review).toContain('reviewJob(input: $input)');
    expect(response).toContain('mutation RespondToJobReview($input: RespondToJobReviewInput!)');
    expect(response).toContain('respondToJobReview(input: $input)');
    for (const field of expectedFields) {
      expect(review).toMatch(new RegExp(`\\b${field}\\b`));
      expect(response).toMatch(new RegExp(`\\b${field}\\b`));
    }
  });

  /**
   * Staff still composite Homology with the other rows. The customer query
   * asks only whether identity verification was submitted, so a homology
   * failure cannot reach that page.
   */
  it('requests the homology verdict on the staff job, and no screening field on the customer job', () => {
    expect(compact(GET_JOB_BY_ID)).toMatch(/homologyScreening \{[^}]*\bstatus\b[^}]*\bdetail\b[^}]*\bbatchId\b[^}]*\}/);
    const customer = compact(GET_OWN_JOB_BY_ID);
    expect(customer).not.toMatch(/\bhomologyScreening\b/);
    expect(customer).not.toMatch(/\bdecisionStatus\b/);
    expect(customer).not.toMatch(/\baclidScreening\b/);
  });

  it('requests review and acceptance facts in both job-detail queries', () => {
    const expectedFields = ['customerActionRequired', 'acceptedJobVersionNumber', 'acceptedBillingFingerprint'];

    for (const document of [GET_JOB_BY_ID, GET_OWN_JOB_BY_ID]) {
      const query = compact(document);
      for (const field of expectedFields) expect(query).toMatch(new RegExp(`\\b${field}\\b`));
    }
  });
});

describe('SOW and activity GraphQL contracts', () => {
  it('asks the staff editor for line identity, catalog figures and the line-price list (14)', () => {
    const fragment = compact(SOW_VERSION_FIELDS);
    expect(fragment).toMatch(/lineOverrides \{ nodeId unitCost \}/);
    expect(fragment).toMatch(/services \{[^}]*\bnodeId\b[^}]*\bcatalogUnitCost\b[^}]*\bcatalogCost\b/);
    expect(compact(GET_SOW_EDITOR_STATE)).toMatch(/liveServices \{[^}]*\bnodeId\b[^}]*\bcatalogUnitCost\b[^}]*\bcatalogCost\b/);
  });

  it('never asks for a catalog price in the customer\u2019s SOW query (14)', () => {
    expect(compact(GET_SOW_BY_JOB_ID)).not.toMatch(/\bcatalogUnitCost\b|\bcatalogCost\b/);
  });

  it('requests immutable job-source linkage on every full SOW version', () => {
    const fragment = compact(SOW_VERSION_FIELDS);
    // The version number identifies the accepted content exactly, since job
    // versions are immutable — no companion hash is needed.
    expect(fragment).toMatch(/\bsourceJobVersionNumber\b/);
  });

  it('requests the customer signing gate', () => {
    const query = compact(GET_SOW_EDITOR_STATE);
    expect(query).toMatch(/actionGate \{[^}]*\bcanSign\b[^}]*\bsignBlockers\b/);
  });

  it('requests customer lifecycle data in ClientView’s SOW query', () => {
    const query = compact(GET_SOW_BY_JOB_ID);
    expect(query).toMatch(/activeVersion \{[^}]*\bversionNumber\b[^}]*\bstatus\b[^}]*\bvisibleToCustomer\b[^}]*\bsourceJobVersionNumber\b[^}]*\}/);
    expect(query).toMatch(/actionGate \{[^}]*\bcanSign\b[^}]*\bsignBlockers\b[^}]*\}/);
  });

  it('requests SOW linkage in activity events', () => {
    const query = compact(ACTIVITY_EVENTS);
    expect(query).toMatch(/\bsowId\b/);
    expect(query).toMatch(/\bsowVersionNumber\b/);
  });

  it('restores the signed version in force by version number', () => {
    const mutation = compact(RESTORE_SOW_SIGNED_VERSION);
    expect(mutation).toContain('mutation RestoreSowSignedVersion($sowId: ID!, $versionNumber: Int!)');
    expect(mutation).toContain('restoreSowSignedVersion(sowId: $sowId, versionNumber: $versionNumber)');
  });
});
