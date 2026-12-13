<template>
  <div ref="homeScroll" class="market-home">
    <!-- 首页不挂工作台顶栏：只保留简洁品牌标识与登录 / 进入工作台入口。 -->
    <header class="home-top">
      <span class="home-brand"><span class="brand-mark" aria-hidden="true">剧</span><b>剧云策</b><small>个人版权采购中心</small></span>
      <div class="home-top-right">
        <span class="home-quiet">先试读，后洽谈。</span>
        <button v-if="!user" class="btn ghost small" type="button" @click="toLogin">登录采购中心</button>
        <button v-else class="btn small" type="button" @click="toWorkbench">进入采购工作台 ↗</button>
      </div>
    </header>
    <section class="market-hero" aria-labelledby="market-title">
      <div class="hero-copy">
        <div class="market-kicker"><span></span> 剧云策 · 版权采购</div>
        <p class="hero-pretitle">让好故事，走向下一程。</p>
        <h1 id="market-title">发现好剧本，<br />让<span>合作</span>开始。</h1>
        <p class="hero-description">
          从一段故事的心动，到一个项目的起点。<br />先读作品，再与作者沟通用途、价格和授权范围。
        </p>
        <form class="market-search" role="search" @submit.prevent="search">
          <label class="sr-only" for="market-keyword">搜索作品名称或关键词</label
          ><span aria-hidden="true">⌕</span
          ><input
            id="market-keyword"
            v-model="keyword"
            type="search"
            maxlength="100"
            placeholder="搜索作品名称或故事关键词"
          /><button v-if="keyword || submittedKeyword || sort" class="search-reset-button" type="button" aria-label="重置搜索条件" @click="resetSearch">重置</button
          ><button type="submit">搜索作品 ↗</button>
        </form>
        <button class="browse-link" @click="browse">浏览推荐作品 <span>↓</span></button>
        <div class="hero-foot">
          <span>01 / 发现作品</span><i></i><span>02 / 章节试读</span><i></i
          ><span>03 / 询盘洽谈</span>
        </div>
      </div>
      <div class="hero-selection">
        <div class="selection-heading"><span>POPULAR STORIES · 热门榜</span><b>本期推荐</b></div>
        <LoadState
          v-if="hotPending || hotError"
          :pending="hotPending"
          :error="hotError"
          :retry="loadHot"
        />
        <div v-else-if="hot.length" class="hero-books">
          <button
            v-for="(work, index) in hot.slice(0, 3)"
            :key="work.workId"
            class="hero-book"
            @click="open(work)"
          >
            <MarketCover :work="work"
              ><span class="book-number">{{
                String(work.rankNo || index + 1).padStart(2, '0')
              }}</span></MarketCover
            ><span class="hero-book-title">《{{ work.title }}》</span
            ><small
              >热门榜第 {{ work.rankNo || index + 1 }} 名 ·
              {{ work.authorName || '平台创作者' }}</small
            >
          </button>
        </div>
        <div v-else class="hero-empty">
          推荐作品即将呈现<br /><small>也可以搜索感兴趣的故事。</small>
        </div>
        <div class="selection-note">
          <span>按浏览量排序，精选热门榜前三名。</span><b>READ. CONNECT. CREATE.</b>
        </div>
      </div>
    </section>
    <section ref="catalog" class="market-catalog" aria-labelledby="catalog-title">
      <header class="catalog-heading">
        <div>
          <p class="market-kicker">CURATED STORIES · 作品选集</p>
          <h2 id="catalog-title">
            {{ catalogTitle }}
          </h2>
          <p>
            {{ catalogDescription }}
          </p>
        </div>
        <button v-if="submittedKeyword || sort" type="button" class="back-icon-btn" aria-label="返回推荐作品" title="返回推荐作品" @click="resetSearch">
          <el-icon aria-hidden="true"><Back /></el-icon></button
        ><span v-else class="catalog-label"
          >推荐作品 /
          {{ total }} 部</span
        >
      </header>
      <form class="catalog-filter" @submit.prevent="search">
        <input
          v-model="keyword"
          type="search"
          maxlength="100"
          aria-label="搜索作品"
          placeholder="输入作品名称或关键词"
        /><button v-if="keyword || submittedKeyword || sort" class="search-reset-button catalog-search-reset" type="button" aria-label="重置搜索条件" @click="resetSearch">重置</button
        ><button class="btn" type="submit">搜索</button
        ><label
          >排序<select v-model="sort" @change="changeSort">
            <option value="">
              {{ submittedKeyword ? '默认排序' : '精选顺序' }}
            </option>
            <option value="latest">最新发布</option>
          </select></label
        >
      </form>
      <LoadState v-if="pending || error" :pending="pending" :error="error" :retry="loadWorks" />
      <div v-else-if="works.length" class="market-grid">
        <article v-for="work in works" :key="work.workId" class="market-card">
          <button class="card-cover-button" :aria-label="'查看' + work.title" @click="open(work)">
            <MarketCover :work="work" />
          </button>
          <div class="card-copy">
            <p class="work-genre">
              {{ workGenre(work) }}<span v-if="work.episodeCount">{{ work.episodeCount }} 集</span>
            </p>
            <h3>
              <button @click="open(work)">《{{ work.title }}》</button>
            </h3>
            <p class="work-author">{{ work.authorName || '平台创作者' }}</p>
            <p class="work-summary">{{ work.summary || '作者暂未填写简介，点击查看作品详情。' }}</p>
            <div class="card-actions">
              <button @click="open(work)">查看 · 试读 <span>↗</span></button
              ><button @click="open(work, 'inquiry')">发起询盘</button>
            </div>
          </div>
        </article>
      </div>
      <div v-else class="market-empty">
        <span>⌕</span>
        <h3>{{ submittedKeyword ? '暂未找到相关作品' : '暂无推荐作品' }}</h3>
        <p>
          {{
            submittedKeyword
              ? '试试其他关键词，或返回推荐作品浏览。'
              : '平台发布推荐后将在这里展示。'
          }}
        </p>
        <button v-if="submittedKeyword || sort" class="btn" @click="resetSearch">查看推荐</button>
      </div>
      <el-pagination
        v-if="submittedKeyword && total > pageSize && !pending && !error"
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="prev, pager, next"
        @current-change="loadWorks"
      />
      <footer class="catalog-footer">
        <strong>剧云策</strong
        ><span>先试读，后洽谈。授权范围与价格，以双方确认的交易信息为准。</span
        ><button type="button" class="back-icon-btn" aria-label="回到顶部" title="回到顶部" @click="toTop"><el-icon aria-hidden="true"><Top /></el-icon></button>
      </footer>
    </section>
    <MarketWorkDialog
      v-if="activeWorkId"
      :key="activeWorkId + ':' + initialAction"
      :work-id="activeWorkId"
      :initial-action="initialAction"
      @close="closeWork"
      @created="created"
    />
  </div>
</template>
<script setup>
import { Back, Top } from '@element-plus/icons-vue'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoadState from '../components/LoadState.vue'
import MarketCover from '../components/MarketCover.vue'
import { usePortal } from '../utils/portal.js'
import { requireLogin, workGenre, marketWorksQuery, recommendedWorks } from '../utils/market.js'
const MarketWorkDialog = defineAsyncComponent(() => import('../components/MarketWorkDialog.vue'))
const emit = defineEmits(['inquiry-created'])
const { api, user } = usePortal(),
  route = useRoute(),
  router = useRouter()
const hot = ref([]),
  hotPending = ref(false),
  hotError = ref('')
const works = ref([]),
  pending = ref(false),
  error = ref(''),
  total = ref(0),
  page = ref(1),
  pageSize = 12
const keyword = ref(''),
  submittedKeyword = ref(''),
  sort = ref(''),
  catalog = ref(null)
const homeScroll = ref(null)
const activeWorkId = ref(null),
  initialAction = ref('')
const catalogTitle = computed(() =>
  submittedKeyword.value ? '寻找与你契合的故事' : '值得一读，值得合作。'
)
const catalogDescription = computed(() =>
  submittedKeyword.value
    ? '“' + submittedKeyword.value + '” 的搜索结果，共 ' + total.value + ' 部作品'
    : sort.value
      ? '首页热门精选最多展示 20 部，按最新发布时间排列，点开即可试读。'
      : '精选首页热门作品，最多展示 20 部，点开即可了解故事与试读章节。'
)
let hotRun = 0,
  worksRun = 0
// 落地页顶部入口：未登录先进登录，已登录直接进入采购工作台。
function toLogin() { router.push({ path: '/login', query: { redirect: '/dashboard' } }) }
async function toWorkbench() {
  if (await requireLogin(router, '采购工作台', '/dashboard')) router.push('/dashboard')
}
function browse() {
  const target = catalog.value,
    container = homeScroll.value
  if (!target || !container) return
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  if (container.scrollHeight > container.clientHeight) {
    container.scrollTo({ top: target.offsetTop - container.offsetTop - parseFloat(getComputedStyle(container).scrollPaddingTop), behavior })
  } else target.scrollIntoView({ behavior, block: 'start' })
}
function toTop() {
  const container = homeScroll.value
  if (!container) return
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  const scroller = container.scrollHeight > container.clientHeight ? container : window
  scroller.scrollTo({ top: 0, behavior })
}
async function loadHot() {
  const run = ++hotRun
  hotPending.value = true
  hotError.value = ''
  try {
    const result = await api.value.listHotRankings()
    if (run === hotRun) hot.value = result
  } catch (failure) {
    if (run === hotRun) hotError.value = failure.message
  } finally {
    if (run === hotRun) hotPending.value = false
  }
}
async function loadWorks() {
  const run = ++worksRun
  pending.value = true
  error.value = ''
  try {
    const result = await api.value.listWorks(
      marketWorksQuery({
        keyword: submittedKeyword.value,
        sort: sort.value,
        page: page.value,
        pageSize
      })
    )
    if (run !== worksRun) return
    works.value = submittedKeyword.value
      ? result.list
      : recommendedWorks(result.list, { sort: sort.value })
    total.value = submittedKeyword.value ? result.total : works.value.length
  } catch (failure) {
    if (run === worksRun) error.value = failure.message
  } finally {
    if (run === worksRun) pending.value = false
  }
}
function search() {
  submittedKeyword.value = keyword.value.trim()
  page.value = 1
  loadWorks()
  browse()
}
function resetSearch() {
  keyword.value = ''
  submittedKeyword.value = ''
  sort.value = ''
  page.value = 1
  loadWorks()
  browse()
}
function changeSort() {
  page.value = 1
  loadWorks()
}
function open(work, action = '') {
  router.replace({
    path: '/',
    query: { ...route.query, workId: String(work.workId), action: action || undefined }
  })
}
function closeWork() {
  const { workId, action, ...query } = route.query
  activeWorkId.value = null
  initialAction.value = ''
  router.replace({ path: '/', query })
}
function created(result) {
  closeWork()
  emit('inquiry-created', result)
}
watch(
  () => [route.query.workId, route.query.action],
  ([id, action]) => {
    activeWorkId.value = /^\d+$/.test(String(id || '')) ? String(id) : null
    initialAction.value = action === 'inquiry' ? 'inquiry' : ''
  },
  { immediate: true }
)
onMounted(() => {
  loadHot()
  loadWorks()
})
onBeforeUnmount(() => {
  ++hotRun
  ++worksRun
})
</script>
<style scoped>
.market-home {
  height: 100svh;
  overflow-y: auto;
  scroll-snap-type: y proximity;
  scroll-padding-top: 64px;
  scroll-behavior: smooth;
  background: #fff;
  color: var(--ink);
  scrollbar-color: #9ab1c1 #f5f5f5;
}
.home-top {
  position: sticky;
  top: 0;
  z-index: 30;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 clamp(20px, 5vw, 90px);
  border-bottom: 1px solid var(--line);
  background: rgb(255 255 255 / 86%);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}
.home-brand { display: inline-flex; align-items: center; gap: 10px; min-width: 0; color: var(--ink); }
.home-brand .brand-mark { display: grid; place-items: center; width: 28px; height: 28px; flex: none; border-radius: 6px; background: var(--brand); color: #fff; font: 700 14px var(--serif); }
.home-brand b { font: 700 19px var(--serif); letter-spacing: .06em; white-space: nowrap; }
.home-brand small { padding-left: 12px; border-left: 1px solid var(--line-2); color: var(--muted); font-size: 12.5px; letter-spacing: .06em; white-space: nowrap; }
.home-top-right { display: flex; align-items: center; gap: 16px; flex: none; }
.home-quiet { color: var(--muted); font-size: 12px; white-space: nowrap; }
.home-top-right .btn { text-decoration: none; }
.market-home button {
  cursor: pointer;
}
.market-hero {
  position: relative;
  isolation: isolate;
  min-height: calc(100svh - 64px);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: clamp(26px, 4vw, 70px);
  padding: clamp(30px, 4.5vw, 76px) clamp(26px, 5vw, 90px) 30px;
  align-items: center;
  scroll-snap-align: start;
  background:
    radial-gradient(ellipse at 90% 25%, #eaf2f8 0, transparent 55%),
    linear-gradient(135deg, #f8fafc, #ffffff);
}
.market-hero::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: clamp(150px, 28vw, 420px);
  background: url('../assets/images/trade-chat-background.png') left bottom / contain no-repeat;
  opacity: .34;
  pointer-events: none;
  z-index: -1;
}
.market-kicker {
  font-size: 12px;
  letter-spacing: 0.15em;
  color: var(--brand2);
  display: flex;
  gap: 10px;
  align-items: center;
}
.market-kicker > span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--brand2);
}
.hero-pretitle {
  font-size: 18px;
  margin: 35px 0 16px;
  color: var(--ink-2);
}
.market-hero h1 {
  font: 500 clamp(42px, 4.8vw, 78px)/1.22 var(--serif);
  letter-spacing: -0.04em;
  margin: 0 0 25px;
}
.market-hero h1 span {
  color: var(--brand);
}
.hero-description {
  font-size: 17px;
  color: var(--muted);
  line-height: 1.9;
  margin-bottom: 30px;
}
.market-search {
  display: flex;
  align-items: center;
  background: #fff;
  border: 1px solid var(--line-2);
  box-shadow: 0 10px 25px rgb(31 58 81 / 6%);
  border-radius: 6px;
  padding: 7px;
  max-width: 620px;
}
.market-search > span {
  font-size: 30px;
  padding: 0 12px;
  color: var(--brand2);
}
.market-search input {
  width: 0;
  min-width: 0;
  flex: 1;
  border: 0;
  outline: 0;
  background: transparent;
  font-size: 16px;
  padding: 10px 0;
  color: var(--ink);
}
.market-search:focus-within {
  outline: 2px solid var(--brand2);
  outline-offset: 3px;
}
.market-search button {
  background: var(--brand);
  color: #fff;
  border: 0;
  border-radius: 3px;
  padding: 17px 22px;
  white-space: nowrap;
  font-size: 16px;
  font-weight: 600;
}
.market-search .search-reset-button {
  background: transparent;
  color: var(--muted);
  padding: 17px 10px;
  font-size: 13px;
  font-weight: 500;
}
.market-search .search-reset-button:hover {
  color: var(--brand);
  background: var(--brandsoft);
}
.browse-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
  width: min(100%, 350px);
  min-height: 74px;
  padding: 17px 24px;
  margin-top: 24px;
  border: 1px solid var(--brand);
  border-radius: 6px;
  background: linear-gradient(120deg, var(--brand), var(--brand2));
  color: #fff;
  font-size: 22px;
  font-weight: 600;
  box-shadow: 0 9px 22px rgb(36 78 107 / 20%);
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}
.browse-link:hover {
  transform: translateY(-2px);
  box-shadow: 0 13px 28px rgb(36 78 107 / 28%);
}
.browse-link:focus-visible {
  outline: 3px solid var(--brand);
  outline-offset: 4px;
}
.browse-link span {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid rgb(255 255 255 / 45%);
  border-radius: 50%;
  font-size: 24px;
}
.hero-foot {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12px;
  color: var(--muted);
  margin-top: clamp(30px, 5vh, 65px);
}
.hero-foot i {
  height: 1px;
  flex: 1;
  background: var(--line-2);
  max-width: 40px;
}
.hero-selection {
  min-width: 0;
  padding: 25px 0;
}
.selection-heading {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  border-top: 1px solid var(--line-2);
  padding-top: 18px;
  align-items: center;
  margin-bottom: 35px;
}
.selection-heading > span {
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--muted);
}
.selection-heading > b {
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
}
.hero-books {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(12px, 1.5vw, 24px);
  padding-top: 15px;
  align-items: start;
}
.hero-book {
  border: 0;
  padding: 0;
  text-align: left;
  background: transparent;
  color: inherit;
  min-width: 0;
  transition: transform 0.25s;
}
.hero-book:nth-child(2) {
  margin-top: 38px;
}
.hero-book:nth-child(3) {
  margin-top: 76px;
}
.hero-book:hover {
  transform: translateY(-8px);
}
.hero-book .market-cover {
  box-shadow: 5px 15px 25px rgb(31 58 81 / 12%);
}
.hero-book-title {
  display: block;
  margin-top: 16px;
  font-size: 17px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hero-book > small {
  display: block;
  font-size: 12px;
  color: var(--muted);
  margin-top: 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.book-number {
  position: absolute;
  right: 9px;
  bottom: 9px;
  background: rgb(255 255 255 / 92%);
  border-radius: 2px;
  padding: 4px 8px;
  font: 12px Georgia;
  color: var(--brand);
}
.selection-note {
  display: flex;
  justify-content: space-between;
  gap: 15px;
  border-top: 1px solid var(--line);
  padding-top: 20px;
  margin-top: 40px;
  font-size: 12px;
  color: var(--muted);
}
.selection-note b {
  font-size: 9px;
  letter-spacing: 0.12em;
  font-weight: 400;
}
.hero-empty {
  padding: 90px 20px;
  line-height: 2;
  text-align: center;
  color: var(--muted);
}
.market-catalog {
  scroll-snap-align: start;
  min-height: calc(100svh - 64px);
  padding: 55px clamp(26px, 5vw, 90px) 0;
}
.catalog-heading {
  display: flex;
  justify-content: space-between;
  gap: 25px;
  align-items: flex-end;
}
.catalog-heading h2 {
  font: 500 clamp(28px, 3vw, 44px)/1.4 var(--serif);
  margin: 14px 0;
}
.catalog-heading p:last-child {
  font-size: 15px;
  color: var(--muted);
  line-height: 1.8;
}
.catalog-label {
  font-size: 13px;
  white-space: nowrap;
  color: var(--muted);
  padding-bottom: 20px;
}
.catalog-filter {
  display: flex;
  gap: 12px;
  align-items: center;
  margin: 25px 0 30px;
  padding: 18px 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}
.catalog-filter input {
  font-size: 15px;
  max-width: 360px;
  min-width: 120px;
  width: 100%;
  background: #fff;
  border: 1px solid var(--line-2);
  border-radius: var(--r);
  padding: 12px;
}
.catalog-filter .search-reset-button {
  flex: none;
  border: 1px solid var(--line-2);
  border-radius: var(--r);
  background: #fff;
  color: var(--ink-2);
  padding: 11px 14px;
  white-space: nowrap;
}
.catalog-filter .search-reset-button:hover {
  border-color: var(--brand2);
  background: var(--brandsoft);
}
.catalog-filter label {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
}
.catalog-filter select {
  padding: 11px 16px;
  background: #fff;
  border: 1px solid var(--line-2);
  color: var(--ink);
  font-size: 14px;
  border-radius: var(--r);
}
.market-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}
.market-card {
  display: flex;
  gap: 20px;
  min-width: 0;
  padding: 20px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}
.market-card:hover {
  border-color: #9ab1c1;
  box-shadow: 0 6px 16px rgb(31 58 81 / 8%);
}
.card-cover-button {
  flex: 0 0 32%;
  align-self: flex-start;
  min-width: 0;
  border: 0;
  padding: 0;
  background: transparent;
}
.card-copy {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
}
.work-genre {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  color: var(--gold);
  margin: 1px 0 8px;
}
.market-card h3 {
  margin: 0;
  font: 600 20px/1.45 var(--serif);
  overflow: hidden;
}
.market-card h3 button {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-align: left;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  padding: 0;
}
.work-author {
  font-size: 12px;
  color: var(--muted);
  margin: 7px 0 10px;
}
.work-summary {
  font-size: 14px;
  color: var(--muted);
  line-height: 1.8;
  margin: 0 0 20px;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-actions {
  display: flex;
  gap: 10px;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 13px;
  border-top: 1px solid var(--line);
}
.card-actions button {
  padding: 0;
  background: transparent;
  border: 0;
  color: var(--brand);
  font-size: 13px;
  white-space: nowrap;
}
.card-actions button:last-child {
  color: var(--gold);
}
.card-actions span {
  margin-left: 8px;
}
.catalog-footer {
  margin-top: 55px;
  border-top: 1px solid var(--line);
  padding: 28px 0;
  display: flex;
  align-items: center;
  gap: 25px;
  color: var(--muted);
  font-size: 12px;
}
.catalog-footer strong {
  font: 22px var(--serif);
  color: var(--brand);
}
.catalog-footer button {
  margin-left: auto;
}
.market-empty {
  text-align: center;
  padding: 65px 15px;
  color: var(--muted);
}
.market-empty > span {
  font-size: 50px;
}
.market-empty h3 {
  font-size: 22px;
  color: var(--ink);
}
.market-empty p {
  font-size: 15px;
  line-height: 1.8;
}
.market-catalog :deep(.el-pagination) {
  justify-content: center;
  margin-top: 35px;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}
@media (min-width: 1550px) {
  .market-hero {
    gap: 100px;
  }
  .market-card {
    padding: 26px;
    gap: 26px;
  }
  .work-summary {
    font-size: 15px;
  }
  .market-card h3 {
    font-size: 23px;
  }
}
@media (max-width: 1150px) {
  .market-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .market-hero {
    padding: 38px 30px 25px;
    gap: 30px;
  }
  .selection-heading > span {
    max-width: 150px;
    line-height: 1.6;
  }
  .market-search button {
    padding: 15px;
  }
  .hero-books {
    gap: 12px;
  }
  .hero-description {
    font-size: 16px;
  }
}
@media (max-width: 820px) {
  .market-home {
    height: auto;
    overflow: visible;
    scroll-snap-type: none;
  }
  .market-hero {
    padding-top: clamp(36px, 5vw, 80px);
  }
  .market-catalog {
    scroll-margin-top: 120px;
  }
}
@media (max-width: 760px) {
  .home-top { padding: 0 18px; gap: 10px; }
  .home-brand small, .home-quiet { display: none; }
  .home-brand b { font-size: 17px; }
  .home-top-right .btn { padding: 7px 11px; font-size: 12.5px; }
  .market-hero {
    grid-template-columns: 1fr;
    min-height: auto;
    gap: 15px;
  }
  .market-hero h1 {
    font-size: 48px;
  }
  .hero-pretitle {
    margin-top: 25px;
  }
  .hero-selection {
    max-width: 600px;
    width: 100%;
    margin: auto;
  }
  .hero-book:nth-child(2) {
    margin-top: 20px;
  }
  .hero-book:nth-child(3) {
    margin-top: 40px;
  }
  .selection-note {
    margin-top: 25px;
  }
  .market-grid {
    grid-template-columns: 1fr;
  }
  .catalog-heading {
    display: block;
  }
  .catalog-label {
    display: none;
  }
  .catalog-filter {
    flex-wrap: wrap;
  }
  .catalog-filter input {
    max-width: none;
    flex: 1;
  }
  .catalog-filter label {
    width: 100%;
    margin-left: 0;
  }
  .catalog-footer {
    flex-wrap: wrap;
    gap: 15px;
  }
  .catalog-footer span {
    width: 75%;
    line-height: 1.8;
  }
  .market-card {
    gap: 22px;
  }
  .market-card h3 {
    font-size: 23px;
  }
  .hero-foot {
    font-size: 11px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .market-home {
    scroll-behavior: auto;
  }
  .hero-book {
    transition: none;
  }
}
</style>
