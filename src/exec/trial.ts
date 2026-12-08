export {
  buildComparisonRecord,
  buildTrialBaseValidation,
  classifyReporterFailure,
  extractPlanRepoPaths,
  updateObjectiveMetrics,
  type AgentComparisonRecord,
  type AgentTrialRecord,
  type TrialAgentPair,
  type TrialBaseValidation,
  type TrialSubjectiveRating,
} from "./trial-core.js";
export {
  comparisonDir,
  comparisonPath,
  isComparisonId,
  legacyComparisonDir,
  legacyTrialRecordDir,
  newComparisonId,
  resolveComparisonPath,
  trialRecordDir,
} from "./trial-layout.js";
export { registerExecTrialCommands } from "./trial-commands.js";
