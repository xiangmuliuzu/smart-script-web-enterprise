<template>
  <div class="demand-page">
    <DemandTabs />
    <header class="page-head">
      <div class="page-head-copy">
        <p class="kicker">DEMANDS · 我的任务</p>
        <h1>我发布的采购任务</h1>
        <p class="page-note">
          发布剧本征集需求，创作者可直接投标。任务提交后先进入平台审核，审核通过才出现在任务广场并可被接单；
          审核未通过会附带审核意见，改完重新提交即可回到待审核。
        </p>
      </div>
      <div class="page-actions">
        <FilterToggle vertical :expanded="filterOpen" controls="published-task-filters" @click="filterOpen = !filterOpen" />
        <router-link class="btn" to="/demand/create">发布任务</router-link>
      </div>
    </header>

    <form v-show="filterOpen" id="published-task-filters" class="filters" @submit.prevent="applyFilters">
      <label class="field">状态
        <select v-model="filters.status">
          <option value="">全部状态</option>
          <option v-for="option in demandStatusOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <label class="field">任务类型
        <select v-model="filters.taskType">
          <option value="">全部类型</option>
          <option v-for="option in taskTypeOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <label class="field">搜索<input v-model="filters.keyword" type="search" placeholder="标题或任务编号"></label>
      <label class="field">排序
        <select v-model="filters.sort">
          <option value="created:desc">最新发布</option>
          <option value="created:asc">最早发布</option>
          <option value="budget:desc">预算从高到低</option>
          <option value="budget:asc">预算从低到高</option>
          <option value="deadline:asc">截止日期临近</option>
        </select>
      </label>
      <button class="btn small" type="submit">筛选</button>
      <button class="btn ghost small" type="button" @click="resetFilters">清空</button>
    </form>

    <LoadState :pending="pending" :error="error" :retry="load" />
    <p v-if="!pending && !error && !list.length" class="empty-text">
      {{ hasFilters ? '没有符合当前筛选条件的任务。' : '你还没有发布过任务，可以点击「发布任务」发起一个创作需求。' }}
    </p>
    <DemandCard v-for="item in list" :key="item.demandId" :demand="item" @open="goDetail">
      <button class="btn ghost small" @click.stop="goDetail(item.demandId)">查看详情</button>
      <!-- 编辑重交只在审核阶段开放：审核通过（open）后单子归平台运营处理，后端也会 400 拒绝 -->
      <button v-if="canEdit(item)" class="btn light small" @click.stop="goEdit(item.demandId)">
        {{ item.status === 'rejected' ? '修改并重新提交' : '编辑' }}
      </button>
    </DemandCard>
    <div v-if="total > PAGE_SIZE" class="pager">
      <button class="btn ghost small" :disabled="pageNum <= 1" @click="turn(-1)">上一页</button>
      <span class="pager-text">第 {{ pageNum }} / {{ pageCount }} 页</span>
      <button class="btn ghost small" :disabled="pageNum >= pageCount" @click="turn(1)">下一页</button>
    </div>
  </div>
</template>
<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePortal } from '../../utils/portal.js'
import LoadState from '../../components/LoadState.vue'
import FilterToggle from '../../components/FilterToggle.vue'
import DemandTabs from '../../components/demand/DemandTabs.vue'
import DemandCard from '../../components/demand/DemandCard.vue'
import { demandStatusOptions, taskTypeOptions, isAuditState } from '../../utils/demand.js'
const { api, handleError } = usePortal()
const router = useRouter()
const route = useRoute()
// 分页口径与 APP 及 API 默认值一致
const PAGE_SIZE = 20
const list = ref([])
const total = ref(0)
const pageNum = ref(1)
const pending = ref(false)
const error = ref('')
const filterOpen = ref(false)
const hasFilters = ref(false)
const defaultFilters = { status: '', taskType: '', keyword: '', sort: 'created:desc' }
const filters = reactive({ ...defaultFilters })
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
// 编辑口径与后端 updateDemandByBuyer 一致：待审核可改，审核未通过改完自动重交；
// 审核通过（open）及之后一律不可编辑，本端不给入口，避免点了才吃 400。
const canEdit = item => isAuditState(item.status)
function goDetail(id) { router.push(`/demand/${id}`) }
function goEdit(id) { router.push(`/demand/${id}/edit`) }
async function load() {
  pending.value = true; error.value = ''
  const [sortBy, order] = filters.sort.split(':')
  const { status, taskType } = filters
  const keyword = filters.keyword.trim()
  try {
    // listMyDemands 内部固定 mine=published，返回审核态全量；这里绝不再按 open 过滤
    const result = await api.value.listMyDemands({
      status: status || undefined,
      taskType: taskType || undefined,
      keyword: keyword || undefined,
      sortBy, order,
      pageNum: pageNum.value, pageSize: PAGE_SIZE,
    })
    list.value = result.list; total.value = result.total
    hasFilters.value = Boolean(status || taskType || keyword)
  } catch (failure) { error.value = failure.message || '任务加载失败'; await handleError(failure) }
  finally { pending.value = false }
}
function applyFilters() { pageNum.value = 1; load() }
function resetFilters() { Object.assign(filters, defaultFilters); applyFilters() }
function turn(offset) {
  const next = pageNum.value + offset
  if (next < 1 || next > pageCount.value) return
  pageNum.value = next; load()
}
onMounted(() => {
  // 详情页返回列表时保留原有筛选条件
  if (route.query.status) filters.status = String(route.query.status)
  load()
})
</script>
<style scoped>
.demand-page { padding: 0 0 30px }
/* 顶部分区页签（我发布的任务 / 发布任务）沿用整页头部，筛选与搜索收进页头右侧。 */
.page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px 24px; margin: 22px 0 18px }
.page-head-copy { min-width: 0; flex: 1 1 460px }
.kicker { margin: 0 0 8px; color: var(--brand2); font-size: 11.5px; font-weight: 600; letter-spacing: .18em }
.page-head h1 { margin: 0; font: 600 clamp(26px, 2.8vw, 34px)/1.25 var(--serif); letter-spacing: .02em }
.page-note { margin: 9px 0 0; max-width: 720px; color: var(--ink-2); font-size: 13.5px; line-height: 1.8 }
.page-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-left: auto; flex: none }
.page-actions .btn { display: inline-flex; align-items: center; gap: 5px; text-decoration: none }
.filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px; margin: 18px 0 14px }
.filters .field { flex: 1 1 180px; min-width: 0; margin: 0; gap: 4px; font-size: 13px; color: var(--muted) }
.filters .field :is(input, select) { width: 100%; min-width: 0; height: 38px; padding: 7px 10px; border: 1px solid var(--line-2); border-radius: var(--r); font-size: 13.5px; background: #fff; color: var(--ink) }
.filters .btn { height: 38px }
.empty-text { font-size: 13px; color: var(--muted) }
.pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 16px }
.pager-text { font-size: 12.5px; color: var(--muted); font-variant-numeric: tabular-nums }
</style>
