<template>
  <section class="orders-module" aria-label="订单">
    <header class="page-head">
      <div class="page-head-copy">
        <p class="kicker">ORDERS · 订单</p>
        <h1>订单</h1>
        <p class="page-note">订单、合同、印章与询盘统一在这里管理，按交易阶段推进。</p>
      </div>
      <div class="head-actions" :class="{ 'with-seal-action': tab === 'seal' }">
        <HeaderFilters :key="tab"><div ref="filterTarget" /></HeaderFilters>
        <button type="button" class="btn ghost" @click="$emit('go-module', 'market')">从交易广场发起询盘</button>
        <div v-if="tab === 'seal'" ref="sealActionTarget" />
      </div>
    </header>

    <PortalTabs :model-value="tab" :items="tabs" label="订单分类" @update:model-value="switchTab" />

    <div class="od-pane">
      <KeepAlive :max="6">
        <!-- 印章：独立的印章台账，保留全部上传/审核/启停逻辑 -->
        <SealPanel v-if="tab === 'seal'" key="seal" :filter-target="filterTarget" :action-target="sealActionTarget" />
        <!-- 订单 / 合同 / 询盘：与顶栏会话抽屉共用 Cooperation 的全部买方视角操作，聚焦参数由 URL 带入 -->
        <Cooperation v-else key="cooperation" embedded :model-value="true" :initial-tab="tab" :focus-tab="focusTab" :focus-id="focusId" :filter-target="filterTarget"
                     @clear-focus="$emit('clear-focus')" @update:tab="syncTab" />
      </KeepAlive>
    </div>
  </section>
</template>
<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import HeaderFilters from '../../components/HeaderFilters.vue'
import PortalTabs from '../../components/PortalTabs.vue'
import Cooperation from './Cooperation.vue'

const SealPanel = defineAsyncComponent(() => import('./SealPanel.vue'))

const props = defineProps({ initialTab: { type: String, default: 'order' }, focusId: { type: [String, Number], default: '' } })
const emit = defineEmits(['go-module', 'clear-focus', 'switch-tab'])
const filterTarget = ref(null)
const sealActionTarget = ref(null)
// 页签顺序对齐原型：订单 / 合同 / 印章 / 询盘；询盘是交易链路里最靠后的动作。
const tabs = [
  { value: 'order', label: '订单' },
  { value: 'contract', label: '合同' },
  { value: 'seal', label: '印章' },
  { value: 'inquiry', label: '询盘' },
]
const tab = computed(() => tabs.some(item => item.value === props.initialTab) ? props.initialTab : 'order')
// 外部带上 focusId 时定位对应记录；Trade Tab 内部定位完会发 clear-focus，让 URL 去掉过期主键。
const focusId = computed(() => props.focusId || '')
const focusTab = computed(() => focusId.value ? tab.value : '')
function switchTab(value) {
  if (value === tab.value) return
  emit('switch-tab', value)
}
function syncTab(value) {
  if (value !== tab.value) emit('switch-tab', value)
}
</script>
<style scoped>
.kicker { margin: 0 0 8px; color: var(--brand2); font-size: 11.5px; font-weight: 600; letter-spacing: .18em; }
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 26px; flex-wrap: wrap; margin-bottom: 20px; }
.page-head h1 { margin: 0; font: 600 clamp(26px, 2.6vw, 34px)/1.25 var(--serif); letter-spacing: .02em; }
.page-note { margin: 9px 0 0; max-width: 640px; color: var(--ink-2); font-size: 13.5px; line-height: 1.8; }
.head-actions { display: flex; align-items: flex-end; justify-content: flex-end; flex-wrap: wrap; gap: 8px; min-width: 0; max-width: 100%; margin-left: auto; }
.orders-module .page-head > .head-actions.with-seal-action { display: flex; --filter-side-space: 44px; }
.head-actions :deep(.filter-bar) { margin: 0; }
.od-pane { padding-top: 20px; min-width: 0; }
@media (max-width: 880px) {
  .page-head { flex-direction: column; align-items: flex-start; gap: 16px; }
}
</style>
