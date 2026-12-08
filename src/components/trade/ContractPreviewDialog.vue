<template>
  <PortalLayer :model-value="modelValue" :title="title" modal big @update:model-value="$emit('update:modelValue', $event)">
    <div v-loading="pending" class="contract-preview">
      <p v-if="error" class="preview-error">{{ error }}</p>
      <template v-else>
        <p v-if="missing" class="preview-warning">{{ missing }} 张签章/合同图片在服务器上已经取不到（历史文件未随存储迁移，不是链接过期），其余内容照常显示。</p>
        <div v-if="source === 'uploaded' && pages.length" class="preview-pages">
          <img v-for="(page, index) in pages" :key="index" class="preview-page" :src="mediaUrl(page)" alt="" />
        </div>
        <iframe v-else-if="content" class="contract-frame" :srcdoc="content" sandbox="allow-same-origin"></iframe>
        <div v-else class="preview-empty">{{ pending ? '合同加载中…' : '合同内容不可用' }}</div>
      </template>
    </div>
  </PortalLayer>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import PortalLayer from '../PortalLayer.vue'
import { usePortal } from '../../utils/portal.js'
import { contractHtml, countUnreachableContractImages, mediaUrl } from '../../utils/enterprise.js'

const props = defineProps({
  modelValue: Boolean,
  orderId: { type: [Number, String], default: null },
  contractNo: { type: String, default: '' }
})
defineEmits(['update:modelValue'])
const { api, handleError } = usePortal()

const pending = ref(false)
const error = ref('')
const content = ref('')
const source = ref('template')
const pages = ref([])
const missing = ref(0)
const loadedContractNo = ref('')
let run = 0

const title = computed(() => {
  const no = props.contractNo || loadedContractNo.value
  return no ? `合同预览 · ${no}` : '合同预览'
})

watch(() => [props.modelValue, props.orderId], ([open]) => { if (open) load() })

async function load() {
  const current = ++run
  pending.value = true
  error.value = ''
  content.value = ''
  source.value = 'template'
  pages.value = []
  missing.value = 0
  loadedContractNo.value = ''
  try {
    const detail = await api.value.getContractByOrder(props.orderId)
    if (current !== run) return
    loadedContractNo.value = detail?.contractNo || ''
    source.value = detail?.sourceType || 'template'
    pages.value = Array.isArray(detail?.pageImageUrls) ? detail.pageImageUrls : []
    content.value = contractHtml(detail?.content)
    missing.value = await countUnreachableContractImages(detail?.content, pages.value)
  } catch (failure) {
    if (current !== run) return
    error.value = failure?.message || '合同加载失败，请稍后重试'
    await handleError(failure)
  } finally {
    if (current === run) pending.value = false
  }
}
</script>

<style scoped>
.contract-preview { min-height: 200px }
.preview-error { margin: 0; color: var(--red); font-size: 13px }
.preview-warning { margin: 0 0 8px; font-size: 12px; color: var(--gold) }
.contract-frame { width: 100%; height: min(68vh, 720px); border: 0; display: block; background: #fff }
.preview-pages { display: flex; flex-direction: column; gap: 8px; max-height: min(68vh, 720px); overflow-y: auto }
.preview-page { width: 100%; display: block; border: 1px solid var(--line); border-radius: 4px }
.preview-empty { padding: 24px 0; text-align: center; color: var(--muted); font-size: 13px }
</style>
