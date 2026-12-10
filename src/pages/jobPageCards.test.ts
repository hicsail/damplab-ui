import { describe, it, expect } from 'vitest';
import clientView from './ClientView.tsx?raw';
import technicianView from './TechnicianView.tsx?raw';
import screener from './Screener.tsx?raw';
import jobFeedbackModal from '../components/JobFeedbackModal.tsx?raw';

const count = (source: string, needle: string): number => source.split(needle).length - 1;

describe('client job page (behaviour 1)', () => {
  it('renders no Results card', () => {
    expect(count(clientView, '<ResultsPanel')).toBe(0);
  });

  it('shows customers no biosecurity at all (biosecurity-tweaks behaviour 17)', () => {
    expect(count(clientView, 'title="Biosecurity"')).toBe(0);
    for (const gone of ['BIOSECURITY_ENABLED', 'showBiosecurity', 'START_JOB_CUSTOMER_VERIFICATION', 'REFRESH_JOB_ACLID_SCREENING', 'loadAclidWidget', 'customerVerificationPresentation'])
      expect(clientView).not.toContain(gone);
  });
});

describe('staff job page (behaviours 2, 3)', () => {
  it('Screener has no per-account switch', () => expect(screener).not.toContain('showBiosecurity'));

  it('renders exactly one Results card', () => {
    expect(count(technicianView, '<ResultsPanel')).toBe(1);
  });

  it('keeps the full Biosecurity card for accounts that can see it', () => {
    expect(count(technicianView, 'title="Biosecurity"')).toBe(1);
    expect(technicianView).toContain('showBiosecurity');
    expect(technicianView).toMatch(/showBiosecurity = can\(PERMISSIONS\.JobsViewAll\)/);
    expect(technicianView).not.toContain('userProps?.showBiosecurity');
    expect(technicianView).toContain('ScreeningResults');
    expect(technicianView).toContain('ReportingOptionsDialog');
    expect(technicianView).toMatch(/GET_SCREENING_RUN_CARD[\s\S]{0,200}fetchPolicy: ["']no-cache["']/);
    // Behaviour 17's ban on a Copy verification link is lifted (human ruling, wave 3): the button
    // is its own control, minted by the same mutation; the hosted page is still never opened.
    expect(technicianView).toContain('CopyVerificationLinkButton');
    expect(technicianView).not.toContain('Open hosted verification');
    expect(technicianView).not.toContain('openHostedVerification');
    expect(technicianView).toContain('START_JOB_CUSTOMER_VERIFICATION');
  });

  it('the KYC card reads jobKyc, fresh from the network, behind the same gate (behaviour 13)', () => {
    expect(technicianView).toMatch(/GET_JOB_KYC[\s\S]{0,200}skip: !id \|\| !showBiosecurity[\s\S]{0,80}fetchPolicy: ["']network-only["']/);
    expect(technicianView).toContain('refetchKyc()');
    expect(technicianView).toContain('<ScreeningResults run={newestRun} kyc={kyc} kycQuery={kycQuery} />');
    expect(technicianView).toContain('showRefreshResults(newestRun, kyc)');
  });

  it('the KYC card is told the job has no email the way the server decides it: the loaded job\'s trimmed email is empty (F52)', () => {
    // From jobData, not the jobEmail state, which reads "" until the job loads.
    expect(technicianView).toMatch(/const kycQuery = \{[^}]*noEmail: !!jobData && !\(jobData\.email \?\? ""\)\.trim\(\)/);
    expect(technicianView).not.toMatch(/noEmail:[^,}]*jobEmail/);
  });

  it('Screen and KYC sit side by side, and the changed-values warning is in the always-visible pane (behaviours 1, 8)', () => {
    expect(technicianView).toContain('screenButtonLabel(homologyBusy)');
    expect(technicianView).toContain('kycButtonLabel(runningKyc)');
    expect(technicianView).toContain('RUN_JOB_KYC');
    expect(technicianView).toMatch(/GET_JOB_SCREENING_FRESHNESS[\s\S]{0,200}fetchPolicy: ["']network-only["']/);
    expect(technicianView).toMatch(/!demoRun && freshnessWarning/);
    expect(technicianView).toContain('refetchFreshness()');
    expect(technicianView).not.toContain('screeningButtonLabel');
    expect(technicianView).not.toContain('paneStatusLabel');
  });
});

describe('review and override are the Administrator\'s (F12)', () => {
  it('the Review Job button sits inside a customers:manage guard', () => {
    expect(technicianView).toMatch(/can\(PERMISSIONS\.CustomersManage\) && \(\s*<Button(?:(?!<\/Button>)[\s\S])*Review Job/);
  });

  it('the override is offered on customers:manage, not on jobs:view-all', () => {
    expect(jobFeedbackModal).toMatch(/screeningOverrideOffered\(\{[^}]*canOverride: can\(PERMISSIONS\.CustomersManage\)/);
    expect(jobFeedbackModal).not.toMatch(/canOverride: can\(PERMISSIONS\.JobsViewAll\)/);
  });
});
