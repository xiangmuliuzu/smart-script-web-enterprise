<template>
  <PortalLayer :model-value="open" :title="sessionView ? '交易会话' : '会话消息'" size="min(1040px, 96vw)"
               class="messages-drawer" @update:model-value="!$event && $emit('close')">
    <template v-if="sessionView" #header="{ titleId, titleClass }">
      <div class="drawer-session-header">
        <button ref="backButton" type="button" class="back-icon-btn" aria-label="返回会话消息" title="返回会话消息" @click="backToMessages"><el-icon aria-hidden="true"><Back /></el-icon></button>
        <h2 :id="titleId" :class="titleClass">交易会话</h2>
      </div>
    </template>
    <Cooperation v-if="sessionView" :key="initialSessionId" class="drawer-sessions" embedded initial-tab="session"
                 :initial-session-id="initialSessionId" />
    <div v-else class="inbox">
      <nav ref="inboxNavElement" class="inbox-nav" aria-label="消息分类">
        <button v-for="item in tabs" :key="item.value" type="button" :aria-current="tab === item.value ? 'true' : undefined" @click="selectTab(item.value)">
          <span>{{ item.label }}</span><em v-if="item.count != null">{{ item.count }}</em>
        </button>
      </nav>
      <section class="inbox-card" :aria-label="currentLabel">
        <div class="inbox-head">
          <h2>{{ currentLabel }}<span v-if="sectionCount" class="count">{{ sectionCount }}</span></h2>
          <button type="button" class="btn ghost small" :disabled="!unreadCount || marking" @click="markAll">{{ marking ? '处理中…' : '全部标为已读' }}</button>
        </div>
        <div ref="inboxItems" class="inbox-items" :style="{ '--inbox-row-height': rowHeight(tab) + 'px' }">
          <LoadState :pending="pending" :error="error" :retry="retryPage" :empty="!pending && !error && !rows.length" :empty-text="emptyText" />
          <template v-if="isMessageTab && !pending && !error">
            <article v-for="item in visibleMessages" :key="item.messageId" class="notice" :data-unread="!item.isRead">
              <button type="button" class="notice-main" @click="openMessage(item)">
                <span class="message-heading"><b :title="item.title">{{ item.title }}</b><time>{{ dateText(item.createTime).slice(5) }}</time></span>
                <span class="message-summary">{{ item.summary || item.content }}</span>
              </button>
              <button v-if="tradeJumpOf(item)" class="message-link" type="button" @click="jumpTrade(item)">{{ tradeJumpOf(item).label }} →</button>
            </article>
          </template>

          <div v-if="tab === 'todo' && !pending && !error && rows.length" class="todo-wrap" role="region" aria-label="订单待办列表" tabindex="0">
            <button v-for="order in rows" :key="order.orderId" type="button" class="todo-card" @click="openOrder(order)">
              <span class="todo-top">
                <b :title="order.workTitle">《{{ order.workTitle || '订单#' + order.orderId }}》</b>
                <span class="pill" :data-tone="orderTone(order.status)">{{ state(orderStatus, order.status).label }}</span>
              </span>
              <span class="cost">订单号：{{ order.orderNo || '#' + order.orderId }} · {{ money(order.amount) }}</span>
              <span class="progress-steps">
                <span v-for="(step, i) in orderSteps" :key="step" :class="stepClass(order, i)">{{ step }}</span>
              </span>
            </button>
          </div>

          <ul v-if="tab === 'activity' && !pending && !error && rows.length" class="activity">
            <li v-for="item in rows" :key="item.tab + '-' + item.bizId">
              <button type="button" class="activity-item" @click="jumpActivity(item)">
                <time>{{ dateText(item.eventTime).slice(5, 16) }}</time>
                <span class="activity-summary"><b :title="item.title">{{ item.title }}</b><span>· {{ state(item.tab === 'order' ? orderStatus : inquiryStatus, item.status).label }}</span></span>
              </button>
            </li>
          </ul>
        </div>
        <div class="inbox-page-controls">
          <el-pagination v-if="pageSize && activeTotal > pageSize" :aria-label="currentLabel + '分页'" small layout="prev, pager, next" :pager-count="5" :disabled="pending" :current-page="page" :page-size="pageSize" :total="activeTotal" @update:current-page="changePage" />
        </div>
      </section>
    </div>
  </PortalLayer>
  <PortalLayer :model-value="open && !!selected" :title="selected?.title || '通知详情'" modal @update:model-value="!$event && (selected = null)">
    <p class="message-date">{{ dateText(selected?.createTime) }}</p>
    <p class="notification-content">{{ selected?.content }}</p>
  </PortalLayer>
</template>
<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { Back } from '@element-plus/icons-vue'
import LoadState from './LoadState.vue'
import PortalLayer from './PortalLayer.vue'
import Cooperation from '../views/panels/Cooperation.vue'
import { usePortal } from '../utils/portal.js'
import { dateText, inquiryStatus, money, orderStatus, state } from '../utils/enterprise.js'
import { loadTodoOrderPage, orderStepIndex, orderSteps } from '../utils/orderTodo.js'
import { useInboxPages } from '../utils/useInboxPages.js'

const props = defineProps({ open: Boolean, initialTab: String, initialSessionId: [String, Number] })
const emit = defineEmits(['close', 'open-trade', 'read', 'leave-session'])
const { api, handleError, unread } = usePortal()
// 交易域通知（TRANSACTION）按 businessType 映射到对应入口与按钮文案；
// 会话需从询盘进入故不单独映射。
// DEMAND 是任务审核通知（通过/驳回带审核意见），businessId = demandId；
// 任务域是顶级页签、不属于 Cooperation 的 Tab，故只给 demand 标志位 + 任务主键，由布局层跳 /demand/{id}。
const TRADE_JUMP = {
  INQUIRY: { tab: 'inquiry', label: '查看询盘' },
  ORDER: { tab: 'order', label: '查看订单' },
  CONTRACT: { tab: 'contract', label: '查看合同' },
  DEMAND: { demand: true, label: '查看任务' },
}
function tradeJumpOf(item) {
  return item && item.type === 'TRANSACTION' && item.businessId ? TRADE_JUMP[item.businessType] : null
}
async function jumpTrade(item) {
  const jump = tradeJumpOf(item)
  if (!jump) return
  emit('open-trade', jump.demand ? { demand: true, bizId: item.businessId } : { tab: jump.tab, bizId: item.businessId })
  // 跳转查看即视为已读：与展开阅读同口径标记，避免跳完后未读红点残留
  if (!item.isRead) {
    try { await api.value.readMessage(item.messageId); item.isRead = true; emit('read') } catch { /* 标记失败不打断跳转 */ }
  }
}
const marking = ref(false)
const selected = ref(null)
const tab = ref('all')
const sessionView = ref(false)
const backButton = ref(null)
const inboxNavElement = ref(null)
const inboxItems = ref(null)
const rowHeight = category => category === 'todo' ? 112 : category === 'activity' ? 64 : 104
const messageTypes = { trade: 'TRADE_NOTICES', rights: 'RIGHTS_NOTICES' }
const { rows, totals, page, pageSize, pending, error, load, cancel } = useInboxPages((category, params) => {
  if (category === 'todo') return loadTodoOrderPage(api.value, params)
  if (category === 'activity') return api.value.listRecentActivity(params)
  return api.value.listMessages({ ...params, type: messageTypes[category], includeAnnouncements: true })
}, failure => handleError(failure, { silent: true }), inboxItems, rowHeight)
const isMessageTab = computed(() => ['all', 'trade', 'rights'].includes(tab.value))
const visibleMessages = computed(() => isMessageTab.value ? rows.value : [])
const activeTotal = computed(() => totals.value[tab.value] ?? 0)
const tabUnread = computed(() => visibleMessages.value.filter(item => !item.isRead).length)
const unreadCount = computed(() => Math.max(unread.message, tabUnread.value))
const tabs = computed(() => [
  { value: 'all', label: '全部消息', count: totals.value.all },
  { value: 'session', label: '交易会话', count: unread.trade || null },
  { value: 'trade', label: '交易通知', count: totals.value.trade },
  { value: 'rights', label: '版权通知', count: totals.value.rights },
  { value: 'todo', label: '待办事项', count: totals.value.todo },
  { value: 'activity', label: '最近动态', count: totals.value.activity },
])
const currentLabel = computed(() => tabs.value.find(item => item.value === tab.value)?.label || '消息')
const sectionCount = computed(() => {
  if (pending.value || error.value) return ''
  if (tab.value === 'todo') return `${activeTotal.value} 项待办`
  if (tab.value === 'activity') return `${activeTotal.value} 条动态`
  return `${activeTotal.value} 条 · 本页未读 ${tabUnread.value}`
})
const emptyText = computed(() => ({ todo: '暂无待处理订单。', activity: '暂无最近动态' })[tab.value] || (tab.value === 'all' ? '还没有新的通知' : '暂无' + currentLabel.value))
const retryPage = () => load(tab.value, page.value)
function changePage(target) {
  if (pending.value || target === page.value) return
  load(tab.value, target)
}
const orderTone = status => status === 'delivering' ? 'ochre' : status === 'completed' ? 'indigo' : 'cinnabar'
const stepClass = (order, index) => { const current = orderStepIndex(order.status); return index < current ? 'done' : index === current ? 'now' : '' }
function openOrder(order) {
  if (order?.orderId != null) emit('open-trade', { tab: 'order', bizId: order.orderId })
}
function jumpActivity(item) {
  if (item?.bizId != null) emit('open-trade', { tab: item.tab, bizId: item.bizId })
}
async function openMessage(item) {
  selected.value = { ...item, content: item.content || item.summary }
  const current = selected.value
  try {
    const detail = await api.value.getMessage(item.messageId)
    if (selected.value === current && detail?.content) current.content = detail.content
  } catch { /* 正文暂时无法读取时显示列表摘要。 */ }
  if (!item.isRead) {
    try { await api.value.readMessage(item.messageId); item.isRead = true; emit('read') } catch { /* 标记失败不打断阅读 */ }
  }
}
async function markAll() {
  if (marking.value) return
  marking.value = true
  try {
    await api.value.readAllMessages()
    visibleMessages.value.forEach(item => { item.isRead = true })
    emit('read')
  } catch (failure) { handleError(failure) } finally { marking.value = false }
}
async function selectTab(value) {
  if (value === 'session') {
    cancel()
    sessionView.value = true
    await nextTick()
    backButton.value?.focus()
    return
  }
  tab.value = value
  sessionView.value = false
  load(value)
}
async function backToMessages() {
  sessionView.value = false
  load(tab.value)
  await nextTick()
  inboxNavElement.value?.querySelector('[aria-current="true"]')?.focus()
}
watch([() => props.open, () => props.initialTab], ([open, initialTab], [wasOpen]) => {
  if (!open) {
    selected.value = null
    cancel()
    return
  }
  if (!wasOpen) tab.value = 'all'
  selectTab(tabs.value.some(item => item.value === initialTab) ? initialTab : 'all')
}, { immediate: true })
watch(() => props.open && sessionView.value, (active, wasActive) => {
  if (wasActive && !active) emit('leave-session')
})
</script>
<style scoped>
:global(.el-drawer.portal-drawer.messages-drawer > .el-drawer__body) {
  display: block;
  overflow-y: auto;
  padding: clamp(12px, 2vw, 24px);
}
:global(.el-drawer.portal-drawer.messages-drawer > .el-drawer__body:has(> .drawer-sessions)) {
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  overflow: hidden;
}
.drawer-session-header { display: flex; align-items: center; gap: 12px; flex: 1; }
.drawer-session-header h2 { margin: 0; }
.drawer-sessions { display: grid; grid-template-rows: minmax(0, 1fr); }
.drawer-sessions :deep(.panel-content) { display: flex; flex-direction: column; min-height: 0; }
.inbox { display: grid; height: 100%; grid-template-columns: 216px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 20px; }
.inbox-nav { align-self: start; display: flex; flex-direction: column; gap: 2px; padding: 8px; border: 1px solid var(--line); border-radius: var(--card-radius); background: var(--surface); }
.inbox-nav button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 9px 11px; border: 0; border-radius: 8px; background: none; color: var(--ink-2); font-size: 13.5px; text-align: left; cursor: pointer; }
.inbox-nav button:hover { background: var(--soft); }
.inbox-nav button[aria-current='true'] { background: var(--brandsoft); color: var(--brand); font-weight: 700; }
.inbox-nav em { margin-left: auto; min-width: 20px; padding: 0 6px; border-radius: 999px; background: var(--soft); color: var(--muted); font: normal 11px/18px var(--sans); text-align: center; }
.inbox-nav button[aria-current='true'] em { background: var(--surface); color: var(--brand); }
.inbox-card { display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 4px 20px 18px; border: 1px solid var(--line); border-radius: var(--card-radius); background: var(--surface); }
.inbox-head { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 14px 0; border-bottom: 1px solid var(--line); }
.inbox-head h2 { min-width: 0; margin: 0; font: 600 16px/22px var(--serif); }
.inbox-head .count { margin-left: 8px; color: var(--muted); font: normal 12.5px/18px var(--sans); }
.inbox-head .btn { flex: none; }
.inbox-items { flex: 1; min-height: var(--inbox-row-height); }
.inbox-page-controls { flex: 0 0 36px; display: flex; align-items: end; justify-content: center; }
.notice { box-sizing: border-box; height: var(--inbox-row-height); padding: 8px 2px; border-bottom: 1px solid var(--line); }
.notice-main { display: block; width: 100%; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.notice[data-unread='true'] .message-heading b::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 7px; border-radius: 50%; background: var(--red); vertical-align: middle; }
.message-heading { display: flex; align-items: baseline; gap: 8px; }
.message-heading b { font: 600 14px/20px var(--serif); }
.message-heading b, .todo-top b, .todo-card .cost, .activity-summary b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.message-heading time, .message-date { color: var(--muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.message-heading time { margin-left: auto; white-space: nowrap; }
.message-summary { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; margin-top: 3px; color: var(--ink-2); font-size: 12.5px; line-height: 18px; }
.message-link { display: block; margin-top: 6px; padding: 0; border: 0; background: none; color: var(--brand); font-size: 12.5px; cursor: pointer; }
.message-link:hover { text-decoration: underline; }
.notification-content { line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }
.todo-wrap, .activity { display: grid; gap: 8px; margin: 0; padding: 0; }
.todo-card { box-sizing: border-box; height: calc(var(--inbox-row-height) - 8px); display: block; width: 100%; padding: 11px 13px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); text-align: left; cursor: pointer; transition: border-color .16s, background .16s; }
.todo-card:hover { border-color: var(--brand2); background: var(--brandsoft); }
.todo-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.todo-top b { font: 600 13.5px/1.5 var(--serif); }
.todo-card .cost { display: block; margin-top: 5px; color: var(--muted); font-size: 11.5px; }
.pill { display: inline-block; flex: none; padding: 2px 8px; border: 1px solid transparent; border-radius: 999px; font-size: 11px; white-space: nowrap; }
.pill[data-tone="cinnabar"] { background: var(--redsoft); color: var(--red); border-color: rgb(147 71 58 / 25%); }
.pill[data-tone="ochre"] { background: var(--goldsoft); color: var(--gold); border-color: var(--line-2); }
.pill[data-tone="indigo"] { background: var(--brandsoft); color: var(--brand); border-color: rgb(36 78 107 / 25%); }
.progress-steps { display: flex; gap: 4px; margin-top: 10px; }
.progress-steps span { flex: 1; position: relative; padding-top: 6px; color: var(--muted); font-size: 10px; text-align: center; white-space: nowrap; }
.progress-steps span::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 2px; border-radius: 2px; background: var(--line); }
.progress-steps span.done::before { background: var(--brand2); }
.progress-steps span.done { color: var(--brand); }
.progress-steps span.now::before { background: var(--red); }
.progress-steps span.now { color: var(--red); font-weight: 600; }
.activity { list-style: none; }
.activity-item { box-sizing: border-box; height: calc(var(--inbox-row-height) - 8px); display: block; width: 100%; padding: 6px 13px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink-2); font-size: 12.5px; text-align: left; cursor: pointer; }
.activity-item:hover { border-color: var(--brand2); background: var(--brandsoft); }
.activity-summary { display: flex; gap: 4px; white-space: nowrap; }
.activity time { display: block; margin-bottom: 3px; color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
@media (max-width: 980px) {
  .inbox { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: 12px; }
  .inbox-nav { flex-direction: row; overflow-x: auto; }
  .inbox-nav button { width: auto; flex: none; white-space: nowrap; }
  .inbox-nav em { margin-left: 4px; }
}
@media (max-width: 600px) {
  .inbox-head h2 { display: flex; flex-direction: column; gap: 3px; min-height: 43px; }
  .inbox-head .count { margin-left: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}
</style>
