<template>
  <!-- 订单整页模块与顶栏会话抽屉共用同一份数据与操作：embedded 时内联铺在工作台主区，会话 Tab 只在抽屉出现。 -->
  <PortalLayer :inline="embedded" v-model="visible" :title="panelTitle" class="cooperation-drawer" wide>
    <template #tabs><slot name="tabs"></slot></template>
    <div class="panel-content">
      <!-- ═══ 询盘 Tab ═══ -->
      <template v-if="tab === 'inquiry'">
        <Teleport :to="filterTarget || 'body'" :disabled="!filterTarget"><div class="filter-bar">
          <select v-model="inquiryStatus" class="filter-select" aria-label="询盘状态" @change="inquiryPageNum = 1; loadInquiries()"><option value="">全部状态</option><option value="pending">待处理</option><option value="quoted">议价中</option><option value="deal">已达成</option><option value="rejected">已拒绝</option><option value="closed">已关闭</option></select>
          <input v-model="inquiryKeyword" class="filter-input" type="search" aria-label="搜索询盘" placeholder="搜索作品/询盘号" @keyup.enter="inquiryPageNum = 1; loadInquiries()">
        </div></Teleport>
        <TradeRecordPager :page="inquiryPageNum" :page-size="pageSize" :total="inquiryTotal" label="询盘"
                          :pending="inquiryPending" :error="inquiryError" :retry="loadInquiries" empty-text="暂无询盘记录"
                          @update:page="inquiryPageNum = $event; loadInquiries()">
          <div v-for="inq in inquiries" :key="inq.inquiryId" class="order-card" :class="{ 'flash-focus': String(inq.inquiryId) === String(highlightInquiryId) }" :data-focus="'inquiry-' + inq.inquiryId">
            <div class="order-cover">
              <img v-if="inq.workCover" :src="coverUrl(inq.workCover)" alt="" loading="lazy" decoding="async" />
              <span v-else class="glyph">{{ (inq.workTitle || '询').slice(0, 1) }}</span>
            </div>
            <div class="order-body">
              <div class="order-top">
                <b>《{{ inq.workTitle || '作品#' + inq.workId }}》</b>
                <span class="status-tag" :class="'tag-' + inq.status">{{ inquiryStatusLabel(inq.status) }}</span>
              </div>
              <p class="order-meta">询盘号：{{ inq.inquiryNo || '#' + inq.inquiryId }} · {{ counterpartyOf(inq).role }}：{{ counterpartyOf(inq).name }}</p>
              <p class="order-meta">预算：{{ moneyFromFen(inq.budget) }} · 授权：{{ licenseLabel(inq.licenseType) }}</p>
              <p v-if="inq.intendedUse" class="order-meta">用途：{{ inq.intendedUse }}</p>
              <p v-if="inq.message" class="order-meta">留言：{{ inq.message }}</p>
              <div class="order-foot">
                <span class="cost">创建于 {{ dateText(inq.createdAt) }}</span>
                <div class="foot-actions">
                  <button v-if="canCancelInquiry(inq)" type="button" class="btn sm ghost" :disabled="inquiryCancellingId === inq.inquiryId" @click="doCancelInquiry(inq)">取消询盘</button>
                  <button v-if="['quoted', 'deal'].includes(inq.status)" type="button" class="btn sm" :disabled="inq._openingSession" @click="openSessionForInquiry(inq)">{{ inq._hasSession ? '进入交易会话' : '创建交易会话' }}</button>
                </div>
              </div>
            </div>
          </div>
        </TradeRecordPager>
      </template>

      <!-- ═══ 会话 Tab ═══ -->
      <template v-else-if="tab === 'session'">
        <div class="session-layout">
          <div class="session-list-panel">
            <div class="session-search" @keydown.esc="onSessionSearchEscape">
              <button ref="sessionSearchButton" type="button" class="session-search-toggle" :aria-label="sessionSearchOpen ? '收起搜索' : '搜索会话'"
                      :aria-expanded="sessionSearchOpen" :aria-controls="sessionSearchId" @click="toggleSessionSearch">
                <el-icon aria-hidden="true"><Search /></el-icon>
              </button>
              <input v-show="sessionSearchOpen" :id="sessionSearchId" ref="sessionSearchInput" v-model="sessionKeyword" class="filter-input session-search-input"
                     type="search" aria-label="搜索交易会话" placeholder="搜索会话/对方/消息">
            </div>
            <LoadState :pending="sessionListPending" :error="sessionListError" :retry="loadTradeSessions" />
            <div v-if="!sessionListPending && !sessions.length" class="load-state"><p>暂无交易会话</p></div>
            <div v-else-if="!sessionListPending && sessions.length && !filteredSessions.length" class="load-state"><p>无匹配会话</p></div>
            <button v-for="s in filteredSessions" :key="s.sessionId" type="button" class="session-item" :class="{ active: chatSessionId === s.sessionId }" :aria-pressed="chatSessionId === s.sessionId" @click="selectSession(s)">
              <span class="session-top"><b>《{{ s.businessName || '会话#' + s.sessionId }}》</b><span v-if="s.unread" class="unread-badge">{{ s.unread }}</span></span>
              <span class="session-peer cost">{{ s.peerName || '用户' + s.peerId }}</span>
              <span v-if="s.lastMessage" class="session-last">{{ s.lastMessage }}</span>
            </button>
          </div>
          <div class="session-chat-panel">
            <template v-if="chatSessionId">
              <div v-if="activeSessionInquiryId && quoteState !== 'ready'" class="negotiation-bar" role="status">
                <button v-if="quoteState === 'error'" type="button" class="btn sm quiet" @click="loadLatestQuote()">最新报价加载失败，点击重试</button>
                <span v-else>正在核对报价…</span>
              </div>
              <div v-else-if="activeSessionInquiryId" class="negotiation-bar" :class="'neg-bar-' + negTone">
                <span class="neg-amount">{{ negAmountYuan }}</span>
                <button v-if="quoteAccepted" class="btn sm quiet neg-order-btn" @click="openOrderBySession">查看订单</button>
                <span class="neg-source cost">{{ negSource }}</span>
                <button v-if="canAcceptLatest" class="btn sm" @click="doAcceptLatestQuote">接受</button>
                <span v-else-if="latestQuote && ['pending','pending_seller'].includes(latestQuote.status)" class="cost" style="font-size:12px">等待对方确认</span>
                <span v-else-if="quoteAccepted" class="neg-deal">✓ 已成交</span>
                <button v-if="latestQuote || quoteHistory.length > 1" type="button" class="btn sm quiet neg-order-btn" :aria-expanded="quoteHistoryOpen" @click="toggleQuoteHistory">{{ historyTotal ? `报价历史（${historyTotal}）` : '报价历史' }}</button>
              </div>
              <button v-if="historyError" type="button" class="btn sm quiet" @click="loadQuoteHistory()">报价历史加载失败，重试</button>
              <div v-if="quoteHistoryOpen && quoteHistory.length" class="quote-history">
                <div v-for="(q, i) in quoteHistory" :key="q.quoteId" class="quote-history-row" :class="{ latest: i === 0 }">
                  <span class="qh-round">第 {{ historyTotal - i }} 轮</span>
                  <span class="qh-who">{{ q.quoterRole === 'seller' ? '卖方报价' : '买方议价' }}<template v-if="q.quoterName"> · {{ q.quoterName }}</template></span>
                  <span class="qh-amount">{{ moneyFromFen(q.price) }}</span>
                  <span class="qh-meta">{{ licenseLabel(q.licenseType) }} · {{ quoteStatusLabel(q.status) }} · {{ dateText(q.createdAt) }}</span>
                  <span v-if="q.description" class="qh-desc">{{ q.description }}</span>
                </div>
                <button v-if="quoteHistory.length < historyTotal" type="button" class="btn sm quiet" @click="loadQuoteHistory(true)">加载更早报价</button>
              </div>
              <div class="chat-messages" ref="chatBodyEl">
                <LoadState :pending="chatLoading" />
                <p v-if="chatError" class="cost">加载失败：{{ chatError }}</p>
                <template v-if="!chatLoading">
                  <p v-if="!chatMessages.length" class="cost" style="text-align:center">暂无消息，开始沟通吧</p>
                  <div v-for="{ message: msg, marker } in timeline" :key="msg.msgId || msg.messageId">
                    <time v-if="marker" class="session-time" :datetime="marker.iso">{{ marker.label }}</time>
                    <div v-if="orderCardOf(msg)" class="order-sys-msg" @click="goToOrder(orderCardOf(msg).orderId)">订单已生成<span v-if="orderCardOf(msg).orderNo"> · {{ orderCardOf(msg).orderNo }}</span> · 点击查看</div>
                    <div v-else-if="isQuoteSysMsg(msg)" class="quote-sys-msg" :class="'qsys-' + parseQuoteSysMsg(msg.content).tag">{{ parseQuoteSysMsg(msg.content).label }}</div>
                    <div v-else-if="msg.recalled" class="recalled-msg">{{ Number(msg.senderId) === userId ? '你撤回了一条消息' : '对方撤回了一条消息' }}</div>
                    <div v-else class="trade-chat-message" :class="{ me: isMyMessage(msg) }">
                      <el-avatar v-if="!msg.isSystem && msg.msgType !== 'SYSTEM'" class="trade-chat-avatar" :size="34"
                                 :src="messageAvatar(msg)" :alt="messageName(msg) + '的头像'">{{ Array.from(messageName(msg))[0] }}</el-avatar>
                      <div class="chat-bubble">
                        <div v-if="!isMyMessage(msg)" class="bubble-name cost">{{ messageName(msg) }}</div>
                        <div class="bubble-body">
                          <div v-if="msg.quoteMessageId" class="bubble-quote">{{ msg.quoteRecalled ? '原消息已撤回' : (msg.quoteSender || '引用') + '：' + (msg.quoteText || '') }}</div>
                          {{ msg.content }}
                        </div>
                        <div v-if="canQuote(msg) || canRecall(msg)" class="bubble-actions">
                          <button v-if="canQuote(msg)" type="button" class="quote-btn" @click="startQuote(msg)">引用</button>
                          <button v-if="canRecall(msg)" type="button" class="recall-btn" :disabled="recalling" @click="recallMessage(msg)">撤回</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
              </div>
              <TradeTemplatePanel :visible="templateVisible" :session-id="chatSessionId" :inquiry-id="activeSessionInquiryId" :is-buyer="isCurrentBuyer" :license-type="currentLicenseType" @sent="onTemplateSent" />
              <div v-if="chatQuoting" class="chat-quote-bar">
                <span>引用 {{ Number(chatQuoting.senderId) === userId ? '我' : chatQuoting.senderName || '对方' }}：{{ chatQuoting.content }}</span>
                <button type="button" @click="chatQuoting = null">×</button>
              </div>
              <div class="chat-input-row">
                <button type="button" class="template-toggle-btn" :class="{ active: templateVisible }" :aria-expanded="templateVisible" @click="templateVisible = !templateVisible">常用语</button>
                <label class="quote-amount-box" :title="isCurrentBuyer ? '修改金额后可不带文字直接发送议价' : '修改金额后可不带文字直接发送报价'">
                  <span class="quote-yen">¥</span>
                  <input v-model="quoteAmountInput" class="quote-amount-input" :disabled="quoteState !== 'ready'" type="number" min="0.01" step="0.01" :placeholder="isCurrentBuyer ? '议价金额' : '报价金额'" @keydown.enter.exact.prevent="sendFreeText">
                </label>
                <textarea v-model="chatInput" class="chat-textarea" rows="1" placeholder="输入消息" @keydown.enter.exact.prevent="sendFreeText"></textarea>
                <button type="button" class="send-btn" :disabled="chatSending || !canSendMessage" @click="sendFreeText">发送</button>
              </div>
            </template>
            <div v-else class="load-state"><p>选择一个会话开始沟通</p></div>
          </div>
        </div>
      </template>

      <!-- ═══ 合同 Tab ═══ -->
      <template v-else-if="tab === 'contract'">
        <ContractPanel ref="contractPanelRef" :user-id="userId" :filter-target="filterTarget" />
      </template>

      <!-- ═══ 订单 Tab ═══ -->
      <template v-else-if="tab === 'order'">
        <Teleport :to="filterTarget || 'body'" :disabled="!filterTarget"><div class="filter-bar">
          <select v-model="orderStatus" class="filter-select" aria-label="订单状态" @change="orderPageNum = 1; loadOrders()"><option value="">全部状态</option><option value="confirmed">待签署</option><option value="paying">付款中</option><option value="delivering">交割中</option><option value="completed">已完成</option></select>
          <input v-model="orderKeyword" class="filter-input" type="search" aria-label="搜索订单" placeholder="搜索订单号/作品/对方" @keyup.enter="orderPageNum = 1; loadOrders()">
        </div></Teleport>
        <p v-if="orderRefreshing" class="order-refresh-note" role="status">正在更新订单…</p>
        <TradeRecordPager :page="orderPageNum" :page-size="pageSize" :total="orderTotal" label="订单"
                          :pending="orderPending" :error="orderError" :retry="loadOrders" empty-text="暂无订单"
                          @update:page="goToOrderPage">
          <div v-for="o in orders" :key="o.orderId" class="order-card" :class="{ 'flash-focus': String(o.orderId) === String(highlightOrderId) }" :data-focus="'order-' + o.orderId">
            <div class="order-cover">
              <img v-if="o.workCover" :src="coverUrl(o.workCover)" alt="" loading="lazy" decoding="async" />
              <span v-else class="glyph">{{ (o.workTitle || '订').slice(0, 1) }}</span>
            </div>
            <div class="order-body">
              <div class="order-top">
                <b>《{{ o.workTitle || '订单#' + o.orderId }}》</b>
                <span class="status-tag" :class="'tag-' + o.status">{{ orderStatusLabel(o.status) }}</span>
              </div>
              <p class="order-meta">订单号：{{ o.orderNo || '#' + o.orderId }} · 买方：{{ o.buyerName || o.buyerId }} · 卖方：{{ o.sellerName || o.sellerId }}</p>
              <p class="order-meta">金额：{{ moneyFromFen(o.amount) }} · 授权：{{ licenseLabel(o.licenseType) }}</p>
              <p v-if="o.cancelReason" class="order-meta">取消原因：{{ o.cancelReason }}</p>
              <div class="order-progress">
                <div v-for="(step, i) in orderProgressSteps" :key="step.key" class="progress-step" :class="{ active: getProgressIndex(o) >= i, current: getProgressIndex(o) === i, terminated: isTerminalOrder(o) && getProgressIndex(o) < i, skipped: i === 0 && !o.contractId }">
                  <span class="progress-dot"></span>
                  <span class="progress-label">{{ step.label }}</span>
                </div>
              </div>
              <div class="order-foot">
                <span class="cost">创建于 {{ dateText(o.createdAt) }}</span>
                <fieldset class="foot-actions" :disabled="orderRefreshing">
                  <button v-if="!isTerminalOrder(o) && o.contractId" class="btn sm quiet" @click="openOrderContract(o)">查看合同</button>
                  <button v-if="isBuyerOfOrder(o) && (o.status === 'confirmed' || (o.status === 'paying' && !o.contractId))" class="btn sm ghost" @click="doCancelOrder(o)">取消订单</button>
                  <button v-if="isBuyerOfOrder(o) && o.status === 'paying'" class="btn sm" @click="doPayOrder(o)">付款</button>
                  <button v-if="isBuyerOfOrder(o) && o.status === 'delivering'" type="button" class="btn sm quiet" @click="openDeliveryByOrder(o.orderId)">查看交割</button>
                  <button v-if="isBuyerOfOrder(o) && o.status === 'delivering'" class="btn sm" @click="doCompleteOrder(o)">确认收货</button>
                </fieldset>
              </div>
            </div>
          </div>
        </TradeRecordPager>
      </template>

      <!-- 任务发布与审核在顶级页签 /demand（我发布的/发布与编辑/详情），逐轮验收在管理端，本抽屉不挂任务分区 -->
    </div>
    <PortalLayer v-model="orderContractVisible" :title="orderContractTitle" modal big>
      <div v-loading="orderContractLoading" class="preview-wrap">
        <iframe v-if="orderContractContent" class="contract-frame" :srcdoc="orderContractContent" sandbox="allow-same-origin"></iframe>
        <div v-else class="load-state"><p>{{ orderContractLoading ? '合同加载中…' : '合同内容不可用' }}</p></div>
      </div>
      <div class="contract-modal-foot">
        <button v-if="(orderContract?.status === 'completed' || orderContract?.status === 'archived') && orderContract?.signedPdfUrl" class="btn sm ghost" @click="downloadOrderContractPdf(orderContract)">下载 PDF</button>
        <button v-if="canSignOrderContract" class="btn sm" @click="orderSignVisible = true">签署合同</button>
      </div>
    </PortalLayer>
    <el-dialog v-model="paymentVisible" :title="paymentSandboxUnavailable ? '订单支付' : '支付宝沙箱支付'" width="min(360px, 94vw)" append-to-body>
      <div style="text-align:center">
        <p v-if="paymentSandboxUnavailable">支付宝沙箱暂不可用，可点击下方「跳过支付」继续交易流程。</p>
        <p v-else>测试支付，不会产生真实资金。请使用支付宝沙箱钱包扫码。</p>
        <img v-if="paymentQr" :src="paymentQr" alt="支付宝沙箱支付二维码" width="220" height="220" />
        <div v-if="!paymentSandboxUnavailable"><button type="button" class="btn" :disabled="paymentRefreshing" @click="refreshPaymentQr">{{ paymentRefreshing ? '生成新码中…' : '刷新二维码' }}</button></div>
        <p>{{ paymentMessage || (paymentSandboxUnavailable ? '' : '等待支付结果…扫码完成后会自动确认') }}</p>
        <button v-if="!paymentSandboxUnavailable" type="button" class="btn" :disabled="paymentChecking" @click="checkSandboxPayment">{{ paymentChecking ? '查询中…' : '查询支付结果' }}</button>
        <div><button type="button" class="btn ghost" :disabled="paymentDirectBusy" @click="directPayPayment">跳过支付（测试直付）</button></div>
      </div>
    </el-dialog>
    <ContractSignDialog v-if="orderSignVisible" v-model="orderSignVisible" :contract="orderContract" :user-id="userId" @signed="reloadOrderContract" />
  </PortalLayer>
</template>
<script setup>
import { computed, defineAsyncComponent, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import PortalLayer from '../../components/PortalLayer.vue'
import LoadState from '../../components/LoadState.vue'
import TradeRecordPager from '../../components/TradeRecordPager.vue'
import { useWorkPageSize } from '../../utils/workPageSize.js'
import TradeTemplatePanel from '../../components/trade/TradeTemplatePanel.vue'
import { usePortal } from '../../utils/portal.js'
import { isRealtimeConnected, onRealtime } from '../../utils/realtime-socket.js'
import { chatTimeline } from '../../utils/chatTime.js'
import { avatarUrl, contractHtml, contractMoney, dateText, asList, downloadProfileFile } from '../../utils/enterprise.js'

const ContractPanel = defineAsyncComponent(() => import('../../components/trade/ContractPanel.vue'))
const ContractSignDialog = defineAsyncComponent(() => import('../../components/trade/ContractSignDialog.vue'))

const props = defineProps({ modelValue: Boolean, initialTab: String, initialSessionId: [String, Number], focusTab: String, focusId: [String, Number], filterTarget: Object, embedded: Boolean })
const emit = defineEmits(['update:modelValue', 'clear-focus', 'update:tab'])
const { api, user, handleError, openTrade, openDeliveryByOrder, refreshUnread, orderFirstPage } = usePortal()
const visible = computed({ get: () => props.modelValue, set: v => emit('update:modelValue', v) })
const tab = ref(props.initialTab || 'inquiry')
const panelTitle = computed(() => ({ inquiry: '询盘', session: '会话', order: '订单', contract: '合同' })[tab.value] || '询盘')
const contractPanelRef = ref(null)
const userId = computed(() => Number(user.value?.userId))

// ── 工具函数 ──
// 企业端账户恒为买方：订单/报价/询盘 amount 按「分」，contractMoney 按元口径格式化。
const moneyFromFen = fen => contractMoney(Number(fen || 0) / 100)
const licenseLabel = t => ({ exclusive: '独家授权', non_exclusive: '非独家授权', adaptation: '改编授权' })[t] || t || '未指定'
const inquiryStatusLabel = s => ({ pending: '待处理', quoted: '议价中', deal: '已达成', rejected: '已拒绝', closed: '已关闭' })[s] || s
const quoteStatusLabel = s => ({ pending: '待买方响应', pending_seller: '待卖方响应', accepted: '已接受', rejected: '已拒绝', expired: '已过期' })[s] || s
const orderStatusLabel = s => ({ confirmed: '待签署', paying: '付款中', cancelled: '已取消', escrow_pending: '已托管', delivering: '交割中', completed: '已完成', refunded: '已退款' })[s] || s
const isBuyerOfOrder = o => Number(o?.buyerId) === userId.value
const isTerminalOrder = o => ['cancelled', 'refunded'].includes(o?.status)
// 封面历史数据绝对与相对混存，统一经 avatarUrl 归一到当前 API 前缀
const coverUrl = raw => avatarUrl(raw) || raw

/** 下载订单合同的已签署 PDF：带签名地址只用来取字节流，不当新页面打开（见 downloadProfileFile）。 */
async function downloadOrderContractPdf(contract) {
  try {
    await downloadProfileFile(contract.signedPdfUrl, `合同_${contract.contractNo || contract.contractId}.pdf`)
  } catch (e) {
    ElMessage.error(e.message || '合同下载失败')
  }
}
const counterpartyOf = r => {
  const isBuyer = Number(r?.buyerId) === userId.value
  const name = isBuyer ? (r.sellerName || '用户' + r.sellerId) : (r.buyerName || '用户' + r.buyerId)
  return { role: isBuyer ? '卖方' : '买方', name }
}

// ── 询盘 ──
const inquiries = ref([])
const inquiryPending = ref(false)
const inquiryError = ref('')
const inquiryRole = ref('buyer')
const inquiryStatus = ref('')
const inquiryKeyword = ref('')
const inquiryPageNum = ref(1)
const inquiryTotal = ref(0)
const pageSize = useWorkPageSize(2)

let inquiryRequest = 0
async function loadInquiries({ silent = false } = {}) {
  const request = ++inquiryRequest
  if (!silent || !inquiries.value.length) inquiryPending.value = true
  inquiryError.value = ''
  try {
    const params = { pageNum: inquiryPageNum.value, pageSize: pageSize.value }
    if (inquiryRole.value) params.role = inquiryRole.value
    if (inquiryStatus.value) params.status = inquiryStatus.value
    if (inquiryKeyword.value.trim()) params.keyword = inquiryKeyword.value.trim()
    const result = await api.value.listInquiries(params)
    if (request !== inquiryRequest || disposed) return
    const total = Number(result?.total) || 0
    inquiryTotal.value = total
    const lastPage = Math.max(1, Math.ceil(total / params.pageSize))
    if (params.pageNum > lastPage) {
      inquiryPageNum.value = lastPage
      return loadInquiries()
    }
    inquiries.value = asList(result)
    syncSessionFlags()
  } catch (e) {
    if (request !== inquiryRequest || disposed) return
    inquiryError.value = e.message
    await handleError(e)
  } finally {
    if (request === inquiryRequest) inquiryPending.value = false
  }
}

async function openSessionForInquiry(inq) {
  if (inq._openingSession) return
  inq._openingSession = true
  try {
    const sessionId = inq._sessionId || (await api.value.createTradeChat(inq.inquiryId))?.sessionId
    if (!sessionId) return
    inq._hasSession = true
    inq._sessionId = sessionId
    openTrade('session', sessionId)
  } catch (e) { await handleError(e) }
  finally { inq._openingSession = false }
}

// 取消询盘：走后端 closeInquiry（仅买方、pending/quoted/rejected 可关，accepted 为存量兼容），与 App 端 canClose 同口径；
// 本列表恒为 role=buyer，buyerId 缺失时按列表口径放行，buyerId 存在但非本人则不渲染按钮，前端不与后端抢状态机。
const inquiryCancellingId = ref(null)
const canCancelInquiry = inq => ['pending', 'quoted', 'rejected', 'accepted'].includes(inq?.status) && (inq.buyerId == null || Number(inq.buyerId) === userId.value)
async function doCancelInquiry(inq) {
  if (!inq?.inquiryId || inquiryCancellingId.value === inq.inquiryId) return
  try { await ElMessageBox.confirm('确定取消该询盘吗？取消后无法恢复，卖方将收到询盘关闭通知。', '取消询盘', { type: 'warning', confirmButtonText: '确定取消', cancelButtonText: '再想想' }) } catch { return }
  inquiryCancellingId.value = inq.inquiryId
  try { await api.value.closeInquiry(inq.inquiryId); ElMessage.success('询盘已取消'); await loadInquiries() } catch (e) { await handleError(e) }
  finally { inquiryCancellingId.value = null }
}

// ── 订单跳转：接受报价动作、议价栏「查看订单」、消息流 [订单] 卡片共用（复用通知跳转的 flashFocus 定位高亮） ──
function goToOrder(orderId) {
  const id = Number(orderId)
  if (id) openTrade('order', id)
}

/** 议价栏按钮：按当前会话的询盘回查订单再跳转 */
async function openOrderBySession() {
  const inqId = activeSessionInquiryId.value
  if (!inqId) return
  try {
    const order = await api.value.getOrderByInquiry(inqId)
    if (order?.orderId) await goToOrder(order.orderId)
    else ElMessage.warning('尚未查询到关联订单')
  } catch (e) { await handleError(e) }
}

/** 解析 [订单]{json} 系统消息载荷；JSON 无效返回 null（回落为普通消息渲染） */
function orderCardOf(msg) {
  if (!msg.isSystem && msg.msgType !== 'SYSTEM') return null
  const c = msg.content || ''
  if (!c.startsWith('[订单]')) return null
  try {
    const p = JSON.parse(c.slice('[订单]'.length))
    return Number(p?.orderId) ? { orderId: Number(p.orderId), orderNo: p.orderNo || '' } : null
  } catch { return null }
}

// ── 会话列表 ──
const sessions = ref([])
let disposed = false
const sessionListPending = ref(false)
const sessionListError = ref('')
const activeSessionInquiryId = ref(null)
const sessionSearchOpen = ref(false)
const sessionSearchId = useId()
const sessionSearchInput = ref(null)
const sessionSearchButton = ref(null)
async function toggleSessionSearch() {
  if (sessionSearchOpen.value) return closeSessionSearch()
  sessionSearchOpen.value = true
  await nextTick()
  sessionSearchInput.value?.focus()
}
function closeSessionSearch() {
  sessionSearchOpen.value = false
  sessionKeyword.value = ''
  sessionSearchButton.value?.focus()
}
function onSessionSearchEscape(event) {
  if (!sessionSearchOpen.value) return
  event.stopPropagation()
  closeSessionSearch()
}
// 会话列表为全量返回（无分页），搜索走客户端过滤：按会话名/对方昵称/最后一条消息模糊匹配
const sessionKeyword = ref('')
const filteredSessions = computed(() => {
  const kw = sessionKeyword.value.trim().toLowerCase()
  if (!kw) return sessions.value
  return sessions.value.filter(s =>
    String(s.businessName || '').toLowerCase().includes(kw)
    || String(s.peerName || '').toLowerCase().includes(kw)
    || String(s.lastMessage || '').toLowerCase().includes(kw))
})

async function loadTradeSessions({ silent = false } = {}) {
  if (!silent || !sessions.value.length) sessionListPending.value = true
  sessionListError.value = ''
  try {
    const result = await api.value.listTradeSessions()
    sessions.value = asList(result)
    syncSessionFlags()
  } catch (e) { sessionListError.value = e.message }
  finally { sessionListPending.value = false }
}

function syncSessionFlags() {
  const sessionByInquiry = new Map(sessions.value.filter(s => s.inquiryId != null).map(s => [String(s.inquiryId), s]))
  for (const inq of inquiries.value) {
    const session = sessionByInquiry.get(String(inq.inquiryId))
    if (session) {
      inq._hasSession = true
      inq._sessionId = session.sessionId
    }
  }
}

async function loadInitialSession() {
  await loadTradeSessions()
  if (disposed || !props.initialSessionId || chatSessionId.value) return
  const session = sessions.value.find(s => String(s.sessionId) === String(props.initialSessionId))
  if (session) await selectSession(session)
}

async function selectSession(s) {
  const version = ++sessionVersion
  stopChatPoll()
  quoteState.value = s.inquiryId ? 'loading' : 'idle'
  quoteHistory.value = []
  quoteHistoryOpen.value = false
  historyTotal.value = 0
  historyError.value = false
  ++quoteHistoryRequest
  ++quoteRequest
  chatSessionId.value = s.sessionId
  activeSessionInquiryId.value = s.inquiryId || null
  sessionInquiry.value = null
  // 切换会话先清空上一会话报价，避免金额输入框按旧报价预填
  latestQuote.value = null
  chatInput.value = ''
  chatMessages.value = []
  chatLoading.value = true
  chatError.value = ''
  lastMsgId = 0
  // 后台异步标为已读，不阻塞聊天记录渲染
  if (s.unread) {
    api.value.readChatSession(s.sessionId)
      .then(() => { s.unread = 0; return refreshUnread() })
      .catch(() => { /* 保留未读状态供后续重试 */ })
  }
  const tasks = [
    s.inquiryId
      ? api.value.getInquiry(s.inquiryId).then(inquiry => {
        if (version === sessionVersion && !disposed) sessionInquiry.value = inquiry
      }).catch(() => null)
      : Promise.resolve(),
    loadChatMessages(),
    s.inquiryId ? loadLatestQuote() : Promise.resolve()
  ]
  await Promise.allSettled(tasks)
  if (version !== sessionVersion || disposed) return
  await nextTick()
  if (version !== sessionVersion || disposed) return
  scrollChatBottom()
  startChatPoll()
}

// ── 交易会话聊天（报价议价在聊天中完成，对齐 APP 模式） ──
const chatSessionId = ref(null)
const activeSession = computed(() => sessions.value.find(session => session.sessionId === chatSessionId.value))
const isMyMessage = message => Number(message.senderId) === userId.value

function messagePeer(message) {
  const session = activeSession.value
  return session && String(session.peerId) === String(message.senderId) ? session : null
}

function messageName(message) {
  if (isMyMessage(message)) return user.value?.nickname?.trim() || user.value?.userName?.trim() || '我'
  return message.senderName?.trim() || messagePeer(message)?.peerName?.trim() || '对方'
}

function messageAvatar(message) {
  const senderAvatar = avatarUrl(message.senderAvatar)
  if (isMyMessage(message)) return avatarUrl(user.value?.avatar) || senderAvatar
  return senderAvatar || avatarUrl(messagePeer(message)?.peerAvatar)
}

const chatMessages = ref([])
const timeline = computed(() => chatTimeline(chatMessages.value))
const chatLoading = ref(false)
const chatError = ref('')
const chatBodyEl = ref(null)
const latestQuote = ref(null)
// 报价历史（后端倒序，首项即最新轮）：议价栏可展开逐轮追溯，不必回翻聊天里的系统卡片
const quoteHistory = ref([])
const quoteHistoryOpen = ref(false)
let quoteHistoryRequest = 0
let sessionVersion = 0
let quoteRequest = 0
const historyError = ref(false)
const quoteState = ref('idle')
const historyTotal = ref(0)
// 当前会话关联的询盘：用于定型文角色过滤、授权类型与金额兜底（会话列表不携带询盘明细）
const sessionInquiry = ref(null)
const templateVisible = ref(false)
const chatInput = ref('')
const chatSending = ref(false)
let chatPollTimer = null
let chatPollInFlight = false
let lastMsgId = 0

const negAmountYuan = computed(() => {
  if (latestQuote.value) return moneyFromFen(latestQuote.value.price)
  const inq = sessionInquiry.value || inquiries.value.find(i => i.inquiryId === activeSessionInquiryId.value)
  return moneyFromFen(inq?.budget || 0)
})
const isCurrentBuyer = computed(() => Number(sessionInquiry.value?.buyerId) === userId.value)
const currentLicenseType = computed(() => sessionInquiry.value?.licenseType || latestQuote.value?.licenseType || null) // 无版权询盘不带授权类型：不再默认 exclusive，避免报价注入脏数据
const negSource = computed(() => {
  if (!latestQuote.value) return '预算金额'
  return latestQuote.value.quoterRole === 'seller' ? '卖方报价' : '买方议价'
})
const latestQuoteFromOther = computed(() => {
  if (!latestQuote.value) return false
  const isMine = Number(latestQuote.value.quoterId) === userId.value
  return !isMine && (latestQuote.value.status === 'pending' || latestQuote.value.status === 'pending_seller')
})
const canAcceptLatest = computed(() => quoteState.value === 'ready' && latestQuoteFromOther.value)
// 报价已被接受：议价栏对齐 APP 成交态（金额变绿 + 已成交徽标）
const quoteAccepted = computed(() => latestQuote.value?.status === 'accepted')
// 议价栏色调跟随最新报价：与聊天记录报价/议价气泡四态同色
const negTone = computed(() => {
  const q = latestQuote.value
  if (!q) return 'budget'
  if (q.status === 'accepted') return 'accepted'
  if (q.status === 'rejected') return 'rejected'
  return q.quoterRole === 'seller' ? 'seller' : 'buyer'
})

// ── 金额直发（对齐 APP：有文字，或金额与顶部价格不同即可发送；仅金额变化时单独发起报价/议价） ──
const quoteAmountInput = ref('')
const quoteBaselineFen = computed(() => {
  if (latestQuote.value) return Number(latestQuote.value.price) || 0
  const inq = sessionInquiry.value || inquiries.value.find(i => i.inquiryId === activeSessionInquiryId.value)
  return inq?.budget == null ? null : Number(inq.budget)
})
const quoteAmountFen = computed(() => {
  const raw = String(quoteAmountInput.value || '').trim()
  if (!raw) return null
  if (!/^(?:\d{1,10}(?:\.\d{1,2})?|\.\d{1,2})$/.test(raw)) return null
  const fen = Math.round(Number(raw) * 100)
  return fen > 0 ? fen : null
})
const quoteChanged = computed(() => {
  if (quoteState.value !== 'ready' || quoteAccepted.value) return false
  const fen = quoteAmountFen.value
  if (fen == null) return false
  const base = quoteBaselineFen.value
  return base == null || fen !== Number(base)
})
const canSendMessage = computed(() => !chatSending.value && (!!chatInput.value.trim() || quoteChanged.value))
const fenToInputText = fen => (fen == null ? '' : String(Number(fen) / 100))
// 同一条报价也可能改价，旧预填金额不能随下一条文字被当成新的议价发送。
watch([chatSessionId, quoteBaselineFen], ([session, amount], [previousSession, previousAmount]) => {
  if (session !== previousSession) chatQuoting.value = null
  if (session !== previousSession || quoteAmountInput.value === fenToInputText(previousAmount) ||
      quoteAmountFen.value === previousAmount) {
    quoteAmountInput.value = fenToInputText(amount)
  }
})

function isQuoteSysMsg(msg) {
  if (!msg.isSystem && msg.msgType !== 'SYSTEM') return false
  const c = msg.content || ''
  return c.startsWith('[报价]') || c.startsWith('[议价]') || c.startsWith('[接受]') || c.startsWith('[拒绝]')
}
// 引用入口：任意未撤回的普通消息（含对方）可引用；SYSTEM/报价卡片除外
const chatQuoting = ref(null)
function canQuote(msg) {
  if (msg.recalled) return false
  return !msg.isSystem && msg.msgType !== 'SYSTEM'
}
function startQuote(msg) { chatQuoting.value = msg }
// 撤回入口：仅本人 2 分钟内发送的普通文本（SYSTEM/报价卡片不可撤回）
const RECALL_WINDOW_MS = 120000
const recalling = ref(false)
function canRecall(msg) {
  if (msg.recalled || Number(msg.senderId) !== userId.value) return false
  if (msg.isSystem || msg.msgType === 'SYSTEM') return false
  const time = new Date(String(msg.createTime || msg.createdAt || '').replace('T', ' ').replace(/-/g, '/')).getTime()
  return !Number.isNaN(time) && Date.now() - time <= RECALL_WINDOW_MS
}
async function recallMessage(msg) {
  if (recalling.value) return
  recalling.value = true
  try {
    await api.value.recallChat(chatSessionId.value, msg.messageId)
    ElMessage.success('消息已撤回')
    await loadChatMessages()
  } catch (e) { await handleError(e) } finally { recalling.value = false }
}
function parseQuoteSysMsg(content) {
  const bracketEnd = content.indexOf(']')
  if (bracketEnd < 0) return { tag: 'default', label: content }
  const tag = content.substring(1, bracketEnd)
  const detail = content.substring(bracketEnd + 1).trim()
  return { tag, label: `[${tag}] ${detail}` }
}

async function loadChatMessages() {
  const version = sessionVersion
  if (!chatSessionId.value) return
  chatLoading.value = true; chatError.value = ''
  try {
    const msgs = await api.value.listChat(chatSessionId.value)
    if (version !== sessionVersion || disposed) return
    chatMessages.value = msgs
    lastMsgId = msgs.length ? Math.max(...msgs.map(m => m.messageId || m.msgId || 0)) : 0
  } catch (e) { if (version === sessionVersion && !disposed) chatError.value = e.message }
  finally { if (version === sessionVersion && !disposed) chatLoading.value = false }
}
/** 增量拉取新消息（仅追加，不替换旧消息，避免闪烁） */
async function pollNewMessages() {
  const version = sessionVersion
  if (!chatSessionId.value || chatPollInFlight || (typeof document !== 'undefined' && document.hidden)) return
  chatPollInFlight = true
  try {
    const msgs = await api.value.listChat(chatSessionId.value)
    if (version !== sessionVersion || disposed) return
    const newMsgs = msgs.filter(m => (m.messageId || m.msgId || 0) > lastMsgId)
    if (newMsgs.length) {
      chatMessages.value.push(...newMsgs)
      lastMsgId = Math.max(...msgs.map(m => m.messageId || m.msgId || 0))
      // 新到报价/议价/接受/拒绝系统卡片时同步刷新议价栏与报价历史
      if (newMsgs.some(isQuoteSysMsg)) await loadLatestQuote()
      // 仅当用户已在底部时才自动滚动，不打断用户翻看历史
      const el = chatBodyEl.value
      const atBottom = el ? (el.scrollHeight - el.scrollTop - el.clientHeight < 60) : true
      if (atBottom) await nextTick(), scrollChatBottom()
    }
  } catch { /* 轮询失败静默忽略 */ }
  finally { chatPollInFlight = false }
}
function toggleQuoteHistory() {
  quoteHistoryOpen.value = !quoteHistoryOpen.value
  if (quoteHistoryOpen.value && (!quoteHistory.value.length || historyError.value)) {
    loadQuoteHistory()
  }
}
async function loadLatestQuote() {
  const inqId = activeSessionInquiryId.value
  if (!inqId) return
  const request = ++quoteRequest
  quoteState.value = 'loading'
  try {
    const quote = await api.value.getLatestQuote(inqId)
    if (request !== quoteRequest || disposed || activeSessionInquiryId.value !== inqId) return
    latestQuote.value = quote
    quoteState.value = 'ready'
    if (quoteHistoryOpen.value) await loadQuoteHistory()
  } catch {
    if (request === quoteRequest && !disposed) quoteState.value = 'error'
  }
}
async function loadQuoteHistory(append = false) {
  const inqId = activeSessionInquiryId.value
  if (!inqId) return
  const request = ++quoteHistoryRequest
  const page = append ? Math.floor(quoteHistory.value.length / 50) + 1 : 1
  try {
    const result = await api.value.listQuotes(inqId, page)
    if (request !== quoteHistoryRequest || disposed || activeSessionInquiryId.value !== inqId) return
    const rows = asList(result)
    quoteHistory.value = append ? [...quoteHistory.value, ...rows] : rows
    historyTotal.value = Number(result?.total ?? quoteHistory.value.length)
    historyError.value = false
  } catch {
    if (request === quoteHistoryRequest && !disposed) historyError.value = true
  }
}
function scrollChatBottom() {
  const el = chatBodyEl.value
  if (el) el.scrollTop = el.scrollHeight
}
function startChatPoll() {
  stopChatPoll()
  if (disposed || !chatSessionId.value || tab.value !== 'session' || (typeof document !== 'undefined' && document.hidden)) return
  // 长连接在线时增量轮询只作兜底（60s）；连接不可用时退回 5s。
  const delay = isRealtimeConnected() ? 60000 : 5000
  chatPollTimer = setInterval(() => { if (chatSessionId.value && tab.value === 'session') pollNewMessages() }, delay)
}
function stopChatPoll() {
  if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null }
}

/** 定型文已发出：追加消息并刷新最新报价。 */
async function onTemplateSent(msg, { refreshQuote = true } = {}) {
  if (msg) {
    chatMessages.value.push(msg)
    const id = msg.messageId || msg.msgId
    if (id > lastMsgId) lastMsgId = id
  }
  if (refreshQuote) await loadLatestQuote()
  await nextTick()
  scrollChatBottom()
}

/** 自由发送：有文字直接发；金额变化时先同步报价/议价，仅金额变化也可单独发送。 */
async function sendFreeText() {
  if (chatSending.value || !chatSessionId.value) return
  const version = sessionVersion
  const content = chatInput.value.trim()
  const changed = quoteChanged.value
  if (quoteState.value === 'ready' && !quoteAccepted.value && String(quoteAmountInput.value).trim() &&
      quoteAmountFen.value == null && quoteAmountInput.value !== fenToInputText(quoteBaselineFen.value)) {
    ElMessage.warning('请输入有效的正数金额，最多两位小数')
    return
  }
  if (!content && !changed) {
    ElMessage.warning('请输入消息内容，或修改金额后发送' + (isCurrentBuyer.value ? '议价' : '报价'))
    return
  }
  chatSending.value = true
  try {
    // 金额变化时先发起报价/议价；此时即使没有文字，也单独完成一次议价
    if (changed) {
      const inquiryId = Number(activeSessionInquiryId.value) || 0
      if (!inquiryId) throw new Error('当前会话缺少询盘信息，无法发起议价')
      const body = { inquiryId, price: quoteAmountFen.value, licenseType: currentLicenseType.value || null }
      // 企业端账户恒为买方，与 APP 买方侧一致发起议价
      await api.value.counterOffer(body)
      if (version !== sessionVersion || disposed) return
      await loadLatestQuote()
      // 报价接口会生成 [报价]/[议价] 系统消息卡片，刷新列表
      await loadChatMessages()
      await nextTick()
      scrollChatBottom()
      quoteAmountInput.value = fenToInputText(quoteBaselineFen.value)
    }
    if (version !== sessionVersion || disposed) return
    if (content) {
      const msg = await api.value.sendChat(chatSessionId.value, content, chatQuoting.value?.messageId)
      if (version !== sessionVersion || disposed) return
      if (!msg) throw new Error('发送响应不完整，请刷新会话确认')
      chatInput.value = ''
      chatQuoting.value = null
      await onTemplateSent(msg, { refreshQuote: false })
    } else {
      ElMessage.success('议价已发送')
    }
  } catch (e) {
    ElMessage.error('发送失败：' + (e?.message || e))
  } finally {
    chatSending.value = false
  }
}

async function doAcceptLatestQuote() {
  if (!canAcceptLatest.value) return
  const version = sessionVersion
  const { quoteId, price } = latestQuote.value
  try {
    await ElMessageBox.confirm(`接受 ${moneyFromFen(price)} 的报价后将直接生成授权订单，确定吗？`, '确认接受报价', { type: 'warning' })
    if (disposed || version !== sessionVersion || !canAcceptLatest.value ||
        latestQuote.value.quoteId !== quoteId || latestQuote.value.price !== price) {
      return ElMessage.warning('会话或报价已变化，请重新确认')
    }
    const r = await api.value.acceptQuote(quoteId, price)
    if (disposed || version !== sessionVersion) return
    ElMessage.success('已接受报价' + (r?.orderId ? '，订单已生成' : ''))
    await loadLatestQuote()
    await loadChatMessages()
    await loadInquiries()
    if (r?.orderId) await goToOrder(r.orderId)
  } catch (e) {
    if (e === 'cancel' || e === 'close' || disposed || version !== sessionVersion) return
    await handleError(e)
    if (!disposed && version === sessionVersion) await loadLatestQuote()
  }
}

// ── 订单 ──
const orders = ref([])
const orderPending = ref(false)
const orderRefreshing = ref(false)
const orderError = ref('')
const orderRole = ref('buyer')
const orderStatus = ref('')
const orderKeyword = ref('')
const orderPageNum = ref(1)
const orderTotal = ref(0)

let orderRequest = 0
let nextOrderPage = null

function goToOrderPage(page) {
  orderPageNum.value = page
  return loadOrders({ reusePrefetch: true })
}

function openOrders() {
  orderPageNum.value = 1
  return loadOrders({ showPreview: true })
}

function prefetchNextOrderPage(params, lastPage, request) {
  if (params.pageNum >= lastPage) return
  const next = { ...params, pageNum: params.pageNum + 1 }
  setTimeout(() => {
    if (request !== orderRequest || disposed || (!props.embedded && !visible.value) || tab.value !== 'order') return
    const page = { key: JSON.stringify(next), expiresAt: Date.now() + 20_000 }
    page.pending = api.value.listOrders(next).then(result => (page.result = result), () => null)
    nextOrderPage = page
  }, 0)
}

async function loadOrders({ reusePrefetch = false, showPreview = false, silent = false } = {}) {
  const request = ++orderRequest
  const prefetched = reusePrefetch ? nextOrderPage : null
  nextOrderPage = null
  if (!silent || !orders.value.length) orderPending.value = true
  orderRefreshing.value = false
  orderError.value = ''
  try {
    const params = { role: orderRole.value, pageNum: orderPageNum.value, pageSize: pageSize.value }
    if (orderStatus.value) params.status = orderStatus.value
    if (orderKeyword.value.trim()) params.keyword = orderKeyword.value.trim()
    const firstPage = params.pageNum === 1 && !params.status && !params.keyword && !applyingFocus.value
    const preview = firstPage && showPreview ? orderFirstPage.peek(params) : null
    if (preview && asList(preview).length) {
      orders.value = asList(preview)
      orderTotal.value = Number(preview.total) || 0
      orderRefreshing.value = true
      orderPending.value = false
    }
    const cached = prefetched?.key === JSON.stringify(params) && prefetched.expiresAt > Date.now()
      ? prefetched.result ?? await prefetched.pending : null
    if (request !== orderRequest || disposed) return
    const result = cached ?? await (firstPage ? orderFirstPage.load(params, showPreview) : api.value.listOrders(params))
    if (request !== orderRequest || disposed) return
    const total = Number(result?.total) || 0
    orderTotal.value = total
    const lastPage = Math.max(1, Math.ceil(total / params.pageSize))
    if (params.pageNum > lastPage) {
      orderPageNum.value = lastPage
      return loadOrders()
    }
    orders.value = asList(result)
    if (!applyingFocus.value) prefetchNextOrderPage(params, lastPage, request)
  } catch (e) {
    if (request !== orderRequest || disposed) return
    orderError.value = e.message
    await handleError(e)
  } finally {
    if (request === orderRequest) {
      orderPending.value = false
      orderRefreshing.value = false
    }
  }
}

const paymentVisible = ref(false)
const paymentQr = ref('')
const paymentOrder = ref(null)
const paymentChecking = ref(false)
const paymentRefreshing = ref(false)
const paymentDirectBusy = ref(false)
const paymentSandboxUnavailable = ref(false)
const paymentMessage = ref('')
async function doPayOrder(o, { refresh = false } = {}) {
  if (!refresh) {
    // 付款前置提醒：与 APP 端口径一致，交易付款后不支持退款
    try { await ElMessageBox.confirm('请注意：本订单付款成功后不支持退款，请与卖方确认交易内容无误后再谨慎决定是否付款。', '付款确认', { type: 'warning', confirmButtonText: '确认付款', cancelButtonText: '再想想' }) } catch { return }
  }
  paymentOrder.value = o
  paymentQr.value = ''
  paymentSandboxUnavailable.value = false
  paymentMessage.value = '正在发起支付…'
  paymentVisible.value = true
  try {
    const result = await api.value.payOrder(o.orderId, refresh)
    if (result?.paid) {
      // 旧收款码其实已被扫付，服务端已就地结算，这里按成功收尾
      stopPaymentPolling()
      paymentVisible.value = false
      ElMessage.success('沙箱支付此前已确认，订单进入交割'); await loadOrders()
      return
    }
    if (!result?.sandbox || !result.qrCode) throw new Error('获取沙箱支付二维码失败')
    const { default: QRCode } = await import('qrcode')
    paymentQr.value = await QRCode.toDataURL(result.qrCode, { width: 220, margin: 2 })
    paymentMessage.value = ''
  } catch (e) {
    const message = e?.message || '发起支付失败'
    if (/沙箱.*(未配置|尚未配置|不可用|失败)/.test(message)) {
      paymentSandboxUnavailable.value = true
      paymentQr.value = ''
      paymentMessage.value = '支付宝沙箱暂不可用，请点击「跳过支付（测试直付）」继续。'
      return
    }
    paymentVisible.value = false
    await handleError(e)
  }
}
async function refreshPaymentQr() {
  if (paymentRefreshing.value || !paymentOrder.value) return
  paymentRefreshing.value = true
  paymentMessage.value = '正在生成新的收款码…'
  try { await doPayOrder(paymentOrder.value, { refresh: true }) } finally { paymentRefreshing.value = false }
}
let paymentTimer = null
let paymentRotateTimer = null
function stopPaymentPolling() {
  if (paymentTimer) { clearInterval(paymentTimer); paymentTimer = null }
  if (paymentRotateTimer) { clearInterval(paymentRotateTimer); paymentRotateTimer = null }
}
watch([paymentVisible, paymentSandboxUnavailable], ([visible, unavailable]) => {
  stopPaymentPolling()
  if (visible && !unavailable) {
    paymentTimer = setInterval(() => { checkSandboxPayment({ silent: true }) }, 3000)
    // 沙箱收款码有有效期，弹窗停留超过 5 分钟自动换一张新码（与 APP 同口径）
    paymentRotateTimer = setInterval(() => { refreshPaymentQr() }, 5 * 60 * 1000)
  }
})
async function checkSandboxPayment({ silent = false } = {}) {
  if (paymentChecking.value || !paymentOrder.value) return
  if (!silent) { paymentChecking.value = true; paymentMessage.value = '' }
  try {
    const result = await api.value.confirmSandboxPayment(paymentOrder.value.orderId)
    if (result?.paid) { stopPaymentPolling(); paymentVisible.value = false; ElMessage.success('沙箱支付已确认，订单进入交割'); await loadOrders() }
    else if (result?.closed) {
      // 支付宝侧旧单已关闭，当前码再怎么扫也不会到账，自动换一张新码
      await refreshPaymentQr()
    }
    else if (!silent) paymentMessage.value = '尚未查询到支付成功，请完成支付后重试'
  } catch (e) { if (!silent) paymentMessage.value = e.message || '查询失败，请稍后重试' }
  finally { if (!silent) paymentChecking.value = false }
}

// 测试直付：沙箱不可用时跳过支付宝，订单直接按已付款进入交割（与版权零元直付同性质）
async function directPayPayment() {
  if (paymentDirectBusy.value || !paymentOrder.value) return
  try { await ElMessageBox.confirm('测试直付：跳过支付宝沙箱，本订单将直接按已付款进入交割，视同付款完成且不可撤销。', '跳过支付', { type: 'warning', confirmButtonText: '确认直付', cancelButtonText: '再想想' }) } catch { return }
  paymentDirectBusy.value = true
  try {
    await api.value.directPayOrder(paymentOrder.value.orderId)
    stopPaymentPolling()
    paymentVisible.value = false
    ElMessage.success('已按测试直付完成付款，订单进入交割')
    await loadOrders()
  } catch (e) { paymentMessage.value = e.message || '直付失败，请稍后重试' }
  finally { paymentDirectBusy.value = false }
}

async function doCompleteOrder(o) {
  try { await ElMessageBox.confirm('确认收货后订单完成，平台将向卖方结算。确定吗？', '确认收货', { type: 'warning' }); await api.value.completeOrder(o.orderId); ElMessage.success('已确认收货'); await loadOrders() } catch (e) { if (e !== 'cancel') await handleError(e) }
}

// 取消订单：仅买方可发起，合同未签满且付款前（confirmed，或无合同免签单的未付款 paying）有效；签满/付款后不可直接取消
async function doCancelOrder(o) {
  let reason = ''
  try {
    const res = await ElMessageBox.prompt('确定取消该订单吗？仅合同签署完成前（或免签单付款前）可取消；合同签满或付款后不可取消且不支持退款，如需终止请联系平台。可填写取消原因（选填）。', '取消订单', { type: 'warning', inputPlaceholder: '取消原因（选填）', confirmButtonText: '确定取消', cancelButtonText: '再想想', inputValidator: v => (v && v.length > 200) ? '原因不超过200字' : true })
    reason = (res?.value || '').trim()
  } catch { return } // 用户关闭/取消
  try { await api.value.cancelOrder(o.orderId, reason); ElMessage.success('订单已取消'); await loadOrders() } catch (e) { await handleError(e) }
}

// ── 订单关联合同：预览 / 签署 / PDF ──
const orderContractVisible = ref(false)
const orderContractLoading = ref(false)
const orderContract = ref(null)
const orderContractContent = ref('')
const orderContractTitle = ref('合同预览')
const orderSignVisible = ref(false)
const canSignOrderContract = computed(() => {
  const c = orderContract.value
  if (!c || !['pending', 'partial_signed'].includes(c.status)) return false
  const mine = isBuyerOfOrder(c) ? c.buyerSignStatus : c.sellerSignStatus
  return Number(mine) !== 1
})

async function openOrderContract(o) {
  orderContractTitle.value = `合同预览 · ${o.workTitle || '订单#' + o.orderId}`
  orderContract.value = null
  orderContractContent.value = ''
  orderContractVisible.value = true
  await fetchOrderContract(o.orderId)
}

async function fetchOrderContract(orderId) {
  orderContractLoading.value = true
  try {
    const detail = await api.value.getContractByOrder(orderId)
    orderContract.value = detail
    orderContractContent.value = contractHtml(detail?.content)
  } catch (e) {
    await handleError(e)
  } finally {
    orderContractLoading.value = false
  }
}

/** 签署完成后刷新合同正文与订单列表。 */
async function reloadOrderContract() {
  if (orderContract.value?.orderId) await fetchOrderContract(orderContract.value.orderId)
  await loadOrders()
}

const orderProgressSteps = [{ key: 'confirmed', label: '待签署' }, { key: 'paying', label: '付款中' }, { key: 'delivering', label: '交割中' }, { key: 'completed', label: '已完成' }]
function getProgressIndex(o) {
  if (!o?.status) return -1
  return orderProgressSteps.findIndex(st => st.key === o.status)
}

// ── Tab 切换自动加载 ──
let inquirySearchTimer = null
watch(inquiryKeyword, () => { clearTimeout(inquirySearchTimer); if (!applyingFocus.value) inquirySearchTimer = setTimeout(() => { inquiryPageNum.value = 1; loadInquiries() }, 300) })
let orderSearchTimer = null
watch(orderKeyword, () => { clearTimeout(orderSearchTimer); if (!applyingFocus.value) orderSearchTimer = setTimeout(() => { orderPageNum.value = 1; loadOrders() }, 300) })
watch(pageSize, () => {
  orderPageNum.value = 1
  inquiryPageNum.value = 1
  if (tab.value === 'order') loadOrders()
  else if (tab.value === 'inquiry') loadInquiries()
})
watch(tab, v => {
  // 通知跳转期间由 applyFocus 统一清筛选并加载，跳过此处常规加载避免双重请求与竞态
  if (applyingFocus.value) return
  templateVisible.value = false
  if (v === 'inquiry') loadInquiries()
  else if (v === 'session') loadTradeSessions()
  else if (v === 'order') openOrders()
  // contract 页签由 v-else-if 挂载 ContractPanel，其 onMounted(load) 已负责首屏加载，不再重复 refresh
})
watch(() => props.initialTab, v => { if (v) tab.value = v })
// 整页模式下由订单模块的页签驱动 Tab；切换后通知上层同步 URL。
watch(tab, v => { if (props.embedded) emit('update:tab', v) })
watch(() => props.modelValue, v => { if (v) { const targetTab = props.initialTab || 'inquiry'; const changed = tab.value !== targetTab; tab.value = targetTab; if (!changed) refreshTradeLists() } })
// 交易状态实时刷新：对方在本端之外完成询盘/报价/签署/付款等动作后，后端经 notification/contract 帧推送，
// 本组件此前只听 chat 帧，列表状态不变、必须手动刷新页面才变化；重连补拉与页面切回可见时同样补刷一次。
function refreshTradeLists({ includeContract = true, silent = false } = {}) {
  if (disposed) return
  if (tab.value === 'inquiry') loadInquiries({ silent })
  else if (tab.value === 'order') loadOrders({ silent })
  else if (tab.value === 'session') loadTradeSessions({ silent })
  else if (tab.value === 'contract' && includeContract) nextTick(() => contractPanelRef.value?.refresh())
}
function recoverTradeView({ includeContract = true } = {}) {
  if (disposed) return
  refreshTradeLists({ includeContract })
  if (tab.value === 'session' && chatSessionId.value) {
    pollNewMessages()
    loadLatestQuote()
  }
}
function onVisibilityChange() {
  startChatPoll()
  if (document.visibilityState === 'visible') recoverTradeView()
}
// 订单页打开的合同预览/签署弹窗也要听合同帧：对方修改或签署后，关掉我方旧签署弹窗并刷新预览与订单列表
function onTradeContractFrame(frame) {
  const cid = Number(frame?.contractId) || 0
  const watching = cid !== 0 && Number(orderContract.value?.contractId) === cid
  if (watching && orderSignVisible.value) {
    const bySelf = frame.operatorUserId != null && Number(frame.operatorUserId) === userId.value
    if (!bySelf) orderSignVisible.value = false
  }
  if (watching) reloadOrderContract()
  else if (tab.value === 'order') loadOrders()
  // 合同页签由 ContractPanel 自身的 onRealtime('contract') 负责刷新，避免双重请求
}
let realtimeOff = []
let deactivated = false
onMounted(() => {
  // 整页模块以 initialTab 挂载（如 ?module=orders&tab=contract），首屏按当前 Tab 加载。
  // contract 页签由 ContractPanel 的 onMounted(load) 自行加载，不再二次 refresh。
  if (props.focusId) applyFocus()
  else if (tab.value === 'order') openOrders()
  else if (tab.value === 'session') loadInitialSession()
  else if (tab.value === 'inquiry') loadInquiries()
  realtimeOff = [
    onRealtime('connected', startChatPoll),
    onRealtime('disconnected', startChatPoll),
    onRealtime('notification', () => refreshTradeLists()),
    // ContractPanel 已自行监听 reconnect，重连时跳过对合同面板的二次刷新
    onRealtime('reconnect', () => recoverTradeView({ includeContract: false })),
    // 合同帧主要影响订单状态（签满 confirmed→paying、作废回滚）；合同页签由 ContractPanel 自行处理弹窗与刷新
    onRealtime('contract', onTradeContractFrame),
    onRealtime('chat', frame => {
      if (tab.value !== 'session' || !chatSessionId.value) return
      if (String(frame?.sessionId || '') === String(chatSessionId.value)) pollNewMessages()
      else loadTradeSessions()
    })
  ]
  window.addEventListener('online', recoverTradeView)
  document.addEventListener('visibilitychange', onVisibilityChange)
})
onActivated(() => {
  if (!deactivated) return
  deactivated = false
  if (!applyingFocus.value) refreshTradeLists({ includeContract: false, silent: true })
  if (tab.value === 'session' && chatSessionId.value) startChatPoll()
})
onDeactivated(() => {
  deactivated = true
  stopChatPoll()
})
onUnmounted(() => { disposed = true; clearTimeout(inquirySearchTimer); clearTimeout(orderSearchTimer); window.removeEventListener('online', recoverTradeView); document.removeEventListener('visibilitychange', onVisibilityChange); realtimeOff.forEach(off => off()); realtimeOff = []; stopChatPoll(); stopPaymentPolling() })

// 先在首屏定位。如果目标在后续页，按业务编号缩小列表后再高亮。
const applyingFocus = ref(false)
const highlightInquiryId = ref(null)
const highlightOrderId = ref(null)
function flashFocus(kind, id) {
  if (kind === 'inquiry') highlightInquiryId.value = String(id)
  else if (kind === 'order') highlightOrderId.value = String(id)
  nextTick(() => { document.querySelector(`[data-focus="${kind}-${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) })
  setTimeout(() => {
    if (kind === 'inquiry' && highlightInquiryId.value === String(id)) highlightInquiryId.value = null
    if (kind === 'order' && highlightOrderId.value === String(id)) highlightOrderId.value = null
  }, 3000)
}
async function applyFocus() {
  if (!props.modelValue) return
  const t = props.focusTab, id = props.focusId
  if (!t || id == null || id === '') return
  applyingFocus.value = true
  tab.value = t
  try {
    if (t === 'inquiry') {
      inquiryStatus.value = ''; inquiryKeyword.value = ''; inquiryPageNum.value = 1
      await loadInquiries()
      if (!inquiries.value.some(item => String(item.inquiryId) === String(id))) {
        const record = await api.value.getInquiry(id).catch(() => null)
        if (record?.inquiryNo && !disposed) {
          inquiryKeyword.value = record.inquiryNo
          await loadInquiries()
        }
      }
      flashFocus('inquiry', id)
    }
    else if (t === 'order') {
      orderStatus.value = ''; orderKeyword.value = ''; orderPageNum.value = 1
      await loadOrders()
      if (!orders.value.some(item => String(item.orderId) === String(id))) {
        const record = await api.value.getOrder(id).catch(() => null)
        if (record?.orderNo && !disposed) {
          orderKeyword.value = record.orderNo
          await loadOrders()
        }
      }
      flashFocus('order', id)
    }
    else if (t === 'contract') { await nextTick(); await contractPanelRef.value?.focusContract?.(id) }
  } finally {
    applyingFocus.value = false
    emit('clear-focus')
  }
}
watch(() => [props.modelValue, props.focusTab, props.focusId], applyFocus)
// 本抽屉只承担询盘 / 会话 / 合同 / 订单四类买方交易链路；任务域在顶级页签 /demand，审核与验收在管理端。
</script>
<style scoped>
/* ── 会话列表 ── */
.session-layout { display: flex; gap: 0; flex: 1; min-height: 0; height: auto; border: 1px solid var(--line); border-radius: 6px; overflow: hidden }
.session-list-panel { width: 220px; flex-shrink: 0; border-right: 1px solid var(--line); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line-2) transparent; background: #f5f5f5 }
.session-search { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: 8px; padding: 8px; background: #f5f5f5; border-bottom: 1px solid var(--line) }
.session-search-toggle { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid var(--line-2); border-radius: var(--r); background: var(--surface); color: var(--brand); }
.session-search-toggle:hover { background: var(--brandsoft); }
.session-search-input { width: 100%; box-sizing: border-box }
.session-time { display: table; margin: 8px auto 12px; padding: 3px 10px; border-radius: 999px; background: var(--soft); color: var(--muted); font-size: 12px; }
.session-item { display: block; width: 100%; padding: 10px 12px; border: 0; border-bottom: 1px solid var(--line); background: transparent; color: inherit; text-align: left; cursor: pointer; transition: background .12s }
.session-item:hover { background: #f0f3f6 }
.session-item.active { background: var(--brandsoft); border-left: 3px solid var(--brand) }
.session-top { display: flex; align-items: center; justify-content: space-between; gap: 4px }
.session-top b { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.unread-badge { background: var(--red); color: #fff; font-size: 10px; padding: 1px 5px; border-radius: 8px; min-width: 16px; text-align: center }
.session-peer { display: block; font-size: 12px; margin: 2px 0 }
.session-last { display: block; font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin: 2px 0 0 }
.session-chat-panel { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 0; overflow: hidden }
.session-chat-panel .chat-messages {
  flex: 1; margin: 0; border: none; border-radius: 0; height: auto; overscroll-behavior: contain;
  --artwork-wash: color-mix(in srgb, var(--surface) 38%, transparent);
  background-image: linear-gradient(var(--artwork-wash), var(--artwork-wash)), url('../../assets/images/trade-chat-background.png');
  background-position: center, right 12px bottom 12px;
  background-size: 100% 100%, min(52%, 330px) auto;
  background-repeat: no-repeat;
}
.session-chat-panel .chat-input-row { margin: 0; padding: 8px; border-top: 1px solid var(--line) }
@media (max-width: 620px) {
  .session-layout { flex-direction: column }
  .session-list-panel { width: 100%; max-height: 112px; border-right: 0; border-bottom: 1px solid var(--line) }
  .session-chat-panel .chat-input-row { flex-wrap: wrap }
  .session-chat-panel .chat-textarea { min-width: 100px }
}

/* ── 订单平铺卡片：左封面右信息，常态展示全部内容 ── */
.order-card { display: flex; gap: 12px; border: 1px solid var(--line); border-radius: var(--card-radius); padding: 12px; margin-bottom: 10px; background: #fff; transition: box-shadow .15s }
.order-card:hover { box-shadow: 0 1px 4px rgb(31 58 81 / 8%) }
/* 通知跳转命中的记录：短暂高亮描边 + 呼吸，引导视线 */
.flash-focus { animation: flashPulse 1s ease 3; outline: 2px solid var(--brand); outline-offset: 1px }
.order-cover { width: clamp(54px, 24%, 108px); aspect-ratio: 108 / 146; flex-shrink: 0; align-self: flex-start; border-radius: 4px; overflow: hidden; background: linear-gradient(160deg, #eaf2f8 0%, #d1e0eb 100%); display: grid; place-items: center; border: 1px solid var(--line) }
.order-cover img { width: 100%; height: 100%; object-fit: cover }
.order-cover .glyph { font-size: 32px; color: rgb(31 58 81 / 18%); font-weight: 600 }
.order-body { flex: 1; min-width: 0; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 4px }
.order-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap }
.order-top b { font-size: 14px }
.order-meta { font-size: 12.5px; color: var(--ink-2); margin: 0 }
.order-body .order-progress { margin: 8px 0 0 }
.order-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 6px; gap: 8px }
.order-foot .cost { font-size: 12px; color: var(--muted) }
.order-refresh-note { margin: 0 0 8px; color: var(--muted); font-size: 12px; text-align: right }
.foot-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; min-width: 0; margin: 0; margin-inline-start: auto; padding: 0; border: 0; gap: 8px; align-items: center }
.foot-actions .btn { min-height: 32px; white-space: nowrap }
.foot-actions a { text-decoration: none }

/* ── 订单合同预览弹窗 ── */
.preview-wrap { min-height: 200px }
.contract-frame { width: 100%; height: min(64vh, 680px); border: 0; display: block; background: #fff }
.contract-modal-foot { display: flex; justify-content: flex-end; gap: 8px; padding-top: 10px }
.contract-modal-foot a { text-decoration: none }

.order-progress { display: flex; align-items: center; gap: 0; margin: 16px 0 8px; padding: 0 4px }
.progress-step { display: flex; flex-direction: column; align-items: center; flex: 1; position: relative }
.progress-step:not(:last-child)::after { content: ''; position: absolute; top: 7px; left: 50%; width: 100%; height: 2px; background: var(--line); z-index: 0 }
.progress-step.active:not(:last-child)::after { background: var(--brand) }
.progress-dot { width: 14px; height: 14px; border-radius: 50%; background: var(--line); border: 2px solid #fff; z-index: 1; transition: background .2s }
.progress-step.active .progress-dot { background: var(--brand) }
/* 无版权单未签合同：「待签署」步整体置灰，不被后续状态点亮 */
.progress-step.skipped .progress-dot, .progress-step.skipped.active .progress-dot { background: var(--line) }
.progress-step.skipped .progress-label, .progress-step.skipped.active .progress-label { color: var(--muted); font-weight: 400 }
.progress-step.skipped:not(:last-child)::after { background: var(--line) }
.progress-step.current .progress-dot { background: var(--red); box-shadow: 0 0 0 3px var(--redsoft) }
.progress-step.current .progress-label { color: var(--red) }
.progress-label { font-size: 12px; color: var(--muted); margin-top: 4px; text-align: center }
.progress-step.active .progress-label { color: var(--brand); font-weight: 500 }

.filter-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; flex-wrap: wrap }
.filter-bar :is(.filter-select, .filter-input) { box-sizing: border-box; height: 32px; max-width: 100%; padding: 0 8px; border: 1px solid var(--line-2); border-radius: var(--r); font-size: 13px; background: #fff }
.filter-select { width: 128px }
.filter-input { width: 165px }

.progress-step.terminated .progress-dot { background: var(--line) }
.progress-step.terminated .progress-label { color: var(--muted); text-decoration: line-through }
.negotiation-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px 10px; padding: 8px 12px; background: var(--bluesoft); border-radius: 6px; margin: 8px; text-align: center }
.quote-history { margin: 0 8px 8px; border: 1px solid var(--line); border-radius: 6px; background: #fff; max-height: 240px; overflow: auto }
.quote-history-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; padding: 7px 12px; border-bottom: 1px solid var(--line); font-size: 12px }
.quote-history-row:last-child { border-bottom: 0 }
.quote-history-row.latest { background: var(--bluesoft) }
.qh-round { font-weight: 700; color: var(--ink) }
.qh-who { color: var(--ink-2) }
.qh-amount { margin-left: auto; font-size: 14px; font-weight: 700; color: var(--ink) }
.qh-meta { color: var(--muted); width: 100% }
.qh-desc { color: var(--ink-2); width: 100% }
.neg-amount { font-size: 18px; font-weight: 700; color: var(--ink); white-space: nowrap }
/* 议价栏色调与报价气泡四态同色：卖方报价蓝 / 买方议价橙 / 成交绿 / 拒绝红，无报价（预算）灰 */
.neg-bar-seller { background: var(--brandsoft) }
.neg-bar-seller .neg-amount, .neg-bar-seller .neg-source { color: var(--brand) }
.neg-bar-buyer { background: var(--goldsoft) }
.neg-bar-buyer .neg-amount, .neg-bar-buyer .neg-source { color: var(--gold) }
.neg-bar-accepted { background: #d0e1ec; box-shadow: 0 0 0 1px #b5cddc inset }
.neg-bar-accepted .neg-amount { color: var(--blue) }
.neg-bar-rejected { background: var(--redsoft) }
.neg-bar-rejected .neg-amount, .neg-bar-rejected .neg-source { color: var(--red) }
.neg-deal { font-size: 12px; font-weight: 500; color: var(--blue); white-space: nowrap }
.chat-messages { overflow-y: auto; border: 1px solid var(--line); border-radius: 6px; padding: 12px; margin: 8px; background: transparent; flex: 1; min-height: 0 }
/* 外层容器：清掉全局 prototype.css 遗留的米色底色/内边距（.chat-bubble 全局规则），只保留内层 .bubble-body 彩色气泡 */
.trade-chat-message { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 10px }
.trade-chat-message.me { flex-direction: row-reverse }
.trade-chat-avatar { flex: none; background: var(--brandsoft); color: var(--brand); font-weight: 600 }
.chat-bubble { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; max-width: 75%; padding: 0; background: transparent; border-radius: 0; line-height: normal; font-size: inherit }
.trade-chat-message.me .chat-bubble { align-items: flex-end }
.bubble-name { max-width: 100%; overflow-wrap: anywhere; font-size: 11px; color: var(--muted); margin-bottom: 2px }
.bubble-body { display: inline-block; max-width: 100%; padding: 8px 12px; border-radius: 10px 10px 10px 2px; background: #fff; color: var(--ink); border: 1px solid var(--line); font-size: 13px; line-height: 1.5; word-break: break-word }
.trade-chat-message.me .bubble-body { background: var(--brand); color: #fff; border: 0; border-radius: 10px 10px 2px 10px }
.quote-sys-msg { text-align: center; padding: 6px 16px; margin: 6px auto; border-radius: 10px; font-size: 12px; max-width: 80%; line-height: 1.5 }
/* 成交订单系统消息卡片：与报价气泡同款居中样式，可点击跳订单 */
.order-sys-msg { text-align: center; cursor: pointer; padding: 6px 16px; margin: 6px auto; border-radius: 10px; font-size: 12px; max-width: 80%; line-height: 1.5; background: var(--bluesoft); border: 1px solid #b5cddc; color: var(--blue) }
.order-sys-msg:hover { box-shadow: 0 1px 4px rgb(40 92 126 / 35%) }
.neg-order-btn { flex: none }
.recalled-msg { text-align: center; margin: 6px auto; font-size: 11px; color: var(--muted) }
.chat-bubble .bubble-actions { display: none; flex-direction: row; justify-content: flex-end; gap: 4px; margin-top: 2px }
.chat-bubble:hover .bubble-actions { display: flex }
.chat-bubble .quote-btn, .chat-bubble .recall-btn { border: 1px solid var(--line); background: #fff; color: var(--muted); border-radius: 2px; font-size: 11px; padding: 1px 8px; cursor: pointer }
.chat-bubble .quote-btn:hover, .chat-bubble .recall-btn:hover { color: var(--brand); border-color: var(--brand) }
.bubble-quote { border-left: 2px solid #8a959e; background: #f5f5f5; border-radius: 2px; padding: 2px 8px; margin: 2px 0 4px; font-size: 11px; color: var(--muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.trade-chat-message.me .bubble-quote { border-left-color: rgb(255 255 255 / 70%); background: rgb(255 255 255 / 15%); color: rgb(255 255 255 / 85%) }
.chat-quote-bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 4px 8px 0; padding: 4px 10px; border-left: 2px solid var(--indigo); background: #f5f5f5; border-radius: 2px; font-size: 12px; color: var(--ink-2) }
.chat-quote-bar span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.chat-quote-bar button { border: 0; background: transparent; color: var(--muted); font-size: 14px; line-height: 1; cursor: pointer }
.chat-quote-bar button:hover { color: var(--red) }
.qsys-报价 { background: var(--goldsoft); color: var(--gold) }
.qsys-议价 { background: var(--goldsoft); color: var(--gold) }
.qsys-接受 { background: var(--bluesoft); color: var(--blue) }
.qsys-拒绝 { background: var(--redsoft); color: var(--red) }

/* ── 全局细滚动条 ── */
.panel-content ::-webkit-scrollbar { width: 4px; height: 4px }
.panel-content ::-webkit-scrollbar-track { background: transparent }
.panel-content ::-webkit-scrollbar-thumb { background: var(--line-2); border-radius: 2px }
.panel-content ::-webkit-scrollbar-thumb:hover { background: var(--muted) }
.chat-input-row { display: flex; gap: 8px; align-items: center; margin-top: 4px }
.template-toggle-btn { flex: none; align-self: flex-end; min-width: 84px; height: 38px; padding: 0 16px; border: 1px solid var(--line-2); border-radius: 999px; background: #fff; color: var(--ink-2); font-size: 13px; cursor: pointer; transition: border-color .15s, color .15s, background .15s; user-select: none }
.template-toggle-btn:hover { border-color: var(--muted) }
.template-toggle-btn.active { border-color: var(--brand); color: var(--brand); background: rgb(36 78 107 / 8%) }
.chat-textarea { flex: 1; min-height: 38px; max-height: 120px; padding: 8px 12px; border: 1px solid var(--line-2); border-radius: 8px; font-size: 13px; font-family: inherit; line-height: 1.5; resize: none; outline: none; transition: border-color .15s, box-shadow .15s }
.chat-textarea:focus { border-color: var(--brand); box-shadow: 0 0 0 2px rgb(36 78 107 / 12%) }
.send-btn { flex: none; align-self: flex-end; height: 38px; padding: 0 18px; border: none; border-radius: 999px; background: var(--brand); color: #fff; font-size: 13px; cursor: pointer; transition: background .15s, opacity .15s }
.send-btn:hover { background: var(--brand2) }
.send-btn:disabled { background: var(--line); cursor: not-allowed }
.quote-amount-box { flex: none; align-self: flex-end; display: flex; align-items: center; gap: 2px; height: 38px; padding: 0 8px; border: 1px solid var(--line-2); border-radius: 8px; background: #fff; transition: border-color .15s, box-shadow .15s }
.quote-amount-box:focus-within { border-color: var(--brand); box-shadow: 0 0 0 2px rgb(36 78 107 / 12%) }
.quote-yen { font-size: 12px; font-weight: 600; color: var(--gold) }
.quote-amount-input { width: 84px; border: 0; outline: none; background: transparent; font-size: 13px; font-family: inherit; color: var(--ink) }
.quote-amount-input::-webkit-outer-spin-button, .quote-amount-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0 }
.status-tag { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 12px; font-weight: 500 }
.tag-pending { background: var(--goldsoft); color: var(--gold) }
.tag-pending_seller { background: var(--redsoft); color: var(--red) }
.tag-accepted, .tag-completed { background: var(--bluesoft); color: var(--blue) }
.tag-rejected, .tag-cancelled { background: var(--redsoft); color: var(--red) }
.tag-closed { background: var(--soft); color: var(--muted) }
.tag-confirmed { background: var(--redsoft); color: var(--red) }
.tag-deal { background: var(--brandsoft); color: var(--brand) }
.tag-escrow_pending { background: var(--goldsoft); color: var(--gold) }
.tag-quoted { background: var(--goldsoft); color: var(--gold) }
.tag-delivering { background: var(--goldsoft); color: var(--gold) }
.tag-refunded { background: var(--redsoft); color: var(--red) }
.tag-expired { background: var(--soft); color: var(--muted) }
.load-state { padding: 24px 0; text-align: center; color: var(--muted); font-size: 13px }
.btn { border-radius: 4px; cursor: pointer }
.btn.sm { padding: 4px 12px; font-size: 13px }
.btn.quiet { background: var(--soft); border: 1px solid var(--line); color: var(--ink-2) }
.btn.ghost { background: #fff; border: 1px solid var(--line-2); color: var(--ink-2) }
.btn.sm:not(.ghost):not(.quiet) { background: var(--brand); border: 1px solid var(--brand); color: #fff }
@keyframes flashPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgb(36 78 107 / 0) }
  50% { box-shadow: 0 0 0 5px rgb(36 78 107 / 22%) }
}
</style>
<style>
/* ── Cooperation 抽屉：正文纵向铺满，会话 Tab 撑满剩余高度（仅含会话布局时生效） ── */
.cooperation-drawer .el-drawer__body { display: flex; flex-direction: column; overflow: hidden }
.cooperation-drawer .dtabs { flex: none }
.cooperation-drawer .panel-content { flex: 1; min-height: 0; overflow-y: auto; }
.cooperation-drawer:has(.session-layout) .panel-content { overflow: hidden; display: flex; flex-direction: column }
</style>
