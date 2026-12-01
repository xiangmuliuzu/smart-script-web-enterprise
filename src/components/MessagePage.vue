<template>
  <PortalLayer :model-value="open" title="消息" @update:model-value="!$event && $emit('close')">
    <div class="message-tools">
      <button type="button" class="btn ghost small" :disabled="!unreadCount || marking" @click="markAll">{{ marking ? '处理中…' : '全部已读' }}</button>
    </div>
    <LoadState :pending="pending" :error="error" :retry="load" :empty="!pending && !error && !list.length" empty-text="还没有新的通知" />
    <article v-for="item in list" :key="item.messageId" class="message-row" :data-unread="!item.isRead">
      <button type="button" class="message-preview" @click="openMessage(item)">
        <span class="message-heading"><b>{{ item.title }}</b><time>{{ dateText(item.createTime).slice(5) }}</time></span>
        <span class="message-summary">{{ item.summary || item.content }}</span>
      </button>
      <button v-if="tradeJumpOf(item)" class="message-link" type="button" @click="jumpTrade(item)">{{ tradeJumpOf(item).label }} →</button>
    </article>
    <PortalLayer :model-value="open && !!selected" :title="selected?.title || '通知详情'" modal @update:model-value="!$event && (selected = null)">
      <p class="message-date">{{ dateText(selected?.createTime) }}</p>
      <p class="notification-content">{{ selected?.content }}</p>
    </PortalLayer>
  </PortalLayer>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import LoadState from './LoadState.vue'
import PortalLayer from './PortalLayer.vue'
import { usePortal } from '../utils/portal.js'
import { dateText } from '../utils/enterprise.js'

const props = defineProps({ open: Boolean })
const emit = defineEmits(['close', 'open-trade', 'read'])
const { api, handleError } = usePortal()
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
const unreadCount = computed(() => list.value.filter(item => !item.isRead).length)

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
watch(() => props.open, open => {
  if (open) load()
  else selected.value = null
}, { immediate: true })
</script>
<style scoped>
.message-tools { padding: 12px 20px; border-bottom: 1px solid var(--line); background: #fff; text-align: right; }
.message-row { padding: 14px 18px; border-bottom: 1px solid var(--line); }
.message-row:hover { background: #fff; }
.message-row[data-unread="true"] { box-shadow: inset 3px 0 var(--red); }
.message-preview { display: block; width: 100%; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.message-heading { display: flex; align-items: baseline; gap: 8px; }
.message-heading b { font: 600 14px var(--serif); }
.message-heading time, .message-date { color: var(--muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.message-heading time { margin-left: auto; white-space: nowrap; }
.message-summary { display: block; margin-top: 3px; color: var(--ink-2); font-size: 12.5px; overflow-wrap: anywhere; }
.message-link { margin-top: 8px; padding: 0; border: 0; background: none; color: var(--brand); font-size: 12px; cursor: pointer; }
.message-link:hover { text-decoration: underline; }
.notification-content { line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
