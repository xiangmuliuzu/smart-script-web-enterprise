<template>
  <div class="workbench-shell">
    <KeepAlive :max="6">
      <!-- 采购工作台：概览、深青蓝横幅、真实指标与全宽作品采购 -->
      <DeskPanel v-if="module === 'desk'" key="desk" ref="deskPanel" @open-work="$emit('open-work', $event)" @open-messages="$emit('open-messages', $event)" @go-module="goModule" />

      <!-- 交易广场：热门榜 / 全部作品 -->
      <TradeMarketPanel v-else-if="module === 'market'" key="market" :board="marketBoard" @switch-board="switchMarketBoard" @inquiry-created="$emit('inquiry-created', $event)" />

      <!-- 订单：订单 / 合同 / 印章 / 询盘 四分类整页 -->
      <OrdersPanel v-else-if="module === 'orders'" key="orders" :initial-tab="ordersTab" :focus-id="focusId" @go-module="goModule"
                   @switch-tab="switchOrdersTab" @clear-focus="$emit('clear-focus')" />
    </KeepAlive>

    <!-- 版权：整页嵌入版权交割 / 版权材料 -->
    <section v-show="module === 'copyright'" class="copyright-module" aria-label="版权资产">
      <header class="page-head">
        <div class="page-head-copy">
          <p class="kicker">COPYRIGHT · 版权</p>
          <h1>版权资产</h1>
          <p class="page-note">查看已采购作品的版权登记、电子证书与交割记录。</p>
        </div>
        <div class="head-actions">
          <HeaderFilters><div ref="copyrightFilters" /></HeaderFilters>
          <button type="button" class="btn ghost" @click="goModule('orders', 'contract')">查看授权合同</button>
        </div>
      </header>
      <KeepAlive :max="6">
        <CopyrightPanel v-if="module === 'copyright'" key="copyright" ref="copyrightPanel" :filter-target="copyrightFilters" />
      </KeepAlive>
    </section>
  </div>
</template>
<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import HeaderFilters from '../components/HeaderFilters.vue'
import DeskPanel from './panels/DeskPanel.vue'

const TradeMarketPanel = defineAsyncComponent(() => import('./panels/TradeMarketPanel.vue'))
const OrdersPanel = defineAsyncComponent(() => import('./panels/OrdersPanel.vue'))
const CopyrightPanel = defineAsyncComponent(() => import('./panels/CopyrightPanel.vue'))

defineEmits(['open-work', 'open-messages', 'inquiry-created', 'clear-focus'])
const route = useRoute()
const router = useRouter()
const copyrightFilters = ref(null)
const copyrightPanel = ref(null)
const deskPanel = ref(null)
defineExpose({ load: () => deskPanel.value?.load() })
const MODULES = ['desk', 'market', 'copyright', 'orders']
// 四个整页模块全部由 URL 驱动：刷新不丢位置、浏览器回退可还原。
const module = computed(() => {
  const value = String(route.query.module || 'desk')
  return MODULES.includes(value) ? value : 'desk'
})
const focusId = computed(() => String(route.query.focusId || ''))
const marketBoard = computed(() => route.query.tab === 'all' ? 'all' : 'hot')
const ordersTab = computed(() => ['order', 'contract', 'seal', 'inquiry'].includes(String(route.query.tab || '')) ? String(route.query.tab) : 'order')
watch([module, copyrightPanel, () => route.query.deliveryOrderId], ([currentModule, panel, orderId]) => {
  if (currentModule === 'copyright' && panel && typeof orderId === 'string' && orderId) panel.openDeliveryByOrder(orderId)
}, { flush: 'post' })
function goModule(next, tab = '') {
  if (next === module.value && String(route.query.tab || '') === tab && !route.query.focusId) return
  const query = { module: next }
  if (tab) query.tab = tab
  router.push({ path: '/dashboard', query })
}
function switchMarketBoard(next) {
  const query = { module: 'market' }
  if (next === 'all') query.tab = 'all'
  router.replace({ path: '/dashboard', query })
}
function switchOrdersTab(next) {
  const query = { module: 'orders', tab: next }
  router.replace({ path: '/dashboard', query })
}
</script>
<style scoped>
.workbench-shell { max-width: 1240px; margin: 0 auto; padding: 34px 38px 90px; container-type: inline-size; }
.kicker { margin: 0 0 8px; color: var(--brand2); font-size: 11.5px; font-weight: 600; letter-spacing: .18em; }
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 26px; flex-wrap: wrap; margin-bottom: 22px; }
.page-head h1 { margin: 0; font: 600 clamp(26px, 2.6vw, 34px)/1.25 var(--serif); letter-spacing: .02em; }
.page-note { margin: 9px 0 0; max-width: 640px; color: var(--ink-2); font-size: 13.5px; line-height: 1.8; }
.head-actions { display: flex; align-items: flex-end; justify-content: flex-end; flex-wrap: wrap; gap: 8px; min-width: 0; max-width: 100%; margin-left: auto; }
.copyright-module { min-width: 0; }
@media (max-width: 1180px) {
  .workbench-shell { padding: 30px 26px 80px; }
}
@media (max-width: 880px) {
  .workbench-shell { padding: 26px 18px 70px; }
  .page-head { flex-direction: column; align-items: flex-start; gap: 16px; }
}
@media (max-width: 640px) {
  .workbench-shell { padding: 22px 14px 60px; }
}
</style>
