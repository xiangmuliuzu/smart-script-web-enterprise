<template>
  <div class="demand-page">
    <DemandTabs />
    <LoadState v-if="isEdit && (pending || error)" :pending="pending" :error="error" :retry="loadOrigin" loading-text="正在加载待编辑的任务…" />
    <template v-else>
      <div class="page-head">
        <h2 class="page-title">{{ isEdit ? '编辑任务' : '发布任务' }}</h2>
        <p class="page-note">
          <template v-if="isEdit">
            待审核或审核未通过的任务可以编辑。审核未通过的任务保存后会重新送审，并清除原审核意见；已通过审核的任务如需调整，请联系平台客服。
          </template>
          <template v-else>
            任务通过平台审核后会在任务广场开放接单。审核未通过时，可按审核意见修改并重新提交。
          </template>
        </p>
      </div>

      <!-- 被驳回的任务先看到驳回原因再改，省得来回切列表页 -->
      <p v-if="isEdit && origin?.status === 'rejected'" class="audit-remark">
        <b>上次审核未通过{{ origin.auditAt ? ' · ' + timeText(origin.auditAt) : '' }}</b>
        <span>{{ origin.auditRemark || '审核方未填写原因，请联系平台客服确认' }}</span>
      </p>

      <form class="pub-form" @submit.prevent="submit">
        <section class="block" aria-labelledby="task-type-title">
          <h3 id="task-type-title">任务类型 *</h3>
          <p class="block-note">决定创作者每轮交付什么、走哪条审核链路；审核通过前可改。</p>
          <div class="type-grid">
            <label v-for="option in taskTypeOptions" :key="option.value" class="type-card" :class="{ active: form.taskType === option.value }">
              <input v-model="form.taskType" type="radio" name="task-type" :value="option.value" @change="onTypeChange">
              <b>{{ option.label }}</b>
              <span class="type-hint">{{ TASK_TYPE_DELIVER_HINTS[option.value] }}</span>
            </label>
          </div>
        </section>

        <section v-if="form.taskType === 'storyboard'" class="block" aria-labelledby="source-script-title">
          <h3 id="source-script-title">源剧本 *</h3>
          <p class="block-note">选择本人作品或上传剧本文件，至少提供一种；创作者在接单前可查看源剧本以评估工作量。</p>
          <label class="field span-2">关联本人作品
            <select v-model="form.sourceWorkId">
              <option :value="null">不关联作品</option>
              <option v-for="work in works" :key="work.workId" :value="work.workId">《{{ work.title }}》{{ work.status === 'on_shelf' ? '（已上架）' : '' }}</option>
            </select>
          </label>
          <div class="file-row">
            <span class="field-label">上传剧本文件</span>
            <input ref="fileInput" type="file" accept=".txt,.doc,.docx,.pdf" class="file-input" @change="pickScript">
            <button class="btn ghost small" type="button" :disabled="uploading" @click="fileInput.click()">{{ uploading ? '上传中…' : (form.sourceScriptUrl ? '重新上传' : '选择文件上传') }}</button>
            <span v-if="form.sourceScriptName" class="file-name">{{ form.sourceScriptName }}<button class="link-btn" type="button" @click="clearScript">移除</button></span>
          </div>
          <p v-if="uploadError" class="file-error">{{ uploadError }}</p>
        </section>

        <section class="block" aria-labelledby="task-info-title">
          <h3 id="task-info-title">需求信息</h3>
          <div class="form-grid">
            <label class="field full-width">任务标题 *<input v-model="form.title" maxlength="100" :placeholder="titlePlaceholder"></label>
            <label class="field">题材 *
              <select v-model.number="form.genreId">
                <option v-for="option in genreOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </label>
            <label class="field">总集数 *<input v-model.number="form.totalEpisodes" type="number" min="1" placeholder="24"></label>
            <label class="field">预算金额（元）*<input v-model.number="form.budgetYuan" type="number" min="1" step="0.01" placeholder="5000"></label>
            <label class="field">截止日期 *<input v-model="form.deadline" type="date" :min="today"></label>
            <label class="field full-width">需求描述 *<textarea v-model="form.requirement" rows="5" :placeholder="requirementPlaceholder"></textarea></label>
            <label class="field span-2">标签<input v-model="form.tags" placeholder="短剧,都市,竖屏（逗号分隔）"></label>
            <label class="field span-2">联系方式<input v-model="form.contactInfo" placeholder="手机号/微信，仅对接单者可见"></label>
          </div>
        </section>

        <section class="block" aria-labelledby="stages-title">
          <div class="block-head">
            <h3 id="stages-title">验收轮次</h3>
            <button class="btn ghost small" type="button" @click="addStage">+ 添加一轮</button>
          </div>
          <p class="block-note">{{ stageBlockNote }}</p>
          <div v-for="(stage, index) in form.stages" :key="index" class="stage-row">
            <span class="stage-no">第 {{ index + 1 }} 轮</span>
            <label class="field tiny">验收到第（集）<input v-model.number="stage.episodeTo" type="number" min="1" placeholder="8"></label>
            <label class="field tiny">金额（元）<input v-model.number="stage.amountYuan" type="number" min="0" step="0.01" placeholder="1000"></label>
            <label class="field tiny">时限（小时）<input v-model.number="stage.durationHours" type="number" min="1" placeholder="168"></label>
            <button class="btn ghost small" type="button" @click="form.stages.splice(index, 1)">删除</button>
          </div>
          <div v-if="Number(form.totalEpisodes) > 0" class="last-stage">
            <p class="lock-note">最后一轮自动生成（集数与金额不可改）：验收到第 {{ form.totalEpisodes }} 集（=总集数） · 金额 {{ money(lastStageAmountFen) }}（=预算 − 已填写轮次之和）</p>
            <label class="field tiny">验收时限（小时）<input v-model.number="form.lastDurationHours" type="number" min="1" placeholder="72"></label>
          </div>
          <p v-else class="block-note">填写总集数后，这里会直接出现最后一轮验收。</p>
        </section>

        <div class="form-foot">
          <button class="btn ghost" type="button" @click="goBack">取消</button>
          <button class="btn" type="submit" :disabled="submitting">{{ submitting ? '提交中…' : submitLabel }}</button>
        </div>
      </form>
    </template>
  </div>
</template>
<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { usePortal } from '../../utils/portal.js'
import LoadState from '../../components/LoadState.vue'
import DemandTabs from '../../components/demand/DemandTabs.vue'
import { genreOptions, money, timeText, taskTypeOptions, TASK_TYPE_DELIVER_HINTS } from '../../utils/demand.js'
const { api, handleError } = usePortal()
const router = useRouter()
const route = useRoute()
const isEdit = computed(() => route.name === 'demand-edit')
const demandId = computed(() => Number(route.params.id))
const pending = ref(false)
const error = ref('')
const submitting = ref(false)
// 编辑态留着原始任务：只有它能判断这单是待审核还是被驳回，按钮文案要跟着变
const origin = ref(null)
const today = new Date().toISOString().slice(0, 10)
const submitLabel = computed(() => {
  if (!isEdit.value) return '提交审核'
  return origin.value?.status === 'rejected' ? '保存并重新提交审核' : '保存修改'
})
const form = reactive({
  title: '', genreId: 1, budgetYuan: null, deadline: '', totalEpisodes: null, tags: '', contactInfo: '', requirement: '',
  taskType: 'script', sourceWorkId: null, sourceScriptUrl: '', sourceScriptName: '',
  stages: [], lastDurationHours: null,
})
/* 源剧本（storyboard 类型）：本人作品列表懒加载 + 文件上传；两种源至少提供一种，后端同口径校验 */
const works = ref([])
const worksLoaded = ref(false)
const fileInput = ref(null)
const uploading = ref(false)
const uploadError = ref('')
async function loadWorks() {
  if (worksLoaded.value) return
  try {
    works.value = await api.value.sourceWorks()
    worksLoaded.value = true
  } catch (failure) { await handleError(failure) }
}
function onTypeChange() {
  if (form.taskType === 'storyboard') loadWorks()
}
async function pickScript(event) {
  const file = event.target.files?.[0]
  if (!file) return
  uploading.value = true
  uploadError.value = ''
  try {
    const result = await api.value.uploadSourceScript(file)
    form.sourceScriptUrl = result?.url || ''
    form.sourceScriptName = result?.fileName || file.name
  } catch (failure) {
    uploadError.value = failure.message || '上传失败，请重试'
    await handleError(failure)
  } finally {
    uploading.value = false
    event.target.value = ''
  }
}
function clearScript() {
  form.sourceScriptUrl = ''
  form.sourceScriptName = ''
  uploadError.value = ''
}
// 三类任务的文案分化：标题示例、需求描述引导、轮次说明均随任务类型变化
const titlePlaceholder = computed(() => ({
  script: '例如：24 集都市甜宠短剧编剧招募',
  script_storyboard: '例如：24 集悬疑短剧 · 剧本+分镜一体招募',
  storyboard: '例如：既有剧本《迷雾之城》24 集分镜制作'
}[form.taskType]))
const requirementPlaceholder = computed(() => ({
  script: '题材定位、人物小传要求、交付格式、每集字数与时长…',
  script_storyboard: '剧本要求 + 分镜规格（每集镜头数、分镜表格式、标注粒度、交付格式）…',
  storyboard: '分镜规格（每集镜头数、分镜表格式、标注粒度、交付格式）、对源剧本的处理要求…'
}[form.taskType]))
const stageBlockNote = computed(() => {
  const base = '中间轮次可选；最后一轮验收会自动生成（验收到总集数，金额 = 预算余额），不添加中间轮次也可直接提交审核。每轮时限统一按小时填写，展示时自动折算为天。'
  if (form.taskType === 'storyboard') return `按源剧本集数分轮交付分镜。${base}`
  if (form.taskType === 'script_storyboard') return `每轮验收同时核对剧本作品与分镜（文件链接或说明随本轮提交）。${base}`
  return base
})
// 历史数据可能按天+小时存储，回填与展示统一折算成小时
function hoursOf(round) {
  return (Number(round?.durationDays) || 0) * 24 + (Number(round?.durationHours) || 0)
}
// 最后一轮验收金额 = 预算 − 已填写轮次之和：全程按分算，规避浮点误差，负数按 0 展示
// 展示走全站同一个 money()，避免本页出现 ¥700.00 、列表出现 ¥600 两种格式
const lastStageAmountFen = computed(() => {
  const budgetFen = Math.round((Number(form.budgetYuan) || 0) * 100)
  let sumFen = 0
  for (const stage of form.stages) sumFen += Math.round((Number(stage.amountYuan) || 0) * 100)
  return Math.max(budgetFen - sumFen, 0)
})
function addStage() { form.stages.push({ episodeTo: null, amountYuan: null, durationHours: null }) }
function goBack() { router.push('/demand/published') }
// 编辑回填：预算/轮次金额出参都是「分」，入参里 budget 要「分」、stages[].amount 要「元」，各自换算
async function loadOrigin() {
  if (!isEdit.value) return
  if (!demandId.value) { error.value = '任务编号无效'; return }
  pending.value = true; error.value = ''
  try {
    const [demand, stages] = await Promise.all([api.value.getDemand(demandId.value), api.value.demandStages(demandId.value)])
    origin.value = demand
    Object.assign(form, {
      title: demand.title || '',
      genreId: Number(demand.genreId) || 1,
      budgetYuan: (Number(demand.budget) || 0) / 100,
      deadline: String(demand.deadline || '').slice(0, 10),
      totalEpisodes: Number(demand.totalEpisodes) || null,
      tags: demand.tags || '',
      contactInfo: demand.contactInfo || '',
      requirement: demand.requirement || '',
      taskType: demand.taskType || 'script',
      sourceWorkId: demand.sourceWorkId ? Number(demand.sourceWorkId) : null,
      sourceScriptUrl: demand.sourceScriptUrl || '',
      sourceScriptName: demand.sourceScriptName || '',
    })
    if (form.taskType === 'storyboard') loadWorks()
    const rounds = (stages || []).slice().sort((a, b) => a.stageOrder - b.stageOrder)
    if (rounds.length) {
      const last = rounds[rounds.length - 1]
      form.lastDurationHours = hoursOf(last) || null
      form.stages = rounds.slice(0, -1).map(stage => ({
        episodeTo: stage.episodeTo,
        amountYuan: (Number(stage.amount) || 0) / 100,
        durationHours: hoursOf(stage) || null,
      }))
    } else if (Number(demand.durationHours) > 0) {
      // 历史整单任务无轮次数据时，用整单时限回填最后一轮，避免编辑时必须重填
      form.lastDurationHours = Number(demand.durationHours)
    }
  } catch (failure) { error.value = failure.message || '任务加载失败'; await handleError(failure) }
  finally { pending.value = false }
}
// 轮次校验与后端 validateStages 同口径：总集数必填、集数严格递增且小于总集数、金额>0、时限(小时)>0、含最后一轮合计恰等于预算
function buildStages() {
  const totalEpisodes = Number(form.totalEpisodes || 0)
  if (!totalEpisodes || totalEpisodes <= 0) { ElMessage.warning('请输入总集数'); return null }
  const stages = form.stages
  let sumFen = 0
  let prevEpisode = 0
  const payload = []
  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i]
    const episodeTo = Number(stage.episodeTo || 0)
    const amountFen = Math.round((Number(stage.amountYuan) || 0) * 100)
    const hours = Number(stage.durationHours || 0)
    if (episodeTo <= prevEpisode) { ElMessage.warning(`第${i + 1}轮集数必须大于上一轮`); return null }
    if (episodeTo >= totalEpisodes) { ElMessage.warning(`第${i + 1}轮集数必须小于总集数（最后一轮验收固定验收到总集数）`); return null }
    if (amountFen <= 0) { ElMessage.warning(`第${i + 1}轮金额必须大于0`); return null }
    if (hours <= 0) { ElMessage.warning(`第${i + 1}轮验收时限（小时）必须大于0`); return null }
    prevEpisode = episodeTo
    sumFen += amountFen
    // amount 出「元」：后端 parseStages 不做单位换算，只有整单 budget 走分
    payload.push({ stageOrder: i + 1, episodeTo, amount: amountFen / 100, durationDays: 0, durationHours: hours })
  }
  const budgetFen = Math.round(Number(form.budgetYuan) * 100)
  if (sumFen > budgetFen) { ElMessage.warning('各轮金额之和不能超过预算'); return null }
  const lastHours = Number(form.lastDurationHours || 0)
  if (lastHours <= 0) { ElMessage.warning('请填写最后一轮验收时限（小时）'); return null }
  payload.push({ stageOrder: stages.length + 1, episodeTo: totalEpisodes, amount: (budgetFen - sumFen) / 100, durationDays: 0, durationHours: lastHours })
  return payload
}
async function submit() {
  if (!form.title?.trim()) { ElMessage.warning('请输入标题'); return }
  if (!form.totalEpisodes || form.totalEpisodes <= 0) { ElMessage.warning('请输入总集数'); return }
  if (!form.budgetYuan || form.budgetYuan <= 0) { ElMessage.warning('请输入有效预算'); return }
  if (!form.deadline) { ElMessage.warning('请选择截止日期'); return }
  if (!form.requirement?.trim()) { ElMessage.warning('请填写需求描述'); return }
  if (form.taskType === 'storyboard' && !form.sourceWorkId && !form.sourceScriptUrl) {
    ElMessage.warning('请关联本人作品或上传剧本文件作为源剧本'); return
  }
  const stages = buildStages()
  if (stages === null) return
  const body = {
    title: form.title.trim(),
    genreId: form.genreId || 1,
    // budget 入参按「分」，后端 fenToYuan 后入库
    budget: Math.round(Number(form.budgetYuan) * 100),
    deadline: form.deadline,
    requirement: form.requirement.trim(),
    contactInfo: form.contactInfo?.trim() || undefined,
    tags: form.tags?.trim() || undefined,
    totalEpisodes: Number(form.totalEpisodes),
    taskType: form.taskType,
    // sys_demand.duration_hours 是首轮时限的镜像列（广场卡片与接单前的时限展示都读它），
    // 不传则服务端落默认时限，买方填的第 1 轮时限会在整单口径上失真。
    durationHours: stages[0].durationHours,
    stages,
  }
  // 源剧本仅 storyboard 类型有意义；其余类型后端会忽略并清空残留字段
  if (form.taskType === 'storyboard') {
    body.sourceWorkId = form.sourceWorkId || undefined
    body.sourceScriptUrl = form.sourceScriptUrl || undefined
    body.sourceScriptName = form.sourceScriptName || undefined
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      // 审核未通过的单调 PUT 即重新送审，审核意见由后端清空，这里不额外调接口
      const saved = await api.value.updateDemand(demandId.value, body)
      ElMessage.success(saved?.status === 'pending_review' ? '修改已保存，任务已重新提交平台审核' : '修改已保存')
      router.push(`/demand/${demandId.value}`)
      return
    }
    const created = await api.value.createDemand(body)
    ElMessage.success('已提交平台审核，审核通过后任务将进入任务广场并对外可接单')
    router.push(created?.demandId ? `/demand/${created.demandId}` : '/demand/published')
  } catch (failure) { await handleError(failure) } finally { submitting.value = false }
}
onMounted(loadOrigin)
</script>
<style scoped>
.demand-page { max-width: 1040px; margin-inline: auto; padding-bottom: 24px }
.page-head { margin: 24px 0 20px }
.page-title { margin: 0 0 6px; font-size: clamp(26px, 3vw, 34px); line-height: 1.3 }
.page-note { margin: 0; color: var(--muted); font-size: 14px }
.audit-remark { margin: 0 0 16px; padding: 10px 14px; border-radius: var(--r); border-left: 3px solid var(--red); background: var(--redsoft); color: #76392e; font-size: 13px; line-height: 1.7 }
.audit-remark b { display: block; color: var(--red); margin-bottom: 3px }
.pub-form { display: flex; flex-direction: column; gap: 16px }
.form-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-top: 14px }
.field { display: flex; min-width: 0; flex-direction: column; gap: 5px; margin: 0; font-size: 13px; color: var(--muted) }
.block > .field { margin-top: 14px }
.field.span-2 { grid-column: span 2 }
.field.full-width { grid-column: 1 / -1 }
.field :is(input, select, textarea) { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--r); font-size: 14px; background: #fff; font-family: inherit }
.field :is(input, select) { min-height: 40px }
.field textarea { resize: vertical }
.field.tiny { flex: 1 1 130px; max-width: 180px }
.block { border: 1px solid var(--line); border-radius: var(--card-radius); padding: clamp(14px, 2.5vw, 24px); background: #fff }
.block h3 { margin: 0; font-size: 17px }
.block-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px 12px }
.block-note { margin: 6px 0 0; font-size: 13px; color: var(--muted); line-height: 1.6 }
.stage-row { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; margin-top: 12px; padding: 10px 0; border-bottom: 1px solid var(--line) }
.stage-no { font-size: 13px; color: var(--brand); font-weight: 600; align-self: center }
.last-stage { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 16px; margin-top: 14px; padding: 12px 14px; border-radius: var(--r); background: var(--brandsoft) }
.lock-note { margin: 0; flex: 1 1 230px; font-size: 13px; color: var(--brand) }
.form-foot { display: flex; justify-content: flex-end; gap: 8px }
.type-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 12px }
.type-card { display: grid; grid-template-columns: auto minmax(0, 1fr); align-content: start; align-items: center; gap: 5px 8px; padding: 12px; border: 1px solid var(--line); border-radius: var(--r); cursor: pointer; font-size: 13px; color: var(--muted); line-height: 1.6 }
.type-card b { font-size: 14px; color: var(--ink) }
.type-hint { grid-column: 2 }
.type-card.active { border-color: var(--brand2); background: var(--brandsoft) }
.type-card.active b { color: var(--brand) }
.type-card input { margin: 0; accent-color: var(--brand) }
.file-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 10px }
.field-label { font-size: 12.5px; color: var(--ink-2) }
.file-input { display: none }
.file-name { font-size: 12.5px; color: var(--blue) }
.link-btn { border: none; background: none; color: var(--red); font-size: 12px; cursor: pointer; margin-left: 6px; padding: 0 }
.file-error { margin: 6px 0 0; font-size: 12px; color: var(--red) }
@media (max-width: 680px) {
  .type-grid { grid-template-columns: minmax(0, 1fr) }
  .form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px }
  .stage-no { flex-basis: 100% }
}
</style>
