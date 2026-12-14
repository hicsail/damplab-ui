import { print } from 'graphql';
import { describe, expect, it } from 'vitest';
import { GET_BUG_FORM_OPTIONS, GET_BUG_ITEM, GET_BUG_ITEMS, GET_BUG_REPORTS_PENDING_NOTION, GET_BUG_TRACKER_STATUS } from './queries';
import { ADD_BUG_COMMENT, CREATE_BUG_COMMENT_UPLOAD_URLS, REPORT_BUG, RETRY_BUG_TO_NOTION } from './mutations';

const compact = (d: Parameters<typeof print>[0]) => print(d).replace(/\s+/g, ' ').trim();

/** Nothing validates these against the schema; these names are notion-bugs.dto.ts / notion-bugs.resolver.ts. */
describe('bug tracker GraphQL contracts', () => {
  it('selects every BugItem field the page uses, in the list and the detail', () => {
    for (const doc of [GET_BUG_ITEMS, GET_BUG_ITEM]) {
      const q = compact(doc);
      for (const f of ['id', 'name', 'type', 'status', 'importance', 'areas', 'subAreas', 'reporterName', 'reporterRole', 'researchGroups', 'canvasEnv',
        'canvasVersion', 'canvasUrl', 'occurrences', 'parentId', 'reportedOn', 'updatedAt', 'notionUrl', 'clickupUrl', 'isMine', 'canComment',
        'commentBlockedReason', 'summary', 'hasWorkaround']) expect(q, f).toMatch(new RegExp(`\\b${f}\\b`));
      expect(q).toContain('owners { id name }');
    }
    expect(compact(GET_BUG_ITEM)).toContain('bugItem(id: $id)');
    expect(compact(GET_BUG_ITEM)).toContain('comments { id author text createdAt files { name url expiresAt } }');
    expect(compact(GET_BUG_ITEM)).toContain('details { summary stepsToReproduce expected actual workaround proposedIdea otherNotes }');
  });

  it('uses the backend argument names', () => {
    expect(compact(GET_BUG_FORM_OPTIONS)).toContain('bugFormOptions { areas subAreas researchGroups maxUploadBytes canvasEnv }');
    expect(compact(GET_BUG_TRACKER_STATUS)).toContain('bugTrackerStatus(probeWrites: $probeWrites)');
    expect(compact(GET_BUG_TRACKER_STATUS)).toContain('missingProperties statusMismatches error');
    expect(compact(GET_BUG_REPORTS_PENDING_NOTION)).toContain('bugReportsPendingNotion { id name type createdAt reporterName notionPageId notionFilesPending attachments { key filename } }');
    expect(compact(REPORT_BUG)).toContain('mutation ReportBug($input: ReportBugInput!) { reportBug(input: $input) { id notionPageId } }');
    expect(compact(RETRY_BUG_TO_NOTION)).toContain('retryBugToNotion(bugReportId: $bugReportId)');
    expect(compact(CREATE_BUG_COMMENT_UPLOAD_URLS)).toContain('createBugCommentUploadUrls(id: $id, files: $files)');
    expect(compact(ADD_BUG_COMMENT)).toContain('mutation AddBugComment($id: ID!, $body: String!, $attachmentKeys: [String!])');
  });
});
