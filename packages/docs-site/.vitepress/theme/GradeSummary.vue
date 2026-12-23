<script setup lang="ts">
// grade の要約。指摘があるときは折りたたみの見出しにし、開くと指摘の一覧を出す（PJR-GDS0）。
// 指摘の文は補間で文字としてだけ描く（v-html を使わない）。目次に混ざらないよう、見出しの要素も使わない。
import { computed } from "vue";
import { useData } from "vitepress";
import {
  decodeGradeSummary,
  gradeFindingLocationText,
  gradeSummaryLabels,
} from "./grade-summary-view";

const { page } = useData();
const grade = computed(() =>
  decodeGradeSummary((page.value as { gradeSummary?: unknown }).gradeSummary),
);
const labels = computed(() => gradeSummaryLabels(grade.value?.locale ?? "ja"));
const hasFindings = computed(() => (grade.value?.findings.length ?? 0) > 0);
const hasDetails = computed(() => hasFindings.value || grade.value?.recheck !== undefined);
</script>

<template>
  <component
    :is="hasDetails ? 'details' : 'aside'"
    v-if="grade"
    :key="page.relativePath"
    class="grade-summary"
    :data-verdict="grade.verdict"
  >
    <component :is="hasDetails ? 'summary' : 'div'" class="grade-summary__head">
      <strong>grade</strong>
      <span
        ><code>{{ grade.verdict }}</code></span
      >
      <span
        >score <code>{{ grade.score }}</code></span
      >
      <span
        >findings <code>{{ grade.findingCount }}</code></span
      >
      <span class="grade-summary__meta">{{ grade.gradedAt }} / {{ grade.gradedBy }}</span>
      <span v-if="grade.changedAfterGrading" class="grade-summary__changed">{{
        labels.changed
      }}</span>
      <span v-if="grade.recheck" class="grade-summary__changed"
        >{{ labels.recheck }} {{ grade.recheck.viewpoints.length }}</span
      >
    </component>
    <div v-if="grade.recheck" class="grade-summary__recheck">
      <div>{{ labels.recheck }}: {{ grade.recheck.viewpoints.join(", ") }}</div>
      <code>{{ grade.recheck.command }}</code>
    </div>
    <ul v-if="hasFindings" class="grade-summary__findings">
      <li
        v-for="(finding, index) in grade.findings"
        :key="index"
        class="grade-summary__finding"
        :data-severity="finding.severity"
      >
        <div class="grade-summary__finding-head">
          <strong class="grade-summary__severity">{{ finding.severity }}</strong>
          <span v-if="finding.line !== undefined">{{ labels.line }} {{ finding.line }}</span>
          <span v-if="finding.isGone" class="grade-summary__changed">{{ labels.gone }}</span>
          <code v-if="finding.rule">{{ finding.rule }}</code>
        </div>
        <div v-if="gradeFindingLocationText(finding, labels)" class="grade-summary__anchor">
          {{ gradeFindingLocationText(finding, labels) }}
        </div>
        <div class="grade-summary__message">{{ finding.message }}</div>
      </li>
    </ul>
  </component>
</template>

<style scoped>
.grade-summary {
  margin: 0 0 1rem;
  border-left: 4px solid var(--vp-c-brand-1);
  border-radius: 4px;
  padding: 0.6rem 0.8rem;
  background: var(--vp-c-bg-soft);
}

.grade-summary[data-verdict="fail"] {
  border-left-color: var(--vp-c-danger-1);
}

.grade-summary[data-verdict="needs-work"] {
  border-left-color: var(--vp-c-warning-1);
}

.grade-summary__head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  align-items: center;
}

summary.grade-summary__head {
  cursor: pointer;
  list-style: none;
}

summary.grade-summary__head::-webkit-details-marker {
  display: none;
}

/* flex にすると既定の三角が消えるため、開閉の印を描く。 */
summary.grade-summary__head::before {
  content: "";
  border-top: 0.3em solid transparent;
  border-bottom: 0.3em solid transparent;
  border-left: 0.45em solid var(--vp-c-text-2);
}

.grade-summary[open] > summary.grade-summary__head::before {
  transform: rotate(90deg);
}

summary.grade-summary__head:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.grade-summary__meta {
  color: var(--vp-c-text-2);
  font-size: 0.85em;
}

.grade-summary__changed {
  color: var(--vp-c-warning-1);
  font-size: 0.85em;
  font-weight: 600;
}

.grade-summary__recheck {
  margin: 0.6rem 0 0;
  font-size: 0.9em;
  overflow-wrap: anywhere;
}

.grade-summary__findings {
  margin: 0.6rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.9em;
}

.grade-summary__finding {
  border-top: 1px solid var(--vp-c-divider);
  padding: 0.6rem 0;
  overflow-wrap: anywhere;
}

.grade-summary__finding:last-child {
  padding-bottom: 0;
}

.grade-summary__finding-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  align-items: center;
}

.grade-summary__finding[data-severity="blocker"] .grade-summary__severity,
.grade-summary__finding[data-severity="major"] .grade-summary__severity {
  color: var(--vp-c-danger-1);
}

.grade-summary__finding[data-severity="minor"] .grade-summary__severity {
  color: var(--vp-c-warning-1);
}

.grade-summary__anchor {
  color: var(--vp-c-text-2);
}

.grade-summary__message {
  white-space: pre-line;
}
</style>
