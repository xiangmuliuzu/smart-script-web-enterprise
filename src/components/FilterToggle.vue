<template>
  <button type="button" class="filter-toggle" :class="{ vertical }" aria-label="筛选 / 搜索" :aria-expanded="expanded" :aria-controls="controls">
    <span aria-hidden="true" />
  </button>
</template>

<script setup>
defineProps({ expanded: Boolean, controls: String, vertical: Boolean })
</script>

<style scoped>
.filter-toggle { display: grid; place-items: center; flex: none; width: var(--page-action-height, 34px); height: var(--page-action-height, 34px); padding: 0; border: 1px solid var(--line-2); border-radius: var(--r); background: var(--surface); color: var(--brand); }
.filter-toggle:hover { background: var(--brandsoft); }
.filter-toggle span { width: 7px; height: 7px; border: solid currentColor; border-width: 0 0 1.5px 1.5px; transform: rotate(45deg); transition: transform 240ms ease; }
.filter-toggle[aria-expanded='true'] span { transform: rotate(225deg); }
.filter-toggle.vertical span { transform: rotate(-45deg); }
.filter-toggle.vertical[aria-expanded='true'] span { transform: rotate(135deg); }
@media (prefers-reduced-motion: reduce) { .filter-toggle span { transition: none; } }
</style>
