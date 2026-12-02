<template>
  <section class="purchase-desk" aria-label="采购工作台">
    <header class="page-head">
      <div class="page-head-copy">
        <p class="kicker">PURCHASE DESK · 采购工作台</p>
        <h1>{{ greeting }}，{{ displayName }}。</h1>
        <p class="page-note">待办、询盘与最近动态已收进右上角「消息」，这里集中看采购概览与已采购作品。</p>
      </div>
      <div class="head-actions">
        <button type="button" class="btn ghost" @click="$emit('open-messages', 'todo')">查看待办</button>
        <button type="button" class="btn" @click="$emit('go-module', 'market')">去交易广场</button>
      </div>
    </header>

    <section class="desk-hero" aria-labelledby="desk-hero-title">
      <p class="kicker">THIS WEEK · 本周采购</p>
      <h2 id="desk-hero-title">把好故事带进制作计划</h2>
      <p>从热门榜发现作品，试读后发起询盘。报价、合同与交付，都在一个工作台里推进。</p>
      <button type="button" class="btn hero-btn" @click="$emit('go-module', 'market')">浏览热门榜 ↗</button>
    </section>

    <div class="metrics" role="list">
      <button type="button" class="metric" role="listitem" @click="applyStatus('已购买')">
        <span>已购作品</span><strong>{{ purchasedCount }}</strong><em>确认收货后进入版权</em>
      </button>
      <button type="button" class="metric" role="listitem" @click="applyStatus('购买中')">
        <span>购买中</span><strong>{{ buyingCount }}</strong><em>{{ buyingCount ? '询盘与订单推进中' : '暂无进行中的采购' }}</em>
      </button>
      <button type="button" class="metric" role="listitem" @click="$emit('go-module', 'orders', 'inquiry')">
        <span>待处理询盘</span><strong>{{ pendingInquiries }}</strong><em :class="{ warn: pendingInquiries > 0 }" v-if="pendingInquiries">{{ pendingInquiries }} 条等待回复</em><em v-else>暂无待回复询盘</em>
      </button>
      <button type="button" class="metric" role="listitem" @click="$emit('go-module', 'orders', 'order')">
        <span>进行中订单</span><strong>{{ activeOrders }}</strong><em>合同及交付跟进中</em>
      </button>
    </div>

    <section class="purchase-panel" id="purchase-section" aria-label="作品采购">
      <div class="section-head">
        <div class="section-title">
          <h2>作品采购</h2>
          <span v-if="!pending && !error">{{ periodLabel }}</span>
        </div>
        <HeaderFilters>
          <form id="purchase-filters" class="purchase-filter" role="search" @submit.prevent>
            <div class="purchase-filter-options">
              <label class="field">授权类型<select id="purchase-auth-filter" v-model="filters.auth">
                <option value="all">全部授权类型</option>
                <option value="独家">独家授权</option>
                <option value="非独家">非独家授权</option>
              </select></label>
              <label class="field">购买状态<select id="purchase-status-filter" v-model="filters.status">
                <option value="all">全部购买状态</option>
                <option value="购买中">购买中</option>
                <option value="已购买">已购买</option>
              </select></label>
              <label class="field">作品类型<select id="purchase-genre-filter" v-model="filters.genre">
                <option value="all">全部作品类型</option>
                <option v-for="name in genres" :key="name" :value="name">{{ name }}</option>
              </select></label>
              <label class="field">交易日期<select id="purchase-sort" v-model="filters.sort">
                <option value="newest">交易日期：最新</option>
                <option value="oldest">交易日期：最早</option>
              </select></label>
              <label class="field">最近编辑时间<select id="work-edit-period" v-model="filters.recency">
                <option v-for="option in workRecencyOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select></label>
              <button class="btn ghost small" type="button" @click="resetFilters">重置</button>
            </div>
            <input id="purchase-search" v-model="filters.search" type="search" aria-label="搜索采购作品" placeholder="输入作品名称">
          </form>
        </HeaderFilters>
      </div>
      <div class="purchase-view" data-active="true">
        <LoadState v-if="pending || error" :pending="pending" :error="error" :retry="load" />
        <WorkPager v-else v-model:page="page" :page-count="pageCount">
          <div class="purchase-grid">
            <LoadState v-if="!visibleCards.length" class="grid-empty" empty :empty-text="cards.length ? '没有找到符合当前筛选的作品' : '暂无采购记录，询盘或订单生成后会出现在这里。'">
              <button v-if="cards.length && filters.recency" class="btn ghost small" type="button" @click="filters.recency = 0">查看全部时间</button>
            </LoadState>
            <article v-for="card in pageWorks" :key="card.key" class="purchase-card" role="button" tabindex="0"
                     :data-title="card.title" :data-genre="card.genre" :data-auth="card.auth" :data-status="card.status" :data-date="card.date"
                     @click="$emit('open-work', card)"
                     @keydown.enter.prevent="$emit('open-work', card)" @keydown.space.prevent="$emit('open-work', card)">
              <div class="purchase-cover-area" :class="{ 'script-cover': !card.cover || brokenCovers[card.cover] }">
                <img v-if="card.cover && !brokenCovers[card.cover]" :src="card.cover" alt="" @error="brokenCovers[card.cover] = true">
                <template v-else><span class="script-slip">{{ card.title }}</span><span class="bg-glyph" aria-hidden="true">{{ card.mark }}</span></template>
                <span class="purchase-status" :class="{ pending: card.status === '购买中' }">{{ card.status }}</span>
              </div>
              <div class="purchase-summary">
                <h3>《{{ card.title }}》</h3>
                <p>{{ card.summary }}</p>
                <div class="purchase-card-foot">
                  <span v-if="card.workType">{{ card.workType }}</span>
                  <span>{{ card.dateLabel }}</span>
                  <span v-if="card.lastEditedAt">更新于 {{ dateText(card.lastEditedAt).slice(5) }}</span>
                  <strong>{{ card.foot }}</strong>
                </div>
              </div>
            </article>
          </div>
        </WorkPager>
      </div>
    </section>
  </section>
</template>
<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import HeaderFilters from '../../components/HeaderFilters.vue'
import LoadState from '../../components/LoadState.vue'
import WorkPager from '../../components/WorkPager.vue'
import { useWorkPageSize } from '../../utils/workPageSize.js'
import { usePortal } from '../../utils/portal.js'
import { avatarText, avatarUrl, dateText, inquiryProgressText, licenseLabel, money } from '../../utils/enterprise.js'
import { defaultWorkRecency, workRecencyFilter, workRecencyOptions } from '../../utils/workRecency.js'

defineEmits(['open-work', 'open-messages', 'go-module'])
const { api, user, handleError } = usePortal()
const pending = ref(true)
const error = ref('')
const orders = ref([])
const inquiries = ref([])
const quotes = ref([])
const works = ref({})
const brokenCovers = reactive({})
// 绿标统计：已购 / 购买中来自采购卡片，待处理询盘与进行中订单来自真实交易列表。
const purchasedCount = computed(() => cards.value.filter(card => card.status === '已购买').length)
const buyingCount = computed(() => cards.value.filter(card => card.status === '购买中').length)
const pendingInquiries = computed(() => inquiries.value.filter(i => i.status === 'pending').length)
const activeOrders = computed(() => orders.value.filter(o => ['confirmed', 'paying', 'escrow_pending', 'delivering'].includes(o.status)).length)
const displayName = computed(() => user.value?.nickname || user.value?.userName || '采购者')
// 按请求时段给问候语，避免固定「下午好」与实际时间不符。
const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

const defaultFilters = { auth: 'all', status: 'all', genre: 'all', sort: 'newest', recency: defaultWorkRecency }
const filters = reactive({ search: '', ...defaultFilters })
const periodLabel = computed(() => workRecencyOptions.find(option => option.value === filters.recency)?.label)
const pageSize = useWorkPageSize()
const page = ref(1)
const genres = computed(() => [...new Set(Object.values(works.value).map(w => w.genreName).filter(Boolean))])
// 统计条点击直达：已购买/购买中直接落到对应筛选，不切页面。
function applyStatus(status) {
  filters.status = status
  page.value = 1
}
function resetFilters() {
  filters.search = ''
  Object.assign(filters, defaultFilters)
  page.value = 1
}

// 卡片只写入能从接口确证的字段；缺失的按占位显示，不用演示数据补。
function buildCards() {
  const cards = []
  const orderedInquiries = new Set()
  for (const order of orders.value) {
    if (['cancelled', 'refunded'].includes(order.status)) continue
    if (order.inquiryId != null) orderedInquiries.add(String(order.inquiryId))
    const work = works.value[order.workId] || {}
    const amount = money(order.amount)
    cards.push({
      key: 'order-' + order.orderId, workId: order.workId, title: order.workTitle || '作品 #' + order.workId,
      mark: avatarText(order.workTitle), cover: avatarUrl(order.workCover || work.cover),
      genre: work.genreName || '题材待确认', auth: order.licenseType ? (order.licenseType === 'exclusive' ? '独家' : '非独家') : '未指定',
      status: order.status === 'completed' ? '已购买' : '购买中', date: (order.createdAt || '').slice(0, 10), source: 'order', id: order.orderId,
      lastEditedAt: order.workLastEditedAt,
      licenseType: order.licenseType, amount: order.amount, order, orderStatus: order.status,
      hasQuote: quotes.value.some(q => String(q.inquiryId) === String(order.inquiryId)),
      workType: [work.genreName, licenseLabel(order.licenseType)].filter(Boolean).join(' · '),
      summary: work.summary || '已生成采购订单，可在订单中查看状态与交付进度。',
      dateLabel: '交易日期：' + (order.createdAt || '').slice(0, 10),
      foot: amount
    })
  }
  for (const inquiry of inquiries.value) {
    if (orderedInquiries.has(String(inquiry.inquiryId)) || ['closed', 'rejected'].includes(inquiry.status)) continue
    const work = works.value[inquiry.workId] || {}
    const quote = quotes.value.find(q => String(q.inquiryId) === String(inquiry.inquiryId) && q.status !== 'rejected')
    cards.push({
      key: 'inquiry-' + inquiry.inquiryId, workId: inquiry.workId, title: inquiry.workTitle || '作品 #' + inquiry.workId,
      mark: avatarText(inquiry.workTitle), cover: avatarUrl(inquiry.workCover || work.cover),
      genre: work.genreName || '题材待确认', auth: inquiry.licenseType ? (inquiry.licenseType === 'exclusive' ? '独家' : '非独家') : '未指定',
      status: '购买中', date: (inquiry.createdAt || '').slice(0, 10), source: 'inquiry', id: inquiry.inquiryId,
      lastEditedAt: inquiry.workLastEditedAt,
      licenseType: inquiry.licenseType, amount: quote?.price, hasQuote: !!quote,
      workType: [work.genreName, licenseLabel(inquiry.licenseType)].filter(Boolean).join(' · '),
      summary: work.summary || inquiry.message || '已提交合作询盘，正在与作者确认采购条件。',
      dateLabel: '交易发起日期：' + (inquiry.createdAt || '').slice(0, 10),
      foot: quote ? money(quote.price) : inquiryProgressText(inquiry.status)
    })
  }
  return cards
}
const cards = ref([])
const visibleCards = computed(() => {
  const query = filters.search.trim().toLowerCase()
  const inPeriod = workRecencyFilter(filters.recency)
  const filtered = cards.value.filter(card =>
    inPeriod(card.lastEditedAt) &&
    (!query || card.title.toLowerCase().includes(query)) &&
    (filters.auth === 'all' || card.auth === filters.auth) &&
    (filters.status === 'all' || card.status === filters.status) &&
    (filters.genre === 'all' || card.genre === filters.genre))
  const dateDirection = filters.sort === 'oldest' ? 1 : -1
  return filtered.sort((a, b) =>
    Number(a.status === '已购买') - Number(b.status === '已购买') || dateDirection * a.date.localeCompare(b.date)
  )
})
const pageCount = computed(() => Math.max(1, Math.ceil(visibleCards.value.length / pageSize.value)))
const pageWorks = computed(() => visibleCards.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([filters, pageSize], () => { page.value = 1 })
watch(pageCount, count => { page.value = Math.min(page.value, count) })

let loadVersion = 0
async function loadPurchaseRecords(list, version) {
  const size = 100
  const first = await list({ pageNum: 1, pageSize: size })
  if (version !== loadVersion) return []
  const remaining = Math.max(0, Math.ceil(first.total / size) - 1)
  const rest = await Promise.all(Array.from({ length: remaining }, (_, index) => list({ pageNum: index + 2, pageSize: size })))
  return [first, ...rest].flatMap(result => result.list)
}
async function load() {
  const version = ++loadVersion
  pending.value = true
  error.value = ''
  try {
    const [orderRows, inquiryRows, workResult] = await Promise.all([
      loadPurchaseRecords(api.value.listOrders, version),
      loadPurchaseRecords(api.value.listInquiries, version),
      api.value.listWorks({ pageSize: 50 }).catch(() => ({ list: [] }))
    ])
    if (version !== loadVersion) return
    // 报价按询盘逐个取最新一条，避免列表接口没有批量入口。
    const quotesResult = await Promise.all(inquiryRows.map(i => api.value.latestQuote(i.inquiryId).catch(() => null)))
    if (version !== loadVersion) return
    orders.value = orderRows
    inquiries.value = inquiryRows
    works.value = Object.fromEntries(workResult.list.map(work => [work.workId, work]))
    quotes.value = quotesResult.filter(Boolean)
    cards.value = buildCards()
  } catch (failure) {
    if (version === loadVersion && !handleError(failure, { silent: true })) error.value = failure.message || '加载采购数据失败'
  } finally { if (version === loadVersion) pending.value = false }
}
onMounted(load)
onBeforeUnmount(() => { ++loadVersion })
defineExpose({ load })
</script>
<style scoped>
.kicker { margin: 0 0 8px; color: var(--brand2); font-size: 11.5px; font-weight: 600; letter-spacing: .18em; }
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 26px; flex-wrap: wrap; margin-bottom: 24px; }
.page-head h1 { margin: 0; font: 600 clamp(26px, 2.6vw, 34px)/1.25 var(--serif); letter-spacing: .02em; }
.page-note { margin: 9px 0 0; max-width: 640px; color: var(--ink-2); font-size: 13.5px; line-height: 1.8; }
.head-actions { display: flex; gap: 8px; flex: none; }
.desk-hero { position: relative; margin-bottom: 22px; padding: 34px 38px; border-radius: 12px; background: linear-gradient(135deg, #244e6b, #1c3e56); color: #fff; overflow: hidden; }
.desk-hero::after { content: "采"; position: absolute; right: 44px; bottom: -38px; color: rgb(255 255 255 / .055); font: 180px/1 var(--serif); pointer-events: none; }
.desk-hero .kicker { color: #a9c6d9; }
.desk-hero h2 { margin: 8px 0 10px; color: #fff; font: 600 30px/1.3 var(--serif); letter-spacing: .02em; }
.desk-hero p { max-width: 560px; margin: 0; color: rgb(255 255 255 / .72); font-size: 13px; line-height: 1.95; }
.hero-btn { margin-top: 22px; border-color: #fff; background: #fff; color: var(--brand); }
.hero-btn:hover { border-color: #eaf2f8; background: #eaf2f8; }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 26px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); overflow: hidden; }
.metric { display: block; padding: 17px 20px; border: 0; border-right: 1px solid var(--line); background: none; color: inherit; text-align: left; cursor: pointer; transition: background .16s; }
.metric:last-child { border-right: 0; }
.metric:hover, .metric:focus-visible { background: var(--brandsoft); outline: none; }
.metric:focus-visible { box-shadow: inset 0 -2px 0 var(--brand); }
.metric span { display: block; color: var(--muted); font-size: 12px; letter-spacing: .08em; }
.metric strong { display: block; margin: 8px 0 4px; font: 600 28px/1.1 var(--serif); color: var(--ink); }
.metric em { color: var(--brand2); font-size: 11.5px; font-style: normal; }
.metric em.warn { color: var(--red); }
.section-title { display: grid; gap: 4px; }
.section-title h2 { margin: 0; font: 700 24px var(--serif); }
.section-title span { color: var(--brand2); font-size: 13.5px; font-weight: 600; }
.purchase-panel .section-head { display: flex; justify-content: space-between; flex-wrap: wrap; align-items: flex-end; gap: 12px; padding: 0 0 14px; margin-bottom: 4px; }
.section-head .header-filters { margin-left: auto; }
.purchase-filter { display: grid; gap: 8px; width: min(680px, 66vw); max-width: 100%; }
.purchase-filter-options { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: flex-end; gap: 8px; }
.purchase-filter .field { flex: 1 1 105px; margin: 0; min-width: 0; color: var(--muted); font-size: 12px; }
.purchase-filter :is(select, input) { width: 100%; min-width: 0; height: 34px; padding: 5px 8px; border: 1px solid var(--line-2); border-radius: var(--r); background: #fff; color: var(--ink); font-size: 13px; }
.purchase-filter button { height: 34px; }
.work-pager { margin-top: 18px; }
.grid-empty { grid-column: 1 / -1; align-self: start; }
:is(.metric, .purchase-card):focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
@media (max-width: 980px) {
  .metrics { grid-template-columns: 1fr 1fr; }
  .metric:nth-child(2) { border-right: 0; }
  .metric:nth-child(-n+2) { border-bottom: 1px solid var(--line); }
  .page-head { flex-direction: column; align-items: flex-start; gap: 16px; }
}
@media (max-width: 640px) {
  .desk-hero { padding: 26px 22px; }
  .desk-hero h2 { font-size: 24px; }
}
</style>
