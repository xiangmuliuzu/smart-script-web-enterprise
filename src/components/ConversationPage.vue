<template>
  <section id="conversation-page" class="workspace-page conversation-page platform-service" :data-open="open" role="dialog" aria-modal="true" aria-label="平台客服">
    <div class="platform-chat-shell">
      <header class="workspace-page-head">
        <div class="page-head-copy">
          <h1>平台客服</h1>
          <p>向平台客服反馈问题与跟进处理进度（与作者的交易对话请在顶部「会话」中进行）</p>
        </div>
        <button class="workspace-page-close" type="button" data-page-close @click="$emit('close')">关闭</button>
      </header>
      <div class="workspace-page-body" data-page-body>
        <LoadState v-if="pending || error" :pending="pending" :error="error" :retry="load" />
        <!-- 没有会话时保留原型的左右两栏结构，只在各自区域内给出空状态，不整体省略模块。 -->
        <div v-else class="conversation-layout">
          <aside class="conversation-sidebar">
            <div class="conversation-filter">
              <button type="button" class="btn light small" :disabled="starting" @click="startChat">{{ starting ? '发起中…' : '发起客服会话' }}</button>
              <button type="button" class="btn light small" :disabled="!unreadCount || marking" @click="markAllRead">全部标记为已读</button>
            </div>
            <div class="conversation-list">
              <button v-for="session in sessions" :key="session.sessionId" type="button" class="conversation-item"
                      :data-chat-session="session.sessionId" :data-active="String(String(session.sessionId) === String(activeId))" data-hidden="false"
                      @click="select(session.sessionId)">
                <el-avatar class="platform-avatar" :size="34" :src="avatarUrl(session.peerAvatar)" aria-hidden="true">{{ avatarInitial(session.peerName, '客') }}</el-avatar>
                <span class="conversation-item-copy">
                  <span class="conversation-item-main">
                    <b>{{ session.peerName || '平台服务' }}</b>
                    <i :style="{ display: session.unread ? 'inline-block' : 'none' }"></i>
                  </span>
                  <span class="conversation-item-preview">{{ session.businessName || session.lastMessage || '业务沟通' }}</span>
                  <time>{{ sessionTimeText(session.lastMessageTime || session.createdAt) }}</time>
                </span>
              </button>
              <p v-if="!sessions.length" class="rights-note">还没有与平台客服的沟通记录，点击上方「发起客服会话」联系平台。</p>
            </div>
          </aside>

          <section class="conversation-main">
            <header class="conversation-head">
              <el-avatar class="platform-avatar" :size="40" :src="avatarUrl(active?.peerAvatar)" aria-hidden="true">{{ avatarInitial(active?.peerName, '客') }}</el-avatar>
              <div class="conversation-heading">
                <b>{{ active?.peerName || '平台客服' }}</b>
                <span>{{ active?.businessName || active?.sessionType || '业务沟通' }}</span>
                <span>{{ active ? (active.status === 2 ? '已结束' : '沟通中') + ' · 最后更新 ' + sessionTimeText(active.lastMessageTime || active.createdAt) : '尚未选择会话' }}</span>
              </div>
            </header>
            <div ref="messagesBox" class="conversation-messages">
              <template v-for="{ message, marker } in timeline" :key="message.messageId || message.msgId">
                <time v-if="marker" class="conversation-time" :datetime="marker.iso">{{ marker.label }}</time>
                <div v-if="message.recalled || message.msgType === 'SYSTEM'" class="conversation-notice">
                  {{ message.recalled ? (isMine(message) ? '你撤回了一条消息' : '对方撤回了一条消息') : message.content }}
                </div>
                <div v-else class="conversation-message" :class="{ me: isMine(message) }">
                  <el-avatar class="platform-avatar" :size="36" :src="messageAvatar(message)" :alt="messageName(message)">
                    {{ avatarInitial(messageName(message), isMine(message) ? '我' : '客') }}
                  </el-avatar>
                  <div class="conversation-message-copy">
                    <div class="conversation-bubble">
                      <div v-if="message.quoteMessageId" class="conversation-quote">{{ message.quoteRecalled ? '原消息已撤回' : (message.quoteSender || '引用') + '：' + (message.quoteText || '') }}</div>
                      <div class="conversation-text">{{ message.content }}</div>
                    </div>
                    <div class="conversation-actions">
                      <button type="button" :disabled="!!quoting" @click="startQuote(message)">引用</button>
                      <button v-if="canRecall(message)" type="button" :disabled="recalling" @click="recall(message)">撤回</button>
                    </div>
                  </div>
                </div>
              </template>
              <p v-if="!messages.length" class="rights-note">{{ active ? '还没有消息记录。' : '请从左侧选择一个会话。' }}</p>
            </div>
            <form class="conversation-compose" @submit.prevent="send">
              <div v-if="quoting" class="conversation-quoting">
                <span>引用 {{ isMine(quoting) ? '我' : quoting.senderName || '对方' }}：{{ quoting.content }}</span>
                <button type="button" aria-label="取消引用" @click="quoting = null">×</button>
              </div>
              <input v-model="draft" maxlength="500" aria-label="输入消息" :placeholder="quoting ? '回复引用消息' : '输入消息'" :disabled="!active || active.status === 2">
              <button class="btn" type="submit" :disabled="sending || !draft.trim() || !active || active.status === 2">{{ sending ? '发送中…' : '发送' }}</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  </section>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import LoadState from './LoadState.vue'
import { usePortal } from '../utils/portal.js'
import { isRealtimeConnected, onRealtime } from '../utils/realtime-socket.js'
import { avatarUrl, relativeText, dateText } from '../utils/enterprise.js'
import { chatMessageDate, chatTimeline } from '../utils/chatTime.js'

// 会话列表的较早记录也保留钟点。
function sessionTimeText(value) {
  if (!value) return '—'
  const text = relativeText(value)
  const time = dateText(value).slice(11, 16)
  return /^\d{2}-\d{2}$/.test(text) && time ? text + ' ' + time : text
}

const props = defineProps({ open: Boolean, sessionId: { type: [Number, String], default: null } })
const emit = defineEmits(['close', 'read'])
const { api, user, handleError } = usePortal()
const pending = ref(false)
const error = ref('')
const sessions = ref([])
const messages = ref([])
const activeId = ref(null)
const draft = ref('')
const sending = ref(false)
const marking = ref(false)
const starting = ref(false)
const messagesBox = ref(null)
let poll = null

const active = computed(() => sessions.value.find(s => String(s.sessionId) === String(activeId.value)) || null)
const unreadCount = computed(() => sessions.value.reduce((total, s) => total + (s.unread ? 1 : 0), 0))
const timeline = computed(() => chatTimeline(messages.value))
const selfName = computed(() => user.value?.nickname || user.value?.userName || '我')

function avatarInitial(name, fallback) { return Array.from(name?.trim() || fallback)[0] }
function isMine(message) {
  return user.value?.userId != null && String(message.senderId) === String(user.value.userId)
}
function messageName(message) {
  return isMine(message) ? selfName.value : message.senderName || active.value?.peerName || '平台客服'
}
function messageAvatar(message) {
  return avatarUrl(isMine(message)
    ? user.value?.avatar || message.senderAvatar
    : message.senderAvatar || active.value?.peerAvatar)
}

async function load() {
  pending.value = true
  error.value = ''
  try {
    // 沟通页只保留与平台管理员的交流记录；与作者的 TRADE 会话归属交易中心「会话」Tab。
    sessions.value = await api.value.listChatSessions({ sessionType: 'ADMIN' })
    // 优先打开调用方指定的会话（例如带 sessionId 直达沟通页的入口）。
    const target = props.sessionId && sessions.value.find(s => String(s.sessionId) === String(props.sessionId))
    if (target) activeId.value = target.sessionId
    else if (!sessions.value.some(s => String(s.sessionId) === String(activeId.value))) activeId.value = sessions.value[0]?.sessionId || null
    await loadMessages()
  } catch (failure) {
    if (!handleError(failure, { silent: true })) error.value = failure.message || '加载沟通会话失败'
  } finally { pending.value = false }
}
let messageRequest = 0
let messagesInFlight = false
let loadedSession = null
watch(messagesBox, box => { if (box) box.scrollTop = box.scrollHeight }, { flush: 'post' })

async function loadMessages(forceBottom = false, { background = false } = {}) {
  const id = activeId.value
  if (!id) return
  if (background && (messagesInFlight || (typeof document !== 'undefined' && document.hidden))) return
  const version = ++messageRequest
  const switched = loadedSession !== id
  if (switched) messages.value = []
  messagesInFlight = true
  try {
    const rows = await api.value.listChatMessages(id)
    if (version !== messageRequest || id !== activeId.value) return
    const box = messagesBox.value
    const nearBottom = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 72
    messages.value = rows
    loadedSession = id
    if (forceBottom || switched || nearBottom) {
      await nextTick()
      if (version === messageRequest && messagesBox.value) messagesBox.value.scrollTop = messagesBox.value.scrollHeight
    }
  } catch {
    if (version === messageRequest && switched) messages.value = []
  } finally {
    if (version === messageRequest) messagesInFlight = false
  }
}
async function startChat() {
  if (starting.value) return
  starting.value = true
  try {
    const session = await api.value.openPlatformChat()
    await load()
    const target = session?.sessionId && sessions.value.find(s => String(s.sessionId) === String(session.sessionId))
    if (target) await select(target.sessionId)
  } catch (failure) { handleError(failure) } finally { starting.value = false }
}
async function select(id) {
  activeId.value = id
  quoting.value = null
  await loadMessages()
  const session = sessions.value.find(s => String(s.sessionId) === String(id))
  if (session?.unread) {
    try { await api.value.readChatSession(id); session.unread = 0; emit('read') } catch { /* 已读失败不打断阅读 */ }
  }
}
// 引用/撤回：口径与创作者端 PlatformChat 一致（仅未撤回的普通消息可引用；撤回限本人 2 分钟内文本）。
const quoting = ref(null)
const recalling = ref(false)
const RECALL_WINDOW_MS = 120000
function startQuote(message) { quoting.value = message }
function canRecall(message) {
  if (message.recalled || !isMine(message)) return false
  if (message.msgType === 'SYSTEM') return false
  const date = chatMessageDate(message)
  return date !== null && Date.now() - date.getTime() <= RECALL_WINDOW_MS
}
async function recall(message) {
  if (recalling.value) return
  recalling.value = true
  try {
    await api.value.recallChatMessage(activeId.value, message.messageId)
    await loadMessages()
  } catch (failure) { handleError(failure) } finally { recalling.value = false }
}
async function send() {
  if (sending.value || !draft.value.trim() || !activeId.value) return
  sending.value = true
  try {
    await api.value.sendChatMessage(activeId.value, draft.value.trim(), quoting.value?.messageId)
    draft.value = ''
    quoting.value = null
    await loadMessages(true)
  } catch (failure) { handleError(failure) } finally { sending.value = false }
}
async function markAllRead() {
  if (marking.value) return
  marking.value = true
  try {
    await Promise.all(sessions.value.filter(s => s.unread).map(s => api.value.readChatSession(s.sessionId).catch(() => null)))
    sessions.value.forEach(s => { s.unread = 0 })
    emit('read')
  } finally { marking.value = false }
}
// 长连接在线时轮询只作兜底（60s）；连接不可用时退回 5s，保证行为不依赖单条链路。
const POLL_CONNECTED_MS = 60000
const POLL_DISCONNECTED_MS = 5000
let realtimeOff = []
function restartPoll() {
  clearInterval(poll)
  poll = props.open && !(typeof document !== 'undefined' && document.hidden)
    ? setInterval(() => { loadMessages(false, { background: true }) }, isRealtimeConnected() ? POLL_CONNECTED_MS : POLL_DISCONNECTED_MS)
    : null
}
function onVisibilityChange() {
  restartPoll()
  if (props.open && typeof document !== 'undefined' && !document.hidden) loadMessages(false, { background: true })
}
// 会话打开期间保持刷新；sessionId 变化（例如从另一个询盘点「打开沟通」）也要重新选会话。
watch([() => props.open, () => props.sessionId], ([open]) => {
  if (open) load()
  restartPoll()
}, { immediate: true })
onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  realtimeOff = [
    onRealtime('connected', restartPoll),
    onRealtime('disconnected', restartPoll),
    onRealtime('reconnect', () => { if (props.open) { load(); loadMessages() } }),
    onRealtime('chat', frame => { if (!props.open) return; if (frame?.sessionId && String(frame.sessionId) !== String(activeId.value)) load(); else loadMessages() })
  ]
})
onBeforeUnmount(() => { document.removeEventListener('visibilitychange', onVisibilityChange); realtimeOff.forEach(off => off()); realtimeOff = []; clearInterval(poll) })
</script>
<style scoped src="../assets/styles/platform-chat.css"></style>
