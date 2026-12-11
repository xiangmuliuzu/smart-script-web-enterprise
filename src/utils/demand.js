/* ─── 任务域（需求悬赏）枚举与格式化：状态字典一律以后端常量为源，不得自行编造 ─── */
/* 后端源：smartscript-trade SysDemand / SysDemandStage 常量（TradeDemandService.DEMAND_STATUS_*） */
/* 本端是买方门户：只承担「发布 + 查看审核结果 + 看最终交付物」，
   逐轮验收、延时审批、关闭征集与托管/押金资金环节全部收归管理端，这里的枚举不再覆盖那些域。 */
import { money, dateText } from './enterprise.js'

export { money, dateText }

// 任务主状态：pending_review 待平台审核（尚未进广场）、rejected 审核未通过（可改后重交）、
// open 征集中、in_progress 已接单进行中、selected 已选定（走中标询盘）、
// completed 全部轮次验收通过、closed 平台关闭征集、failed 活动轮超时终止。
// 审核态排在最前：买方发布的第一站就是 pending_review，缺了它页面只能显示英文原值。
const DEMAND_STATUS_LABELS = {
  pending_review: '待审核', rejected: '审核未通过',
  open: '征集中', in_progress: '进行中', selected: '已选定',
  completed: '已完成', closed: '已关闭', failed: '已失败'
}
export const demandStatusLabel = s => DEMAND_STATUS_LABELS[s] || s || '-'
export const demandStatusOptions = Object.entries(DEMAND_STATUS_LABELS).map(([value, label]) => ({ value, label }))
// 状态配色：待审核(赭)与广场征集中(蓝)必须分得开，否则买方看不出单子到底有没有对外曝光。
export const demandStatusTone = s => ({
  pending_review: 'warn', rejected: 'danger',
  open: 'info', in_progress: 'info', selected: 'info',
  completed: 'ok', closed: 'off', failed: 'danger'
}[s] || 'off')
// 审核中/被驳回的单只在「我发布的」里出现，不进任务广场，卡片与详情要用颜色区分出来
export const isAuditState = status => ['pending_review', 'rejected'].includes(status)

/* 验收轮次：平台激活某轮只写 started_at/due_at，status 仍是 pending，
   所以「进行中」必须由 startedAt 判定，不能只看 status。 */
const STAGE_STATUS_LABELS = { ai_reviewing: 'AI 审核中', submitted: '待验收', approved: '已通过', rejected: '已驳回' }
export function stageStatusLabel(stage) {
  if (!stage) return '-'
  if (STAGE_STATUS_LABELS[stage.status]) return STAGE_STATUS_LABELS[stage.status]
  if (!stage.startedAt) return '未开始'
  return stage.overdue ? '已逾期' : '进行中'
}
export const stageTone = stage => {
  const label = stageStatusLabel(stage)
  if (label === '已通过') return 'ok'
  if (label === '已驳回' || label === '已逾期') return 'danger'
  if (label === '待验收' || label === 'AI 审核中') return 'warn'
  if (label === '进行中') return 'info'
  return 'off'
}
// 活动轮：已激活、未通过、未提交待验收，且没有待处理的延时申请（延时 pending 期间平台暂停超时判定）
export const isActiveStage = stage => !!stage && !!stage.startedAt
  && ['pending', 'rejected'].includes(stage.status) && stage.extendStatus !== 'pending'
// 最后一轮：轮次按 stageOrder 排序后的末位，只有它才允许买方查看交付作品
export const lastStageOf = stages => (stages && stages.length ? stages[stages.length - 1] : null)

/* AI 审核结论：后端 AiReviewService 提示词定义 score 越高越合规、level 为风险等级
   （>=85 low、60–84 medium、<60 high），展示必须给中文，不能把 low 这类英文枚举直接展示给用户。*/
const AI_LEVEL_LABELS = { low: '低风险', medium: '中风险', high: '高风险' }
export function aiBrief(raw) {
  if (!raw) return '无结论摘要'
  let obj = raw
  if (typeof raw === 'string') { try { obj = JSON.parse(raw) } catch { return raw.slice(0, 60) } }
  const level = AI_LEVEL_LABELS[obj?.level] || obj?.level || ''
  const issues = Array.isArray(obj?.issues) && obj.issues.length ? `${obj.issues.length} 处待改进` : ''
  return [level, issues].filter(Boolean).join(' · ') || '无结论摘要'
}
// 轮次截止配色：只有当前活动轮需要盯时限，逾期红、临期橙；已通过/未开始的轮次保持中性
export const dueTone = stage => {
  if (!stage?.dueAt) return 'off'
  if (stage.overdue) return 'danger'
  return isActiveStage(stage) && countdown(stage.dueAt).urgent ? 'warn' : 'off'
}

/* 题材字典：任务 genreId 是独立于 sys_category 的固定枚举（1–7），
   与 APP 端 lib/core/constants/demand_genre.dart 的 DemandGenre.labels 逐项对齐；
   后端无该字典接口，PC 不另行拉 /content/categories（那里是作品分类树，id 域不同）。*/
export const DEMAND_GENRES = { 1: '都市', 2: '古装', 3: '玄幻', 4: '悬疑', 5: '甜宠', 6: '励志', 7: '其他' }
export const genreOptions = Object.entries(DEMAND_GENRES).map(([value, label]) => ({ value: Number(value), label }))
export const genreLabel = genreId => DEMAND_GENRES[Number(genreId)] || (genreId ? '其他' : '未分类')

/* 任务类型（sys_demand.task_type）：值与后端 TradeDemandService 的 TASK_TYPE_* 常量一致。
   storyboard 类任务的交付走文件/说明、跳过 AI 剧本审核（后端 deliverStage 分流），
   下面的交付口径说明必须与该分流规则保持一致。
   验收主体已换成平台运营，文案不再写「发布者人工验收」——买方看了会以为自己要点验收按钮。 */
export const TASK_TYPE_LABELS = { script: '只征集剧本', script_storyboard: '剧本+分镜', storyboard: '提供剧本做分镜' }
export const taskTypeLabel = t => TASK_TYPE_LABELS[t] || TASK_TYPE_LABELS.script
export const taskTypeOptions = Object.entries(TASK_TYPE_LABELS).map(([value, label]) => ({ value, label }))
export const TASK_TYPE_DELIVER_HINTS = {
  script: '逐轮交付本人未上架的剧本作品，AI 剧本审核通过后进入平台人工验收',
  script_storyboard: '逐轮交付剧本作品，分镜以文件链接或交付说明随本轮一并提交，AI 剧本审核通过后进入平台人工验收',
  storyboard: '按需求方提供的源剧本产出分镜：交付分镜文件或填写交付说明即可（作品可选），提交后直接进入平台人工验收'
}
export const taskTypeDeliverHint = t => TASK_TYPE_DELIVER_HINTS[t] || TASK_TYPE_DELIVER_HINTS.script

const pad = n => String(n).padStart(2, '0')
// 后端 JSON 已格式化到秒（yyyy-MM-dd HH:mm:ss），iOS Safari 不能直接 new Date(带 - 的字符串)，统一按本地时间解析
function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  const matched = String(value).match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/)
  if (matched) return new Date(+matched[1], +matched[2] - 1, +matched[3], +matched[4], +matched[5], +(matched[6] || 0))
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}
export const timeText = value => {
  const date = toDate(value)
  return date ? `${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}` : '-'
}
/* 倒计时：只标当前活动轮剩余时间，形如「剩余 3 天 5 小时」，不足 1 小时到分钟，逾期转负向文案 */
export function countdown(dueAt) {
  const due = toDate(dueAt)
  if (!due) return { text: '待设定截止时间', overdue: false, urgent: false }
  const diff = due.getTime() - Date.now()
  if (diff <= 0) return { text: '已逾期', overdue: true, urgent: true }
  const minutes = Math.floor(diff / 60000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  if (days > 0) return { text: `剩余 ${days} 天 ${hours} 小时`, overdue: false, urgent: days <= 1 }
  if (hours > 0) return { text: `剩余 ${hours} 小时 ${minutes % 60} 分`, overdue: false, urgent: hours <= 6 }
  return { text: `剩余 ${Math.max(minutes, 1)} 分`, overdue: false, urgent: true }
}
/* 剩余时长文案：分钟折算为天/小时/分，0 及以下视为时限已用完 */
function remainingText(minutes) {
  if (minutes == null) return '计时已暂停'
  if (minutes <= 0) return '计时已暂停 · 本轮时限已用完'
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  if (days > 0) return `计时已暂停 · 剩余 ${days} 天${hours ? ` ${hours} 小时` : ''}`
  if (hours > 0) return `计时已暂停 · 剩余 ${hours} 小时${minutes % 60 ? ` ${minutes % 60} 分` : ''}`
  return `计时已暂停 · 剩余 ${minutes} 分`
}
const minutesBetween = (from, to) => {
  const a = toDate(from)
  const b = toDate(to)
  return a && b ? Math.floor((b.getTime() - a.getTime()) / 60000) : null
}
/* 审核暂停计时：交付进入 AI 审核/人工验收后，后端不会实时顺延 due_at（审核耗时在恢复计时时才补回），
   暂停期间继续按 due_at 倒数会把「还在验收」读成「已逾期」。
   roundPauseAt 是后端随任务行下发的计时冻结时刻，剩余 = due_at − roundPauseAt，审核期间恒定。 */
export const isTimerPaused = demand => !!demand?.dueAt && !!demand?.roundPauseAt
export function timerPauseCountdown(demand) {
  if (!isTimerPaused(demand)) return null
  const label = demand.roundStatus === 'ai_reviewing' ? 'AI 审核中' : '平台验收中'
  return { text: `${label}，${remainingText(minutesBetween(demand.roundPauseAt, demand.dueAt))}`,
    paused: true, overdue: false, urgent: false }
}
/* 轮次级暂停：面板拿得到 status/dueAt/submittedAt/aiReviewedAt，不必依赖任务行的新字段。
   AI 审核阶段冻结点是 submittedAt；转人工时后端已把 AI 耗时补回 due_at，故改用 aiReviewedAt，
   两段相加即整段审核耗时，剩余与提交那一刻一致。 */
export function stagePauseCountdown(stage) {
  if (!stage || !stage.dueAt) return null
  if (!['ai_reviewing', 'submitted'].includes(stage.status)) return null
  const pauseAt = stage.status === 'ai_reviewing'
    ? (stage.submittedAt || stage.aiReviewedAt)
    : (stage.aiReviewedAt || stage.submittedAt)
  const label = stage.status === 'ai_reviewing' ? 'AI 审核中' : '平台验收中'
  return { text: `${label}，${remainingText(minutesBetween(pauseAt, stage.dueAt))}`,
    paused: true, overdue: false, urgent: false }
}
/* 列表/卡片统一入口：进行中的单优先给暂停态，否则走实时倒计时 */
export function roundCountdown(demand) {
  return timerPauseCountdown(demand) || countdown(demand?.dueAt)
}
/* 时长统一按小时填写/存储，展示时自动折算为「X 天 Y 小时」（兼容历史天+小时数据） */
export function formatHours(hours) {
  const total = Math.round(Number(hours) || 0)
  if (total <= 0) return '-'
  const days = Math.floor(total / 24)
  const rest = total % 24
  if (days > 0 && rest > 0) return `${days} 天 ${rest} 小时`
  if (days > 0) return `${days} 天`
  return `${rest} 小时`
}
/* 轮次时限展示：后端历史数据可能按天+小时存储，统一折算总小时后展示 */
export function durationText(stage) {
  const total = (Number(stage?.durationDays) || 0) * 24 + (Number(stage?.durationHours) || 0)
  if (total <= 0) return stage?.demandDurationHours ? formatHours(stage.demandDurationHours) : '时限未设'
  return formatHours(total)
}
