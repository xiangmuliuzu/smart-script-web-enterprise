<template>
  <PortalLayer :model-value="open" :title="sessionView ? '交易会话' : '会话消息'" size="min(1040px, 96vw)"
               class="messages-drawer" @update:model-value="!$event && $emit('close')">
    <template v-if="sessionView" #header="{ titleId, titleClass }">
      <div class="drawer-session-header">
        <button ref="backButton" type="button" class="btn ghost small" @click="backToMessages"><el-icon aria-hidden="true"><ArrowLeft /></el-icon>返回</button>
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
        <template v-if="tab !== 'todo' && tab !== 'activity'">
          <LoadState :pending="pending" :error="error" :retry="load" :empty="!pending && !error && !visibleMessages.length" :empty-text="tab === 'all' ? '还没有新的通知' : '暂无' + currentLabel" />
          <template v-if="!pending && !error">
            <article v-for="item in visibleMessages" :key="item.messageId" class="notice" :data-unread="!item.isRead">
              <button type="button" class="notice-main" @click="openMessage(item)">
                <span class="message-heading"><b>{{ item.title }}</b><time>{{ dateText(item.createTime).slice(5) }}</time></span>
                <span class="message-summary">{{ item.summary || item.content }}</span>
              </button>
              <button v-if="tradeJumpOf(item)" class="message-link" type="button" @click="jumpTrade(item)">{{ tradeJumpOf(item).label }} →</button>
            </article>
          </template>
        </template>

        <template v-else-if="tab === 'todo'">
          <LoadState :pending="todoPending" :error="todoError" :retry="loadTodo" loading-text="正在加载订单…" />
          <p v-if="!todoPending && !todoError && !todos.length" class="inbox-empty">暂无待处理订单。</p>
          <div v-if="!todoPending && !todoError && todos.length" class="todo-wrap">
            <button v-for="order in todos" :key="order.orderId" type="button" class="todo-card" @click="openOrder(order)">
              <span class="todo-top">
                <b>《{{ order.workTitle || '订单#' + order.orderId }}》</b>
                <span class="pill" :data-tone="orderTone(order.status)">{{ state(orderStatus, order.status).label }}</span>
              </span>
              <span class="cost">订单号：{{ order.orderNo || '#' + order.orderId }} · {{ money(order.amount) }}</span>
              <span class="progress-steps">
                <span v-for="(step, i) in orderSteps" :key="step" :class="stepClass(order, i)">{{ step }}</span>
              </span>
            </button>
          </div>
        </template>

        <template v-else>
          <LoadState :pending="activityPending" :error="activityError" :retry="loadActivities" loading-text="正在加载动态…" />
          <p v-if="!activityPending && !activityError && !activities.length" class="inbox-empty">暂无最近动态。</p>
          <ul v-if="!activityPending && !activityError && activities.length" class="activity">
            <li v-for="item in activities" :key="item.key">
              <button type="button" class="activity-item" @click="jumpActivity(item)">
                <time>{{ dateText(item.at).slice(5, 16) }}</time>
                <span><b>{{ item.title }}</b> · {{ item.note }}</span>
              </button>
            </li>
          </ul>
        </template>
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
import { ArrowLeft } from '@element-plus/icons-vue'
import LoadState from './LoadState.vue'
import PortalLayer from './PortalLayer.vue'
import Cooperation from '../views/panels/Cooperation.vue'
import { usePortal } from '../utils/portal.js'
import { dateText, inquiryStatus, money, orderStatus, state } from '../utils/enterprise.js'
import { loadTodoOrders, orderStepIndex, orderSteps } from '../utils/orderTodo.js'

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
const pending = ref(false)
const error = ref('')
const marking = ref(false)
const list = ref([])
const selected = ref(null)
const tab = ref('all')
const sessionView = ref(false)
const backButton = ref(null)
const inboxNavElement = ref(null)
const todoPending = ref(false)
const todoError = ref('')
const todos = ref([])
const activityPending = ref(false)
const activityError = ref('')
const activities = ref([])
const unreadCount = computed(() => list.value.filter(item => !item.isRead).length)

// 版权通知来自 RightsStatusNotifyService 的 TYPE_COPYRIGHT；其余业务通知都归入交易。
const isRights = item => item?.type === 'COPYRIGHT'
const isTrade = item => item?.type === 'TRANSACTION'
const tradeMessages = computed(() => list.value.filter(isTrade))
const rightsMessages = computed(() => list.value.filter(isRights))
const tabs = computed(() => [
  { value: 'all', label: '全部消息', count: list.value.length },
  { value: 'session', label: '交易会话', count: unread.trade || null },
  { value: 'trade', label: '交易通知', count: tradeMessages.value.length },
  { value: 'rights', label: '版权通知', count: rightsMessages.value.length },
  { value: 'todo', label: '待办事项', count: todoPending.value || todoError.value ? null : todos.value.length },
  { value: 'activity', label: '最近动态', count: activityPending.value || activityError.value ? null : activities.value.length },
])
const currentLabel = computed(() => tabs.value.find(item => item.value === tab.value)?.label || '消息')
const visibleMessages = computed(() => {
  if (tab.value === 'trade') return tradeMessages.value
  if (tab.value === 'rights') return rightsMessages.value
  return list.value
})
const tabUnread = computed(() => visibleMessages.value.filter(item => !item.isRead).length)
const sectionCount = computed(() => {
  if (tab.value === 'todo') return todoPending.value ? '加载中…' : todoError.value ? '' : `${todos.value.length} 项待办`
  if (tab.value === 'activity') return activityPending.value ? '加载中…' : activityError.value ? '' : `${activities.value.length} 条动态`
  return `${visibleMessages.value.length} 条 · 未读 ${tabUnread.value}`
})

async function load() {
  pending.value = true
  error.value = ''
  try {
    // 列表接口的 summary 是压平截断后的摘要，展开时再取单条正文。
    const result = await api.value.listMessages({ pageSize: 50, includeAnnouncements: true })
    list.value = result.list
  } catch (failure) {
    if (!handleError(failure, { silent: true })) error.value = failure.message || '加载消息失败'
  } finally { pending.value = false }
}
async function loadTodo() {
  todoPending.value = true
  todoError.value = ''
  try { todos.value = await loadTodoOrders(api.value) }
  catch (failure) { if (!handleError(failure, { silent: true })) todoError.value = failure.message || '订单加载失败' }
  finally { todoPending.value = false }
}
// 最近动态沿用原工作台口径：订单与询盘的最新更新时间聚合，不引入演示数据。
async function loadActivities() {
  activityPending.value = true
  activityError.value = ''
  try {
    const [orderResult, inquiryResult] = await Promise.all([
      api.value.listOrders({ pageNum: 1, pageSize: 20 }),
      api.value.listInquiries({ pageNum: 1, pageSize: 20 }),
    ])
    activities.value = [
      ...(orderResult.list || []).map(o => ({ at: o.updatedAt || o.createdAt, key: 'order-' + o.orderId, tab: 'order', bizId: o.orderId, title: o.workTitle || o.orderNo || '订单 #' + o.orderId, note: state(orderStatus, o.status).label })),
      ...(inquiryResult.list || []).map(i => ({ at: i.updatedAt || i.createdAt, key: 'inquiry-' + i.inquiryId, tab: 'inquiry', bizId: i.inquiryId, title: i.workTitle || '作品 #' + i.workId, note: state(inquiryStatus, i.status).label })),
    ].filter(item => item.at).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 12)
  } catch (failure) {
    if (!handleError(failure, { silent: true })) activityError.value = failure.message || '动态加载失败'
  } finally { activityPending.value = false }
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
    list.value.forEach(item => { item.isRead = true })
    emit('read')
  } catch (failure) { handleError(failure) } finally { marking.value = false }
}
async function selectTab(value) {
  if (value === 'session') {
    sessionView.value = true
    await nextTick()
    backButton.value?.focus()
    return
  }
  tab.value = value
  sessionView.value = false
}
async function backToMessages() {
  sessionView.value = false
  await nextTick()
  inboxNavElement.value?.querySelector('[aria-current="true"]')?.focus()
}
watch([() => props.open, () => props.initialTab], ([open, initialTab], [wasOpen]) => {
  if (!open) {
    selected.value = null
    return
  }
  if (!wasOpen) {
    tab.value = 'all'
    load()
    loadTodo()
    loadActivities()
  }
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
.drawer-session-header { display: flex; align-items: center; gap: 12px; flex: 1; }
.drawer-session-header .btn { gap: 4px; }
.drawer-session-header h2 { margin: 0; }
.drawer-sessions { height: 100%; min-height: 360px; }
.drawer-sessions :deep(.panel-content) { display: flex; flex-direction: column; height: 100%; }
.inbox { display: grid; grid-template-columns: 216px minmax(0, 1fr); gap: 20px; align-items: start; }
.inbox-nav { display: flex; flex-direction: column; gap: 2px; padding: 8px; border: 1px solid var(--line); border-radius: var(--card-radius); background: var(--surface); }
.inbox-nav button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 9px 11px; border: 0; border-radius: 8px; background: none; color: var(--ink-2); font-size: 13.5px; text-align: left; cursor: pointer; }
.inbox-nav button:hover { background: var(--soft); }
.inbox-nav button[aria-current='true'] { background: var(--brandsoft); color: var(--brand); font-weight: 700; }
.inbox-nav em { margin-left: auto; min-width: 20px; padding: 0 6px; border-radius: 999px; background: var(--soft); color: var(--muted); font: normal 11px/18px var(--sans); text-align: center; }
.inbox-nav button[aria-current='true'] em { background: var(--surface); color: var(--brand); }
.inbox-card { min-width: 0; padding: 4px 20px 18px; border: 1px solid var(--line); border-radius: var(--card-radius); background: var(--surface); }
.inbox-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 14px 0; border-bottom: 1px solid var(--line); }
.inbox-head h2 { margin: 0; font: 600 16px var(--serif); }
.inbox-head .count { margin-left: 8px; color: var(--muted); font: normal 12.5px var(--sans); }
.inbox-head .btn { flex: none; }
.inbox-empty { color: var(--muted); font-size: 12.5px; }
.notice { padding: 14px 2px; border-bottom: 1px solid var(--line); }
.notice-main { display: block; width: 100%; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.notice[data-unread='true'] .message-heading b::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 7px; border-radius: 50%; background: var(--red); vertical-align: middle; }
.message-heading { display: flex; align-items: baseline; gap: 8px; }
.message-heading b { min-width: 0; font: 600 14px var(--serif); overflow-wrap: anywhere; }
.message-heading time, .message-date { color: var(--muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.message-heading time { margin-left: auto; white-space: nowrap; }
.message-summary { display: block; margin-top: 3px; color: var(--ink-2); font-size: 12.5px; line-height: 1.65; overflow-wrap: anywhere; }
.message-link { display: block; margin-top: 6px; padding: 0; border: 0; background: none; color: var(--brand); font-size: 12.5px; cursor: pointer; }
.message-link:hover { text-decoration: underline; }
.notification-content { line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }
.todo-wrap { display: grid; gap: 9px; margin-top: 14px; }
.todo-card { display: block; width: 100%; padding: 11px 13px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); text-align: left; cursor: pointer; transition: border-color .16s, background .16s; }
.todo-card:hover { border-color: var(--brand2); background: var(--brandsoft); }
.todo-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.todo-top b { font: 600 13.5px/1.5 var(--serif); overflow-wrap: anywhere; }
.todo-card .cost { display: block; margin-top: 5px; color: var(--muted); font-size: 11.5px; overflow-wrap: anywhere; }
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
.activity { display: grid; gap: 8px; margin: 14px 0 0; padding: 0; list-style: none; }
.activity-item { display: block; width: 100%; padding: 11px 13px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink-2); font-size: 12.5px; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.activity-item:hover { border-color: var(--brand2); background: var(--brandsoft); }
.activity time { display: block; margin-bottom: 3px; color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
@media (max-width: 980px) {
  .inbox { grid-template-columns: minmax(0, 1fr); }
  .inbox-nav { flex-direction: row; overflow-x: auto; }
  .inbox-nav button { width: auto; flex: none; white-space: nowrap; }
  .inbox-nav em { margin-left: 4px; }
}
</style>
