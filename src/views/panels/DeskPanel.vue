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
        <WorkPager v-model:page="page" :page-count="pageCount">
          <LoadState v-if="pending || error" :pending="pending" :error="error" :retry="load" />
          <div v-else class="purchase-grid">
            <LoadState v-if="!pageWorks.length" class="grid-empty" empty :empty-text="purchasedCount || buyingCount ? '没有找到符合当前筛选的作品' : '暂无采购记录，询盘或订单生成后会出现在这里。'">
              <button v-if="(purchasedCount || buyingCount) && filters.recency" class="btn ghost small" type="button" @click="filters.recency = 0">查看全部时间</button>
            </LoadState>
            <article v-for="card in pageWorks" :key="card.key" class="purchase-card" role="button" tabindex="0"
                     :data-title="card.title" :data-genre="card.genre" :data-auth="card.auth" :data-status="card.status" :data-date="card.date"
                     @click="$emit('open-work', card)"
                     @keydown.enter.prevent="$emit('open-work', card)" @keydown.space.prevent="$emit('open-work', card)">
              <div class="purchase-cover-area" :class="{ 'script-cover': !card.cover || brokenCovers[card.cover] }">
                <img v-if="card.cover && !brokenCovers[card.cover]" :src="card.cover" alt="" loading="lazy" decoding="async" @error="brokenCovers[card.cover] = true">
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
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from 'vue'
import HeaderFilters from '../../components/HeaderFilters.vue'
import LoadState from '../../components/LoadState.vue'
import WorkPager from '../../components/WorkPager.vue'
import { useWorkPageSize } from '../../utils/workPageSize.js'
import { usePortal } from '../../utils/portal.js'
import { avatarText, avatarUrl, dateText, inquiryProgressText, licenseLabel, money } from '../../utils/enterprise.js'
import { defaultWorkRecency, workRecencyRange, workRecencyOptions } from '../../utils/workRecency.js'

defineEmits(['open-work', 'open-messages', 'go-module'])
const { api, user, handleError } = usePortal()
const pending = ref(true)
const error = ref('')
const brokenCovers = reactive({})
const counts = ref({})
const purchasedCount = computed(() => counts.value.purchased ?? 0)
const buyingCount = computed(() => counts.value.buying ?? 0)
const pendingInquiries = computed(() => counts.value.pendingInquiries ?? 0)
const activeOrders = computed(() => counts.value.activeOrders ?? 0)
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
const genres = ref([])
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

function purchaseCard(row) {
  const isOrder = row.source === 'order'
  const date = dateText(row.createdAt).slice(0, 10)
  const title = row.title || '作品 #' + row.workId
  return {
    key: `${row.source}-${row.id}`, id: row.id, source: row.source, workId: row.workId, title,
    mark: avatarText(title), cover: avatarUrl(row.cover), genre: row.genre || '题材待确认',
    auth: row.licenseType ? (row.licenseType === 'exclusive' ? '独家' : '非独家') : '未指定',
    status: isOrder && row.status === 'completed' ? '已购买' : '购买中', date,
    lastEditedAt: row.lastEditedAt, licenseType: row.licenseType, amount: row.amount,
    order: isOrder ? { orderId: row.id, orderNo: row.orderNo, status: row.status } : null,
    orderStatus: isOrder ? row.status : undefined, hasQuote: !isOrder && row.amount != null,
    workType: [row.genre, licenseLabel(row.licenseType)].filter(Boolean).join(' · '),
    summary: row.summary || row.message || (isOrder ? '已生成采购订单，可在订单中查看状态与交付进度。' : '已提交合作询盘，正在与作者确认采购条件。'),
    dateLabel: (isOrder ? '交易日期：' : '交易发起日期：') + date,
    foot: isOrder || row.amount != null ? money(row.amount) : inquiryProgressText(row.status)
  }
}
const total = ref(0)
const pageWorks = ref([])
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))

let loadVersion = 0
async function load({ silent = false } = {}) {
  const version = ++loadVersion
  if (!silent || !pageWorks.value.length) pending.value = true
  error.value = ''
  try {
    const result = await api.value.listPurchases({
      pageNum: page.value, pageSize: pageSize.value, keyword: filters.search.trim(),
      license: { 独家: 'exclusive', 非独家: 'nonExclusive' }[filters.auth],
      purchaseStatus: { 已购买: 'completed', 购买中: 'active' }[filters.status],
      category: filters.genre === 'all' ? undefined : filters.genre, sort: filters.sort,
      ...workRecencyRange(filters.recency)
    })
    if (version !== loadVersion) return
    total.value = Number(result.total) || 0
    counts.value = result.counts || {}
    genres.value = result.genres || []
    if (page.value > pageCount.value) { page.value = pageCount.value; return }
    pageWorks.value = (result.rows || []).map(purchaseCard)
  } catch (failure) {
    if (version === loadVersion && !handleError(failure, { silent: true })) error.value = failure.message || '加载采购数据失败'
  } finally { if (version === loadVersion) pending.value = false }
}
let filterTimer
watch([filters, pageSize], () => {
  ++loadVersion
  clearTimeout(filterTimer)
  pending.value = true
  filterTimer = setTimeout(() => {
    filterTimer = undefined
    if (page.value === 1) load()
    else page.value = 1
  }, 200)
})
watch(page, () => { if (!filterTimer) load() })
let deactivated = false
onMounted(load)
onDeactivated(() => { deactivated = true })
onActivated(() => { if (deactivated) { deactivated = false; load({ silent: true }) } })
onBeforeUnmount(() => { ++loadVersion; clearTimeout(filterTimer) })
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
