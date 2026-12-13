<template>
  <div class="enterprise-portal" :class="{ 'rail-collapsed': railCollapsed }">
    <LoadState v-if="blockingPending || blockingError" :pending="blockingPending" :error="blockingError" :retry="load" loading-text="正在确认账号身份…" />
    <template v-else-if="api">
      <!-- 首页保持沉浸式落地页，不挂工作台顶栏与左侧目录。 -->
      <header v-if="showChrome" class="topbar">
        <button class="brand" type="button" aria-label="回到采购工作台" @click="goWorkbench">
          <span class="brand-mark" aria-hidden="true">剧</span><b>剧云策</b><small>个人版权采购中心</small>
        </button>
        <span class="topbar-sep" aria-hidden="true"></span>
        <nav class="topnav" aria-label="主导航">
          <button type="button" :aria-current="currentView === 'dashboard' ? 'page' : undefined" @click="goWorkbench">采购工作台</button>
          <button type="button" :aria-current="currentView === 'demand' ? 'page' : undefined" @click="goDemand"><el-icon aria-hidden="true"><Tickets /></el-icon><span>我的任务</span></button>
        </nav>
        <div class="topbar-right">
          <button v-if="realNameChip" class="verify-chip" type="button" @click="accountCommand('profile')">⚠ 实名认证{{ realNameChip }}</button>
          <button type="button" class="topbar-link" aria-label="会话消息" aria-haspopup="dialog" title="会话消息" @click="openMessagePage()"><el-icon aria-hidden="true"><Bell /></el-icon><span v-if="messageUnread" class="badge">{{ badge(messageUnread) }}</span></button>
          <button type="button" class="topbar-link" aria-label="联系平台客服" title="平台客服" @click="openConversationPage()"><el-icon aria-hidden="true"><ChatDotRound /></el-icon><span v-if="chatUnread" class="badge">{{ badge(chatUnread) }}</span></button>
          <el-dropdown trigger="click" @command="accountCommand">
            <button class="avatar-btn" type="button" aria-label="账号菜单">
              <span class="company-mark">
                <img v-if="auth.avatar && !avatarBroken" :src="auth.avatar" :alt="auth.name + '的头像'" @error="avatarBroken = true">
                <template v-else>{{ auth.mark }}</template>
              </span>
              <span class="account-name">{{ auth.name }}</span><el-icon><ArrowDown /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu class="portal-account-menu">
                <div class="account-who"><b>{{ auth.name }}</b><span>{{ auth.note }}</span></div>
                <el-dropdown-item command="profile">个人资料</el-dropdown-item>
                <el-dropdown-item command="feedback">意见反馈</el-dropdown-item>
                <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <!-- 采购工作台常驻目录：仅在 /dashboard 显示；/demand 与首页都不挂侧栏。 -->
      <aside v-if="showRail" class="rail" aria-label="采购工作台目录">
        <div class="rail-panel">
          <div v-show="!railCollapsed" class="rail-head"><b>采购目录</b><small>{{ auth.name }} · 采购者</small></div>
          <nav v-show="!railCollapsed" id="enterprise-workbench-nav" class="rail-nav" aria-label="目录">
            <div class="rail-group">
              <span>总览</span>
              <button type="button" class="rail-item" :aria-current="activeModule === 'desk' ? 'page' : undefined" @click="goModule('desk')">
                <span class="rail-copy"><b>采购工作台</b><small>今日待办与采购概览</small></span>
              </button>
            </div>
            <div class="rail-group">
              <span>交易</span>
              <button type="button" class="rail-item" :aria-current="activeModule === 'market' ? 'page' : undefined" @click="goModule('market')">
                <span class="rail-copy"><b>交易广场</b><small>热门榜与全部作品</small></span><em>HOT</em>
              </button>
              <button type="button" class="rail-item" :aria-current="activeModule === 'copyright' ? 'page' : undefined" @click="goModule('copyright')">
                <span class="rail-copy"><b>版权</b><small>资产、证书与交割</small></span>
              </button>
              <button type="button" class="rail-item" :aria-current="activeModule === 'orders' ? 'page' : undefined" @click="goModule('orders')">
                <span class="rail-copy"><b>订单</b><small>询盘、合同与印章</small></span><em v-if="railOrders">{{ railOrders }}</em>
              </button>
            </div>
          </nav>
          <div class="rail-bottom">
            <div v-show="!railCollapsed" class="rail-foot">
              <b>剧云策 · 采购中心</b>
              <p>先试读，后洽谈。</p>
              <button type="button" class="rail-service" @click="openConversationPage()">联系平台客服</button>
            </div>
            <button class="back-icon-btn rail-toggle" type="button" aria-controls="enterprise-workbench-nav" :aria-expanded="!railCollapsed" :aria-label="railToggleLabel" :title="railToggleLabel" @click="railCollapsed = !railCollapsed">
              <el-icon aria-hidden="true"><ArrowRight v-if="railCollapsed" /><ArrowLeft v-else /></el-icon>
            </button>
          </div>
        </div>
      </aside>

      <main class="portal-main" :class="{ 'home-main': currentView === 'home', 'has-rail': showRail }">
        <router-view v-slot="{ Component }">
          <component :is="Component" ref="desk" @inquiry-created="onInquiryCreated" @open-work="openWork"
                     @clear-focus="clearTradeFocus" @open-messages="openMessagePage" />
        </router-view>
      </main>

      <SourcingAgentBubble v-if="currentView === 'home' || activeModule === 'market'" :user="user"
        @require-login="router.push({ path: '/login', query: { redirect: route.fullPath } })"
        @open-work="openWork" @inquire-work="openAgentInquiry" @open-platform-chat="openConversationPage" />

      <!-- 作品、消息、客服与账号浮层（按需异步挂载，不阻塞首屏且不打入主包） -->
      <template v-if="user">
        <WorkDetailPage v-if="mountedOverlays.detail" ref="detail" :open="!!activeCard" :work-id="activeCard?.workId" :purchase="activeCard" :status="activeCard?.status || '购买中'"
                        :class="{ 'agent-market-detail': activeCard?.status === '市场作品' }"
                        @close="activeCard = null" @preview="previewChapter" />
        <ChapterReader v-if="mountedOverlays.reader" :open="!!reader" :index="reader?.index || 0" :total="readerChapters.length" :chapter-id="reader?.chapterId"
                       :next-chapter-id="nextReaderChapterId"
                       :title="reader?.title || ''" :work-title="activeCard?.title || ''" :author="detail?.work?.authorName || ''" :full-access="detail?.hasFullAccess"
                       @close="reader = null" @step="stepChapter" />
        <MessagePage v-if="mountedOverlays.message" :open="messageOpen" :initial-tab="messageInitialTab" :initial-session-id="messageSessionId"
                     @close="closeMessages" @read="refreshUnread" @leave-session="refreshAfterSession" @open-trade="openTradeFrom" />
        <ConversationPage v-if="mountedOverlays.conversation" :open="conversationOpen" :session-id="conversationSession" @close="conversationOpen = false" @read="refreshUnread" />
        <AccountDrawer v-if="mountedOverlays.account" v-model="accountOpen" :initial-tab="accountTab" @verified="realName = $event" />
      </template>
    </template>
  </div>
</template>
<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowDown, ArrowLeft, ArrowRight, Bell, ChatDotRound, Tickets } from '@element-plus/icons-vue'
import LoadState from '../components/LoadState.vue'
import * as enterpriseApi from '../api/enterprise.js'
import { getInfo, getToken, clearSession, isAuthFailure, logout } from '../auth.js'
import { clearChapterCache } from '../utils/chapterCache.js'
import { requireLogin } from '../utils/market.js'
import { portalKey } from '../utils/portal.js'
import { createOrderFirstPage } from '../utils/orderFirstPage.js'
import { useWorkPageSize } from '../utils/workPageSize.js'
import { friendlyErrorMessage } from '../utils/friendly-error.js'
import { connectRealtime, disconnectRealtime, isRealtimeConnected, onRealtime } from '../utils/realtime-socket.js'
import { avatarText, avatarUrl, realNameStatus, state } from '../utils/enterprise.js'

const WorkDetailPage = defineAsyncComponent(() => import('../components/WorkDetailPage.vue'))
const ChapterReader = defineAsyncComponent(() => import('../components/ChapterReader.vue'))
const MessagePage = defineAsyncComponent(() => import('../components/MessagePage.vue'))
const ConversationPage = defineAsyncComponent(() => import('../components/ConversationPage.vue'))
const AccountDrawer = defineAsyncComponent(() => import('../components/AccountDrawer.vue'))
const SourcingAgentBubble = defineAsyncComponent(() => import('../components/agent/SourcingAgentBubble.vue'))

const router = useRouter()
const railCollapsed = ref(false)
const railToggleLabel = computed(() => railCollapsed.value ? '展开侧目录' : '收起侧目录')
const route = useRoute()
const api = shallowRef(enterpriseApi)
const user = ref(null)
const pending = ref(Boolean(getToken()))
const blockingPending = computed(() => pending.value && !route.meta.public)
const blockingError = computed(() => error.value && !route.meta.public ? error.value : '')
const mountedOverlays = reactive({ detail: false, reader: false, message: false, conversation: false, account: false })
const orderFirstPage = createOrderFirstPage(params => api.value.listOrders(params), getToken)
const orderPageSize = useWorkPageSize(2)
const error = ref('')
const realName = ref(null)
// 头像地址失效（历史开发机地址、已删除文件）时回落到汉字圆标，避免破图图标与 alt 文案溢出圆形。
const avatarBroken = ref(false)
const accountOpen = ref(false)
const accountTab = ref('profile')
const messageOpen = ref(false)
const messageInitialTab = ref('')
const messageSessionId = ref(null)
const conversationOpen = ref(false)
const conversationSession = ref(null)
const activeCard = ref(null)
const reader = ref(null)
const readerChapters = ref([])
const nextReaderChapterId = computed(() => {
  if (!reader.value) return null
  return readerChapters.value[(reader.value.index ?? -1) + 1]?.chapterId ?? null
})
// 顶栏铃铛汇总业务通知和交易会话，客服单独计数。
const unread = reactive({ message: 0, chat: 0, trade: 0 })
// 左侧目录「订单」旁的进行中数量：真实订单数，不做演示占位。
const railOrders = ref(0)
const desk = ref(null)
const detail = ref(null)
let generation = 0

const auth = computed(() => ({
  mark: avatarText(user.value?.nickname || user.value?.userName),
  avatar: avatarUrl(user.value?.avatar),
  name: user.value?.nickname || user.value?.userName || '个人账号',
  note: state(realNameStatus, realName.value?.status, '认证状态待确认').label
}))
const messageUnread = computed(() => unread.message + unread.trade)
const chatUnread = computed(() => unread.chat)
const realNameChip = computed(() => {
  const status = realName.value?.status
  if (!status || status === 'APPROVED') return ''
  return status === 'PENDING' ? '审核中' : '未完成'
})
// 顶栏/目录归属：首页单独一屏；/demand 与 /dashboard 共用顶栏，但只有 /dashboard 常驻目录。
const currentView = computed(() => {
  if (route.path === '/demand' || route.path.startsWith('/demand/')) return 'demand'
  return route.path === '/' ? 'home' : 'dashboard'
})
const showChrome = computed(() => currentView.value !== 'home')
const showRail = computed(() => currentView.value === 'dashboard' && route.path === '/dashboard')
const activeModule = computed(() => {
  if (!showRail.value) return ''
  const module = String(route.query.module || 'desk')
  return ['desk', 'market', 'copyright', 'orders'].includes(module) ? module : 'desk'
})
const canWarmOrders = computed(() => !pending.value && user.value && showRail.value && activeModule.value !== 'orders')
watch([canWarmOrders, orderPageSize], ([ready, size], _, onCleanup) => {
  if (!ready) return
  const timer = setTimeout(() => orderFirstPage.warm({ role: 'buyer', pageNum: 1, pageSize: size }), 350)
  onCleanup(() => clearTimeout(timer))
})
function badge(value) { return value > 99 ? '99+' : value }
// 未登录时按目标页签给出对应文案，别拿「采购工作台」去问要不要发布任务。
const viewFeature = { '/': '发现好故事', '/dashboard': '采购工作台', '/demand': '任务发布' }
async function goView(path) {
  if (path !== '/' && !await requireLogin(router, viewFeature[path] || '采购工作台', path)) return
  closeAll()
  if (route.path !== path || route.query.module) router.push(path)
}
function goWorkbench() { goView('/dashboard') }
function goDemand() { goView('/demand') }
// 目录切换统一走 query：刷新不丢当前模块、浏览器回退可直接还原。
function goModule(module, tab = '') {
  closeAll()
  const query = { module }
  if (tab) query.tab = tab
  if (route.path === '/dashboard' && String(route.query.module || 'desk') === module && String(route.query.tab || '') === tab) return
  router.push({ path: '/dashboard', query })
}
function refreshAfterSession() {
  desk.value?.load?.()
  refreshUnread()
  refreshRailOrders()
}
// 换头像后要重新允许加载。
watch(() => user.value?.avatar, () => { avatarBroken.value = false })

function closeMessages() { messageOpen.value = false; messageInitialTab.value = ''; messageSessionId.value = null }
function closeAll() { closeMessages(); conversationOpen.value = false; accountOpen.value = false; activeCard.value = null; reader.value = null }
function openWork(card) {
  if (card) mountedOverlays.detail = true
  activeCard.value = card || null
}
function openAgentInquiry(work) {
  if (work?.workId == null) return
  router.replace({ path: '/', query: { ...route.query, workId: String(work.workId), action: 'inquiry' } })
}
function openMessagePage(tab = '', sessionId = null) {
  conversationOpen.value = false
  mountedOverlays.message = true
  messageInitialTab.value = typeof tab === 'string' ? tab : ''
  messageSessionId.value = sessionId
  messageOpen.value = true
}
function openConversationPage(sessionId = null) {
  mountedOverlays.conversation = true
  conversationSession.value = sessionId
  conversationOpen.value = true
}
// 会话走抽屉；订单 / 合同 / 询盘 / 印章走工作台 orders 整页模块，URL 可刷新可回退。
function openTrade(panel = 'inquiry', bizId = null) {
  if (panel === 'session') {
    return openMessagePage('session', bizId)
  }
  const tab = ['order', 'contract', 'inquiry'].includes(panel) ? panel : 'order'
  openOrdersModule(tab, bizId)
}
function openDeliveryByOrder(orderId) {
  if (!orderId) return
  closeAll()
  return router.push({ path: '/dashboard', query: { module: 'copyright', deliveryOrderId: String(orderId) } })
}
function openOrdersModule(tab = 'order', bizId = null) {
  closeAll()
  const query = { module: 'orders', tab }
  if (bizId != null && bizId !== '') query.focusId = String(bizId)
  router.push({ path: '/dashboard', query })
}
function clearTradeFocus() {
  if (!route.query.focusId) return
  const { focusId, ...query } = route.query
  router.replace({ path: route.path, query })
}
// 通知跳转：任务域通知跳 /demand/{id} 看审核意见；其他交易通知落到 orders 模块对应 Tab 并定位业务主键。
function openTradeFrom(payload) {
  closeMessages()
  if (payload?.demand) {
    // 换页面前收掉同层浮层，否则抽屉会盖在任务详情上
    const id = payload.bizId != null && payload.bizId !== '' ? encodeURIComponent(String(payload.bizId)) : ''
    router.push(id ? `/demand/${id}` : '/demand/published')
    return
  }
  const tab = payload?.tab || 'inquiry'
  openOrdersModule(tab, payload?.bizId)
}
// 作品详情页里的「章节预览」：用已加载的章节列表定位当前章。
function previewChapter(index) {
  const chapters = detail.value?.chapters || []
  const chapter = chapters[index]
  if (!chapter) return
  mountedOverlays.reader = true
  readerChapters.value = chapters
  reader.value = { index, chapterId: chapter.chapterId, title: chapter.chapterTitle || `第 ${chapter.chapterNo || index + 1} 章` }
}
function stepChapter(index) { previewChapter(index) }
let unreadInFlight = null
function refreshUnread() {
  if (!user.value || !api.value) return Promise.resolve()
  if (unreadInFlight) return unreadInFlight
  unreadInFlight = Promise.allSettled([
    api.value.unreadCount(),
    api.value.chatUnreadCount('ADMIN'),
    api.value.chatUnreadCount('TRADE')
  ]).then(([msgRes, chatRes, tradeRes]) => {
    if (msgRes.status === 'fulfilled') unread.message = msgRes.value
    if (chatRes.status === 'fulfilled') unread.chat = chatRes.value
    if (tradeRes.status === 'fulfilled') unread.trade = tradeRes.value
  }).finally(() => {
    unreadInFlight = null
  })
  return unreadInFlight
}
// 与消息中的待办使用同一个进行中订单口径，只取总数所需的一页。
async function refreshRailOrders() {
  if (!user.value || !api.value) return
  try {
    const result = await api.value.listOrders({ todoOnly: true, pageNum: 1, pageSize: 1 })
    railOrders.value = Number(result?.total) || 0
  } catch { /* 数量拿不到就不显示角标 */ }
}
function handleError(failure, { silent = false } = {}) {
  if (isAuthFailure(failure)) { router.replace({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } }); return true }
  if (!silent) ElMessage.error(friendlyErrorMessage({ status: failure?.status, code: failure?.code, message: failure?.message }))
  return false
}
function onInquiryCreated(result) {
  refreshUnread()
  if (result?.inquiryId != null) openTradeFrom({ tab: 'inquiry', bizId: result.inquiryId })
}
async function load() {
  const current = ++generation
  orderFirstPage.clear()
  error.value = ''
  if (!getToken()) {
    user.value = null
    pending.value = false
    return
  }
  pending.value = true
  try {
    const result = await getInfo()
    if (current !== generation) return
    user.value = result.user
    refreshUnread()
    // 实名认证状态于顶栏提醒，失败时按未确认显示。
    api.value.getRealName().then(value => { if (current === generation) realName.value = value }).catch(() => {})
  } catch (failure) {
    if (current !== generation) return
    if (isAuthFailure(failure)) {
      clearSession(); user.value = null
      if (!route.meta.public) await router.replace({path: '/login', query: {redirect: route.fullPath}})
      return
    }
    error.value = failure.message || '无法连接服务，请稍后重试'
  } finally { if (current === generation) pending.value = false }
  await nextTick()
  if (current === generation) refreshRailOrders()
}
async function leave() {
  ++generation
  orderFirstPage.clear()
  clearChapterCache()
  try { await logout() } catch { ElMessage.warning('服务端退出未成功，已清理本地登录状态') }
  user.value = null; closeAll()
  Object.assign(mountedOverlays, { detail: false, reader: false, message: false, conversation: false, account: false })
  await router.replace('/')
}
function accountCommand(command) {
  if (command === 'logout') { leave(); return }
  mountedOverlays.account = true
  accountTab.value = command
  accountOpen.value = true
}
function onKeydown(event) {
  if (event.key !== 'Escape') return
  reader.value = null
}
// 长连接在线时角标无需定时轮询：帧到达即补拉一次；断开则退回 5s 轮询；页面不可见时暂停轮询。
let realtimeOff = []
let unreadTimer = null
// 浏览器里 setInterval 返回的是 number，不能像 Node 那样挂属性，间隔另存一个变量。
let unreadCadence = 0
function applyUnreadCadence() {
  if (!user.value || (typeof document !== 'undefined' && document.hidden)) {
    clearInterval(unreadTimer); unreadTimer = null; unreadCadence = 0
    return
  }
  const wanted = isRealtimeConnected() ? 60000 : 5000
  if (unreadTimer && unreadCadence === wanted) return
  clearInterval(unreadTimer)
  unreadTimer = setInterval(refreshUnread, wanted)
  unreadCadence = wanted
}
function onVisibilityChange() {
  applyUnreadCadence()
  if (typeof document !== 'undefined' && !document.hidden && user.value) refreshUnread()
}
onMounted(() => {
  load()
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('visibilitychange', onVisibilityChange)
  watch(user, value => {
    if (value) connectRealtime(); else disconnectRealtime()
    applyUnreadCadence()
  }, { immediate: true })
  realtimeOff = [
    onRealtime('connected', applyUnreadCadence),
    onRealtime('disconnected', applyUnreadCadence),
    onRealtime('reconnect', refreshUnread),
    onRealtime('notification', refreshUnread),
    onRealtime('chat', refreshUnread)
  ]
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  realtimeOff.forEach(off => off()); realtimeOff = []
  clearInterval(unreadTimer)
  disconnectRealtime()
})
provide(portalKey, { api, user, handleError, refreshUnread, unread, openTrade, openDeliveryByOrder, orderFirstPage })
</script>
<style scoped>
.portal-main.home-main { padding: 0; }
.topbar .brand-mark { display: grid; place-items: center; width: 28px; height: 28px; flex: none; border-radius: 6px; background: var(--brand); color: #fff; font: 700 14px var(--serif); }
.topbar .brand { display: inline-flex; align-items: center; gap: 10px; flex: none; border: 0; background: none; padding: 0; color: var(--ink); cursor: pointer; }
.topbar .brand b { font: 700 19px var(--serif); letter-spacing: .06em; }
.topbar .brand small { padding-left: 12px; border-left: 1px solid var(--line-2); color: var(--muted); font-size: 12.5px; letter-spacing: .06em; white-space: nowrap; }
.topbar .verify-chip { flex: none; padding: 4px 9px; border: 1px solid var(--line-2); border-radius: 999px; background: var(--goldsoft); color: var(--gold); font-size: 12px; cursor: pointer; }
.agent-market-detail :deep(.work-detail-columns) { grid-template-columns: minmax(0, 1fr); }
.agent-market-detail :deep(.work-detail-columns > aside) { display: none; }
</style>
