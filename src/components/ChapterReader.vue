<template>
  <div id="chapter-preview-modal-final" class="chapter-modal-bg" :data-open="open" :data-index="index">
    <div class="chapter-modal chapter-reader-modal" role="dialog" aria-modal="true" aria-labelledby="chapter-preview-title">
      <header class="chapter-reader-head">
        <div class="chapter-reader-kicker">{{ fullAccess ? '章节阅读' : '章节试读' }}</div>
        <div class="chapter-reader-title-row">
          <div>
            <h3 id="chapter-preview-title">{{ title }}</h3>
          </div>
          <button type="button" class="chapter-reader-close" aria-label="关闭章节" @click="$emit('close')">×</button>
        </div>
        <div class="chapter-reader-meta">
          <span>《{{ workTitle }}》</span>
          <span v-if="author">作者 {{ author }}</span>
        </div>
      </header>
      <div class="chapter-reader-progress">
        <span :style="{ width: progressWidth }"></span>
      </div>
      <div ref="contentBox" class="chapter-reader-content" @scroll="onScroll">
        <LoadState v-if="pending || error" :pending="pending" :error="error" :retry="load" />
        <template v-else>
          <p class="chapter-lead">{{ title }}</p>
          <!-- 正文按后端返回的纯文本分段渲染，未开放时不显示占位正文。 -->
          <p v-for="(line, i) in paragraphs" :key="i">{{ line }}</p>
          <p v-if="!paragraphs.length" class="rights-note">该章节暂无正文内容。</p>
          <div v-if="!fullAccess" class="chapter-note">当前仅展示开放试读的章节内容。</div>
        </template>
      </div>
      <footer class="chapter-reader-foot">
        <small>目录 {{ index + 1 }} / {{ total }}{{ fullAccess ? '' : ' · 试读' }}</small>
        <div>
          <button type="button" class="btn ghost small" :disabled="index <= 0" @click="$emit('step', index - 1)">上一章</button>
          <button type="button" class="btn light small" :disabled="index >= total - 1" @click="$emit('step', index + 1)">下一章</button>
        </div>
      </footer>
    </div>
  </div>
</template>
<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import LoadState from './LoadState.vue'
import { usePortal } from '../utils/portal.js'
import { applyScrollRatio, loadReadPosition, saveReadPosition, scrollRatioOf } from '../utils/readPosition.js'

const props = defineProps({
  open: Boolean, index: { type: Number, default: 0 }, total: { type: Number, default: 1 },
  chapterId: { type: [Number, String], default: null }, title: { type: String, default: '' },
  workTitle: { type: String, default: '' }, author: { type: String, default: '' }, fullAccess: Boolean
})
defineEmits(['close', 'step'])
const { api, handleError } = usePortal()
const pending = ref(false)
const error = ref('')
const content = ref('')
let readRun = 0
const paragraphs = computed(() => String(content.value || '').split(/\n+/).map(line => line.trim()).filter(Boolean))
const progressWidth = computed(() => Math.round(((props.index + 1) / Math.max(props.total, 1)) * 100) + '%')

/* 阅读位置记忆：滚动时（节流）与切章/关窗时按比例存下当前章位置，
   正文渲染完成后恢复，让关窗重开或切回本章时回到上次读到的地方。 */
const contentBox = ref(null)
let lastSaveAt = 0
function savePosition(chapterId = props.chapterId, force = false) {
  const now = Date.now()
  if (!force && now - lastSaveAt < 150) return
  lastSaveAt = now
  saveReadPosition(chapterId, scrollRatioOf(contentBox.value))
}
function onScroll() { savePosition() }
function restorePosition() {
  const chapterId = props.chapterId
  nextTick(() => {
    const apply = () => applyScrollRatio(contentBox.value, loadReadPosition(chapterId))
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply)
    else apply()
  })
}
async function load() {
  const run = ++readRun
  content.value = ''
  if (!props.chapterId) return
  pending.value = true
  error.value = ''
  try {
    const result = await api.value.getChapter(props.chapterId)
    if (run !== readRun) return
    if (result?.readable === false) error.value = '当前账号无法阅读此章节。'
    else content.value = result?.content || ''
  } catch (failure) {
    if (run === readRun && !handleError(failure, { silent: true })) error.value = failure.message || '章节加载失败，请重试。'
  } finally {
    if (run === readRun) {
      pending.value = false
      if (content.value) restorePosition()
    }
  }
}
watch(() => [props.open, props.chapterId], ([open, chapterId], old) => {
  // 切章/关窗前先把旧章位置强制存下（old 为 undefined 时是首次挂载，无可存）。
  if (old?.[0] && old[1] !== chapterId) savePosition(old[1], true)
  if (open) load()
  else {
    if (old?.[0]) savePosition(old[1], true)
    readRun++; content.value = ''
  }
}, { immediate: true })
</script>
