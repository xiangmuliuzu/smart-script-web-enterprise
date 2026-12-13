<template>
  <section id="work-detail-page" class="workspace-page work-detail-page" :data-open="open" role="region">
    <header class="workspace-page-head">
      <div class="page-head-copy">
        <h1>作品详情</h1>
        <p>查看作品信息、采购进度、章节目录和合同信息</p>
      </div>
      <button type="button" class="back-icon-btn" aria-label="返回工作台" title="返回工作台" data-page-close @click="$emit('close')"><el-icon aria-hidden="true"><Back /></el-icon></button>
    </header>
    <div class="workspace-page-body" data-page-body>
      <LoadState v-if="pending || error" :pending="pending" :error="error" :retry="load" />
      <template v-else-if="work">
        <div class="work-detail-top">
          <div class="work-detail-cover" :class="{ 'script-cover': !(cover && !coverBroken) }"><img v-if="cover && !coverBroken" :src="cover" alt="作品封面" loading="lazy" decoding="async" @error="coverBroken = true"><template v-else><span class="script-slip">{{ work.title }}</span><span class="bg-glyph" aria-hidden="true">{{ avatarText(work.title) }}</span></template></div>
          <div class="work-detail-heading">
            <h2>《{{ work.title }}》</h2>
            <div class="work-detail-meta">
              作者 {{ work.authorName || '待确认' }} · {{ genreText(work) }} · {{ episodeText(work) }}<br>
              {{ licenseLabel(purchase?.licenseType) }} · 交易日期 {{ dayText(purchase?.date) }}
            </div>
          </div>
        </div>

        <div class="work-detail-columns" :class="{ 'purchased-detail-columns': purchased }">
          <section class="work-detail-block">
            <h3>作品信息</h3>
            <div class="work-detail-block-body">
              <dl class="work-detail-info">
                <dt>作品简介</dt>
                <dd>{{ work.summary || '暂无作品简介。' }}</dd>
                <template v-if="work.copyrightRegistrationStatus">
                  <dt>版权登记状态</dt>
                  <dd>{{ work.copyrightRegistrationStatus === 'registered' ? '已登记' : '未登记' }}</dd>
                </template>
                <dt>授权方式</dt>
                <dd>{{ licenseLabel(purchase?.licenseType) }}</dd>
                <dt>采购状态</dt>
                <dd><span class="detail-purchase-state" :data-purchased="purchased">{{ status }}</span></dd>
              </dl>
              <div style="height:1px;background:var(--line);margin:19px 0"></div>
              <h3 style="padding:0 0 12px;border:0;font-size:14px">章节目录</h3>
              <LoadState v-if="chaptersPending || chaptersError" :pending="chaptersPending" :error="chaptersError" :retry="loadChapters" />
              <template v-else>
                <div v-if="purchased && !hasFullAccess" class="chapter-access-note">
                  <p>当前账号仅能试读。若已确认收货，仍无法阅读时可联系平台客服核查授权。</p>
                  <button type="button" class="btn ghost small" @click="loadChapters">刷新权限</button>
                </div>
                <div v-for="(chapter, index) in chapters" :key="chapter.chapterId" class="work-chapter-row">
                  <div>
                    <span>{{ chapterTitle(chapter) }}</span>
                    <small v-if="chapter.wordCount > 0">{{ chapter.wordCount }} 字</small>
                  </div>
                  <button type="button" class="btn light small" @click="$emit('preview', index)">{{ hasFullAccess ? '阅读' : '试读' }}</button>
                </div>
                <p v-if="!chapters.length" class="rights-note">{{ hasFullAccess ? '暂无可阅读的章节。' : '该作品暂未开放试读章节。' }}</p>
              </template>
              <div class="work-detail-subheading"><h3>分镜目录</h3></div>
              <div v-for="storyboard in storyboards" :key="storyboard.storyboardId" class="work-chapter-row">
                <div>
                  <span>{{ storyboard.chapterTitle || `第 ${storyboard.chapterNo || '?'} 章` }}</span>
                  <small v-if="storyboard.wordCount > 0">{{ storyboard.wordCount }} 字</small>
                </div>
                <button type="button" class="btn light small" :disabled="storyboard.readable !== true" @click="previewStoryboard(storyboard)">{{ storyboardReadLabel(storyboard) }}</button>
              </div>
              <p v-if="!storyboards.length" class="rights-note">暂无可浏览的分镜。</p>
              <div class="work-detail-subheading"><h3>作品视频</h3></div>
              <LoadState v-if="videosPending || videosError" :pending="videosPending" :error="videosError" :retry="loadVideos" />
              <template v-else>
                <div v-for="video in videos" :key="video.videoId" class="work-video-row">
                  <div class="work-video-cover" aria-hidden="true">
                    <img v-if="videoCovers[video.videoId]" :src="videoCovers[video.videoId]" alt="" loading="lazy" decoding="async" @error="markCoverBroken(video)">
                    <el-icon v-else class="work-video-placeholder"><VideoPlay /></el-icon>
                    <span v-if="videoCovers[video.videoId]" class="work-video-play"><el-icon><VideoPlay /></el-icon></span>
                  </div>
                  <div class="work-video-info">
                    <span>{{ video.title || '视频 ' + (video.videoNo || '') }}</span>
                    <small>{{ videoMeta(video) }}</small>
                  </div>
                  <button type="button" class="btn light small" @click="openVideo(video)">播放</button>
                </div>
                <p v-if="!videos.length" class="rights-note">作品暂未公开视频。</p>
              </template>
            </div>
          </section>

          <aside class="work-detail-block">
            <h3>采购进度</h3>
            <div class="work-detail-block-body">
              <ol class="work-progress" :data-tone="progressIndex >= 3 ? 'indigo' : progressIndex >= 2 ? 'ochre' : 'cinnabar'">
                <li v-for="(step, index) in progress" :key="step.title" :class="index < progressIndex ? 'done' : index === progressIndex ? 'current' : ''">
                  <b>{{ step.title }}</b>
                  <span>{{ index < progressIndex ? '已完成' : index === progressIndex ? '当前处理节点' : '待处理' }}</span>
                </li>
              </ol>
            </div>
          </aside>

          <section v-if="purchased" class="work-detail-block">
            <h3>合同信息</h3>
            <div class="work-detail-block-body">
              <dl class="work-detail-info">
                <dt>合同编号</dt>
                <dd>{{ order?.orderNo || '待生成' }}</dd>
                <dt>合同金额</dt>
                <dd class="money">{{ money(purchase?.amount) }}</dd>
                <dt>授权期限</dt>
                <dd>待确认</dd>
                <dt>合同状态</dt>
                <dd><span class="tag" :class="{ red: ['confirmed', 'paying', 'escrow_pending'].includes(order?.status), gold: order?.status === 'delivering' }">{{ state(orderStatus, purchase?.orderStatus).label }}</span></dd>
              </dl>
              <!-- 合同正文按订单实时读取，在弹窗内查看，不离开作品详情。 -->
              <div class="work-detail-actions">
                <button type="button" class="btn light small" @click="openContract">查看合同详情</button>
              </div>
            </div>
          </section>
        </div>

        <div class="work-detail-actions">
          <button type="button" class="back-icon-btn" aria-label="返回作品列表" title="返回作品列表" @click="$emit('close')"><el-icon aria-hidden="true"><Back /></el-icon></button>
        </div>
      </template>
      <LoadState v-else empty empty-text="未找到该作品。" />
    </div>
    <el-dialog v-model="storyboardReaderOpen" :title="selectedStoryboard?.chapterTitle || '分镜阅读'" width="min(1080px, 94vw)" align-center append-to-body :close-on-click-modal="false" destroy-on-close>
      <div class="storyboard-reader">
        <p class="reader-kicker">《{{ work?.title }}》 · {{ selectedStoryboard?.trialEnabled === true ? '分镜试读' : '分镜阅读' }}</p>
        <LoadState v-if="storyboardReading || storyboardReadError" :pending="storyboardReading" :error="storyboardReadError" />
        <pre v-else>{{ selectedStoryboard?.content || '该分镜暂无可展示内容。' }}</pre>
        <p v-if="selectedStoryboard?.trialEnabled === true" class="reader-limit">以上为开放试读的分镜内容。</p>
      </div>
    </el-dialog>
    <el-dialog v-model="videoPlayerOpen" :title="selectedVideo?.title || '作品视频'" width="min(880px, 94vw)" align-center append-to-body :close-on-click-modal="false" destroy-on-close @closed="selectedVideo = null">
      <div class="video-player-wrap">
        <video
          :key="videoKey"
          class="video-player"
          :src="videoSrc"
          controls
          autoplay
          playsinline
          @canplay="videoBuffering = false"
          @playing="videoBuffering = false"
          @waiting="videoBuffering = true"
          @error="videoError = true; videoBuffering = false"
        ></video>
        <div v-if="videoBuffering" class="video-player-mask"><span class="video-player-spinner" aria-hidden="true"></span><span>视频加载中…</span></div>
        <div v-else-if="videoError" class="video-player-mask video-player-error"><span>视频加载失败，请稍后重试</span><button type="button" class="btn light small" @click="reloadVideo">重新加载</button></div>
      </div>
      <div v-if="selectedVideo" class="video-player-meta">
        <span>{{ videoMeta(selectedVideo) }}</span>
        <span v-if="selectedVideo.summary">{{ selectedVideo.summary }}</span>
      </div>
    </el-dialog>
    <ContractPreviewDialog v-model="contractOpen" :order-id="order?.orderId" />
  </section>
</template>
<script setup>
import { Back, VideoPlay } from '@element-plus/icons-vue'
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import LoadState from './LoadState.vue'
import ContractPreviewDialog from './trade/ContractPreviewDialog.vue'
import { usePortal } from '../utils/portal.js'
import { avatarText, avatarUrl, dayText, episodeText, genreText, licenseLabel, mediaUrl, money, orderStatus, progressIndex as stepIndex, state, storyboardReadLabel } from '../utils/enterprise.js'

const props = defineProps({ open: Boolean, workId: { type: [Number, String], default: null }, purchase: { type: Object, default: null }, status: { type: String, default: '购买中' } })
defineEmits(['close', 'preview'])
const { api, handleError } = usePortal()
const pending = ref(false)
const error = ref('')
const work = ref(null)
const coverBroken = ref(false)
const cover = computed(() => avatarUrl(work.value?.cover) || props.purchase?.cover || '')
const chapters = ref([])
const hasFullAccess = ref(false)
const chaptersPending = ref(false)
const chaptersError = ref('')
let detailRun = 0
let chapterRun = 0
const storyboards = ref([])
const storyboardReaderOpen = ref(false)
const selectedStoryboard = ref(null)
const storyboardReading = ref(false)
const storyboardReadError = ref('')
let storyboardReadRun = 0
const videos = ref([])
const videosPending = ref(false)
const videosError = ref('')
let videoRun = 0
const brokenCoverIds = ref(new Set())
const videoCovers = computed(() => {
  const map = {}
  for (const video of videos.value) {
    map[video.videoId] = brokenCoverIds.value.has(video.videoId) ? '' : mediaUrl(video.coverUrl)
  }
  return map
})
const videoPlayerOpen = ref(false)
const selectedVideo = ref(null)
const videoBuffering = ref(false)
const videoError = ref(false)
const videoKey = ref(0)
const videoSrc = computed(() => (selectedVideo.value ? mediaUrl(selectedVideo.value.videoUrl) : ''))
const order = computed(() => props.purchase?.order || null)
const purchased = computed(() => props.status === '已购买')
const contractOpen = ref(false)
function openContract() {
  if (!order.value?.orderId) {
    ElMessage.info('该作品还没有生成合同，订单确认后会生成合同')
    return
  }
  contractOpen.value = true
}
const progress = [
  { title: '采购意向已提交' },
  { title: '报价和授权范围确认中' },
  { title: '完成确认后生成合同' },
  { title: '签署合同后进入交付' }
]
// 后端只有询盘与订单两类状态，采购进度按它们推进到对应节点。
const progressIndex = computed(() => stepIndex({ hasOrder: !!order.value, orderDone: order.value?.status === 'completed', hasQuote: !!props.purchase?.hasQuote }))
const chapterTitle = chapter => chapter.chapterTitle || '第 ' + (chapter.chapterNo || '?') + ' 章'
async function loadChapters() {
  const run = ++chapterRun
  chaptersPending.value = true
  chaptersError.value = ''
  chapters.value = []
  hasFullAccess.value = false
  try {
    const result = await api.value.listChapters(props.workId)
    if (run !== chapterRun) return
    hasFullAccess.value = result?.unlocked === true || result?.accessScope === 'full'
    chapters.value = (result?.list || []).filter(chapter => chapter.chapterId != null && chapter.readable !== false)
  } catch (failure) {
    if (run === chapterRun && !handleError(failure, { silent: true })) chaptersError.value = failure.message || '章节目录加载失败'
  } finally {
    if (run === chapterRun) chaptersPending.value = false
  }
}
const videoDuration = seconds => {
  const total = Number(seconds) || 0
  if (total <= 0) return ''
  const two = value => String(value).padStart(2, '0')
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = Math.floor(total % 60)
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`
}
const videoMeta = video => [video?.chapterTitle, videoDuration(video?.durationSeconds)].filter(Boolean).join(' · ')
const markCoverBroken = video => { brokenCoverIds.value = new Set([...brokenCoverIds.value, video.videoId]) }
async function loadVideos() {
  const run = ++videoRun
  videosPending.value = true
  videosError.value = ''
  videos.value = []
  try {
    const result = await api.value.listWorkVideos(props.workId)
    if (run !== videoRun) return
    videos.value = Array.isArray(result) ? result : (result?.list || [])
  } catch (failure) {
    if (run === videoRun && !handleError(failure, { silent: true })) videosError.value = failure.message || '作品视频加载失败'
  } finally {
    if (run === videoRun) videosPending.value = false
  }
}
function openVideo(video) {
  selectedVideo.value = video
  videoBuffering.value = true
  videoError.value = false
  videoKey.value++
  videoPlayerOpen.value = true
}
function reloadVideo() {
  videoError.value = false
  videoBuffering.value = true
  videoKey.value++
}
async function load() {
  const run = ++detailRun
  chapterRun++
  videoRun++
  const workId = props.workId
  work.value = null
  chapters.value = []
  storyboards.value = []
  videos.value = []
  brokenCoverIds.value = new Set()
  if (!workId) return
  pending.value = true
  error.value = ''
  coverBroken.value = false
  // 立即并发请求作品详情、章节、分镜和视频，避免等 getWork 返回再串行发子请求
  const workPromise = api.value.getWork(workId)
  const storyboardPromise = api.value.listStoryboards(workId)
    .then(result => {
      if (run === detailRun) {
        storyboards.value = Array.isArray(result) ? result : (result?.list || result?.rows || [])
      }
    })
    .catch(() => {})
  const chaptersPromise = loadChapters()
  const videosPromise = loadVideos()
  try {
    const result = await workPromise
    if (run !== detailRun) return
    work.value = result
    pending.value = false
    await Promise.allSettled([storyboardPromise, chaptersPromise, videosPromise])
  } catch (failure) {
    if (run === detailRun && !handleError(failure, { silent: true })) error.value = failure.message || '加载作品详情失败'
    Promise.allSettled([storyboardPromise, chaptersPromise, videosPromise])
  } finally { if (run === detailRun) pending.value = false }
}
async function previewStoryboard(storyboard) {
  if (!storyboard?.storyboardId || storyboard.readable !== true) return
  const run = ++storyboardReadRun
  selectedStoryboard.value = storyboard
  storyboardReaderOpen.value = true
  storyboardReading.value = true
  storyboardReadError.value = ''
  try {
    const detail = await api.value.getStoryboard(props.workId, storyboard.storyboardId)
    if (run !== storyboardReadRun || !storyboardReaderOpen.value) return
    if (detail?.readable !== true) throw new Error('该分镜当前无法阅读')
    selectedStoryboard.value = detail
  } catch (failure) {
    if (run === storyboardReadRun) storyboardReadError.value = failure.message || '分镜读取失败'
  } finally {
    if (run === storyboardReadRun) storyboardReading.value = false
  }
}
watch(() => [props.open, props.workId], ([open]) => {
  storyboardReaderOpen.value = false
  videoPlayerOpen.value = false
  if (open) load()
  else { detailRun++; chapterRun++; videoRun++ }
}, { immediate: true })
defineExpose({ chapters, work, hasFullAccess })
</script>
<style scoped>
.work-detail-heading { min-width: 0; overflow-wrap: anywhere; }
.detail-purchase-state { display: inline-block; padding: 2px 8px; border-radius: 4px; background: var(--goldsoft); color: var(--gold); line-height: 1.5; }
.detail-purchase-state[data-purchased="true"] { background: var(--brandsoft); color: var(--brand); }
.chapter-access-note { display: grid; justify-items: start; gap: 8px; margin-bottom: 12px; }
.work-detail-subheading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 20px 0 10px; padding-top: 16px; border-top: 1px solid var(--line); }
.work-detail-subheading h3 { margin: 0; padding: 0; border: 0; font-size: 14px; }
.storyboard-reader { max-height: 66vh; overflow: auto; padding: 8px 20px 16px; }
.storyboard-reader pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 16px/1.9 ui-monospace, SFMono-Regular, Consolas, monospace; color: var(--ink); }
.reader-kicker, .reader-limit { color: var(--muted); font-size: 13px; line-height: 1.8; }
.reader-limit { border-top: 1px solid var(--line); margin-top: 24px; padding-top: 14px; }
.work-video-row { display: flex; align-items: center; gap: 12px; padding: 8px 0; }
.work-video-row + .work-video-row { border-top: 1px solid var(--line); }
.work-video-cover { position: relative; flex: 0 0 88px; height: 50px; border-radius: 6px; overflow: hidden; background: var(--line); display: grid; place-items: center; }
.work-video-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.work-video-placeholder { color: var(--muted); font-size: 18px; }
.work-video-play { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, .28); color: #fff; font-size: 16px; }
.work-video-info { flex: 1; min-width: 0; display: grid; gap: 2px; }
.work-video-info span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.work-video-info small { color: var(--muted); font-size: 12px; }
.video-player-wrap { position: relative; background: #000; border-radius: 8px; overflow: hidden; }
.video-player { display: block; width: 100%; max-height: 60vh; background: #000; }
.video-player-mask { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px; background: rgba(0, 0, 0, .45); color: #fff; font-size: 13px; pointer-events: none; }
.video-player-error { pointer-events: auto; }
.video-player-spinner { width: 26px; height: 26px; border: 2px solid rgba(255, 255, 255, .32); border-top-color: #fff; border-radius: 50%; animation: video-spin .9s linear infinite; }
@keyframes video-spin { to { transform: rotate(360deg); } }
.video-player-meta { display: grid; gap: 4px; margin-top: 12px; color: var(--muted); font-size: 13px; }
</style>
