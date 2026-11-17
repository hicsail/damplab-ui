// `/index.js`, matching `queries.tsx` and `root.tsx`: Apollo 3's CommonJS build has
// no named exports, so the bare specifier fails in the SSR bundle. This module is now
// reached from `root.tsx` (HeaderBar -> AppNavDrawer -> useHomeMenuNavigate), which is
// where that started to matter.
import { gql } from "@apollo/client/index.js";
import { PARAMETER_SET_FIELDS } from './queries';

export const CREATE_JOB = gql`
  mutation createJob($createJobInput: CreateJobInput!) {
    createJob(createJobInput: $createJobInput) {
      id
      jobId
      name
    }
  }
`;

export const CREATE_JOB_ATTACHMENT_UPLOAD_URLS = gql`
  mutation CreateJobAttachmentUploadUrls(
    $jobId: ID!
    $files: [JobAttachmentUploadRequest!]!
  ) {
    createJobAttachmentUploadUrls(jobId: $jobId, files: $files) {
      filename
      uploadUrl
      key
      contentType
      size
    }
  }
`;

export const ADD_JOB_ATTACHMENTS = gql`
  mutation AddJobAttachments(
    $jobId: ID!
    $attachments: [JobAttachmentInput!]!
  ) {
    addJobAttachments(jobId: $jobId, attachments: $attachments) {
      id
    }
  }
`;

export const CREATE_WORKFLOW_PARAMETER_UPLOAD_URLS = gql`
  mutation CreateWorkflowParameterUploadUrls(
    $files: [WorkflowParameterFileUploadRequest!]!
  ) {
    createWorkflowParameterUploadUrls(files: $files) {
      clientToken
      filename
      uploadUrl
      key
      contentType
      size
    }
  }
`;

// Template mutations
export const CREATE_TEMPLATE = gql`
  mutation CreateTemplate($input: CreateTemplateInput!) {
    createTemplate(input: $input) {
      id
      name
      description
      createdAt
      columnMapping {
        field
        headerName
        type
        width
        order
      }
    }
  }
`;

export const UPDATE_TEMPLATE = gql`
  mutation UpdateTemplate($input: UpdateTemplateInput!) {
    updateTemplate(input: $input) {
      id
      name
      description
      createdAt
      columnMapping {
        field
        headerName
        type
        width
        order
      }
    }
  }
`;

export const DELETE_TEMPLATE = gql`
  mutation DeleteTemplate($id: ID!) {
    deleteTemplate(id: $id)
  }
`;

export const DELETE_TEMPLATE_BY_NAME = gql`
  mutation DeleteTemplateByName($name: String!) {
    deleteTemplateByName(name: $name)
  }
`;

export const MUTATE_WORKFLOW_STATE = gql`
  mutation updateWorkflowState($ID: ID!, $State: WorkflowState!) {
    changeWorkflowState(workflow: $ID, newState: $State) {
      id
      state
    }
  }
`;

export const MUTATE_NODE_STATUS = gql`
  mutation changeWorkflowNodeState($_ID: ID!, $State: WorkflowNodeState!) {
    changeWorkflowNodeState(workflowNode: $_ID, newState: $State) {
      _id
      state
      startedAt
    }
  }
`;

export const SET_WORKFLOW_NODE_COMPLETED_STEPS = gql`
  mutation SetWorkflowNodeCompletedSteps(
    $workflowNode: ID!
    $completedSteps: [String!]!
  ) {
    setWorkflowNodeCompletedSteps(
      workflowNode: $workflowNode
      completedSteps: $completedSteps
    ) {
      _id
      completedSteps
    }
  }
`;

export const UPDATE_WORKFLOW_NODE_ASSIGNEE = gql`
  mutation UpdateWorkflowNodeAssignee(
    $workflowNode: ID!
    $assigneeId: String
    $assigneeDisplayName: String
  ) {
    updateWorkflowNodeAssignee(
      workflowNode: $workflowNode
      assigneeId: $assigneeId
      assigneeDisplayName: $assigneeDisplayName
    ) {
      _id
      assigneeId
      assigneeDisplayName
    }
  }
`;

export const UPDATE_WORKFLOW_NODE_ESTIMATED_TIME = gql`
  mutation UpdateWorkflowNodeEstimatedTime(
    $workflowNode: ID!
    $estimatedMinutes: Float
  ) {
    updateWorkflowNodeEstimatedTime(
      workflowNode: $workflowNode
      estimatedMinutes: $estimatedMinutes
    ) {
      _id
      estimatedMinutes
    }
  }
`;

/** Staff-only: open or close the customer's ability to edit a job's workflow graph. */
export const SET_JOB_CUSTOMER_EDITING = gql`
  mutation setJobCustomerEditing($jobId: ID!, $enabled: Boolean!) {
    setJobCustomerEditing(jobId: $jobId, enabled: $enabled) {
      id
    }
  }
`;

export const REVIEW_JOB = gql`
  mutation ReviewJob($input: ReviewJobInput!) {
    reviewJob(input: $input) {
      id
      state
      customerActionRequired
      acceptedJobVersionNumber
      acceptedBillingFingerprint
    }
  }
`;

export const RESPOND_TO_JOB_REVIEW = gql`
  mutation RespondToJobReview($input: RespondToJobReviewInput!) {
    respondToJobReview(input: $input) {
      id
      state
      customerActionRequired
      acceptedJobVersionNumber
      acceptedBillingFingerprint
    }
  }
`;

/** Job owner only. Decline the workflow the lab asked you to approve. Returns the job to the lab; not terminal. */
export const REJECT_JOB_REVIEW = gql`
  mutation RejectJobReview($input: RejectJobReviewInput!) {
    rejectJobReview(input: $input) {
      id
      state
      customerActionRequired
    }
  }
`;

/** Job owner only. Cancel the job outright. Allowed until the SOW is countersigned. */
export const CANCEL_JOB = gql`
  mutation CancelJob($input: CancelJobInput!) {
    cancelJob(input: $input) {
      id
      state
      customerActionRequired
    }
  }
`;

/** Job owner only. Ask the lab for edit access. Grants nothing — staff still decide. */
export const REQUEST_JOB_EDIT_ACCESS = gql`
  mutation RequestJobEditAccess($input: RequestJobEditAccessInput!) {
    requestJobEditAccess(input: $input) {
      id
      state
      customerActionRequired
      editAccessRequestedAt
    }
  }
`;

export const WITHDRAW_JOB_FROM_CUSTOMER = gql`
  mutation WithdrawJobFromCustomer($input: WithdrawJobInput!) {
    withdrawJobFromCustomer(input: $input) {
      id
      state
      customerActionRequired
      handoverVersionNumber
    }
  }
`;

export const WITHDRAW_JOB_ACCEPTANCE = gql`
  mutation WithdrawJobAcceptance($input: WithdrawJobInput!) {
    withdrawJobAcceptance(input: $input) {
      id
      state
      customerActionRequired
      acceptedJobVersionNumber
      acceptedBillingFingerprint
    }
  }
`;

export const RESTORE_JOB_VERSION = gql`
  mutation RestoreJobVersion($jobId: ID!, $versionNumber: Int!, $note: String) {
    restoreJobVersion(
      jobId: $jobId
      versionNumber: $versionNumber
      note: $note
    ) {
      id
      state
    }
  }
`;

export const WITHDRAW_SOW_FROM_CUSTOMER = gql`
  mutation WithdrawSowFromCustomer($sowId: ID!, $reason: String!) {
    withdrawSowFromCustomer(sowId: $sowId, reason: $reason) {
      id
      status
      currentVersionNumber
      activeVersionNumber
    }
  }
`;

/** Job owner only. Decline to sign the SOW in force; it returns to the lab as an editable draft. */
export const DECLINE_SOW = gql`
  mutation DeclineSow($sowId: ID!, $reason: String!) {
    declineSow(sowId: $sowId, reason: $reason) {
      id
      status
      currentVersionNumber
      activeVersionNumber
    }
  }
`;

export const MUTATE_JOB_STATE = gql`
  mutation changeJobState($ID: ID!, $State: JobState!, $Note: String) {
    changeJobState(job: $ID, newState: $State, note: $Note) {
      id
      state
    }
  }
`;

/** Staff only. Returns a closed job to the state it was closed from; its SOW, invoices and files are untouched. */
export const REOPEN_JOB = gql`
  mutation ReopenJob($jobId: ID!, $note: String) {
    reopenJob(jobId: $jobId, note: $note) {
      id
      state
    }
  }
`;

export const RERUN_JOB_HOMOLOGY_SCREENING = gql`
  mutation RerunJobHomologyScreening($jobId: ID!) {
    rerunJobHomologyScreening(jobId: $jobId) {
      id
      homologyScreening {
        status
        startedAt
        completedAt
        sequenceCount
        detail
        batchId
      }
    }
  }
`;

export const START_JOB_CUSTOMER_VERIFICATION = gql`
  mutation StartJobCustomerVerification($jobId: ID!) {
    startJobCustomerVerification(jobId: $jobId) { url }
  }
`;

export const REFRESH_JOB_ACLID_SCREENING = gql`
  mutation RefreshJobAclidScreening($jobId: ID!) {
    refreshJobAclidScreening(jobId: $jobId) {
      id
      aclidScreening { screenId verificationStatus verificationCompletedAt }
    }
  }
`;

export const SAVE_JOB_WORKFLOWS = gql`
  mutation SaveJobWorkflows($input: SaveJobWorkflowsInput!) {
    saveJobWorkflows(input: $input) {
      id
      state
    }
  }
`;

export const CHANGE_JOB_CUSTOMER_CATEGORY = gql`
  mutation ChangeJobCustomerCategory(
    $jobId: ID!
    $customerCategory: CustomerCategory!
  ) {
    changeJobCustomerCategory(
      jobId: $jobId
      customerCategory: $customerCategory
    ) {
      id
      customerCategory
    }
  }
`;

export const ADD_WORKFLOW_TO_JOB = gql`
  mutation AddWorkflowToJob($jobId: ID!, $workflow: AddWorkflowInput!) {
    addWorkflowToJob(jobId: $jobId, workflow: $workflow) {
      id
      name
    }
  }
`;

export const MARK_JOBS_FEED_VIEWED = gql`
  mutation MarkJobsFeedViewed {
    markJobsFeedViewed {
      viewedAt
      latestSubmittedAt
      hasUnseen
    }
  }
`;

export const CREATE_ANNOUNCEMENT = gql`
  mutation createAnnouncement($input: CreateAnnouncementInput!) {
    createAnnouncement(input: $input) {
      id
      text
      timestamp
      is_displayed
      audienceRoles
    }
  }
`;

export const UPDATE_ANNOUNCEMENT = gql`
  mutation UpdateAnnouncement($input: UpdateAnnouncementInput!) {
    updateAnnouncement(input: $input) {
      id
      text
      timestamp
      is_displayed
      audienceRoles
    }
  }
`;

export const DELETE_ANNOUNCEMENT = gql`
  mutation DeleteAnnouncement($id: ID!) {
    deleteAnnouncement(id: $id)
  }
`;

// SOW Mutations
export const CREATE_SOW = gql`
  mutation CreateSOW($input: CreateSOWInput!) {
    createSOW(input: $input) {
      id
      sowNumber
      date
      jobId
      jobName
      clientName
      clientEmail
      clientInstitution
      clientAddress
      scopeOfWork
      deliverables
      services {
        id
        name
        description
        cost
        category
      }
      timeline {
        startDate
        endDate
        duration
      }
      resources {
        projectManager
        projectLead
      }
      pricing {
        baseCost
        adjustments {
          id
          type
          description
          amount
          reason
        }
        totalCost
        estimatedEquipmentCost
      }
      terms
      additionalInformation
      createdAt
      updatedAt
      createdBy
      status
    }
  }
`;

export const UPDATE_SOW = gql`
  mutation UpdateSOW($id: ID!, $input: UpdateSOWInput!) {
    updateSOW(id: $id, input: $input) {
      id
      sowNumber
      date
      jobId
      jobName
      clientName
      clientEmail
      clientInstitution
      clientAddress
      scopeOfWork
      deliverables
      services {
        id
        name
        description
        cost
        category
      }
      timeline {
        startDate
        endDate
        duration
      }
      resources {
        projectManager
        projectLead
      }
      pricing {
        baseCost
        adjustments {
          id
          type
          description
          amount
          reason
        }
        totalCost
        estimatedEquipmentCost
      }
      terms
      additionalInformation
      createdAt
      updatedAt
      createdBy
      status
    }
  }
`;

export const UPSERT_SOW_FOR_JOB = gql`
  mutation UpsertSOWForJob($jobId: ID!, $input: CreateSOWInput!) {
    upsertSOWForJob(jobId: $jobId, input: $input) {
      id
      sowNumber
      date
      jobId
      jobName
      status
    }
  }
`;

export const DELETE_SOW = gql`
  mutation DeleteSOW($id: ID!) {
    deleteSOW(id: $id)
  }
`;

export const SUBMIT_SOW_SIGNATURE = gql`
  mutation SubmitSOWSignature($input: SubmitSOWSignatureInput!) {
    submitSOWSignature(input: $input) {
      id
      clientSignature {
        name
        title
        signedAt
        signatureDataUrl
      }
      technicianSignature {
        name
        title
        signedAt
        signatureDataUrl
      }
    }
  }
`;

export const CREATE_INVOICE = gql`
  mutation CreateInvoice($input: CreateInvoiceInput!) {
    createInvoice(input: $input) {
      id
      jobId
      jobDisplayId
      jobName
      invoiceNumber
      versionNumber
      status
      kind
      invoiceDate
      dueDate
      dueSchedule {
        amount
        dueDate
      }
      createdBy
      billedToName
      billedToEmail
      billedToAddress
      customerCategory
      services {
        id
        serviceId
        name
        description
        cost
        category
      }
      subtotal
      customLines {
        chargeId
        kind
        label
        amount
        note
      }
      adjustments {
        type
        description
        reason
        amount
        appliedAmount
        prorationFactor
      }
      totalCost
      paymentsToDate
      balanceDue
      deposit {
        chargeId
        label
        amount
        dueDate
        outstanding
      }
      createdAt
    }
  }
`;

/**
 * Void the job's current invoice — the record is kept, nothing else moves.
 *
 * Never a delete: invoice numbers are derived from a per-job count, so removing a
 * document would hand its number to the next invoice. Returns the status and void
 * fields GET_INVOICES_BY_JOB_ID selects for a row, so Apollo updates the cached
 * invoice in place and the list re-renders it as void without a refetch.
 */
export const VOID_INVOICE = gql`
  mutation VoidInvoice($invoiceId: ID!, $reason: String!) {
    voidInvoice(invoiceId: $invoiceId, reason: $reason) {
      id
      invoiceNumber
      status
      voidedAt
      voidedBy
      voidReason
    }
  }
`;

export const ADD_JOB_CHARGE = gql`
  mutation AddJobCharge($input: AddJobChargeInput!) {
    addJobCharge(input: $input) {
      id
      jobId
      kind
      label
      amount
      dueDate
      addedBy
      addedAt
    }
  }
`;

export const VOID_JOB_CHARGE = gql`
  mutation VoidJobCharge($id: ID!, $reason: String!) {
    voidJobCharge(id: $id, reason: $reason) {
      id
      voidedAt
      voidedBy
      voidReason
    }
  }
`;

export const RECORD_JOB_PAYMENT = gql`
  mutation RecordJobPayment($input: RecordJobPaymentInput!) {
    recordJobPayment(input: $input) {
      id
      jobId
      amount
      receivedOn
      reference
      note
      recordedBy
      recordedAt
      invoiceId
      invoiceNumber
    }
  }
`;

export const VOID_JOB_PAYMENT = gql`
  mutation VoidJobPayment($id: ID!, $reason: String!) {
    voidJobPayment(id: $id, reason: $reason) {
      id
      voidedAt
      voidedBy
      voidReason
    }
  }
`;

// Comments Mutations (TODO: Uncomment once backend is ready)
export const CREATE_COMMENT = gql`
  mutation CreateComment($input: CreateCommentInput!) {
    createComment(input: $input) {
      id
      content
      author
      authorType
      createdAt
      isInternal
      attachments {
        filename
        key
        contentType
        size
        uploadedAt
        url
      }
    }
  }
`;

export const UPDATE_COMMENT = gql`
  mutation UpdateComment($id: ID!, $input: UpdateCommentInput!) {
    updateComment(id: $id, input: $input) {
      id
      content
      updatedAt
      isInternal
    }
  }
`;

export const DELETE_COMMENT = gql`
  mutation DeleteComment($id: ID!) {
    deleteComment(id: $id)
  }
`;

// Bug report mutations
export const CREATE_BUG_REPORT = gql`
  mutation CreateBugReport($input: CreateBugReportInput!) {
    createBugReport(input: $input) {
      id
      description
      reporterName
      reporterEmail
      createdAt
    }
  }
`;

export const CREATE_BUG_ATTACHMENT_UPLOAD_URLS = gql`
  mutation CreateBugAttachmentUploadUrls(
    $bugId: ID!
    $files: [BugAttachmentUploadRequest!]!
  ) {
    createBugAttachmentUploadUrls(bugId: $bugId, files: $files) {
      filename
      uploadUrl
      key
      contentType
      size
    }
  }
`;

export const ADD_BUG_ATTACHMENTS = gql`
  mutation AddBugAttachments(
    $bugId: ID!
    $attachments: [BugAttachmentInput!]!
  ) {
    addBugAttachments(bugId: $bugId, attachments: $attachments) {
      id
    }
  }
`;

export const REPORT_BUG = gql`
  mutation ReportBug($input: ReportBugInput!) {
    reportBug(input: $input) { id notionPageId }
  }
`;

export const RETRY_BUG_TO_NOTION = gql`
  mutation RetryBugToNotion($bugReportId: ID!) {
    retryBugToNotion(bugReportId: $bugReportId) { id }
  }
`;

export const CREATE_BUG_COMMENT_UPLOAD_URLS = gql`
  mutation CreateBugCommentUploadUrls($id: ID!, $files: [BugAttachmentUploadRequest!]!) {
    createBugCommentUploadUrls(id: $id, files: $files) { filename uploadUrl key contentType size }
  }
`;

export const ADD_BUG_COMMENT = gql`
  mutation AddBugComment($id: ID!, $body: String!, $attachmentKeys: [String!]) {
    addBugComment(id: $id, body: $body, attachmentKeys: $attachmentKeys) { id author text createdAt files { name url expiresAt } }
  }
`;

export const CREATE_INVENTORY_IMAGE_UPLOAD_URL = gql`
  mutation CreateInventoryImageUploadUrl($itemId: ID!, $file: InventoryImageUploadRequest!) {
    createInventoryImageUploadUrl(itemId: $itemId, file: $file) {
      uploadUrl
      key
      contentType
    }
  }
`;

export const SET_USER_KEYCLOAK_CUSTOMER_CATEGORY = gql`
  mutation SetUserKeycloakCustomerCategory(
    $userId: ID!
    $category: CustomerCategory
  ) {
    setUserKeycloakCustomerCategory(userId: $userId, category: $category) {
      id
      username
      email
      firstName
      lastName
      customerCategory
      isDefaultExternalCustomer
      accessTier
      showBiosecurity
    }
  }
`;

/**
 * The access half of Customer Management. Separate from the category mutation on
 * purpose: pricing and access are independent axes, and two mutations mean neither
 * request can carry the other's value.
 *
 * `accessRoleMapped` comes back false when the group was written but the realm has no
 * group -> role mapping for it — the write succeeded and granted nothing. Surface it.
 */
export const SET_USER_KEYCLOAK_ACCESS_TIER = gql`
  mutation SetUserKeycloakAccessTier($userId: ID!, $tier: AccessTier!) {
    setUserKeycloakAccessTier(userId: $userId, tier: $tier) {
      id
      username
      email
      firstName
      lastName
      customerCategory
      isDefaultExternalCustomer
      accessTier
      accessRoleMapped
      showBiosecurity
    }
  }
`;

export const SET_USER_SHOW_BIOSECURITY = gql`
  mutation SetUserShowBiosecurity($userId: ID!, $enabled: Boolean!) {
    setUserShowBiosecurity(userId: $userId, enabled: $enabled) {
      id
      username
      email
      firstName
      lastName
      customerCategory
      isDefaultExternalCustomer
      accessTier
      showBiosecurity
    }
  }
`;

/** Administrator: the stored Customer Management fields. Never touches Keycloak. */
export const UPDATE_CUSTOMER_PROFILE = gql`
  mutation UpdateCustomerProfile($userId: ID!, $input: UpdateCustomerProfileInput!) {
    updateCustomerProfile(userId: $userId, input: $input) {
      userSub
      canBookWithoutApproval
      position
      instrumentType
      group
      start
      end
      status
      firstName
      lastName
      buId
      preferredEmail
      swipeCategory
      swipeAccess
      reportsTo
      sciShieldTrainings
      rohp
      affiliations
      updatedAt
    }
  }
`;

const BOOKING_RESULT_FIELDS = `
  _id
  inventoryName
  inventoryType
  kind
  startTime
  endTime
  quantity
  usedOn
  status
  actualHours
  actualQuantity
  usageConfirmed
  rateSnapshot
  cost
  billingStatus
`;

export const CREATE_BOOKING = gql`
  mutation CreateBooking($input: CreateBookingInput!) {
    createBooking(input: $input) {
      ${BOOKING_RESULT_FIELDS}
    }
  }
`;

export const CONFIRM_BOOKING_USAGE = gql`
  mutation ConfirmBookingUsage($id: ID!, $actualHours: Float, $actualQuantity: Int) {
    confirmBookingUsage(id: $id, actualHours: $actualHours, actualQuantity: $actualQuantity) {
      ${BOOKING_RESULT_FIELDS}
    }
  }
`;

export const CANCEL_BOOKING = gql`
  mutation CancelBooking($id: ID!) {
    cancelBooking(id: $id) {
      _id
      status
    }
  }
`;

export const CREATE_JOB_EQUIPMENT_BOOKING = gql`
  mutation CreateJobEquipmentBooking($input: CreateJobEquipmentBookingInput!) {
    createJobEquipmentBooking(input: $input) {
      _id
      status
      startTime
      endTime
      cost
    }
  }
`;

export const UPDATE_JOB_EQUIPMENT_BOOKING = gql`
  mutation UpdateJobEquipmentBooking($id: ID!, $input: UpdateJobEquipmentBookingInput!) {
    updateJobEquipmentBooking(id: $id, input: $input) {
      _id
      startTime
      endTime
      cost
      status
    }
  }
`;

/** Administrators answer a client's tentative booking. */
export const APPROVE_BOOKING = gql`
  mutation ApproveBooking($id: ID!) {
    approveBooking(id: $id) {
      _id
      status
    }
  }
`;

export const DECLINE_BOOKING = gql`
  mutation DeclineBooking($id: ID!, $reason: String!) {
    declineBooking(id: $id, reason: $reason) {
      _id
      status
    }
  }
`;

export const SET_JOB_BOOKING_BLOCK = gql`
  mutation SetJobBookingBlock($jobId: ID!, $blocked: Boolean!, $reason: String) {
    setJobBookingBlock(jobId: $jobId, blocked: $blocked, reason: $reason) {
      id
      bookingBlocked
      bookingBlockedReason
      bookingBlockedBy
      bookingBlockedAt
    }
  }
`;

export const GENERATE_USAGE_BILLING = gql`
  mutation GenerateUsageBilling($input: GenerateUsageBillingInput!) {
    generateUsageBilling(input: $input) {
      sow {
        id
        sowNumber
        totalCost
      }
      invoice {
        id
        invoiceNumber
        totalCost
      }
    }
  }
`;

export const CREATE_API_KEY = gql`
  mutation CreateApiKey($name: String!, $expiresAt: DateTime) {
    createApiKey(name: $name, expiresAt: $expiresAt) {
      key
      apiKey {
        id
        name
        prefix
        scope
        createdAt
      }
    }
  }
`;

export const REVOKE_API_KEY = gql`
  mutation RevokeApiKey($id: ID!) {
    revokeApiKey(id: $id) {
      id
      revoked
      revokedAt
    }
  }
`;

export const ARCHIVE_JOB = gql`
  mutation ArchiveJob($jobId: ID!) {
    archiveJob(jobId: $jobId) {
      id
      state
      isArchived
      archivedAt
      archivedBy
      archivedFromState
    }
  }
`;

export const UNARCHIVE_JOB = gql`
  mutation UnarchiveJob($jobId: ID!) {
    unarchiveJob(jobId: $jobId) {
      id
      state
      isArchived
      archivedAt
      archivedBy
      archivedFromState
    }
  }
`;

export const NOTIFY_BUG_DEPLOYED_TO_STAGING = gql`
  mutation NotifyBugDeployedToStaging($cardId: ID!) {
    notifyBugDeployedToStaging(cardId: $cardId)
  }
`;

export const ADD_BACKLOG_COMMENT = gql`
  mutation AddBacklogComment($cardId: ID!, $body: String!) {
    addBacklogComment(cardId: $cardId, body: $body) {
      id
      author
      fromApp
      text
      createdAt
    }
  }
`;

/* ---------------------------------------------------------------------------
 * Versioned SOW document
 * ------------------------------------------------------------------------ */

/**
 * Creates the job's first SOW, built server-side from the job's workflows.
 * Returns the existing SOW unchanged if the job already has one.
 */
export const CREATE_SOW_FOR_JOB = gql`
  mutation CreateSowForJob($jobId: ID!) {
    createSowForJob(jobId: $jobId) {
      id
      sowNumber
      status
    }
  }
`;

export const SAVE_SOW_VERSION = gql`
  mutation SaveSowVersion($sowId: ID!, $input: SaveSowVersionInput!) {
    saveSowVersion(sowId: $sowId, input: $input) {
      id
      versionNumber
      displayVersion
      status
    }
  }
`;

export const SEND_SOW_TO_CUSTOMER = gql`
  mutation SendSowToCustomer($sowId: ID!) {
    sendSowToCustomer(sowId: $sowId) {
      id
      versionNumber
      displayVersion
      status
    }
  }
`;

export const FINALIZE_SOW = gql`
  mutation FinalizeSow($sowId: ID!, $name: String!) {
    finalizeSow(sowId: $sowId, name: $name) {
      id
      versionNumber
      displayVersion
      status
    }
  }
`;

export const DISCARD_SOW_DRAFT = gql`
  mutation DiscardSowDraft($sowId: ID!, $versionNumber: Int!) {
    discardSowDraft(sowId: $sowId, versionNumber: $versionNumber) {
      id
      currentVersionNumber
      activeVersionNumber
    }
  }
`;

export const RESTORE_SOW_SIGNED_VERSION = gql`
  mutation RestoreSowSignedVersion($sowId: ID!, $versionNumber: Int!) {
    restoreSowSignedVersion(sowId: $sowId, versionNumber: $versionNumber) {
      id
      currentVersionNumber
      activeVersionNumber
    }
  }
`;

export const CANCEL_SOW = gql`
  mutation CancelSow($sowId: ID!, $note: String) {
    cancelSow(sowId: $sowId, note: $note) {
      id
      versionNumber
      status
    }
  }
`;

export const SIGN_SOW = gql`
  mutation SignSow($sowId: ID!, $input: SignSowInput!) {
    signSow(sowId: $sowId, input: $input) {
      id
      versionNumber
      status
      clientSignature {
        name
        signedAt
        consentedGroups
        sectionInitials {
          key
          label
          initials
        }
      }
    }
  }
`;

/* SOW text blocks — see GET_SOW_TEXT_PRESETS in queries.tsx. */

export const CREATE_SOW_TEXT_PRESET = gql`
  mutation createSowTextPreset($preset: CreateSowTextPresetInput!) {
    createSowTextPreset(preset: $preset) {
      id
      sectionKey
      name
      text
      order
      updatedAt
      updatedByName
    }
  }
`;

export const UPDATE_SOW_TEXT_PRESET = gql`
  mutation updateSowTextPreset($id: ID!, $changes: UpdateSowTextPresetInput!) {
    updateSowTextPreset(id: $id, changes: $changes) {
      id
      name
      text
      updatedAt
      updatedByName
    }
  }
`;

export const DELETE_SOW_TEXT_PRESET = gql`
  mutation deleteSowTextPreset($id: ID!) {
    deleteSowTextPreset(id: $id)
  }
`;

export const REORDER_SOW_TEXT_PRESETS = gql`
  mutation reorderSowTextPresets($order: ReorderSowTextPresetsInput!) {
    reorderSowTextPresets(order: $order) {
      id
      name
      order
    }
  }
`;

/**
 * Lab monitor archiving. `labmonitor:archive` is Administrator-only, which is the
 * whole distinction the permission exists to draw: anyone who can see the board can
 * move a card to COMPLETE, but only an administrator can take it off the board.
 */
export const ARCHIVE_WORKFLOW_NODE = gql`
  mutation ArchiveWorkflowNode($workflowNode: ID!) {
    archiveWorkflowNode(workflowNode: $workflowNode) {
      _id
      isArchived
      archivedAt
      archivedBy
      archivedFromState
    }
  }
`;

export const UNARCHIVE_WORKFLOW_NODE = gql`
  mutation UnarchiveWorkflowNode($workflowNode: ID!) {
    unarchiveWorkflowNode(workflowNode: $workflowNode) {
      _id
      isArchived
      state
    }
  }
`;

// ─── Learning Hub ─────────────────────────────────────────────────────────
// Upload is the standard three step used everywhere else in this app: create the
// record, presign, PUT the file straight to S3, then register the metadata.

const TRAINING_RESOURCE_FIELDS = `
    id
    title
    description
    audienceRoles
    updatedAt
    updatedBy
    file {
        filename
        contentType
        size
    }
    downloadUrl
`;

export const CREATE_TRAINING_RESOURCE = gql`
    mutation CreateTrainingResource($input: CreateTrainingResourceInput!) {
        createTrainingResource(input: $input) {
            ${TRAINING_RESOURCE_FIELDS}
        }
    }
`;

export const UPDATE_TRAINING_RESOURCE = gql`
    mutation UpdateTrainingResource($input: UpdateTrainingResourceInput!) {
        updateTrainingResource(input: $input) {
            ${TRAINING_RESOURCE_FIELDS}
        }
    }
`;

/** Rejected server-side for a non-PDF or an oversized file, before any URL is minted. */
export const CREATE_TRAINING_FILE_UPLOAD_URL = gql`
  mutation CreateTrainingFileUploadUrl(
    $resourceId: ID!
    $file: TrainingFileUploadRequest!
  ) {
    createTrainingFileUploadUrl(resourceId: $resourceId, file: $file) {
      filename
      uploadUrl
      key
      contentType
      size
    }
  }
`;

export const ATTACH_TRAINING_FILE = gql`
    mutation AttachTrainingFile($resourceId: ID!, $file: TrainingFileInput!) {
        attachTrainingFile(resourceId: $resourceId, file: $file) {
            ${TRAINING_RESOURCE_FIELDS}
        }
    }
`;

export const DELETE_TRAINING_RESOURCE = gql`
  mutation DeleteTrainingResource($id: ID!) {
    deleteTrainingResource(id: $id)
  }
`;

// ─── Notifications ───────────────────────────────────────────────────────────

export const MARK_NOTIFICATION_READ = gql`
  mutation MarkNotificationRead($id: ID!) {
    markNotificationRead(id: $id) {
      id
      readAt
    }
  }
`;

export const MARK_ALL_NOTIFICATIONS_READ = gql`
  mutation MarkAllNotificationsRead {
    markAllNotificationsRead
  }
`;

export const UPDATE_NOTIFICATION_PREFERENCES = gql`
  mutation UpdateNotificationPreferences(
    $input: UpdateNotificationPreferencesInput!
  ) {
    updateNotificationPreferences(input: $input) {
      emailDisabledEventTypes
      inAppDisabledEventTypes
    }
  }
`;

// Samples spreadsheets
export const SAMPLE_SHEET_TEMPLATE_UPLOAD_URL = gql`
  mutation SampleSheetTemplateUploadUrl($input: SampleSheetTemplateUploadRequest!) {
    sampleSheetTemplateUploadUrl(input: $input) {
      uploadUrl
      key
    }
  }
`;

export const REPLACE_SAMPLE_SHEET = gql`
  mutation ReplaceSampleSheet($input: ReplaceSampleSheetInput!) {
    replaceSampleSheet(input: $input) {
      _id
      formData
    }
  }
`;

export const CREATE_PARAMETER_SET = gql`
  mutation CreateParameterSet($parameterSet: CreateParameterSet!) {
    createParameterSet(parameterSet: $parameterSet) {
      ${PARAMETER_SET_FIELDS}
    }
  }
`;

export const UPDATE_PARAMETER_SET = gql`
  mutation UpdateParameterSet($id: ID!, $changes: ParameterSetChange!) {
    updateParameterSet(id: $id, changes: $changes) {
      ${PARAMETER_SET_FIELDS}
    }
  }
`;

export const DELETE_PARAMETER_SET = gql`
  mutation DeleteParameterSet($id: ID!) {
    deleteParameterSet(id: $id)
  }
`;

// Job collaborators and description
export const ADD_JOB_MEMBER = gql`
  mutation AddJobMember($jobId: ID!, $email: String!) {
    addJobMember(jobId: $jobId, email: $email) {
      id
      memberEmails
      primaryClientEmail
    }
  }
`;

export const REMOVE_JOB_MEMBER = gql`
  mutation RemoveJobMember($jobId: ID!, $email: String!) {
    removeJobMember(jobId: $jobId, email: $email) {
      id
      memberEmails
      primaryClientEmail
    }
  }
`;

export const SET_JOB_DESCRIPTION = gql`
  mutation SetJobDescription($jobId: ID!, $description: String) {
    setJobDescription(jobId: $jobId, description: $description) {
      id
      description
    }
  }
`;
