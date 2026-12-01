<template>
  <section class="view" id="view-dashboard" data-active="true">
    <div class="split">
      <section class="section-panel purchase-panel" id="purchase-section" :aria-label="section === 'works' ? '作品采购' : '版权'">
        <div class="section-head">
          <div>
            <div class="workspace-switch">
              <h2><button type="button" :aria-pressed="section === 'works'" @click="section = 'works'">作品采购</button></h2>
              <h2><button type="button" :aria-pressed="section === 'rights'" @click="section = 'rights'">版权</button></h2>
            </div>
            <span v-if="section === 'works' && !pending && !error" id="purchase-filter-count" aria-live="polite">{{ periodLabel }} · {{ visibleCards.length }} 部 · 购买中 {{ visibleCards.length - purchasedCount }} · 已购买 {{ purchasedCount }}</span>
          </div>
          <div v-if="section === 'works'" class="section-tools">
            <button ref="filterButton" type="button" class="more" :aria-expanded="openControls === 'filters'" aria-controls="purchase-filters" @click="openControls = openControls === 'filters' ? '' : 'filters'">筛选</button>
            <button ref="searchButton" type="button" class="more" :aria-expanded="openControls === 'search'" aria-controls="purchase-search-row" @click="toggleSearch">搜索</button>
          </div>
          <form v-show="section === 'works' && openControls === 'filters'" id="purchase-filters" class="purchase-filter" @submit.prevent @keydown.esc.stop.prevent="closeControls(filterButton)">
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
            <button class="btn ghost small" type="button" @click="Object.assign(filters, defaultFilters)">重置</button>
          </form>
          <form v-show="section === 'works' && openControls === 'search'" id="purchase-search-row" class="purchase-search-row" role="search" @submit.prevent @keydown.esc.stop.prevent="closeControls(searchButton)">
            <input id="purchase-search" ref="searchInput" v-model="filters.search" type="search" aria-label="搜索采购作品" placeholder="输入作品名称">
          </form>
        </div>
        <template v-if="section === 'works'">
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
                  <h3>{{ card.title }}</h3>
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
        </template>
        <CopyrightPanel v-else />
      </section>

      <aside class="desk-workspace" aria-label="工作台">
        <div class="aside-head"><h2>工作台</h2><span class="aside-note">{{ todoPending || todoError ? '订单待办' : todos.length + ' 项待办' }}</span></div>
        <section class="aside-block">
          <h3>待办<span v-if="!todoPending && !todoError" class="count">{{ todos.length }}</span></h3>
          <LoadState :pending="todoPending" :error="todoError" :retry="loadTodo" loading-text="正在加载订单…" />
          <div v-if="!todoError && todos.length" class="todo-list" role="region" aria-label="订单待办列表" tabindex="0">
            <button v-for="order in todos" :key="order.orderId" type="button" class="todo-item order-todo" :data-tone="orderTone(order.status)" @click="$emit('open-order', order.orderId)">
              <span class="todo-order-head"><b>《{{ order.workTitle || '订单#' + order.orderId }}》</b><em>{{ state(orderStatus, order.status).label }}</em></span>
              <span class="todo-meta">订单号：{{ order.orderNo || '#' + order.orderId }} · {{ money(order.amount) }}</span>
              <span class="todo-progress"><span v-for="(step, i) in orderSteps" :key="step" :class="stepClass(order, i)">{{ step }}</span></span>
            </button>
          </div>
          <p v-if="!todoPending && !todoError && !todos.length" class="cost">暂无待处理订单。</p>
        </section>
        <details class="aside-block activity-list">
          <summary><h3>最近动态</h3></summary>
          <ul class="aside-log">
            <li v-for="item in activities" :key="item.key">
              <button type="button" @click="$emit('open-trade', item.tab)"><time>{{ dateText(item.at) }}</time>{{ item.title }} · {{ item.note }}</button>
            </li>
          </ul>
          <p v-if="!pending && !activities.length" class="cost">暂无最近动态。</p>
        </details>
      </aside>
    </div>
  </section>
</template>
<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import LoadState from '../components/LoadState.vue'
import WorkPager from '../components/WorkPager.vue'
import { useWorkPageSize } from '../utils/workPageSize.js'
import CopyrightPanel from './panels/CopyrightPanel.vue'
import { usePortal } from '../utils/portal.js'
import { avatarText, avatarUrl, dateText, inquiryProgressText, licenseLabel, money, state, inquiryStatus, orderStatus } from '../utils/enterprise.js'
import { loadTodoOrders, orderSteps, orderStepIndex } from '../utils/orderTodo.js'
import { defaultWorkRecency, workRecencyFilter, workRecencyOptions } from '../utils/workRecency.js'
defineEmits(['open-work', 'open-trade', 'open-order'])
const { api, handleError } = usePortal()
const pending = ref(true)
const error = ref('')
const orders = ref([])
const inquiries = ref([])
const quotes = ref([])
const todos = ref([])
const todoPending = ref(true)
const todoError = ref('')
const works = ref({})
const brokenCovers = reactive({})
const orderTone = status => status === 'delivering' ? 'ochre' : status === 'completed' ? 'indigo' : 'cinnabar'
const stepClass = (order, index) => { const current = orderStepIndex(order.status); return index < current ? 'done' : index === current ? 'current' : '' }
const section = ref('works')
const openControls = ref('')
const filterButton = ref(null)
const searchButton = ref(null)
const searchInput = ref(null)
function closeControls(button) {
  openControls.value = ''
  button?.focus()
}
async function toggleSearch() {
  openControls.value = openControls.value === 'search' ? '' : 'search'
  if (openControls.value === 'search') {
    await nextTick()
    searchInput.value?.focus()
  }
}
const defaultFilters = { auth: 'all', status: 'all', genre: 'all', sort: 'newest', recency: defaultWorkRecency }
const filters = reactive({ search: '', ...defaultFilters })
const periodLabel = computed(() => workRecencyOptions.find(option => option.value === filters.recency)?.label)
const pageSize = useWorkPageSize()
const page = ref(1)

const genres = computed(() => [...new Set(Object.values(works.value).map(w => w.genreName).filter(Boolean))])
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
const purchasedCount = computed(() => visibleCards.value.filter(card => card.status === '已购买').length)
const pageCount = computed(() => Math.max(1, Math.ceil(visibleCards.value.length / pageSize.value)))
const pageWorks = computed(() => visibleCards.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([filters, pageSize], () => { page.value = 1 })
watch(pageCount, count => { page.value = Math.min(page.value, count) })

async function loadTodo() {
  todoPending.value = true; todoError.value = ''
  try { todos.value = await loadTodoOrders(api.value) }
  catch (failure) { if (!handleError(failure, { silent: true })) todoError.value = failure.message || '订单加载失败' }
  finally { todoPending.value = false }
}
const activities = computed(() => {
  const rows = [
    ...orders.value.map(o => ({ at: o.updatedAt || o.createdAt, key: 'order-' + o.orderId, tab: 'order', title: o.workTitle || o.orderNo, note: state(orderStatus, o.status).label })),
    ...inquiries.value.map(i => ({ at: i.updatedAt || i.createdAt, key: 'inquiry-' + i.inquiryId, tab: 'inquiry', title: i.workTitle || '作品 #' + i.workId, note: state(inquiryStatus, i.status).label }))
  ].filter(row => row.at)
  return rows.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 4)
})
async function loadPurchaseRecords(list) {
  const pageSize = 100
  const first = await list({ pageNum: 1, pageSize })
  const remaining = Math.max(0, Math.ceil(first.total / pageSize) - 1)
  const rest = await Promise.all(Array.from({ length: remaining }, (_, index) => list({ pageNum: index + 2, pageSize })))
  return [first, ...rest].flatMap(result => result.list)
}
let loadVersion = 0
async function load() {
  const version = ++loadVersion
  pending.value = true
  error.value = ''
  try {
    const [orderRows, inquiryRows, workResult] = await Promise.all([
      loadPurchaseRecords(api.value.listOrders),
      loadPurchaseRecords(api.value.listInquiries),
      api.value.listWorks({ pageSize: 50 }).catch(() => ({ list: [] }))
    ])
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
onMounted(() => { load(); loadTodo() })
defineExpose({ load, loadTodo })
</script>
<style scoped>
.workspace-switch { display: flex; flex-wrap: wrap; align-items: baseline; gap: 22px; }
.workspace-switch button { position: relative; padding: 0 0 4px; border: 0; background: none; color: var(--muted); font: inherit; cursor: pointer; }
.workspace-switch button[aria-pressed="true"] { color: var(--ink); }
.workspace-switch button[aria-pressed="true"]::after { content: ""; position: absolute; inset: auto 0 0; height: 3px; background: var(--red); }
.section-tools { grid-column: -2 / -1; grid-row: 1; display: flex; align-items: center; gap: 14px; }
.section-head .more { padding: 4px 0; border: 0; background: none; color: var(--brand); font-size: 14.5px; white-space: nowrap; cursor: pointer; }
.section-head .more:hover { text-decoration: underline; }
.purchase-search-row { grid-column: 1 / -1; justify-self: end; width: min(100%, 520px); }
.purchase-search-row input { width: 100%; height: 36px; padding: 5px 10px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); color: var(--ink); }
.work-pager { margin-top: 18px; }
.grid-empty { grid-column: 1 / -1; align-self: start; }
.purchase-panel, .desk-workspace { max-height: calc(100vh - 152px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #c9c4b8 transparent; }
#purchase-section { overflow-y: auto; padding-right: 14px; }
.desk-workspace { padding-right: 10px; }
.aside-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 2px 0 13px; }
.aside-head h2 { margin: 0; font-size: 19px; font-weight: 500; }
.aside-note { color: var(--red); font-size: 13.5px; }
.aside-block { margin-top: 20px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; background: color-mix(in srgb, #fff 60%, var(--goldsoft)); }
.aside-block h3 { display: flex; align-items: baseline; gap: 8px; margin: 0 0 11px; color: var(--muted); font: 600 15px var(--sans); letter-spacing: .06em; }
.aside-block .count { margin-left: auto; color: var(--red); font-weight: 400; }
.todo-item { display: block; width: 100%; margin-bottom: 9px; padding: 11px 13px; border: 1px solid var(--line); border-radius: 8px; background: #fff; color: var(--ink); text-align: left; cursor: pointer; }
.todo-item:hover { border-color: var(--brand2); background: var(--brandsoft); }
.todo-item:last-child { margin-bottom: 0; }
.todo-item b { font-size: 14.5px; line-height: 1.55; }
.todo-meta { display: block; margin-top: 5px; color: var(--muted); font-size: 13.5px; line-height: 1.55; }
.todo-list { max-height: min(320px, 35vh); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
:is(.todo-list, .todo-item, .aside-log button, .workspace-switch button, .section-head .more):focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
.activity-list summary { display: flex; align-items: center; justify-content: space-between; cursor: pointer; list-style: none; }
.activity-list summary::-webkit-details-marker { display: none; }
.activity-list summary h3 { margin: 0; }
.activity-list summary::after { content: '⌄'; color: var(--muted); font-size: 16px; }
.activity-list[open] summary::after { transform: rotate(180deg); }
.activity-list summary:focus-visible { outline: 2px solid var(--brand); outline-offset: 3px; }
.aside-log { display: grid; gap: 7px; margin: 10px 0 0; padding: 0; list-style: none; }
.aside-log > li {
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgb(255 255 255 / 75%);
  transition: background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
}
.aside-log > li:focus-within { background: var(--goldsoft); }
@media (hover: hover) {
  .aside-log > li:hover {
    background: var(--goldsoft);
    border-color: color-mix(in srgb, var(--line), #aa8448 35%);
    box-shadow: 0 3px 9px rgb(86 62 32 / 12%);
    transform: translateY(-2px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .aside-log > li { transition: none; }
  .aside-log > li:hover { transform: none; }
}
.aside-log button { display: block; width: 100%; padding: 8px 10px; border: 0; border-radius: inherit; background: none; color: #5c5850; text-align: left; font-size: 14.5px; cursor: pointer; }
.aside-log button:hover { color: var(--brand); text-decoration: underline; }
.aside-log time { display: block; margin-bottom: 3px; color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.todo-item .todo-order-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0; }
.todo-order-head b { min-width: 0; overflow-wrap: anywhere; }
.todo-order-head em { flex: none; border-radius: 999px; padding: 2px 9px; background: var(--brandsoft); color: var(--brand); border: 1px solid rgba(44, 74, 82, .25); font-size: 12px; font-style: normal; }
.order-todo[data-tone="cinnabar"] .todo-order-head em { background: var(--redsoft); color: var(--red); border-color: rgba(176, 58, 46, .25); }
.order-todo[data-tone="ochre"] .todo-order-head em { background: var(--goldsoft); color: var(--gold); border-color: rgba(138, 98, 40, .28); }
.todo-progress { display: flex; gap: 3px; margin-top: 10px; }
.todo-progress span { flex: 1; margin: 0; border-top-color: var(--line); text-align: center; font-size: 10px; color: var(--muted); }
.todo-progress span::before { content: ""; display: block; margin-bottom: 4px; border-top: 3px solid; border-top-color: inherit; border-radius: 999px; }
.todo-progress span.done { border-top-color: var(--brand2); color: var(--brand); }
.todo-progress span.current { border-top-color: var(--red); color: var(--red); font-weight: 600; }
.order-todo[data-tone="ochre"] .todo-progress span.current { border-top-color: var(--gold); color: var(--gold); }
.order-todo[data-tone="indigo"] .todo-progress span.current { border-top-color: var(--brand); color: var(--brand); }
@media (min-width: 1181px) {
  #purchase-section { max-height: calc(100dvh - 108px); }
}
@media (max-width: 980px) {
  #view-dashboard .split { grid-template-columns: minmax(0, 1fr); }
  #purchase-section, #view-dashboard .desk-workspace { max-height: none; overflow: visible; padding-right: 0; }
  #view-dashboard .desk-workspace { padding: 22px 0 0; border: 0; }
}
</style>
