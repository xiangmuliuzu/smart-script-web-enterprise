<template>
  <el-dialog
    :model-value="Boolean(workId)"
    title="作品详情"
    width="min(1120px, 94vw)"
    align-center
    destroy-on-close
    :close-on-click-modal="false"
    @update:model-value="(v) => !v && emit('close')"
  >
    <LoadState v-if="loading || error" :pending="loading" :error="error" :retry="load" />
    <div v-else-if="work" class="market-detail">
      <aside>
        <MarketCover :work="work" />
        <p class="detail-byline">{{ work.authorName || '平台创作者' }} · {{ workGenre(work) }}</p>
        <p>
          {{ work.episodeCount || 0 }} 集 · {{ Number(work.wordCount || 0).toLocaleString() }} 字
        </p>
        <p v-if="priceText" class="detail-price">{{ priceText }}</p>
        <ul v-if="hasTiers" class="detail-tiers">
          <li v-for="tier in tiers" :key="tier.key">
            <span>{{ tier.label }}</span>
            <b>{{ tier.price == null ? '议价' : '¥' + formatYuan(tier.price) }}</b>
          </li>
        </ul>
        <button class="btn market-buy" @click="startInquiry">发起询盘 / 洽谈购买 ↗</button
        ><small>先试读，再与作者确认价格与合作范围。</small>
        <template v-if="buyNowVisible">
          <button class="btn gold market-direct" @click="startDirectBuy">按标价立即购买 ↗</button
          ><small>按所选授权档标价直接下单，无需等待作者报价。</small>
        </template>
      </aside>
      <section>
        <p class="market-eyebrow">STORY OVERVIEW</p>
        <h2>《{{ work.title }}》</h2>
        <p v-if="work.copyrightRegistrationStatus" class="detail-byline">
          版权登记状态：{{ work.copyrightRegistrationStatus === 'registered' ? '已登记' : '未登记' }}
        </p>
        <h3>作品简介</h3>
        <p class="market-synopsis">{{ work.summary || '作者暂未填写简介。' }}</p>
        <div class="chapter-heading">
          <h3>章节目录</h3>
          <span>{{ hasFullAccess ? '已获阅读权限' : '试读范围由作者与平台配置' }}</span>
        </div>
        <LoadState v-if="chaptersPending || chaptersError" :pending="chaptersPending" :error="chaptersError" :retry="loadChapters" />
        <div v-else class="market-chapters">
          <button
            v-for="chapter in chapters"
            :key="chapter.chapterId"
            :disabled="!canReadChapter(chapter)"
            @click="readChapter(chapter)"
          >
            <span>{{ chapter.chapterTitle || `第 ${chapter.chapterNo} 章` }}</span
            ><small>{{ canReadChapter(chapter) ? (hasFullAccess ? '阅读 →' : '试读 →') : '暂未开放' }}</small>
          </button>
          <p v-if="!chapters.length">{{ hasFullAccess ? '暂无可阅读的章节。' : '该作品暂未开放章节试读。' }}</p>
        </div>
        <div class="storyboard-heading">
          <h3>分镜目录</h3>
        </div>
        <LoadState v-if="storyboardsPending || storyboardsError" :pending="storyboardsPending" :error="storyboardsError" :retry="loadStoryboards" />
        <div v-else class="market-storyboards">
          <button
            v-for="storyboard in storyboards"
            :key="storyboard.storyboardId"
            :disabled="storyboard.readable !== true"
            @click="readStoryboard(storyboard)"
          >
            <span>
              <strong>{{ storyboard.chapterTitle || `第 ${storyboard.chapterNo || '?'} 章` }}</strong>
              <small v-if="storyboard.wordCount > 0">{{ storyboard.wordCount }} 字</small>
            </span>
            <small>{{ storyboardReadLabel(storyboard) }}{{ storyboard.readable === true ? ' →' : '' }}</small>
          </button>
          <p v-if="!storyboards.length">暂无可浏览的分镜。</p>
        </div>
        <div class="storyboard-heading">
          <h3>作品视频</h3>
        </div>
        <LoadState v-if="videosPending || videosError" :pending="videosPending" :error="videosError" :retry="loadVideos" />
        <div v-else class="market-videos">
          <button v-for="video in videos" :key="video.videoId" type="button" @click="openVideo(video)">
            <span class="market-video-cover" aria-hidden="true">
              <img v-if="videoCovers[video.videoId]" :src="videoCovers[video.videoId]" alt="" loading="lazy" decoding="async" @error="markCoverBroken(video)">
              <el-icon v-else><VideoPlay /></el-icon>
              <el-icon v-if="videoCovers[video.videoId]" class="market-video-badge"><VideoPlay /></el-icon>
            </span>
            <span>
              <strong>{{ video.title || '视频 ' + (video.videoNo || '') }}</strong>
              <small v-if="videoMeta(video)">{{ videoMeta(video) }}</small>
            </span>
            <small>播放 →</small>
          </button>
          <p v-if="!videos.length">作品暂未公开视频。</p>
        </div>
      </section>
    </div>
  </el-dialog>
  <el-dialog
    v-model="storyboardReaderOpen"
    :title="selectedStoryboard?.chapterTitle || '分镜阅读'"
    width="min(1080px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    destroy-on-close
  >
    <div class="market-reader storyboard-reader">
      <p class="reader-kicker">{{ work?.title }} · {{ selectedStoryboard?.trialEnabled === true ? '分镜试读' : '分镜阅读' }}</p>
      <LoadState v-if="storyboardReading || storyboardReadError" :pending="storyboardReading" :error="storyboardReadError" />
      <article v-else v-html="safeStoryboardContent"></article>
      <p v-if="selectedStoryboard?.trialEnabled === true" class="reader-limit">以上为开放试读的分镜内容。</p>
    </div>
  </el-dialog>
  <el-dialog
    v-model="videoPlayerOpen"
    :title="selectedVideo?.title || '作品视频'"
    width="min(920px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    destroy-on-close
    @closed="selectedVideo = null"
  >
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
  <el-dialog
    v-model="readerOpen"
    :title="selectedChapter?.chapterTitle || (hasFullAccess ? '章节阅读' : '章节试读')"
    width="min(1080px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    destroy-on-close
  >
    <div ref="chapterReader" class="market-reader" @scroll="onReaderScroll">
      <p class="reader-kicker">{{ work?.title }} · {{ work?.authorName || '平台创作者' }}</p>
      <LoadState
        v-if="reading || readError"
        :pending="reading"
        :error="readError"
        :retry="() => readChapter(selectedChapter)"
      />
      <article v-else v-html="safeContent"></article>
      <p v-if="!hasFullAccess" class="reader-limit">当前仅展示开放试读的章节内容。</p>
      <nav class="chapter-reader-nav" aria-label="章节翻页">
        <button
          type="button"
          :disabled="reading || !previousChapter"
          @click="readChapter(previousChapter)"
        >‹ 上一章</button>
        <button
          type="button"
          :disabled="reading || !nextChapter"
          @click="readChapter(nextChapter)"
        >下一章 ›</button>
      </nav>
    </div>
  </el-dialog>
  <el-dialog
    v-model="inquiryOpen"
    title="发起作品询盘"
    width="min(620px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    :close-on-press-escape="!submitting"
    :show-close="!submitting"
    :before-close="closeInquiry"
  >
    <p class="inquiry-work">《{{ work?.title }}》</p>
    <LoadState
      v-if="checking || copyrightError"
      :pending="checking"
      :error="copyrightError"
      :retry="loadCopyright"
    />
    <form v-else class="market-inquiry" @submit.prevent="submit">
      <label v-if="copyrighted"
        >授权类型 *<select v-model="form.licenseType" :disabled="submitting">
          <option v-for="tier in tiers" :key="tier.key" :value="tier.key">
            {{ tier.label }}{{ tier.price != null && tier.price > 0 ? `（标价 ¥${formatYuan(tier.price)}）` : '' }}
          </option>
        </select></label
      >
      <p v-else class="copyright-note">
        该作品尚未完成版权登记发证，本次无需选择授权类型；确认报价后的合同与付款流程按平台规则办理。
      </p>
      <label
        >预期用途 *<textarea
          v-model="form.intendedUse"
          required
          maxlength="500"
          rows="3"
          placeholder="例如：改编成竖屏短剧，请说明计划使用场景"
          :disabled="submitting"
        />
      </label>
      <label
        >预算金额（元，可选）<input
          v-model="form.budget"
          inputmode="decimal"
          placeholder="如 1000.00，不确定可留空"
          :disabled="submitting"
          @input="budgetTouched = true"
      /></label>
      <label
        >给作者留言（可选）<textarea
          v-model="form.message"
          maxlength="1000"
          rows="3"
          placeholder="说明合作意向或希望确认的问题"
          :disabled="submitting"
        />
      </label>
      <p v-if="submitError" role="alert" class="market-error">{{ submitError }}</p>
      <div class="inquiry-actions">
        <button type="button" class="btn ghost" :disabled="submitting" @click="inquiryOpen = false">
          取消</button
        ><button class="btn" :disabled="submitting">
          {{ submitting ? '正在提交…' : '提交询盘' }}
        </button>
      </div>
    </form>
  </el-dialog>
  <el-dialog
    v-model="buyOpen"
    title="按标价立即购买"
    width="min(560px, 94vw)"
    align-center
    append-to-body
    :close-on-click-modal="false"
    :close-on-press-escape="!purchasing"
    :show-close="!purchasing"
  >
    <p class="inquiry-work">《{{ work?.title }}》</p>
    <p class="buy-note">
      {{
        buyHasTiers
          ? '订单金额由服务端按所选授权档标价确定；已确权作品下单后自动生成合同，进入待签署。'
          : copyrighted === false
            ? '该作品尚未登记版权，无需选择合作方式，按作者标价直接下单，下单后直接进入付款。'
            : '该作品按单一标价直接售卖，订单金额由服务端确定，下单后直接进入付款。'
      }}
    </p>
    <form class="market-buy-form" @submit.prevent="submitDirectBuy">
      <template v-if="buyHasTiers">
        <label v-for="tier in buyTiers" :key="tier.key" class="buy-tier">
          <input v-model="buyLicense" type="radio" name="buy-license" :value="tier.key" :disabled="purchasing" />
          <span>{{ tier.label }}</span>
          <b>¥{{ formatYuan(tier.price) }}</b>
        </label>
      </template>
      <p v-else class="buy-tier">
        <span>{{ copyrighted === false ? '作者标价直售' : '单一标价直售' }}</span>
        <b>¥{{ formatYuan(selectedBuyPrice) }}</b>
      </p>
      <p v-if="buyError" role="alert" class="market-error">{{ buyError }}</p>
      <div class="inquiry-actions">
        <button type="button" class="btn ghost" :disabled="purchasing" @click="buyOpen = false">取消</button
        ><button class="btn gold" :disabled="purchasing || (buyHasTiers && !buyLicense)">
          {{ purchasing ? '正在下单…' : `立即购买 ¥${formatYuan(selectedBuyPrice)}` }}
        </button>
      </div>
    </form>
  </el-dialog>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { VideoPlay } from '@element-plus/icons-vue'
import DOMPurify from 'dompurify'
import MarketCover from './MarketCover.vue'
import LoadState from './LoadState.vue'
import { usePortal } from '../utils/portal.js'
import { asList, mediaUrl, storyboardReadLabel } from '../utils/enterprise.js'
import { applyScrollRatio, loadReadPosition, saveReadPosition, scrollRatioOf } from '../utils/readPosition.js'
import { getCachedChapter, scheduleChapterPrefetch, setCachedChapter } from '../utils/chapterCache.js'
import { requireLogin, inquiryPayload, workGenre, tierPrices, hasTierPricing, workPriceText, canBuyNow, directBuyAmount, tierBudgetText, formatYuan } from '../utils/market.js'
const props = defineProps({ workId: [Number, String], initialAction: String })
const emit = defineEmits(['close', 'created'])
const { api, user } = usePortal()
const router = useRouter()
const work = ref(null),
  chapters = ref([]),
  hasFullAccess = ref(false),
  storyboards = ref([]),
  loading = ref(false),
  error = ref(''),
  chaptersPending = ref(false),
  chaptersError = ref(''),
  storyboardsPending = ref(false),
  storyboardsError = ref(''),
  videosPending = ref(false)
const readerOpen = ref(false),
  chapterReader = ref(null),
  selectedChapter = ref(null),
  reading = ref(false),
  readError = ref(''),
  content = ref('')
const storyboardReaderOpen = ref(false),
  selectedStoryboard = ref(null),
  storyboardReading = ref(false),
  storyboardReadError = ref(''),
  storyboardContent = ref('')
const videos = ref([]),
  videosError = ref(''),
  brokenCoverIds = ref(new Set())
const videoCovers = computed(() => {
  const map = {}
  for (const video of videos.value) {
    map[video.videoId] = brokenCoverIds.value.has(video.videoId) ? '' : mediaUrl(video.coverUrl)
  }
  return map
})
const videoPlayerOpen = ref(false),
  selectedVideo = ref(null),
  videoBuffering = ref(false),
  videoError = ref(false),
  videoKey = ref(0)
const videoSrc = computed(() => (selectedVideo.value ? mediaUrl(selectedVideo.value.videoUrl) : ''))
const inquiryOpen = ref(false),
  copyrighted = ref(true),
  checking = ref(false),
  copyrightError = ref(''),
  submitting = ref(false),
  submitError = ref('')
const form = reactive({ licenseType: 'non_exclusive', intendedUse: '', budget: '', message: '' })
// 预算按所选授权档标价预填；作者手动改过后不再覆盖。
let budgetTouched = false
watch(() => form.licenseType, (key) => {
  if (!budgetTouched) form.budget = tierBudgetText(work.value, key)
})
const buyOpen = ref(false),
  buyLicense = ref('non_exclusive'),
  purchasing = ref(false),
  buyError = ref('')
const tiers = computed(() => tierPrices(work.value))
const hasTiers = computed(() => hasTierPricing(work.value))
const priceText = computed(() => workPriceText(work.value))
const buyNowVisible = computed(() => canBuyNow(work.value, user.value?.userId))
// 直购仅列有效标价（>0）的授权档，与后端按档取价须大于 0 同口径；无三档＝单一标价直售。
// 未登记版权的作品没有授权可卖，服务端忽略授权类型按 sys_work.price 建单，因此同样不列档位。
const buyHasTiers = computed(() => hasTiers.value && copyrighted.value === true)
const buyTiers = computed(() =>
  buyHasTiers.value ? tiers.value.filter((tier) => tier.price != null && tier.price > 0) : []
)
const selectedBuyPrice = computed(() => {
  if (!buyHasTiers.value) return copyrighted.value === false ? Number(work.value?.price || 0) : directBuyAmount(work.value)
  return buyTiers.value.find((tier) => tier.key === buyLicense.value)?.price ?? 0
})
let loadRun = 0,
  readRun = 0,
  storyboardReadRun = 0,
  copyrightRun = 0
let chapterAbort = null
let cancelPrefetch = null
function canReadChapter(chapter) {
  return Boolean(chapter?.chapterId) && chapter.readable !== false
}
const readableChapters = computed(() => chapters.value.filter(canReadChapter))
const readingChapterIndex = computed(() =>
  readableChapters.value.findIndex((chapter) =>
    String(chapter.chapterId) === String(selectedChapter.value?.chapterId)
  )
)
const previousChapter = computed(() => readableChapters.value[readingChapterIndex.value - 1])
const nextChapter = computed(() =>
  readingChapterIndex.value < 0 ? undefined : readableChapters.value[readingChapterIndex.value + 1]
)
const safeContent = computed(() =>
  DOMPurify.sanitize(content.value, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'strong',
      'em',
      'b',
      'i',
      'u',
      'h2',
      'h3',
      'h4',
      'blockquote',
      'ul',
      'ol',
      'li'
    ],
    ALLOWED_ATTR: []
  })
)
const safeStoryboardContent = computed(() =>
  DOMPurify.sanitize(storyboardContent.value, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'b', 'i', 'u', 'h2', 'h3', 'h4', 'blockquote', 'ul', 'ol', 'li'],
    ALLOWED_ATTR: []
  })
)
async function load() {
  const run = ++loadRun
  loading.value = true
  error.value = ''
  chaptersPending.value = true
  chaptersError.value = ''
  storyboardsPending.value = true
  storyboardsError.value = ''
  videosPending.value = true
  videosError.value = ''
  chapters.value = []
  hasFullAccess.value = false
  storyboards.value = []
  videos.value = []
  brokenCoverIds.value = new Set()
  work.value = null
  const id = props.workId
  const shouldPrecheckCopyright = props.initialAction === 'inquiry' && Boolean(user.value)
  const workPromise = api.value.getWork(id)
  const chaptersPromise = api.value.listChapters(id)
  const storyboardsPromise = api.value.listStoryboards(id)
  const videosPromise = api.value.listWorkVideos(id)
  const copyrightPromise = shouldPrecheckCopyright
    ? api.value.getWorkCopyrightStatus(id)
    : null

  // 独立逐项落地，让章节、分镜与视频按各自完成顺序渐进渲染
  const settleChapters = chaptersPromise.then(
    (result) => {
      if (run !== loadRun) return
      hasFullAccess.value = result?.unlocked === true || result?.accessScope === 'full'
      chapters.value = asList(result)
      chaptersPending.value = false
    },
    (failure) => {
      if (run !== loadRun) return
      chaptersError.value = failure.message
      chaptersPending.value = false
    }
  )
  const settleStoryboards = storyboardsPromise.then(
    (list) => {
      if (run !== loadRun) return
      storyboards.value = asList(list)
      storyboardsPending.value = false
    },
    (failure) => {
      if (run !== loadRun) return
      storyboardsError.value = failure.message
      storyboardsPending.value = false
    }
  )
  const settleVideos = videosPromise.then(
    (list) => {
      if (run !== loadRun) return
      videos.value = asList(list)
      videosPending.value = false
    },
    (failure) => {
      if (run !== loadRun) return
      videosError.value = failure.message
      videosPending.value = false
    }
  )

  try {
    const detail = await workPromise
    if (run !== loadRun) return
    work.value = detail
    const pricedTiers = tierPrices(detail).filter((tier) => tier.price != null && tier.price > 0)
    const firstTier = tierPrices(detail)[0]?.key || 'non_exclusive'
    form.licenseType = firstTier
    buyLicense.value = pricedTiers[0]?.key || firstTier
    loading.value = false
    if (props.initialAction === 'inquiry') {
      await startInquiry(copyrightPromise)
    }
  } catch (failure) {
    if (run === loadRun) {
      error.value = failure.message
      loading.value = false
    }
  } finally {
    await Promise.allSettled([
      settleChapters,
      settleStoryboards,
      settleVideos,
      ...(copyrightPromise ? [copyrightPromise] : [])
    ])
  }
}
async function loadChapters() {
  if (!props.workId) return
  chaptersPending.value = true
  chaptersError.value = ''
  try {
    const result = await api.value.listChapters(props.workId)
    hasFullAccess.value = result?.unlocked === true || result?.accessScope === 'full'
    chapters.value = asList(result)
  } catch (failure) {
    chaptersError.value = failure.message
  } finally {
    chaptersPending.value = false
  }
}
async function loadStoryboards() {
  if (!props.workId) return
  storyboardsPending.value = true
  storyboardsError.value = ''
  try {
    storyboards.value = asList(await api.value.listStoryboards(props.workId))
  } catch (failure) {
    storyboardsError.value = failure.message
  } finally {
    storyboardsPending.value = false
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
  if (!props.workId) return
  videosPending.value = true
  videosError.value = ''
  try {
    videos.value = asList(await api.value.listWorkVideos(props.workId))
  } catch (failure) {
    videosError.value = failure.message
  } finally {
    videosPending.value = false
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
/* 阅读位置记忆：按章节比例存下滚动位置，关窗重开或切回本章时恢复。 */
let readerLastSave = 0
function saveReaderPosition(chapter = selectedChapter.value, force = false) {
  if (!chapter?.chapterId) return
  const now = Date.now()
  if (!force && now - readerLastSave < 150) return
  readerLastSave = now
  saveReadPosition(chapter.chapterId, scrollRatioOf(chapterReader.value))
}
function onReaderScroll() { saveReaderPosition() }
function restoreReaderPosition(chapter) {
  if (!chapter?.chapterId) return
  nextTick(() => {
    const apply = () => applyScrollRatio(chapterReader.value, loadReadPosition(chapter.chapterId))
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply)
    else apply()
  })
}
watch(readerOpen, open => {
  if (!open) {
    saveReaderPosition(selectedChapter.value, true)
    chapterAbort?.abort()
    chapterAbort = null
    cancelPrefetch?.()
    cancelPrefetch = null
  }
})

function formatChapterHtml(result) {
  const text = String(result?.content || '')
  return (
    result?.formattedContent ||
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
  )
}

function prefetchFollowingChapter() {
  cancelPrefetch?.()
  cancelPrefetch = null
  const following = nextChapter.value
  if (!readerOpen.value || !following?.chapterId) return
  cancelPrefetch = scheduleChapterPrefetch(
    (id, opts) => api.value.getChapter(id, opts),
    following.chapterId
  )
}

async function readChapter(chapter) {
  if (!canReadChapter(chapter)) return
  saveReaderPosition(selectedChapter.value, true)
  chapterAbort?.abort()
  chapterAbort = null
  cancelPrefetch?.()
  cancelPrefetch = null
  const run = ++readRun
  selectedChapter.value = chapter
  readerOpen.value = true
  readError.value = ''

  const cached = getCachedChapter(chapter.chapterId)
  if (cached) {
    reading.value = false
    content.value = formatChapterHtml(cached)
    if (content.value) restoreReaderPosition(chapter)
    prefetchFollowingChapter()
    return
  }

  reading.value = true
  content.value = ''
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  chapterAbort = controller
  try {
    const result = await api.value.getChapter(
      chapter.chapterId,
      controller ? { signal: controller.signal } : undefined
    )
    if (run !== readRun) return
    if (result?.readable === false) {
      readError.value = '当前账号无法阅读此章节。'
      return
    }
    setCachedChapter(chapter.chapterId, result)
    content.value = formatChapterHtml(result)
    prefetchFollowingChapter()
  } catch (failure) {
    if (failure?.aborted || failure?.name === 'AbortError' || run !== readRun) return
    readError.value = failure.message
  } finally {
    if (chapterAbort === controller) chapterAbort = null
    if (run === readRun) {
      reading.value = false
      if (content.value) restoreReaderPosition(chapter)
    }
  }
}
async function readStoryboard(storyboard) {
  if (!storyboard?.storyboardId || storyboard.readable !== true) return
  const run = ++storyboardReadRun
  selectedStoryboard.value = storyboard
  storyboardReadError.value = ''
  storyboardContent.value = ''
  storyboardReaderOpen.value = true
  storyboardReading.value = true
  try {
    const detail = await api.value.getStoryboard(props.workId, storyboard.storyboardId)
    if (run !== storyboardReadRun || !storyboardReaderOpen.value) return
    if (detail?.readable !== true) throw new Error('该分镜当前无法阅读')
    const text = String(detail.content || '')
    storyboardContent.value = text
      ? text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
      : '该分镜暂无可展示内容。'
  } catch (failure) {
    if (run === storyboardReadRun) storyboardReadError.value = failure.message || '分镜试读加载失败'
  } finally {
    if (run === storyboardReadRun) storyboardReading.value = false
  }
}
async function loadCopyright(prefetched = null) {
  const run = ++copyrightRun
  checking.value = true
  copyrightError.value = ''
  try {
    const status = await (prefetched || api.value.getWorkCopyrightStatus(props.workId))
    if (run === copyrightRun) copyrighted.value = status === true
  } catch (failure) {
    if (run === copyrightRun) copyrightError.value = failure.message
  } finally {
    if (run === copyrightRun) checking.value = false
  }
}
async function startInquiry(prefetchedCopyright = null) {
  const redirect = '/?workId=' + encodeURIComponent(props.workId) + '&action=inquiry'
  if (!(await requireLogin(router, '发起询盘', redirect))) return
  if (work.value?.authorId != null && String(work.value.authorId) === String(user.value?.userId)) {
    ElMessage.info('不能对自己的作品发起询盘')
    return
  }
  budgetTouched = false
  const firstTier = tierPrices(work.value)[0]?.key || 'non_exclusive'
  Object.assign(form, { licenseType: firstTier, intendedUse: '', budget: tierBudgetText(work.value, firstTier), message: '' })
  submitError.value = ''
  inquiryOpen.value = true
  await loadCopyright(prefetchedCopyright)
}
async function startDirectBuy() {
  const redirect = '/?workId=' + encodeURIComponent(props.workId) + '&action=buy'
  if (!(await requireLogin(router, '按标价购买', redirect))) return
  if (work.value?.authorId != null && String(work.value.authorId) === String(user.value?.userId)) {
    ElMessage.info('不能直接购买自己的作品')
    return
  }
  buyLicense.value = buyTiers.value.some((tier) => tier.key === 'non_exclusive') ? 'non_exclusive' : buyTiers.value[0]?.key || ''
  buyError.value = ''
  buyOpen.value = true
  // 直购弹窗同样要按确权状态决定要不要选合作方式，这里补一次查询
  await loadCopyright()
}
async function submitDirectBuy() {
  if (purchasing.value || (buyHasTiers.value && !buyLicense.value)) return
  purchasing.value = true
  buyError.value = ''
  try {
    const order = await api.value.createDirectOrder(props.workId, buyHasTiers.value ? buyLicense.value : null)
    buyOpen.value = false
    ElMessage.success('下单成功，' + (order?.status === 'confirmed' ? '合同已生成，请签署后付款' : '请在订单中完成付款'))
    emit('created', { orderId: order?.orderId, orderNo: order?.orderNo, direct: true })
    router.push({ path: '/dashboard', query: { module: 'orders', tab: 'order', focusId: String(order?.orderId ?? '') } })
  } catch (failure) {
    buyError.value = failure.message || '下单失败，请稍后重试'
  } finally {
    purchasing.value = false
  }
}
function closeInquiry(done) {
  if (!submitting.value) done()
}
async function submit() {
  if (submitting.value || checking.value || copyrightError.value) return
  submitting.value = true
  submitError.value = ''
  try {
    const result = await api.value.createInquiry(
      inquiryPayload(props.workId, form, copyrighted.value)
    )
    inquiryOpen.value = false
    ElMessage.success('询盘已提交，可在询盘中查看回复并协商报价')
    emit('created', result)
  } catch (failure) {
    submitError.value = failure.message
  } finally {
    submitting.value = false
  }
}
watch(
  () => props.workId,
  (id) => {
    ++readRun
    ++copyrightRun
    chapterAbort?.abort()
    chapterAbort = null
    cancelPrefetch?.()
    cancelPrefetch = null
    readerOpen.value = false
    storyboardReaderOpen.value = false
    videoPlayerOpen.value = false
    inquiryOpen.value = false
    if (id) load()
    else ++loadRun
  },
  { immediate: true }
)
onBeforeUnmount(() => {
  ++loadRun
  ++readRun
  ++copyrightRun
  chapterAbort?.abort()
  chapterAbort = null
  cancelPrefetch?.()
  cancelPrefetch = null
})
</script>
<style scoped>
.market-detail {
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  gap: 36px;
  max-height: 72vh;
  overflow: auto;
  padding: 8px 4px 20px;
  color: var(--ink);
}
.market-detail aside {
  font-size: 14px;
}
.market-detail aside small {
  display: block;
  color: var(--muted);
  line-height: 1.7;
  margin-top: 12px;
}
.market-buy {
  width: 100%;
  margin-top: 15px;
  padding: 14px 8px;
  font-weight: 600;
}
.market-direct {
  width: 100%;
  margin-top: 12px;
  padding: 14px 8px;
  font-weight: 600;
}
.detail-price {
  margin: 10px 0 0;
  color: var(--brand);
  font: 600 22px/1.3 var(--serif);
}
.detail-tiers {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: grid;
  gap: 6px;
  font-size: 13px;
}
.detail-tiers li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--muted);
}
.detail-tiers li b {
  color: var(--ink);
  font-weight: 600;
}
.buy-note {
  color: var(--muted);
  font-size: 13.5px;
  line-height: 1.8;
  margin: 10px 0 4px;
}
.market-buy-form {
  display: grid;
  gap: 4px;
}
.buy-tier {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 10px;
  border: 1px solid var(--line-2);
  border-radius: 6px;
  margin: 8px 0;
  font-size: 15px;
  cursor: pointer;
}
.buy-tier:has(input:checked) {
  border-color: var(--brand);
  background: var(--brandsoft);
}
.buy-tier span {
  flex: 1;
}
.buy-tier b {
  color: var(--brand);
}
.detail-byline {
  line-height: 1.8;
}
.market-detail h2 {
  font: 600 34px/1.4 var(--serif);
  margin: 6px 0 26px;
}
.market-detail h3 {
  font-size: 17px;
}
.market-synopsis {
  white-space: pre-wrap;
  font-size: 16px;
  line-height: 1.95;
  color: var(--muted);
}
.market-eyebrow {
  color: var(--gold);
  font-size: 12px;
  letter-spacing: 0.18em;
}
.chapter-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-top: 28px;
}
.chapter-heading span {
  font-size: 12px;
  color: var(--muted);
}
.market-chapters {
  border-top: 1px solid var(--line);
  max-height: 300px;
  overflow: auto;
}
.market-chapters button {
  display: flex;
  width: 100%;
  justify-content: space-between;
  gap: 20px;
  text-align: left;
  border: 0;
  border-bottom: 1px solid var(--line);
  padding: 16px 8px;
  background: transparent;
  color: var(--brand);
}
.market-chapters button:hover {
  background: var(--brandsoft);
}
.market-chapters button:disabled {
  color: var(--muted);
  cursor: not-allowed;
}
.market-chapters small {
  white-space: nowrap;
}
.storyboard-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-top: 28px;
}
.market-storyboards {
  border-top: 1px solid var(--line);
  max-height: 300px;
  overflow: auto;
}
.market-storyboards button {
  display: flex;
  width: 100%;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  text-align: left;
  border: 0;
  border-bottom: 1px solid var(--line);
  padding: 14px 8px;
  background: transparent;
  color: var(--brand);
}
.market-storyboards button:hover { background: var(--brandsoft); }
.market-storyboards button:disabled { color: var(--muted); cursor: not-allowed; }
.market-storyboards button > span { display: grid; gap: 4px; min-width: 0; }
.market-storyboards button small { white-space: nowrap; }
.market-storyboards button span small { color: var(--muted); }
.market-videos {
  border-top: 1px solid var(--line);
  max-height: 300px;
  overflow: auto;
}
.market-videos button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 14px;
  text-align: left;
  border: 0;
  border-bottom: 1px solid var(--line);
  padding: 10px 8px;
  background: transparent;
  color: var(--brand);
}
.market-videos button:hover { background: var(--brandsoft); }
.market-videos button > span:nth-child(2) { display: grid; gap: 4px; min-width: 0; flex: 1; }
.market-videos button > span:nth-child(2) strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.market-videos button small { white-space: nowrap; color: var(--muted); }
.market-video-cover {
  position: relative;
  flex: 0 0 88px;
  height: 50px;
  border-radius: 6px;
  overflow: hidden;
  background: var(--line);
  display: grid;
  place-items: center;
  color: var(--muted);
  font-size: 18px;
}
.market-video-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.market-video-badge { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, .28); color: #fff; font-size: 16px; }
.market-videos p { padding: 14px 8px; color: var(--muted); }
.video-player-wrap { position: relative; background: #000; border-radius: 8px; overflow: hidden; }
.video-player { display: block; width: 100%; max-height: 60vh; background: #000; }
.video-player-mask { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px; background: rgba(0, 0, 0, .45); color: #fff; font-size: 13px; pointer-events: none; }
.video-player-error { pointer-events: auto; }
.video-player-spinner { width: 26px; height: 26px; border: 2px solid rgba(255, 255, 255, .32); border-top-color: #fff; border-radius: 50%; animation: video-spin .9s linear infinite; }
@keyframes video-spin { to { transform: rotate(360deg); } }
.video-player-meta { display: grid; gap: 4px; margin-top: 12px; color: var(--muted); font-size: 13px; }
.storyboard-reader article { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 16px; }
.market-reader {
  max-height: 74vh;
  overflow: auto;
  padding: 10px clamp(8px, 4vw, 48px);
}
.reader-kicker,
.reader-limit {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.8;
}
.market-reader article {
  max-width: 860px;
  margin: 0 auto;
  font: 19px/2.05 var(--serif);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.reader-limit {
  border-top: 1px solid var(--line);
  margin-top: 30px;
  padding-top: 20px;
}
.chapter-reader-nav {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 18px 0 8px;
}
.chapter-reader-nav button {
  flex: 1 1 0;
  max-width: 180px;
  min-height: 42px;
  padding: 8px 12px;
  border: 1px solid var(--line-2);
  border-radius: 6px;
  background: var(--brandsoft);
  color: var(--brand);
  font: inherit;
  cursor: pointer;
}
.chapter-reader-nav button:hover:not(:disabled) {
  background: #d1e0eb;
}
.chapter-reader-nav button:disabled {
  border-color: var(--line);
  background: var(--soft);
  color: var(--muted);
  cursor: not-allowed;
}
.market-inquiry {
  max-height: 65vh;
  overflow: auto;
  padding: 0 4px;
}
.market-inquiry label {
  display: grid;
  gap: 8px;
  margin: 20px 0;
  font-size: 15px;
}
.market-inquiry :is(input, select, textarea) {
  padding: 12px;
  border: 1px solid var(--line-2);
  border-radius: 4px;
  width: 100%;
  font: inherit;
  background: #fff;
}
.inquiry-work {
  font-size: 20px;
  color: var(--brand);
}
.copyright-note {
  background: var(--goldsoft);
  padding: 14px;
  line-height: 1.8;
}
.inquiry-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 12px 0;
}
.market-error {
  color: var(--red);
}
@media (max-width: 680px) {
  .market-detail {
    grid-template-columns: 1fr;
    gap: 20px;
  }
  .market-detail aside .market-cover {
    width: 150px;
    float: left;
    margin-right: 20px;
  }
  .market-detail aside {
    display: flow-root;
  }
  .market-detail h2 {
    font-size: 27px;
  }
  .chapter-heading {
    display: block;
  }
}
</style>
