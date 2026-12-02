<template>
  <section class="market-module" aria-label="交易广场">
    <header class="market-hero">
      <div class="market-hero-copy">
        <p class="kicker">TRADE SQUARE · 交易广场</p>
        <h1>{{ props.board === 'hot' ? '热门榜上的好故事' : '全部作品' }}</h1>
        <p class="market-lead">按类型筛选作品，先试读，再与作者沟通用途、价格和授权范围。</p>
      </div>
      <HeaderFilters class="market-hero-filters" default-open>
        <form class="market-toolbar" role="search" @submit.prevent>
          <div class="type-chips" role="group" aria-label="按类型筛选作品">
            <button type="button" class="type-chip" :class="{ active: genre === '' }" :aria-pressed="genre === ''" @click="genre = ''">全部类型<i class="n">{{ boardWorks.length }}</i></button>
            <button v-for="item in genres" :key="item.name" type="button" class="type-chip" :class="{ active: genre === item.name }" :aria-pressed="genre === item.name" @click="genre = item.name">{{ item.name }}<i class="n">{{ item.count }}</i></button>
          </div>
          <label class="market-search">
            <span aria-hidden="true">⌕</span>
            <input v-model.trim="keyword" type="search" maxlength="100" placeholder="搜索作品、作者或关键词" aria-label="搜索作品、作者或关键词" @input="onSearchInput">
          </label>
        </form>
      </HeaderFilters>
    </header>

    <nav class="market-boards" aria-label="作品范围">
      <button type="button" class="market-board" :class="{ active: props.board === 'hot' }" @click="switchBoard('hot')">热门榜<i>{{ hot.length }}</i></button>
      <button type="button" class="market-board" :class="{ active: props.board === 'all' }" @click="switchBoard('all')">全部作品<i>{{ total }}</i></button>
    </nav>

    <LoadState v-if="pending || error" :pending="pending" :error="error" :retry="load" loading-text="正在加载作品…" />

    <template v-else-if="props.board === 'hot'">
      <section v-if="filteredWorks.length" class="podium-section" aria-label="热门榜前三名">
        <div class="section-lead">
          <div>
            <p class="kicker">TOP OF THE LIST</p>
            <h2>本期热门榜 · 前三名</h2>
            <p>按浏览量排序，精选热门榜前三名。</p>
          </div>
          <span class="section-note">READ. CONNECT. CREATE.</span>
        </div>
        <div class="podium">
          <article v-for="(work, index) in podium" :key="work.workId" class="podium-card">
            <span class="podium-num" aria-hidden="true">{{ index + 1 }}</span>
            <button type="button" class="podium-cover" :aria-label="'试读' + work.title" @click="openWork(work)">
              <MarketCover :work="work" />
            </button>
            <div class="podium-body">
              <p class="podium-rank">第 {{ work.rankNo || index + 1 }} 名</p>
              <h3><button type="button" @click="openWork(work)">《{{ work.title }}》</button></h3>
              <p class="podium-meta">{{ work.authorName || '平台创作者' }} · {{ workGenre(work) }}</p>
              <p class="podium-sum">{{ work.summary || '作者暂未填写简介，点击查看作品详情与试读章节。' }}</p>
              <div class="podium-foot">
                <b>{{ heatText(work) }}</b><span>浏览量</span>
                <div class="podium-actions">
                  <button type="button" class="btn ghost small" @click="openWork(work)">试读</button>
                  <button type="button" class="btn small" @click="inquire(work)">询盘</button>
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>

      <div class="grid-lead">
        <div>
          <p class="kicker">ALL RANKED WORKS</p>
          <h2>在榜作品</h2>
        </div>
        <span>热门榜数据 · 浏览量排序</span>
      </div>
      <div v-if="filteredWorks.length" class="market-grid">
        <article v-for="(work, index) in filteredWorks" :key="work.workId" class="mw-card">
          <button type="button" class="mw-cover" :aria-label="'试读' + work.title" @click="openWork(work)">
            <span class="mw-rank">{{ String(work.rankNo || index + 1).padStart(2, '0') }}</span>
            <MarketCover :work="work" />
            <span class="mw-genre">{{ workGenre(work) }}</span>
          </button>
          <div class="mw-body">
            <h3><button type="button" @click="openWork(work)">《{{ work.title }}》</button></h3>
            <p class="mw-meta">{{ work.authorName || '平台创作者' }}<template v-if="work.episodeCount"> · {{ work.episodeCount }} 集</template></p>
            <p class="mw-sum">{{ work.summary || '作者暂未填写简介，点击查看作品详情与试读章节。' }}</p>
            <div class="mw-foot">
              <span class="mw-heat">{{ heatText(work) }}</span>
              <div class="mw-actions">
                <button type="button" class="btn ghost small" @click="openWork(work)">详情</button>
                <button type="button" class="btn small" @click="inquire(work)">询盘</button>
              </div>
            </div>
          </div>
        </article>
      </div>
      <p v-else class="market-empty">没有找到符合当前条件的作品，试试切换类型或清空搜索。</p>
    </template>

    <template v-else>
      <div class="grid-lead">
        <div>
          <p class="kicker">ALL WORKS</p>
          <h2>全部作品</h2>
        </div>
      </div>
      <div class="market-grid" :class="{ 'market-grid-paged': hasPagination }">
        <p v-if="!filteredWorks.length" class="market-empty">{{ keyword ? '没有找到相关作品，试试其他关键词。' : '暂无可展示的作品。' }}</p>
        <article v-for="(work, index) in filteredWorks" :key="work.workId" class="mw-card">
          <button type="button" class="mw-cover" :aria-label="'试读' + work.title" @click="openWork(work)">
            <span class="mw-rank">{{ String((page - 1) * pageSize + index + 1).padStart(2, '0') }}</span>
            <MarketCover :work="work" />
            <span class="mw-genre">{{ workGenre(work) }}</span>
          </button>
          <div class="mw-body">
            <h3><button type="button" @click="openWork(work)">《{{ work.title }}》</button></h3>
            <p class="mw-meta">{{ work.authorName || '平台创作者' }}<template v-if="work.episodeCount"> · {{ work.episodeCount }} 集</template></p>
            <p class="mw-sum">{{ work.summary || '作者暂未填写简介，点击查看作品详情与试读章节。' }}</p>
            <div class="mw-foot">
              <span class="mw-heat">{{ workGenre(work) }}</span>
              <div class="mw-actions">
                <button type="button" class="btn ghost small" @click="openWork(work)">详情</button>
                <button type="button" class="btn small" @click="inquire(work)">询盘</button>
              </div>
            </div>
          </div>
        </article>
      </div>
      <el-pagination v-if="hasPagination" class="market-pager" layout="prev, pager, next" :page-size="pageSize" :total="total" :current-page="page" @current-change="turn" />
    </template>

    <MarketWorkDialog v-if="activeWorkId" :key="activeWorkId + ':' + initialAction" :work-id="activeWorkId" :initial-action="initialAction"
                      @close="closeWork" @created="created" />
  </section>
</template>
<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import LoadState from '../../components/LoadState.vue'
import HeaderFilters from '../../components/HeaderFilters.vue'
import MarketCover from '../../components/MarketCover.vue'
import MarketWorkDialog from '../../components/MarketWorkDialog.vue'
import { usePortal } from '../../utils/portal.js'
import { requireLogin, workGenre } from '../../utils/market.js'
import { useWorkPageSize } from '../../utils/workPageSize.js'

// 由工作台把 ?module=market&tab=hot|all 的看板状态传进来，刷新与浏览器回退都能还原。
const props = defineProps({ board: { type: String, default: 'hot' } })
const emit = defineEmits(['inquiry-created', 'switch-board'])
const { api, handleError } = usePortal()
const router = useRouter()
const pageSize = useWorkPageSize()
const hot = ref([])
const allWorks = ref([])
const total = ref(0)
const page = ref(1)
const pending = ref(true)
const error = ref('')
const genre = ref('')
const keyword = ref('')
const hasPagination = computed(() => total.value > pageSize.value && !keyword.value)
const activeWorkId = ref(null)
const initialAction = ref('')
let hotRun = 0
let allRun = 0
let searchTimer = null

// 类型芯片从已拉取作品列表的 genreName / tags 聚合，不额外请求分类接口。
function genreOf(work) { return workGenre(work) }
function heatText(work) {
  const count = Number(work.viewCount || 0)
  if (!count) return work.tags?.length ? work.tags[0].tagName || '在榜' : '在榜'
  return count >= 10000 ? (count / 10000).toFixed(1) + ' 万' : String(count)
}
const boardWorks = computed(() => props.board === 'hot' ? hot.value : allWorks.value)
const genres = computed(() => {
  const counts = new Map()
  for (const work of boardWorks.value) {
    const name = genreOf(work)
    if (name) counts.set(name, (counts.get(name) || 0) + 1)
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
})
const filteredWorks = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return boardWorks.value.filter(work =>
    (!genre.value || genreOf(work) === genre.value) &&
    (!query || String(work.title || '').toLowerCase().includes(query) || String(work.authorName || '').toLowerCase().includes(query))
  )
})
const podium = computed(() => filteredWorks.value.slice(0, 3))

async function loadHot() {
  const run = ++hotRun
  pending.value = true
  error.value = ''
  try {
    const rows = await api.value.listRankings({ type: 'view', limit: 12 })
    if (run === hotRun) hot.value = rows
  } catch (failure) {
    if (run === hotRun && !handleError(failure, { silent: true })) error.value = failure.message || '加载热门榜失败'
  } finally { if (run === hotRun) pending.value = false }
}
async function loadAll() {
  const run = ++allRun
  pending.value = true
  error.value = ''
  try {
    const result = await api.value.listWorks({ keyword: keyword.value.trim() || undefined, sort: 'view', page: page.value, pageSize: pageSize.value })
    if (run !== allRun) return
    allWorks.value = result.list
    total.value = result.total
  } catch (failure) {
    if (run === allRun && !handleError(failure, { silent: true })) error.value = failure.message || '加载作品列表失败'
  } finally { if (run === allRun) pending.value = false }
}
function load() { props.board === 'hot' ? loadHot() : loadAll() }
// 切看板只通知上层改 URL，真正加载由 props.board 的 watcher 统一负责，避免重复请求。
function switchBoard(next) {
  if (props.board === next) return
  genre.value = ''
  keyword.value = ''
  page.value = 1
  emit('switch-board', next)
}
function onSearchInput() {
  if (props.board !== 'all') return
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => { page.value = 1; loadAll() }, 300)
}
function turn(next) { page.value = next; loadAll() }
function openWork(work, action = '') {
  initialAction.value = action
  activeWorkId.value = work.workId
}
async function inquire(work) {
  if (!(await requireLogin(router, '发起询盘', '/dashboard?module=market'))) return
  openWork(work, 'inquiry')
}
function closeWork() { activeWorkId.value = null; initialAction.value = '' }
function created(result) {
  closeWork()
  emit('inquiry-created', result)
}
watch(() => props.board, next => {
  genre.value = ''
  keyword.value = ''
  page.value = 1
  if (next === 'hot' && !hot.value.length) loadHot()
  else if (next === 'all') loadAll()
})
watch(pageSize, () => { if (props.board === 'all') turn(1) })
onMounted(load)
</script>
<style scoped>
.market-module { min-width: 0; }
.kicker { margin: 0 0 8px; color: var(--brand2); font-size: 11.5px; font-weight: 600; letter-spacing: .18em; }
.market-hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 30px; margin-bottom: 22px; }
.market-hero-filters { min-width: 0; margin-left: auto; }
.market-hero h1 { margin: 0; font: 600 clamp(28px, 2.8vw, 38px)/1.25 var(--serif); letter-spacing: .02em; }
.market-lead { margin: 10px 0 0; max-width: 620px; color: var(--ink-2); font-size: 14px; line-height: 1.8; }
.market-boards { display: flex; justify-content: center; gap: 28px; margin-bottom: 22px; border-bottom: 1px solid var(--line); }
.market-board { position: relative; padding: 0 0 11px; border: 0; background: none; color: var(--muted); font-size: 14.5px; cursor: pointer; }
.market-board:hover { color: var(--ink); }
.market-board.active { color: var(--ink); font-weight: 600; }
.market-board.active::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--brand); }
.market-board i { margin-left: 5px; color: var(--muted); font-size: 11.5px; font-style: normal; }
.market-board.active i { color: var(--brand); }
.market-toolbar { display: grid; gap: 8px; width: min(420px, 65vw); max-width: 100%; }
.type-chips { display: flex; gap: 4px; justify-content: flex-end; flex-wrap: wrap; }
.type-chip { padding: 7px 12px; border: 1px solid transparent; border-radius: 999px; background: none; color: var(--ink-2); font-size: 13px; cursor: pointer; transition: background .16s, color .16s, border-color .16s; }
.type-chip:hover { background: var(--soft); color: var(--ink); }
.type-chip.active { border-color: var(--brand); background: var(--brand); color: #fff; }
.type-chip .n { margin-left: 5px; font-size: 11px; font-style: normal; opacity: .62; }
.market-search { display: flex; align-items: center; min-height: var(--page-action-height, 34px); padding: 0 10px; border: 1px solid var(--line-2); border-radius: var(--r); background: var(--surface); }
.market-search span { color: var(--muted); font-size: 15px; }
.market-search input { flex: 1; min-width: 0; padding: 5px; border: 0; outline: 0; background: none; color: var(--ink); font-size: 13px; }
.market-search:focus-within { border-color: var(--brand2); outline: 2px solid var(--brandsoft); }
.section-lead { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 16px; }
.section-lead h2 { margin: 0; font: 600 25px var(--serif); }
.section-lead p { margin: 7px 0 0; color: var(--ink-2); font-size: 13px; line-height: 1.7; }
.section-note { color: var(--muted); font-size: 10px; letter-spacing: .14em; white-space: nowrap; }
.podium-section { margin-bottom: 38px; }
.podium { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.podium-card { position: relative; display: flex; gap: 15px; padding: 20px; border: 1px solid var(--line); border-radius: var(--card-radius); background: var(--surface); overflow: hidden; transition: transform .2s, box-shadow .2s, border-color .2s; }
.podium-card:hover { transform: translateY(-3px); border-color: var(--line-2); box-shadow: 0 18px 40px rgb(31 58 81 / 8%); }
.podium-card:first-child { border-color: #b7cbd9; background: linear-gradient(180deg, var(--brandsoft), #fff); }
.podium-num { position: absolute; right: 14px; top: 4px; color: #e6eef4; font: 600 58px/1 var(--serif); pointer-events: none; }
.podium-card:first-child .podium-num { color: #cfe0ec; }
.podium-cover { flex: none; width: 78px; padding: 0; border: 0; border-radius: 6px; background: none; cursor: pointer; }
.podium-cover :deep(.market-cover) { border-radius: 6px; }
.podium-body { position: relative; z-index: 1; min-width: 0; }
.podium-rank { margin: 0; color: var(--brand2); font-size: 11px; font-weight: 600; letter-spacing: .1em; }
.podium-body h3 { margin: 7px 0 5px; font: 600 19px var(--serif); }
.podium-body h3 button { border: 0; background: none; padding: 0; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
.podium-body h3 button:hover { color: var(--brand); }
.podium-meta { margin: 0; color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.podium-sum { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 9px 0 12px; color: var(--ink-2); font-size: 12.5px; line-height: 1.7; }
.podium-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.podium-foot b { color: var(--brand); font: 600 18px var(--serif); white-space: nowrap; }
.podium-foot span { color: var(--muted); font-size: 11px; white-space: nowrap; }
.grid-lead { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 16px; }
.grid-lead h2 { margin: 0; font: 600 23px var(--serif); }
.grid-lead span { color: var(--muted); font-size: 12px; letter-spacing: .06em; }
.market-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
.market-grid-paged { grid-template-rows: repeat(3, 380px); }
.market-grid-paged .mw-body { min-height: 0; overflow: auto; }
.mw-card { display: flex; flex-direction: column; border: 1px solid var(--line); border-radius: var(--card-radius); background: var(--surface); overflow: hidden; transition: transform .2s, box-shadow .2s, border-color .2s; }
.mw-card:hover { transform: translateY(-3px); border-color: var(--line-2); box-shadow: 0 18px 38px rgb(31 58 81 / 8%); }
.mw-cover { display: grid; flex: none; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto 1fr; gap: 8px 12px; padding: 12px 16px; border: 0; background: linear-gradient(150deg, #eef5fa, #dce9f2 62%, #cadbe8); text-align: right; cursor: pointer; }
.mw-cover :deep(.market-cover) { grid-area: 1 / 1 / 3; width: 84px; height: 112px; border-radius: 4px; box-shadow: 0 8px 18px rgb(31 58 81 / 14%); }
.mw-rank { grid-area: 1 / 2; color: var(--brand2); font: 600 18px var(--serif); letter-spacing: .04em; }
.mw-genre { grid-area: 2 / 2; align-self: end; overflow: hidden; color: var(--muted); font-size: 11px; letter-spacing: .06em; text-overflow: ellipsis; white-space: nowrap; }
.mw-body { display: flex; flex-direction: column; flex: 1; padding: 15px 16px 14px; }
.mw-body h3 { margin: 0; font: 600 18px var(--serif); }
.mw-body h3 button { padding: 0; border: 0; background: none; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
.mw-body h3 button:hover { color: var(--brand); }
.mw-meta { margin: 6px 0 0; color: var(--muted); font-size: 12px; }
.mw-sum { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 9px 0 12px; color: var(--ink-2); font-size: 12.5px; line-height: 1.75; }
.mw-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: auto; padding-top: 11px; border-top: 1px solid var(--line); }
.mw-heat { color: var(--brand2); font-size: 12px; font-weight: 600; white-space: nowrap; }
:is(.podium-actions, .mw-actions) { display: flex; flex: none; gap: 4px; margin-left: auto; }
:is(.podium-actions, .mw-actions) .btn { white-space: nowrap; }
.market-empty { grid-column: 1 / -1; padding: 60px 20px; color: var(--muted); font-size: 13.5px; text-align: center; }
.market-pager { justify-content: center; margin-top: 30px; }
@media (max-width: 1180px) {
  .market-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .podium { grid-template-columns: 1fr; }
  .podium-card:first-child { grid-column: auto; }
}
@media (max-width: 880px) {
  .market-hero { flex-direction: column; align-items: flex-start; gap: 14px; }
  .section-note { display: none; }
}
@media (max-width: 720px) {
  .market-grid { grid-template-columns: 1fr; }
  .podium-card { flex-direction: column; }
  .podium-cover { width: 64px; }
}
</style>
