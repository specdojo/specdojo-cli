<script setup lang="ts">
// 型・標準・ガイドのページの status と、その意味の説明へのリンク（PJR-N351）。
// status の無いページでは何も出さない。
import { computed } from "vue";
import { useData, withBase } from "vitepress";
import { docStatusLabels, type DocStatus } from "./doc-status-view";

const { page } = useData();
const docStatus = computed(() => (page.value as { docStatus?: DocStatus }).docStatus);
const labels = computed(() => docStatusLabels(docStatus.value?.locale ?? "ja"));
const meaningHref = computed(() => {
  const href = docStatus.value?.meaningHref;
  if (href === undefined) return undefined;
  return href.startsWith("/") ? withBase(href) : href;
});
</script>

<template>
  <aside
    v-if="docStatus"
    :key="page.relativePath"
    class="doc-status"
    :data-status="docStatus.status"
  >
    <strong>status</strong>
    <code class="doc-status__value">{{ docStatus.status }}</code>
    <span class="doc-status__summary">{{ labels.summaries[docStatus.status] }}</span>
    <a v-if="meaningHref !== undefined" class="doc-status__link" :href="meaningHref">{{
      labels.meaningLink
    }}</a>
  </aside>
</template>

<style scoped>
.doc-status {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  align-items: center;
  margin: 0 0 1rem;
  border-left: 4px solid var(--vp-c-brand-1);
  border-radius: 4px;
  padding: 0.5rem 0.8rem;
  background: var(--vp-c-bg-soft);
  font-size: 0.9em;
}

.doc-status[data-status="draft"] {
  border-left-color: var(--vp-c-warning-1);
}

.doc-status[data-status="deprecated"] {
  border-left-color: var(--vp-c-danger-1);
}

.doc-status__summary {
  color: var(--vp-c-text-2);
}

/* doc-before スロットは .vp-doc の外にあるため、本文のリンクと同じ見た目に合わせる。 */
.doc-status__link {
  font-weight: 500;
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.doc-status__link:hover {
  color: var(--vp-c-brand-2);
}
</style>
