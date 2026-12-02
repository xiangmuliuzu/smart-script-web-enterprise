<template>
  <div class="header-filters">
    <FilterToggle ref="toggleButton" :expanded="open" :controls="fieldsId" @click="open = !open" />
    <div :id="fieldsId" class="filter-reveal" :class="{ open }" :inert="!open" @keydown.esc.stop.prevent="close">
      <div class="filter-clip"><div class="filter-fields"><slot /></div></div>
    </div>
  </div>
</template>

<script setup>
import { ref, useId } from 'vue'
import FilterToggle from './FilterToggle.vue'

const props = defineProps({ defaultOpen: Boolean })
const open = ref(props.defaultOpen)
const fieldsId = useId()
const toggleButton = ref(null)
function close() {
  open.value = false
  toggleButton.value?.$el.focus()
}
</script>

<style scoped>
.header-filters { display: flex; justify-content: flex-end; align-items: flex-end; width: max-content; max-width: 100%; }
.filter-reveal { display: grid; grid-template-columns: 0fr; grid-template-rows: 0fr; min-width: 0; opacity: 0; transition: grid-template-columns .24s ease, grid-template-rows .24s ease, opacity .18s ease; }
.filter-reveal.open { grid-template-columns: 1fr; grid-template-rows: 1fr; opacity: 1; }
.filter-clip { overflow: hidden; min-width: 0; min-height: 0; }
.filter-fields {
  box-sizing: border-box;
  width: max-content;
  max-width: max(0px, calc(100cqw - var(--filter-side-space, 44px)));
  padding: 2px 2px 2px 10px;
}
.filter-fields :deep(:is(input, select)) { min-width: 0; max-width: 100%; }
@media (prefers-reduced-motion: reduce) { .filter-reveal { transition: none; } }
</style>
