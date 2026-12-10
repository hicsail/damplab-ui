import React, { useContext, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router";
import {
  useQuery,
  useMutation,
  useApolloClient,
  useLazyQuery,
} from "@apollo/client";
import { PDFDownloadLink } from "@react-pdf/renderer";

import {
  Box,
  Button,
  Chip,
  Tooltip,
  Typography,
  Alert,
  Link as MuiLink,
  List,
  ListItem,
  ListItemText,
  IconButton,
  Stack,
} from "@mui/material";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import DescriptionIcon from "@mui/icons-material/Description";
import RateReviewIcon from "@mui/icons-material/RateReview";
import EditNoteIcon from "@mui/icons-material/EditNote";
import { invoiceBlockedMessage } from "../utils/invoiceGate";
import UndoIcon from "@mui/icons-material/Undo";
import CancelIcon from "@mui/icons-material/Cancel";
import RefreshIcon from "@mui/icons-material/Refresh";
import HistoryIcon from "@mui/icons-material/History";

import {
  GET_INVOICES_BY_JOB_ID,
  GET_JOB_BY_ID,
  GET_SOW_BY_JOB_ID,
  GET_SOW_EDITOR_STATE,
  GET_JOB_EQUIPMENT_BOOKING,
  GET_INVENTORY_AVAILABILITY,
  GET_JOB_BALANCE,
  GET_JOB_CHARGES,
  GET_JOB_PAYMENTS,
  GET_JOB_SCREENING_RUNS,
  GET_SCREENING_RUN,
  GET_SCREENING_RUN_SEQUENCES,
  GET_SCREENING_RUN_CARD,
  GET_JOB_ACCEPTANCE_SCREENING,
  GET_JOB_KYC,
  GET_JOB_SCREENING_ACCEPTANCES,
  GET_JOB_SCREENING_FRESHNESS,
} from "../gql/queries";
import {
  JobSubmitterSummary,
  submissionLine,
  summarizeJobSubmitter,
} from "../utils/jobSubmitter";
import {
  CREATE_SOW_FOR_JOB,
  MUTATE_JOB_STATE,
  REOPEN_JOB,
  RERUN_JOB_HOMOLOGY_SCREENING,
  RUN_JOB_KYC,
  REFRESH_JOB_ACLID_SCREENING,
  START_JOB_CUSTOMER_VERIFICATION,
  WITHDRAW_JOB_FROM_CUSTOMER,
  WITHDRAW_JOB_ACCEPTANCE,
  RESTORE_JOB_VERSION,
} from "../gql/mutations";
import JobWorkflowCards, {
  getParameterFiles as getJobParameterFiles,
  getSampleSheets,
  overlayLiveSampleSheets,
} from "../components/JobWorkflowCards";
import SampleSheetSection from "../components/SampleSheetSection";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import {
  diffJobGraphs,
  hasUnseenStaffEdits,
  jobVersionDisplayLabel,
  latestVersion,
  selectedDiffPair,
} from "../utils/jobGraphDiff";
import JobVersionHistory from "../components/JobVersionHistory";
import { versionWorkflowsAsCards } from "../controllers/jobGraphHydration";

import JobFeedbackModal from "../components/JobFeedbackModal";
import {
  canRevertVersions,
  technicianCustomerActionCopy,
} from "../utils/jobEditing";
import JobPDFDocument from "../components/JobPDFDocument";
import SowEditorModal from "../components/sow/SowEditorModal";
import {
  SowPdfDownloadButton,
  SowStatusDetails,
  SowStatusSummary,
  useSowStaffStatus,
} from "../components/sow/SowStatusCard";
import ProcessCard from "../components/technician/ProcessCard";
import JobEquipmentBookingPanel from "../components/booking/JobEquipmentBookingPanel";
import JobPaymentsPanel from "../components/billing/JobPaymentsPanel";
import ResultsPanel from "../components/ResultsPanel";
import InvoicePanel from "../components/billing/InvoicePanel";
import ReasonDialog from "../components/ReasonDialog";
import Can from "../components/PermissionGate";
import { PERMISSIONS, usePermissions } from "../hooks/usePermissions";
import JobDescription from "../components/JobDescription";
import JobPeopleLine from "../components/JobPeopleLine";
import ManageJobMembersDialog from "../components/ManageJobMembersDialog";
import { useJobCollaboration } from "../hooks/useJobCollaboration";
import { jobPeople, viewerIsJobMember } from "../utils/jobMembers";
import { useEffectiveUser } from "../hooks/useEffectiveUser";

import { CommentsSection } from "../components/CommentsSection";
import JobActivityTimeline, {
  TimelineSection,
} from "../components/JobActivityTimeline";
import { UserContext } from "../contexts/UserContext";
import { AppContext } from "../contexts/App";
import { statusColor } from "../components/sow/sowTypes";
import { formatGqlError } from "../utils/gqlError";
import {
  chipStatusBackground,
  isJobProcessSettled,
  isSowProcessSettled,
  jobPartyStatus,
  jobStatusColor,
  jobStatusLabel,
  latestCustomerVisibleJobVersion,
  latestCustomerVisibleSowVersion,
  latestStaffVisibleJobVersion,
  latestStaffVisibleSowVersion,
  partyVersionLabel,
  sowPartyStatus,
  sowPartyVersionLabel,
} from "../utils/technicianProcessStatus";
import StatusPaneHeader from "../components/technician/StatusPaneHeader";
import {
  BIOSECURITY_SCREENINGS,
  biosecurityStatusLabel,
  staffHomologyNote,
} from "../components/technician/biosecurityStatus";
import {
  BiosecurityDemoStages,
  demoCustomerVerified,
  demoLabPassed,
  demoPaneText,
  demoScreenings,
  DEMO_CUSTOMER_NAME,
  useBiosecurityDemo,
} from "../components/technician/BiosecurityDemo";
import { BiosecurityStatusIcon } from "../components/technician/BiosecurityScreeningSections";
import ScreeningBatchDetailsModal from "../components/ScreeningBatchDetailsModal";
import { GET_SCREENING_BATCH } from "../securedna/SequencesQueries";
import ScreeningHistory from "../components/technician/ScreeningHistory";
import ScreeningRunDetailsModal from "../components/technician/ScreeningRunDetailsModal";
import ScreeningResults from "../components/technician/ScreeningResults";
import ScreeningAcceptanceRecords from "../components/technician/ScreeningAcceptanceRecords";
import ReportingOptionsDialog from "../components/technician/ReportingOptionsDialog";
import CopyVerificationLinkButton from "../components/technician/CopyVerificationLinkButton";
import type { JobAcceptanceScreening, JobKyc, JobScreeningFreshness, ScreeningAcceptance, ScreeningRunCard, ScreeningRunDetail, ScreeningRunSequenceText, ScreeningRunSummary } from "../components/technician/screeningRunTypes";
import {
  screeningBusy,
  screenButtonLabel,
  kycButtonLabel,
  screenPaneView,
  screeningFreshnessWarning,
  screeningRunIsLoading,
  screeningsFromRun,
  screeningQueryErrorLines,
  staffHomologyNoteFromRun,
  showRefreshResults,
  homologyDetailsOpenable,
} from "../components/technician/screeningRunView";
import type { ScreeningBatch } from "../securedna/types";

const stripTypename = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stripTypename);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
    if (k === "__typename") return;
    out[k] = stripTypename(v);
  });
  return out;
};

const downloadJson = (filename: string, payload: unknown) => {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Let the browser start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

export default function TechnicianView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const apolloClient = useApolloClient();
  const userContext = useContext(UserContext);
  const { can } = usePermissions();
  // Biosecurity belongs to jobs:view-all (Administrator and Technician).
  const showBiosecurity = can(PERMISSIONS.JobsViewAll);
  // The catalogue, for re-attaching parameter definitions to a version snapshot.
  const { services } = useContext(AppContext);

  const [workflowName, setWorkflowName] = useState("");
  const [workflowState, setWorkflowState] = useState("");
  const [jobName, setJobName] = useState("");
  const [jobState, setJobState] = useState("");
  const [jobTime, setJobTime] = useState("");
  const [submitter, setSubmitter] = useState<JobSubmitterSummary>({
    user: "",
    submittedFor: false,
    onBehalfOf: null,
    organization: "",
  });
  // Kept as their own slots because the job PDF and the feedback modal take them
  // as separate props; the header reads `submitter` instead.
  const [jobUsername, setJobUsername] = useState("");
  const [jobInstitution, setJobInstitution] = useState("");
  const [jobEmail, setJobEmail] = useState("");
  const [jobNotes, setJobNotes] = useState("");
  const [workflows, setWorklows] = useState<any[]>([]);
  // Which version of the graph is on screen, and what it is compared against.
  // Viewing starts unset and snaps to latest once versions load, matching
  // the job editor so Compare-to is a live controlled value on first paint.
  const [viewingVersion, setViewingVersion] = useState<number | null>(null);
  const [baselineVersionNumber, setBaselineVersionNumber] = useState<
    number | null | undefined
  >(undefined);
  const [attachments, setAttachments] = useState<any[]>([]);

  const {
    loading,
    error,
    data,
    refetch: refetchJob,
  } = useQuery(GET_JOB_BY_ID, {
    variables: { id: id },
    skip: !id,
    fetchPolicy: "network-only",
    onError: (error: any) => {
      // Error handled by error state
    },
  });

  const jobForPeople = data?.jobById;
  const { userProps: viewerProps } = useEffectiveUser();
  const viewer = { subject: viewerProps?.subject, email: viewerProps?.idTokenParsed?.email };
  const people = jobPeople(jobForPeople);
  const isMember = viewerIsJobMember(jobForPeople, viewer);
  const [managingPeople, setManagingPeople] = useState(false);
  const collaboration = useJobCollaboration(id, refetchJob);

  // Keep local UI in sync on every fetch/refetch (onCompleted alone does not always run on refetch).
  useEffect(() => {
    const job = data?.jobById;
    if (!job) return;
    setJobName(job.name ?? "");
    setJobState(job.state ?? "");
    setJobTime(job.submitted ?? "");
    setSubmitter(summarizeJobSubmitter(job));
    setJobUsername(job.clientName || job.clientDisplayName || job.username || "");
    setJobInstitution(job.institute ?? "");
    setJobEmail(job.email ?? "");
    setJobNotes(job.notes ?? "");
    setWorklows(job.workflows ?? []);
    setAttachments(job.attachments ?? []);
    const wfs = job.workflows ?? [];
    if (wfs.length > 0) {
      setWorkflowName(wfs[0].name ?? "");
      setWorkflowState(wfs[0].state ?? "");
    }
    // Land on the newest version, with its default comparison, every time the
    // job reloads. This was `prev ?? latest`, which pinned the view to
    // whatever was newest on first load: acting on the job and refreshing
    // left the reader still looking at a superseded version, and a baseline
    // they had picked by hand stayed selected against it.
    //
    // Safe to reset unconditionally because nothing polls this query — the
    // data only changes when the reader refreshes or acts on the job, and in
    // both cases the newest version is what they are asking to see.
    //
    // The newest *row*, not the newest edit: this was `latestContentVersion`,
    // which skips state-change events, so a job whose last row is "Accepted"
    // (5.3) reopened on the draft below it (5.1) and reported the job as still
    // being drafted. Accepting is the thing the reader most wants to see, and
    // the automatic baseline still skips events, so the diff below is
    // unaffected — it resolves to the last version written by the other side.
    const latest = latestVersion((job as any)?.versions ?? []);
    if (latest) {
      setViewingVersion(latest.versionNumber);
      setBaselineVersionNumber(undefined);
    }
  }, [data?.jobById]);

  const {
    data: sowByJobIdResult,
    loading: sowLoading,
    refetch: refetchSow,
  } = useQuery(GET_SOW_BY_JOB_ID, {
    variables: { jobId: id as string },
    skip: !id,
    fetchPolicy: "network-only",
  });

  const {
    data: invoicesResult,
    loading: invoicesLoading,
    refetch: refetchInvoices,
  } = useQuery(GET_INVOICES_BY_JOB_ID, {
    variables: { jobId: id as string },
    skip: !id,
    fetchPolicy: "network-only",
  });
  const invoices = invoicesResult?.invoicesByJobId ?? [];

  const sowStatus = useSowStaffStatus(id || "");

  // Derive from Apollo cache so refetches (e.g. after SOW upsert) update without a full page reload.
  const jobData = data?.jobById ?? null;
  const sowData = jobData?.sow ?? null;
  const sowFullData = sowByJobIdResult?.sowByJobId ?? null;

  const [createSowForJob] = useMutation(CREATE_SOW_FOR_JOB);
  const [creatingSow, setCreatingSow] = useState(false);
  const [sowCreateError, setSowCreateError] = useState<string | null>(null);

  const [changeJobStateMutation, { loading: closingJob }] =
    useMutation(MUTATE_JOB_STATE);
  const [reopenJobMutation, { loading: reopeningJob }] =
    useMutation(REOPEN_JOB);
  const [rerunJobHomologyScreening, { loading: rerunningScreening }] =
    useMutation(RERUN_JOB_HOMOLOGY_SCREENING);
  const [runJobKyc, { loading: runningKyc }] = useMutation(RUN_JOB_KYC);
  const [refreshJobAclidScreening] = useMutation(REFRESH_JOB_ACLID_SCREENING);
  // Mints the customer's hosted verification URL for staff to copy. Never the embed, never opened.
  const [startJobCustomerVerification] = useMutation(START_JOB_CUSTOMER_VERIFICATION);
  const [reportingOptionsOpen, setReportingOptionsOpen] = useState(false);
  const [
    loadScreeningBatch,
    {
      data: screeningBatchData,
      loading: screeningBatchLoading,
      error: screeningBatchError,
    },
  ] = useLazyQuery<{ screeningBatch: ScreeningBatch | null }>(
    GET_SCREENING_BATCH,
    {
      fetchPolicy: "network-only",
    },
  );
  const [homologyModalOpen, setHomologyModalOpen] = useState(false);
  // Screening history (biosecurity-update). Never asked for without jobs:view-all:
  // the server would refuse it (behaviour 9).
  const { data: screeningRunsData, refetch: refetchScreeningRuns } = useQuery<{ jobScreeningRuns: ScreeningRunSummary[] }>(GET_JOB_SCREENING_RUNS, {
    variables: { jobId: id },
    skip: !id || !showBiosecurity,
    fetchPolicy: "cache-and-network",
  });
  const screeningRuns = screeningRunsData?.jobScreeningRuns ?? [];
  // The staff card's own read of the newest run. Not the modal's lazy query below, which is guarded by
  // requestedRunId. It stays no-cache: it selects a subset of aclid/secureDna/sequences on the same
  // ScreeningRun:<id> the modal loads in full, and those embedded objects carry no id, so a cached write
  // would overwrite the modal's data.
  const newestRunId = screeningRuns[0]?.id;
  const { data: newestRunData, refetch: refetchNewestRun } = useQuery<{ screeningRun: ScreeningRunCard | null }>(GET_SCREENING_RUN_CARD, {
    variables: { id: newestRunId },
    skip: !newestRunId || !showBiosecurity,
    fetchPolicy: "no-cache",
  });
  const newestRun = newestRunData?.screeningRun?.id === newestRunId ? (newestRunData?.screeningRun ?? null) : null;
  const { data: acceptanceData, refetch: refetchAcceptance } = useQuery<{ jobAcceptanceScreening: JobAcceptanceScreening }>(GET_JOB_ACCEPTANCE_SCREENING, {
    variables: { jobId: id },
    skip: !id || !showBiosecurity,
    fetchPolicy: "network-only",
  });
  const acceptance = acceptanceData?.jobAcceptanceScreening ?? null;
  const { data: kycData, loading: kycLoading, error: kycError, refetch: refetchKyc } = useQuery<{ jobKyc: JobKyc }>(GET_JOB_KYC, {
    variables: { jobId: id },
    skip: !id || !showBiosecurity,
    fetchPolicy: "network-only",
  });
  const kyc = kycData?.jobKyc ?? null;
  const { data: acceptanceRecordsData, error: acceptanceRecordsError, refetch: refetchAcceptanceRecords } = useQuery<{ jobScreeningAcceptances: ScreeningAcceptance[] }>(GET_JOB_SCREENING_ACCEPTANCES, {
    variables: { jobId: id },
    skip: !id || !showBiosecurity,
    fetchPolicy: "network-only",
  });
  const acceptanceRecords = acceptanceRecordsData?.jobScreeningAcceptances ?? [];
  const { data: freshnessData, error: freshnessError, refetch: refetchFreshness } = useQuery<{ jobScreeningFreshness: JobScreeningFreshness }>(GET_JOB_SCREENING_FRESHNESS, {
    variables: { jobId: id },
    skip: !id || !showBiosecurity,
    fetchPolicy: "network-only",
  });
  const freshnessWarning = screeningFreshnessWarning(freshnessData?.jobScreeningFreshness ?? null);
  // No email decided as the server's kycCustomerEmail does, from the loaded job: the jobEmail state reads "" until it loads.
  const kycQuery = { loading: kycLoading, error: kycError, noEmail: !!jobData && !(jobData.email ?? "").trim() };
  const queryErrorLines = screeningQueryErrorLines({ freshnessError, acceptancesError: acceptanceRecordsError });
  const [loadScreeningRun, { data: screeningRunData, loading: screeningRunLoading, error: screeningRunError }] =
    useLazyQuery<{ screeningRun: ScreeningRunDetail | null }>(GET_SCREENING_RUN, { fetchPolicy: "network-only" });
  const [loadRunBatch, { data: runBatchData, loading: runBatchLoading }] =
    useLazyQuery<{ screeningBatch: ScreeningBatch | null }>(GET_SCREENING_BATCH, { fetchPolicy: "network-only" });
  // Sequence text is fetched only when a run's details are opened, never with the list or the card.
  const [loadRunSequences, { data: runSequencesData }] =
    useLazyQuery<{ screeningRunSequences: ScreeningRunSequenceText[] }>(GET_SCREENING_RUN_SEQUENCES, { fetchPolicy: "network-only" });
  const [screeningRunModalOpen, setScreeningRunModalOpen] = useState(false);
  const [requestedRunId, setRequestedRunId] = useState<string | null>(null);
  const [withdrawFromCustomer] = useMutation(WITHDRAW_JOB_FROM_CUSTOMER);
  const [withdrawAcceptance] = useMutation(WITHDRAW_JOB_ACCEPTANCE);
  const [restoreJobVersion] = useMutation(RESTORE_JOB_VERSION);
  const [restoringVersion, setRestoringVersion] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  /**
   * Taking a job back so the lab can edit it again.
   *
   * Two shapes of the same intent. Both undo something the client can see, so
   * both state what is lost and require a reason — which is posted to the
   * client, and is the only account they get of why their job moved.
   */
  const [withdrawKind, setWithdrawKind] = useState<
    "customer" | "acceptance" | null
  >(null);

  const withdrawCopy = {
    customer: {
      title: "Withdraw this job from the client?",
      warning:
        "The workflow will be restored to the version the client was sent.\n\nEdits they saved but did not submit stay in the job history, but will no longer be the current version — they will see the workflow revert.",
      confirmLabel: "Withdraw from client",
    },
    acceptance: {
      title: "Withdraw the acceptance on this job?",
      warning:
        "The spec stops being agreed, so its Statement of Work cannot be sent or signed until you accept the job again.\n\nThe document itself is left alone — cancel it separately if it is not going ahead.",
      confirmLabel: "Withdraw acceptance",
    },
  } as const;

  const handleWithdraw = async (reason: string) => {
    if (!id || !withdrawKind) return;
    setWithdrawing(true);
    try {
      const input = { operationId: crypto.randomUUID(), jobId: id, reason };
      if (withdrawKind === "customer")
        await withdrawFromCustomer({ variables: { input } });
      else await withdrawAcceptance({ variables: { input } });
      await handleReviewSubmitted();
      setWithdrawKind(null);
    } catch (e: any) {
      window.alert(e?.message ?? "Could not withdraw the job.");
    } finally {
      setWithdrawing(false);
    }
  };

  const handleCloseJob = async () => {
    if (!id) return;
    const ok = window.confirm(
      "Close this job? It will be marked CLOSED and removed from the lab monitor. This action is meant for jobs that are fully wrapped up.",
    );
    if (!ok) return;
    try {
      await changeJobStateMutation({ variables: { ID: id, State: "CLOSED" } });
      await refreshJobPage();
    } catch (e) {
      console.error("Failed to close job:", e);
      window.alert(formatGqlError(e, "Could not close the job. Please try again."));
    }
  };

  const handleReopenJob = async () => {
    if (!id) return;
    // null when cancelled; an empty reason is fine.
    const note = window.prompt(
      "Reopen this job? It goes back to the state it was in before it was closed. Its Statement of Work, invoices and files stay exactly as they are.\n\nReason (optional):",
      "",
    );
    if (note === null) return;
    try {
      await reopenJobMutation({ variables: { jobId: id, note: note.trim() || null } });
      await refreshJobPage();
    } catch (e) {
      console.error("Failed to reopen job:", e);
      window.alert(formatGqlError(e, "Could not reopen the job. Please try again."));
    }
  };

  /**
   * Restore the version currently being viewed.
   *
   * Server-side, like the editor's copy: withdrawing a job from the customer
   * restores the same way, and the gate deciding who may write lives there.
   * No picker bookkeeping afterwards — the effect on `data.jobById` already
   * snaps the view to the newest row on every refetch.
   */
  const handleRestoreVersion = async () => {
    if (!id || viewingVersion == null) return;
    const label = jobVersionDisplayLabel(viewingVersion);
    if (
      !window.confirm(
        `Restore version ${label}? This becomes the current workflow, saved as a new version. Nothing already in the history is lost.`,
      )
    )
      return;
    setRestoringVersion(true);
    try {
      await restoreJobVersion({
        variables: {
          jobId: id,
          versionNumber: viewingVersion,
          note: `Restored version ${label}`,
        },
      });
      await refreshJobPage();
    } catch (e: any) {
      window.alert(e?.message ?? "Could not restore that version.");
    } finally {
      setRestoringVersion(false);
    }
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [sowModalOpen, setSowModalOpen] = useState(false);

  const handleOpenModal = () => {
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
  };

  const [refreshing, setRefreshing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const jobSectionRef = useRef<HTMLDivElement>(null);
  const sowSectionRef = useRef<HTMLDivElement>(null);
  const invoiceSectionRef = useRef<HTMLDivElement>(null);
  const commentsSectionRef = useRef<HTMLDivElement>(null);
  const handleTimelineNavigate = (section: TimelineSection) => {
    const refs: Record<
      TimelineSection,
      React.RefObject<HTMLDivElement | null>
    > = {
      job: jobSectionRef,
      sow: sowSectionRef,
      invoice: invoiceSectionRef,
      comments: commentsSectionRef,
    };
    refs[section]?.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  /** The job, its screening history, the newest run's card and the acceptance verdict, together. */
  const refreshScreeningSurfaces = async () => {
    await refetchJob();
    if (!showBiosecurity) return;
    await Promise.all([
      refetchScreeningRuns(),
      newestRunId ? refetchNewestRun() : Promise.resolve(),
      refetchAcceptance(),
      refetchKyc(),
      refetchAcceptanceRecords(),
      refetchFreshness(),
    ]);
  };

  const refreshJobPage = async () => {
    await Promise.all([
      // A job edit can change a flagged value or the customer's details, which turns a run stale.
      showBiosecurity ? refreshScreeningSurfaces() : refetchJob(),
      refetchSow(),
      refetchInvoices(),
      apolloClient.refetchQueries({
        include: [
          GET_SOW_EDITOR_STATE,
          GET_JOB_EQUIPMENT_BOOKING,
          GET_INVENTORY_AVAILABILITY,
          GET_JOB_BALANCE,
          GET_JOB_CHARGES,
          GET_JOB_PAYMENTS,
        ],
      }),
    ]);
  };

  const handleRerunHomologyScreening = async () => {
    if (!id) return;
    try {
      await rerunJobHomologyScreening({ variables: { jobId: id } });
    } catch (e) {
      window.alert(formatGqlError(e, "Could not run screening."));
    }
    // A dropped connection does not mean the run stopped (FINDINGS F2), so refresh either way.
    await refreshScreeningSurfaces();
  };

  const handleRunKyc = async () => {
    if (!id) return;
    try {
      await runJobKyc({ variables: { jobId: id } });
    } catch (e) {
      window.alert(formatGqlError(e, "Could not run KYC."));
    }
    await refreshScreeningSurfaces();
  };

  const mintCustomerVerificationUrl = async (): Promise<string> => {
    if (!id) throw new Error("No job to verify.");
    const result = await startJobCustomerVerification({ variables: { jobId: id } });
    const url: string | undefined = result.data?.startJobCustomerVerification?.url;
    if (!url) throw new Error("No verification link was returned.");
    return url;
  };

  const handleRefreshResults = async () => {
    if (!id) return;
    try {
      await refreshJobAclidScreening({ variables: { jobId: id } });
    } catch (e) {
      window.alert(formatGqlError(e, "Could not refresh results."));
    }
    await refreshScreeningSurfaces();
  };

  const handleOpenScreeningRun = async (runId: string) => {
    setRequestedRunId(runId);
    setScreeningRunModalOpen(true);
    void loadRunSequences({ variables: { runId } });
    const result = await loadScreeningRun({ variables: { id: runId } });
    const batchId = result.data?.screeningRun?.secureDna?.batchId;
    if (batchId) void loadRunBatch({ variables: { id: batchId } });
  };

  const handleHomologyDetails = () => {
    const batchId = jobData?.homologyScreening?.batchId;
    if (!batchId) return;
    setHomologyModalOpen(true);
    void loadScreeningBatch({ variables: { id: batchId } });
  };

  const handleReviewSubmitted = () => refreshJobPage();

  /**
   * "Generate SOW" on a job that has none creates it first, then opens the
   * editor on it — the editor edits an existing document and has nothing to
   * show until one exists. The mutation returns the existing SOW when there
   * already is one, so a double click is harmless.
   */
  const handleOpenSOWModal = async () => {
    if (!id) return;
    if (sowData) {
      setSowModalOpen(true);
      return;
    }

    setSowCreateError(null);
    setCreatingSow(true);
    try {
      await createSowForJob({
        variables: { jobId: id },
        refetchQueries: [
          { query: GET_JOB_BY_ID, variables: { id } },
          { query: GET_SOW_BY_JOB_ID, variables: { jobId: id } },
        ],
        awaitRefetchQueries: true,
      });
      setSowModalOpen(true);
    } catch (error: any) {
      setSowCreateError(
        error?.message ?? "Could not generate the Statement of Work.",
      );
    } finally {
      setCreatingSow(false);
    }
  };

  const handleCloseSOWModal = () => {
    setSowModalOpen(false);
    void refreshJobPage();
  };

  const getParameterFiles = () => getJobParameterFiles(workflows);

  // useEffect(() => {
  //     console.log(fetch('https://plasmapper.ca/api/features', {
  //         body: '{"sequence":"gacggatcgggagatctcccgatcccctatggtgcactctcagtacaatctgctctgatgccgcatagttaagccagtatctgctccctgcttgtgtgttggaggtcgctgagtagtgcgcgagcaaaatttaagctacaacaaggcaaggcttgaccgacaattgcatgaagaatctgcttagggttaggcgttttgcgctgcttcgcgatgtacgggccagatatacgcgttgacattgattattgactagttattaatagtaatcaattacggggtcattagttcatagcccatatatggagttccgcgttacataacttacggtaaatggcccgcctggctgaccgcccaacgacccccgcccattgacgtcaataatgacgtatgttcccatagtaacgccaatagggactttccattgacgtcaatgggtggagtatttacggtaaactgcccacttggcagtacatcaagtgtatcatatgccaagtacgccccctattgacgtcaatgacggtaaatggcccgcctggcattatgcccagtacatgaccttatgggactttcctacttggcagtacatctacgtattagtcatcgctattaccatggtgatgcggttttggcagtacatcaatgggcgtggatagcggtttgactcacggggatttccaagtctccaccccattgacgtcaatgggagtttgttttggcaccaaaatcaacgggactttccaaaatgtcgtaacaactccgccccattgacgcaaatgggcggtaggcgtgtacggtgggaggtctatataagcagagctctctggctaactagagaacccactgcttactggcttatcgaaattaatacgactcactatagggagacccaagctggctagcgtttaaacttaagcttggtaccgagctcggatccactagtccagtgtggtggaattctgcagatatccagcacagtggcggccgctcgagtctagagggcccgtttaaacccgctgatcagcctcgactgtgccttctagttgccagccatctgttgtttgcccctcccccgtgccttccttgaccctggaaggtgccactcccactgtcctttcctaataaaatgaggaaattgcatcgcattgtctgagtaggtgtcattctattctggggggtggggtggggcaggacagcaagggggaggattgggaagacaatagcaggcatgctggggatgcggtgggctctatggcttctgaggcggaaagaaccagctggggctctagggggtatccccacgcgccctgtagcggcgcattaagcgcggcgggtgtggtggttacgcgcagcgtgaccgctacacttgccagcgccctagcgcccgctcctttcgctttcttcccttcctttctcgccacgttcgccggctttccccgtcaagctctaaatcgggggctccctttagggttccgatttagtgctttacggcacctcgaccccaaaaaacttgattagggtgatggttcacgtagtgggccatcgccctgatagacggtttttcgccctttgacgttggagtccacgttctttaatagtggactcttgttccaaactggaacaacactcaaccctatctcggtctattcttttgatttataagggattttgccgatttcggcctattggttaaaaaatgagctgatttaacaaaaatttaacgcgaattaattctgtggaatgtgtgtcagttagggtgtggaaagtccccaggctccccagcaggcagaagtatgcaaagcatgcatctcaattagtcagcaaccaggtgtggaaagtccccaggctccccagcaggcagaagtatgcaaagcatgcatctcaattagtcagcaaccatagtcccgcccctaactccgcccatcccgcccctaactccgcccagttccgcccattctccgccccatggctgactaattttttttatttatgcagaggccgaggccgcctctgcctctgagctattccagaagtagtgaggaggcttttttggaggcctaggcttttgcaaaaagctcccgggagcttgtatatccattttcggatctgatcaagagacaggatgaggatcgtttcgcatgattgaacaagatggattgcacgcaggttctccggccgcttgggtggagaggctattcggctatgactgggcacaacagacaatcggctgctctgatgccgccgtgttccggctgtcagcgcaggggcgcccggttctttttgtcaagaccgacctgtccggtgccctgaatgaactgcaggacgaggcagcgcggctatcgtggctggccacgacgggcgttccttgcgcagctgtgctcgacgttgtcactgaagcgggaagggactggctgctattgggcgaagtgccggggcaggatctcctgtcatctcaccttgctcctgccgagaaagtatccatcatggctgatgcaatgcggcggctgcatacgcttgatccggctacctgcccattcgaccaccaagcgaaacatcgcatcgagcgagcacgtactcggatggaagccggtcttgtcgatcaggatgatctggacgaagagcatcaggggctcgcgccagccgaactgttcgccaggctcaaggcgcgcatgcccgacggcgaggatctcgtcgtgacccatggcgatgcctgcttgccgaatatcatggtggaaaatggccgcttttctggattcatcgactgtggccggctgggtgtggcggaccgctatcaggacatagcgttggctacccgtgatattgctgaagagcttggcggcgaatgggctgaccgcttcctcgtgctttacggtatcgccgctcccgattcgcagcgcatcgccttctatcgccttcttgacgagttcttctgagcgggactctggggttcgaaatgaccgaccaagcgacgcccaacctgccatcacgagatttcgattccaccgccgccttctatgaaaggttgggcttcggaatcgttttccgggacgccggctggatgatcctccagcgcggggatctcatgctggagttcttcgcccaccccaacttgtttattgcagcttataatggttacaaataaagcaatagcatcacaaatttcacaaataaagcatttttttcactgcattctagttgtggtttgtccaaactcatcaatgtatcttatcatgtctgtataccgtcgacctctagctagagcttggcgtaatcatggtcatagctgtttcctgtgtgaaattgttatccgctcacaattccacacaacatacgagccggaagcataaagtgtaaagcctggggtgcctaatgagtgagctaactcacattaattgcgttgcgctcactgcccgctttccagtcgggaaacctgtcgtgccagctgcattaatgaatcggccaacgcgcggggagaggcggtttgcgtattgggcgctcttccgcttcctcgctcactgactcgctgcgctcggtcgttcggctgcggcgagcggtatcagctcactcaaaggcggtaatacggttatccacagaatcaggggataacgcaggaaagaacatgtgagcaaaaggccagcaaaaggccaggaaccgtaaaaaggccgcgttgctggcgtttttccataggctccgcccccctgacgagcatcacaaaaatcgacgctcaagtcagaggtggcgaaacccgacaggactataaagataccaggcgtttccccctggaagctccctcgtgcgctctcctgttccgaccctgccgcttaccggatacctgtccgcctttctcccttcgggaagcgtggcgctttctcatagctcacgctgtaggtatctcagttcggtgtaggtcgttcgctccaagctgggctgtgtgcacgaaccccccgttcagcccgaccgctgcgccttatccggtaactatcgtcttgagtccaacccggtaagacacgacttatcgccactggcagcagccactggtaacaggattagcagagcgaggtatgtaggcggtgctacagagttcttgaagtggtggcctaactacggctacactagaagaacagtatttggtatctgcgctctgctgaagccagttaccttcggaaaaagagttggtagctcttgatccggcaaacaaaccaccgctggtagcggtttttttgtttgcaagcagcagattacgcgcagaaaaaaaggatctcaagaagatcctttgatcttttctacggggtctgacgctcagtggaacgaaaactcacgttaagggattttggtcatgagattatcaaaaaggatcttcacctagatccttttaaattaaaaatgaagttttaaatcaatctaaagtatatatgagtaaacttggtctgacagttaccaatgcttaatcagtgaggcacctatctcagcgatctgtctatttcgttcatccatagttgcctgactccccgtcgtgtagataactacgatacgggagggcttaccatctggccccagtgctgcaatgataccgcgagacccacgctcaccggctccagatttatcagcaataaaccagccagccggaagggccgagcgcagaagtggtcctgcaactttatccgcctccatccagtctattaattgttgccgggaagctagagtaagtagttcgccagttaatagtttgcgcaacgttgttgccattgctacaggcatcgtggtgtcacgctcgtcgtttggtatggcttcattcagctccggttcccaacgatcaaggcgagttacatgatcccccatgttgtgcaaaaaagcggttagctccttcggtcctccgatcgttgtcagaagtaagttggccgcagtgttatcactcatggttatggcagcactgcataattctcttactgtcatgccatccgtaagatgcttttctgtgactggtgagtactcaaccaagtcattctgagaatagtgtatgcggcgaccgagttgctcttgcccggcgtcaatacgggataataccgcgccacatagcagaactttaaaagtgctcatcattggaaaacgttcttcggggcgaaaactctcaaggatcttaccgctgttgagatccagttcgatgtaacccactcgtgcacccaactgatcttcagcatcttttactttcaccagcgtttctgggtgagcaaaaacaggaaggcaaaatgccgcaaaaaagggaataagggcgacacggaaatgttgaatactcatactcttcctttttcaatattattgaagcatttatcagggttattgtctcatgagcggatacatatttgaatgtatttagaaaaataaacaaataggggttccgcgcacatttccccgaaaagtgccacctgacgtc"}',
  //         headers: {
  //             Accept: 'application/json, text/plain, */*',
  //             'Origin': 'https://plasmapper.wishartlab.com',
  //             'Referer': 'https://plasmapper.wishartlab.com/',
  //             'Content-Type': 'application/json'
  //         },
  //         method: "POST"
  //     }))
  // })

  // Copy only: the pane's colour comes from jobStatusColor(), the one table
  // shared with the Statement of Work.
  const jobStatusText = (() => {
    switch (jobState) {
      case "CREATING":
        return "The job is currently being created.";
      case "SUBMITTED":
        return "The job was submitted to the DAMP lab and is awaiting review.";
      case "CHANGES_REQUESTED":
        return technicianCustomerActionCopy(jobData);
      case "ACCEPTED":
        return "The job was accepted by the DAMP Lab. The client will be asked to sign and return the SOW.";
      case "WAITING_FOR_SOW":
        return "The job is waiting on its Statement of Work before lab work can start.";
      case "QUEUED":
        return "The job is queued for lab work.";
      case "IN_PROGRESS":
        return "Lab work on this job is under way.";
      case "COMPLETE":
        return "Lab work on this job is finished. It can be invoiced and closed out.";
      case "REJECTED":
        return "The job was rejected by the DAMP Lab. The client will be asked to resubmit the job with changes.";
      case "CLOSED":
        return "This job has been closed out. It is no longer active in the lab monitor.";
      case "CANCELLED":
        return "The client cancelled this job. Any Statement of Work was cancelled with it, and it is no longer active in the lab monitor.";
      default:
        return "This job's state is not recognised.";
    }
  })();

  const handleExportJobJson = () => {
    if (!id || !jobData) return;
    const exportPayload = stripTypename({
      exportedAt: new Date().toISOString(),
      job: jobData,
      sow: sowFullData,
      invoices,
    });
    const displayId = (jobData as any)?.jobId ?? id;
    downloadJson(`DAMP-Job-${displayId}.json`, exportPayload);
  };

  // const workflowCard = (
  //     <Card>
  //         <CardContent>
  //             <Typography sx={{ fontSize: 12 }} color="text.secondary" align="left">{workflowName}</Typography>
  //             <Typography sx={{ fontSize: 12 }} color="text.secondary" align="left">{workflowState}</Typography>
  //             <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column', p: 1, m: 1 }}>
  //                 {
  //                     workflows.map((workflow: any) => {
  //                         return (
  //                             <WorkflowStepper workflow={transformGQLToWorkflow(workflow).nodes} key={workflow.id} />
  //                         )
  //                     })
  //                 }
  //             </Box>
  //         </CardContent>
  //     </Card>
  // );

  // Highlight what changed since the last version written by the other side,
  // unless the reader has picked a different pair from the history.
  const versions = (jobData as any)?.versions ?? [];
  const { current: currentVersion, baseline: baselineVersion } =
    selectedDiffPair(versions, viewingVersion, baselineVersionNumber);
  const graphDiff =
    currentVersion && baselineVersion && currentVersion !== baselineVersion
      ? diffJobGraphs(baselineVersion.workflows, currentVersion.workflows)
      : undefined;

  // Paging back shows that version's own graph; the newest one is the live job.
  //
  // Keyed off the same newest row the picker lands on. Keying it off the newest
  // *content* version instead would flip every accepted job to "historic" the
  // moment the default landed on its trailing event row, quietly swapping the
  // live graph for a snapshot that only happens to match it.
  const latest = latestVersion(versions);
  const isHistoricVersion =
    latest != null &&
    viewingVersion != null &&
    viewingVersion !== latest.versionNumber;

  // Whether accepting would bind the customer to edits they have never seen.
  // The three conditions this turns on are spelled out at hasUnseenStaffEdits.
  const customerHasNotSeenEdits = hasUnseenStaffEdits(versions);
  const cardWorkflows = isHistoricVersion
    ? overlayLiveSampleSheets(
        versionWorkflowsAsCards(currentVersion?.workflows, services ?? []),
        workflows,
      )
    : workflows;
  /** Presentation only; replaceSampleSheet re-checks the job's state server-side. */
  const canReplaceSampleSheets =
    !!jobData &&
    jobData.state !== "CLOSED" &&
    jobData.state !== "CANCELLED" &&
    jobData.state !== "REJECTED";

  const workflowCard = (
    <>
      {versions.length > 1 && (
        <Box sx={{ mb: 1.5 }}>
          <JobVersionHistory
            versions={versions}
            viewing={viewingVersion ?? latest?.versionNumber ?? 0}
            baseline={baselineVersion?.versionNumber ?? null}
            onViewingChange={(v) => {
              setViewingVersion(v);
              setBaselineVersionNumber(undefined);
            }}
            onBaselineChange={setBaselineVersionNumber}
            onRestore={
              canRevertVersions(jobData, true)
                ? handleRestoreVersion
                : undefined
            }
            restoring={restoringVersion}
          />
        </Box>
      )}
      <JobWorkflowCards
        workflows={cardWorkflows}
        fallbackName={workflowName}
        diff={graphDiff}
        currentVersion={currentVersion}
        baselineVersion={baselineVersion}
        sampleSheets={{
          jobId: id || "",
          canEdit: canReplaceSampleSheets,
          onChanged: refreshJobPage,
        }}
      />
    </>
  );

  const jobParties = jobPartyStatus(jobState);
  const sowParties = sowPartyStatus({
    currentStatus: sowStatus.current?.status,
    activeStatus:
      sowStatus.active?.status ?? sowStatus.sow?.activeVersion?.status,
  });
  const jobCustomerVersion = partyVersionLabel(
    latestCustomerVisibleJobVersion(versions),
  );
  const jobStaffVersion = partyVersionLabel(
    latestStaffVisibleJobVersion(versions),
  );
  const sowCustomerVersion = sowPartyVersionLabel(
    latestCustomerVisibleSowVersion(sowStatus.sow?.versions ?? []),
  );
  const sowStaffVersion = sowPartyVersionLabel(
    latestStaffVisibleSowVersion(sowStatus.sow?.versions ?? []),
  );
  const sowStatusPaneColor = chipStatusBackground(
    sowStatus.sow
      ? statusColor(sowStatus.active?.status ?? sowStatus.current?.status)
      : "default",
  );
  // Why no invoice version can be issued yet, or null when one can. The server
  // refuses anything but a countersigned SOW; while that state is still loading
  // the button stays blocked rather than offered and then refused.
  const invoiceBlocked = invoiceBlockedMessage(
    sowFullData
      ? {
          activeStatus: sowStatus.active?.status ?? null,
          versions: sowStatus.sow?.versions ?? [],
        }
      : null,
  );
  const issueBlockedReason =
    sowLoading || sowStatus.loading
      ? "Checking the Statement of Work…"
      : invoiceBlocked;
  const jobStatusPaneColor = chipStatusBackground(
    jobData ? jobStatusColor(jobState) : "default",
  );
  // Homology and KYC are the screenings with something behind them:
  // SecureDNA and Aclid run when staff press Screen and the job carries their verdicts.
  // The other three are placeholders.
  const aclid = jobData?.aclidScreening ?? null;
  // Until the runs query answers, the job's own fields stand in; once it has, no runs means not screened.
  const hasRuns = screeningRuns.length > 0;
  const runsLoaded = screeningRunsData !== undefined;
  const noRuns = runsLoaded && !hasRuns;
  const biosecurity = screeningsFromRun(jobData, newestRun, noRuns, kyc, kycQuery);
  // Homology's line names the provider that answered: SecureDNA's summary,
  // Aclid's regulatory verdict when it screened, and the SecureDNA-backup
  // sentence when Aclid did not answer.
  // With a run, the note reads from it: a refresh keeps the run current, while the job's stored
  // row can still say "Aclid screen still running". The job row is the fallback with no run.
  const { note: homologyNote } = newestRun
    ? staffHomologyNoteFromRun(newestRun)
    : staffHomologyNote(jobData?.homologyScreening, aclid);
  const homologyBatchId = jobData?.homologyScreening?.batchId as
    string | undefined;
  const homologyDetailsAvailable = homologyDetailsOpenable(homologyBatchId, noRuns);
  const homologyBusy = screeningBusy(
    jobData?.homologyScreening,
    rerunningScreening,
    Date.now(),
  );
  // The pane follows the Screen half alone; KYC has its own card.
  const pane = screenPaneView({
    run: newestRun,
    noRuns,
    acceptance,
    homologyStatus: biosecurity.HOMOLOGY,
    homologyNote,
  });
  // Scripted screening for screen recordings; page state only, gone on refresh.
  const biosecurityDemo = useBiosecurityDemo();
  const demoRun = biosecurityDemo.demo;
  const shownBiosecurity = demoRun ? demoScreenings(demoRun) : biosecurity;
  const demoPane = demoRun ? demoPaneText(demoRun) : null;
  const demoCustomer = demoCustomerVerified(demoRun);
  const demoLab = demoLabPassed(demoRun);
  const railBtnSx = {
    textTransform: "none" as const,
    width: "100%",
    justifyContent: "flex-start",
    whiteSpace: "nowrap" as const,
  };

  return (
    <div>
      <div style={{ textAlign: "left", padding: "5vh" }}>
        {/* The job's name, the submission line, and the commands that act
                    on it. Kept sticky, offset below the fixed black header and the
                    breadcrumb bar (both publish their heights as CSS vars — see
                    HeaderBar and AppBreadcrumbs) so this stays visible on scroll
                    instead of getting buried under a long job. */}
        <Box
          sx={{
            position: "sticky",
            top: "calc(var(--app-header-height, 64px) + var(--app-breadcrumb-height, 41px))",
            zIndex: 1050,
            bgcolor: "background.paper",
            pt: 1,
            pb: 1.5,
            mb: 1,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.5,
              mb: 1,
            }}
          >
            <Typography variant="h5" fontWeight="bold">
              {jobName}
            </Typography>
            <Box sx={{ flexGrow: 1 }} />
            <Button
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await refreshJobPage();
                } finally {
                  setRefreshing(false);
                }
              }}
              disabled={!id || refreshing}
              sx={{ textTransform: "none" }}
            >
              {refreshing ? "Refreshing…" : "Refresh Job"}
            </Button>
            <Button
              variant="outlined"
              onClick={handleExportJobJson}
              disabled={!jobData}
              sx={{ textTransform: "none" }}
            >
              Export job JSON
            </Button>
            <Button
              variant="outlined"
              startIcon={<HistoryIcon />}
              onClick={() => setHistoryOpen(true)}
              disabled={!id}
              sx={{ textTransform: "none" }}
            >
              History
            </Button>
            {jobState === "CLOSED" ? (
              // The server gates reopenJob on jobs:view-all; the button follows it.
              can(PERMISSIONS.JobsViewAll) && <Button
                variant="outlined"
                onClick={handleReopenJob}
                disabled={!jobData || reopeningJob}
                title="Return this closed job to the state it was in before it was closed"
                sx={{ textTransform: "none" }}
              >
                {reopeningJob ? "Reopening…" : "Reopen job"}
              </Button>
            ) : (
              <Button
                variant="outlined"
                color="warning"
                onClick={handleCloseJob}
                disabled={!jobData || jobState === "CANCELLED" || closingJob}
                sx={{ textTransform: "none" }}
              >
                {closingJob ? "Closing…" : "Close job"}
              </Button>
            )}
          </Box>
          <Typography sx={{ fontSize: 13 }}>
            {submissionLine(submitter, jobTime.slice(0, 16).replace("T", " "))}
          </Typography>
          {submitter.onBehalfOf && (
            <Typography sx={{ fontSize: 13, mt: 0.5 }}>
              {submitter.onBehalfOf}
            </Typography>
          )}
          {jobForPeople && (
            <JobPeopleLine
              primaryEmail={people.primary}
              memberEmails={people.members}
              canManage={isMember || Boolean(viewerProps?.isDamplabStaff)}
              onManage={() => setManagingPeople(true)}
            />
          )}
        </Box>
        {jobForPeople && (
          <JobDescription
            description={jobForPeople.description}
            canEdit={isMember || can(PERMISSIONS.JobsViewAll)}
            onSave={collaboration.saveDescription}
          />
        )}
        {collaboration.error && !managingPeople && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={collaboration.clearError}>{collaboration.error}</Alert>
        )}
        <ManageJobMembersDialog
          open={managingPeople}
          primaryEmail={people.primary}
          memberEmails={people.members}
          onAdd={collaboration.addMember}
          onRemove={collaboration.removeMember}
          onClose={() => { setManagingPeople(false); collaboration.clearError(); }}
          error={collaboration.error}
        />

        {sowCreateError && (
          <Box sx={{ mb: 2 }}>
            <Alert severity="error" onClose={() => setSowCreateError(null)}>
              {sowCreateError}
            </Alert>
          </Box>
        )}

        <div ref={jobSectionRef}>
          <ProcessCard
            title="Job"
            defaultExpanded={!isJobProcessSettled(jobState)}
            customerBadge={jobParties.customer}
            staffBadge={jobParties.staff}
            customerVersion={jobCustomerVersion}
            staffVersion={jobStaffVersion}
            statusPaneSx={{ bgcolor: jobStatusPaneColor }}
            statusPane={
              jobData ? (
                <StatusPaneHeader
                  status={jobStatusLabel(jobState)}
                  chips={
                    // partyVersionLabel returns '—' when the customer has seen
                    // nothing yet; a chip reading "—" is worse than no chip.
                    jobCustomerVersion === "—" ? undefined : (
                      <Chip
                        size="small"
                        label={jobCustomerVersion}
                        color={jobStatusColor(jobState)}
                      />
                    )
                  }
                  reference={
                    <>
                      <b>Job ID:</b> {jobData?.jobId ?? id}
                    </>
                  }
                  description={jobStatusText}
                />
              ) : (
                <StatusPaneHeader
                  status="Job not loaded"
                  description="This job could not be loaded. Check the ID or try again."
                />
              )
            }
            actions={
              <>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={
                    <AccountTreeIcon
                      sx={{ transform: "rotate(90deg) scaleY(-1)" }}
                    />
                  }
                  onClick={() => navigate(`/job_editor/${id}`)}
                  disabled={jobState === "CLOSED" || jobState === "CANCELLED"}
                  sx={railBtnSx}
                >
                  View/Edit Job
                </Button>
                {/* Reviewing is the Administrator's (reviewJob is @Roles(DamplabStaff)); a Technician is refused. */}
                {can(PERMISSIONS.CustomersManage) && (
                  <Button
                    variant="contained"
                    size="small"
                    color="error"
                    startIcon={<RateReviewIcon />}
                    onClick={handleOpenModal}
                    disabled={
                      !["SUBMITTED", "CHANGES_REQUESTED", "ACCEPTED"].includes(
                        jobState ?? "",
                      )
                    }
                    sx={railBtnSx}
                  >
                    Review Job
                  </Button>
                )}
                {/* The client asked for the editor. Granting it is an
                                ordinary review decision (Request edits), so this
                                only says a request is outstanding — it is cleared
                                by the next decision, whatever that decision is. */}
                {jobData?.editAccessRequestedAt && (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    icon={<EditNoteIcon />}
                    label="Client requested edit access"
                    sx={{ alignSelf: "stretch" }}
                  />
                )}
                {jobState === "CHANGES_REQUESTED" && (
                  <Button
                    variant="contained"
                    size="small"
                    color="warning"
                    startIcon={<UndoIcon />}
                    onClick={() => setWithdrawKind("customer")}
                    disabled={withdrawing}
                    sx={railBtnSx}
                  >
                    {withdrawing ? "Withdrawing…" : "Withdraw from customer"}
                  </Button>
                )}
                {jobState === "ACCEPTED" && (
                  <Button
                    variant="contained"
                    size="small"
                    color="warning"
                    startIcon={<UndoIcon />}
                    onClick={() => setWithdrawKind("acceptance")}
                    disabled={withdrawing}
                    sx={railBtnSx}
                  >
                    {withdrawing ? "Withdrawing…" : "Withdraw acceptance"}
                  </Button>
                )}
                {id ? (
                  <PDFDownloadLink
                    document={
                      <JobPDFDocument
                        jobId={id}
                        jobName={jobName}
                        jobUsername={jobUsername}
                        jobEmail={jobEmail}
                        jobInstitution={jobInstitution}
                        jobNotes={jobNotes}
                        jobTime={jobTime}
                        workflows={workflows}
                      />
                    }
                    fileName={`DAMP-Order-${id}.pdf`}
                    style={{ textDecoration: "none", width: "100%" }}
                  >
                    {({ loading }) => (
                      <Button
                        color="primary"
                        size="small"
                        variant="outlined"
                        startIcon={<PictureAsPdfIcon />}
                        sx={railBtnSx}
                      >
                        {loading ? "Loading document..." : "Download Summary"}
                      </Button>
                    )}
                  </PDFDownloadLink>
                ) : (
                  <Button
                    color="primary"
                    size="small"
                    variant="outlined"
                    startIcon={<PictureAsPdfIcon />}
                    disabled
                    sx={railBtnSx}
                  >
                    Download Summary
                  </Button>
                )}
              </>
            }
            details={
              <>
                {attachments.length > 0 && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                      Attachments
                    </Typography>
                    <List dense>
                      {attachments.map((att, idx) => (
                        <ListItem key={`${att.filename}-${idx}`} sx={{ pl: 0 }}>
                          <ListItemText
                            primary={
                              att.url ? (
                                <MuiLink
                                  href={att.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {att.filename}
                                </MuiLink>
                              ) : (
                                att.filename
                              )
                            }
                            secondary={
                              att.uploadedAt
                                ? new Date(att.uploadedAt).toLocaleString()
                                : undefined
                            }
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Box>
                )}
                <SampleSheetSection
                  jobId={id || ""}
                  slots={getSampleSheets(workflows)}
                  canEdit={canReplaceSampleSheets}
                  onChanged={refreshJobPage}
                />
                {getParameterFiles().length > 0 && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                      Parameter Files
                    </Typography>
                    <List dense>
                      {getParameterFiles().map((f, idx) => (
                        <ListItem
                          key={`${f.label}-${f.filename}-${idx}`}
                          sx={{ pl: 0 }}
                        >
                          <ListItemText
                            primary={
                              f.url ? (
                                <MuiLink
                                  href={f.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {f.filename}
                                </MuiLink>
                              ) : (
                                f.filename
                              )
                            }
                            secondary={f.label}
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Box>
                )}
                {attachments.length === 0 &&
                  getParameterFiles().length === 0 &&
                  cardWorkflows.length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                      No workflow details to show yet.
                    </Typography>
                  )}
                {workflowCard}
              </>
            }
          />
        </div>

        {showBiosecurity && (
        <ProcessCard
          title="Biosecurity"
          titleExtra={<ScreeningHistory runs={screeningRuns} onSelect={(runId) => void handleOpenScreeningRun(runId)} />}
          onStatusPaneClick={!demoRun && screeningRuns.length > 0 ? () => void handleOpenScreeningRun(screeningRuns[0].id) : undefined}
          customerBadge={demoCustomer ? "check" : null}
          staffBadge={demoLab ? "check" : null}
          customerLabel={demoCustomer ? DEMO_CUSTOMER_NAME : undefined}
          customerVersion={demoCustomer ? "Verified" : "—"}
          staffVersion={demoLab ? "Passed" : "—"}
          defaultDetailsOpen={Boolean(demoRun)}
          statusPaneSx={{
            bgcolor: chipStatusBackground(
              demoPane ? demoPane.color : pane.color,
            ),
          }}
          statusPane={
            <StatusPaneHeader
              status={demoPane ? demoPane.status : pane.status}
              description={demoPane ? demoPane.description : pane.description}
            >
              {/* A glance at the five, in card order. The labels live in
                                the details below; repeating them here would make the
                                collapsed card the same list twice. Homology opens the
                                SecureDNA batch; KYC only shows its status. */}
              <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mt: 1 }}>
                {BIOSECURITY_SCREENINGS.map((screening) => {
                  const statusLabel = biosecurityStatusLabel(
                    shownBiosecurity[screening.key],
                  );
                  const action =
                    screening.key === "HOMOLOGY" && homologyDetailsAvailable
                      ? {
                          label: "View homology screening details",
                          onClick: handleHomologyDetails,
                        }
                      : null;
                  const title = action
                    ? `${action.label} — ${statusLabel}`
                    : `${screening.label}: ${statusLabel}`;
                  const icon = (
                    <BiosecurityStatusIcon
                      status={shownBiosecurity[screening.key]}
                    />
                  );
                  return (
                    <Tooltip key={screening.key} title={title}>
                      {action ? (
                        <IconButton
                          size="small"
                          aria-label={action.label}
                          onClick={(e) => {
                            e.stopPropagation();
                            action.onClick();
                          }}
                          sx={{ p: 0.25 }}
                        >
                          {icon}
                        </IconButton>
                      ) : (
                        <Box sx={{ display: "flex" }}>{icon}</Box>
                      )}
                    </Tooltip>
                  );
                })}
              </Box>
              {!demoRun && freshnessWarning && (
                <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
                  {freshnessWarning}
                </Alert>
              )}
            </StatusPaneHeader>
          }
          actions={
            <>
              <Button
                variant="outlined"
                size="small"
                sx={railBtnSx}
                disabled={!id || homologyBusy}
                onClick={handleRerunHomologyScreening}
              >
                {screenButtonLabel(homologyBusy)}
              </Button>
              <Button
                variant="outlined"
                size="small"
                sx={railBtnSx}
                disabled={!id || runningKyc}
                onClick={handleRunKyc}
              >
                {kycButtonLabel(runningKyc)}
              </Button>
              {showRefreshResults(newestRun, kyc) && (
                <Button
                  variant="outlined"
                  size="small"
                  sx={railBtnSx}
                  disabled={!id}
                  onClick={handleRefreshResults}
                >
                  Refresh results
                </Button>
              )}
              <CopyVerificationLinkButton
                hasScreen={Boolean(aclid?.screenId)}
                mint={mintCustomerVerificationUrl}
                sx={railBtnSx}
              />
              <Button
                variant="outlined"
                size="small"
                sx={railBtnSx}
                onClick={() => setReportingOptionsOpen(true)}
              >
                Reporting options
              </Button>
              {/* Gone once a run starts, so the recording shows only the result. */}
              {!demoRun && (
                <Stack direction="row" spacing={1}>
                  <Button
                    variant="outlined"
                    size="small"
                    color="success"
                    sx={{ ...railBtnSx, justifyContent: "center", flex: 1 }}
                    onClick={() => biosecurityDemo.start("pass")}
                  >
                    Run demo pass
                  </Button>
                  <Button
                    variant="outlined"
                    size="small"
                    color="error"
                    sx={{ ...railBtnSx, justifyContent: "center", flex: 1 }}
                    onClick={() => biosecurityDemo.start("fail")}
                  >
                    Run demo fail
                  </Button>
                </Stack>
              )}
            </>
          }
          details={
            demoRun ? (
              <BiosecurityDemoStages demo={demoRun} />
            ) : (
              <>
                {queryErrorLines.map((line) => (
                  <Alert key={line} severity="warning" variant="outlined">
                    {line}
                  </Alert>
                ))}
                <ScreeningResults run={newestRun} kyc={kyc} kycQuery={kycQuery} />
                <ScreeningAcceptanceRecords records={acceptanceRecords} />
              </>
            )
          }
        />
        )}

        <div ref={sowSectionRef}>
          <ProcessCard
            title="Statement of Work"
            defaultExpanded={
              !isSowProcessSettled(
                sowStatus.active?.status ?? sowStatus.current?.status,
              )
            }
            customerBadge={sowParties.customer}
            staffBadge={sowParties.staff}
            customerVersion={sowCustomerVersion}
            staffVersion={sowStaffVersion}
            statusPaneSx={{ bgcolor: sowStatusPaneColor }}
            statusPane={
              <SowStatusSummary
                sow={sowStatus.sow}
                active={sowStatus.active}
                current={sowStatus.current}
                hasUnsentDraft={sowStatus.hasUnsentDraft}
              />
            }
            actions={
              <>
                <Button
                  color={sowData ? "primary" : "secondary"}
                  variant="contained"
                  size="small"
                  startIcon={<DescriptionIcon />}
                  onClick={handleOpenSOWModal}
                  disabled={
                    !jobData || creatingSow || sowStatus.outWithCustomer
                  }
                  sx={railBtnSx}
                >
                  {creatingSow
                    ? "Generating…"
                    : sowData
                      ? "Manage SOW"
                      : "Generate SOW"}
                </Button>
                {sowStatus.outWithCustomer && (
                  <Button
                    variant="contained"
                    size="small"
                    color="warning"
                    startIcon={<UndoIcon />}
                    onClick={sowStatus.requestWithdraw}
                    disabled={sowStatus.busy}
                    sx={railBtnSx}
                  >
                    Withdraw from client
                  </Button>
                )}
                {sowStatus.everIssued && !sowStatus.alreadyCancelled && (
                  <Button
                    variant="contained"
                    size="small"
                    color="error"
                    startIcon={<CancelIcon />}
                    onClick={sowStatus.requestCancel}
                    disabled={sowStatus.busy}
                    sx={railBtnSx}
                  >
                    Cancel SOW
                  </Button>
                )}
                {sowStatus.sow && sowStatus.forPdf && (
                  <SowPdfDownloadButton
                    sowNumber={sowStatus.sow.sowNumber}
                    version={sowStatus.forPdf}
                    button={(label, loading) => (
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<PictureAsPdfIcon />}
                        disabled={loading}
                        sx={railBtnSx}
                      >
                        {label}
                      </Button>
                    )}
                  />
                )}
              </>
            }
            details={
              sowStatus.sow ? (
                <SowStatusDetails
                  repair={sowStatus.repair}
                  missingFields={sowStatus.missingFields}
                  active={sowStatus.active}
                />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No Statement of Work has been generated for this job yet.
                </Typography>
              )
            }
          />
        </div>

        {/* Read-only for staff, plus the pause switch when they hold
                    billing:view. Booking is the customer's act; confirming usage
                    stays on the Inventory schedule. */}
        <JobEquipmentBookingPanel jobId={id || ""} staffView />

        <div ref={invoiceSectionRef}>
          <InvoicePanel
            jobId={id || ""}
            jobDisplayId={jobData?.jobId ?? null}
            jobName={jobName}
            customerCategory={jobData?.customerCategory ?? null}
            sow={sowFullData}
            staffView
            issueBlockedReason={issueBlockedReason}
            documentStale={!!sowFullData?.documentStale}
            onChanged={refreshJobPage}
          />
        </div>

        {/* Payments belong to the job; every invoice version restates them. */}
        <JobPaymentsPanel jobId={id || ""} staffView />

        <ResultsPanel jobDisplayId={jobData?.jobId ?? null} />

        <div ref={commentsSectionRef}>
          <CommentsSection
            jobId={id || ""}
            currentUser={{
              email:
                userContext.userProps?.idTokenParsed?.email ??
                "technician@bu.edu",
              isStaff: true,
            }}
          />
        </div>

        {sowStatus.dialog}
        {withdrawKind && (
          <ReasonDialog
            open
            title={withdrawCopy[withdrawKind].title}
            warning={withdrawCopy[withdrawKind].warning}
            confirmLabel={withdrawCopy[withdrawKind].confirmLabel}
            busy={withdrawing}
            onCancel={() => setWithdrawKind(null)}
            onConfirm={handleWithdraw}
          />
        )}
        <JobFeedbackModal
          open={modalOpen}
          onClose={handleCloseModal}
          onSubmitted={handleReviewSubmitted}
          id={id}
          jobName={jobName}
          jobUsername={jobUsername}
          jobEmail={jobEmail}
          jobInstitution={jobInstitution}
          jobTime={jobTime}
          jobState={jobState}
          customerHasNotSeenEdits={customerHasNotSeenEdits}
        />
        <ScreeningBatchDetailsModal
          open={homologyModalOpen}
          batch={screeningBatchData?.screeningBatch ?? null}
          loading={screeningBatchLoading}
          error={
            screeningBatchError
              ? formatGqlError(
                  screeningBatchError,
                  "Could not load homology screening details.",
                )
              : null
          }
          onClose={() => setHomologyModalOpen(false)}
        />
        <ReportingOptionsDialog
          open={reportingOptionsOpen}
          onClose={() => setReportingOptionsOpen(false)}
        />
        <ScreeningRunDetailsModal
          open={screeningRunModalOpen}
          run={screeningRunData?.screeningRun?.id === requestedRunId ? (screeningRunData?.screeningRun ?? null) : null}
          loading={screeningRunIsLoading({ loading: screeningRunLoading, hasError: !!screeningRunError, data: screeningRunData, requestedId: requestedRunId })}
          error={screeningRunError ? formatGqlError(screeningRunError, "Could not load the screening run.") : null}
          batch={runBatchData?.screeningBatch ?? null}
          batchLoading={runBatchLoading}
          sequenceTexts={(runSequencesData?.screeningRunSequences ?? []).filter((t) => t.runId === requestedRunId)}
          onClose={() => setScreeningRunModalOpen(false)}
        />
        <SowEditorModal
          open={sowModalOpen}
          onClose={handleCloseSOWModal}
          jobId={id ?? ""}
          jobName={jobData?.name}
        />
        {id && (
          <JobActivityTimeline
            jobId={id}
            open={historyOpen}
            onClose={() => setHistoryOpen(false)}
            onNavigate={handleTimelineNavigate}
          />
        )}
      </div>
    </div>
  );
}
