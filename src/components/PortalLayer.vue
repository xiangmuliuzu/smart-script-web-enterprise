<template>
  <!-- inline：整页模块内嵌渲染，不要抽屉/弹窗外壳，只保留内容区与可选页签。 -->
  <section v-if="inline" class="portal-inline" :class="{ 'portal-inline-wide': wide }">
    <slot name="tabs" />
    <slot />
  </section>
  <el-dialog v-else-if="modal" :model-value="modelValue" :title="title" :width="size || (big ? 'min(1040px, 94vw)' : 'min(860px, 92vw)')" class="portal-modal" :class="{ 'portal-modal-big': big }" align-center destroy-on-close :close-on-click-modal="false" :before-close="beforeClose" @update:model-value="$emit('update:modelValue', $event)">
    <slot />
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </el-dialog>
  <el-drawer v-else :model-value="modelValue" :title="title" direction="rtl" :size="size || (wide ? 'min(780px, 96vw)' : 'min(430px, 94vw)')" class="portal-drawer" destroy-on-close :before-close="beforeClose" @update:model-value="$emit('update:modelValue', $event)">
    <template v-if="$slots.header" #header="headerProps"><slot name="header" v-bind="headerProps" /></template>
    <slot />
  </el-drawer>
</template>
<script setup>
defineProps({ modelValue: Boolean, title: String, modal: Boolean, big: Boolean, wide: Boolean, inline: Boolean, size: String, beforeClose: Function })
defineEmits(['update:modelValue'])
</script>
<style>
.portal-inline { min-width: 0; }
.portal-inline .panel-content { padding: 0; }
.portal-drawer, .portal-modal { background: var(--surface, #fff); color: var(--ink, #171e26); font-family: var(--sans); border-radius: 0; }
.portal-drawer { border-left: 1px solid var(--line, #dee5ea); }
.portal-drawer .el-drawer__header { margin: 0; padding: 17px 20px; min-height: 56px; border-bottom: 1px solid var(--line, #dee5ea); }
.portal-drawer .el-drawer__title, .portal-modal .el-dialog__title { font: 600 16px var(--serif); color: var(--ink, #171e26); }
.portal-drawer .el-drawer__body { padding: 0; scrollbar-width: thin; }
.portal-drawer .panel-content { padding: 20px; }
.portal-modal { display: flex; flex-direction: column; max-height: 88vh; padding: 0; border: 1px solid var(--line, #dee5ea); }
.portal-modal .el-dialog__header { padding: 17px 54px 17px 22px; background: #fff; border-bottom: 1px solid var(--line, #dee5ea); }
.portal-modal .el-dialog__headerbtn { top: 0; height: 56px; }
.portal-modal .el-dialog__body { min-height: 0; overflow-y: auto; padding: 22px; color: var(--ink-2, #37434e); font-size: 13.5px; }
.portal-modal-big { height: min(780px, 88vh); }
.portal-modal-big .el-dialog__body { flex: 1; padding: 24px 26px; }
</style>
