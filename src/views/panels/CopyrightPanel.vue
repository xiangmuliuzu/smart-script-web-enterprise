<template>
  <div class="copyright-shell">
    <div class="copyright-header">
      <PortalTabs v-model="tab" :items="tabs" drawer label="版权分类" />
      <div ref="filterTarget" class="copyright-filter-slot">
        <details v-if="tab === 'materials'" class="copyright-filters">
          <summary>筛选 / 搜索</summary>
          <div class="copyright-filter-fields">
            <input v-model="keyword" class="filter-input" type="search" aria-label="搜索版权材料" placeholder="搜索作品名 / 卖家 / 材料名称" @keyup.enter="reload">
          </div>
        </details>
      </div>
    </div>
    <div class="copyright-tab-body">
      <DeliveryPanel v-if="tab === 'delivery'" ref="deliveryRef" :filter-target="filterTarget" />
      <div v-else class="copyright-panel">
        <LoadState :pending="pending" :error="error" :retry="load" />
        <div v-if="!pending && !error && !rows.length" class="load-state">
          <p>暂无版权材料</p>
          <p class="cost empty-hint">仅展示确认收货后、且卖家交割时上传了版权证书的记录</p>
        </div>
        <div v-if="rows.length" class="copyright-grid">
          <div v-for="item in rows" :key="item.fileId" class="copyright-card">
            <div class="copyright-cover">
              <img v-if="item.workCover" :src="coverUrl(item.workCover)" alt="" />
              <span v-else class="glyph">{{ (item.workTitle || '版').slice(0, 1) }}</span>
            </div>
            <div class="copyright-body">
              <div class="copyright-top">
                <b>《{{ item.workTitle || '作品' }}》</b>
                <span class="mine-role cost">我是买方</span>
              </div>
              <p class="copyright-meta">卖家：{{ item.sellerName || '-' }}</p>
              <p class="copyright-meta">交割时间：{{ item.deliveryTime || '-' }}</p>
              <p class="copyright-meta">
                版权材料：
                <button type="button" class="link-name" @click="openPreview(item)">{{ item.fileName || '未命名材料' }}</button>
              </p>
              <div class="copyright-foot">
                <span class="cost">订单号：{{ item.orderNo || '#' + item.orderId }}</span>
                <div class="foot-actions">
                  <button class="btn sm quiet" type="button" @click="openPreview(item)">查看详情</button>
                  <a class="btn sm ghost" :href="mediaUrl(item.fileUrl)" :download="item.fileName || 'copyright'" target="_blank" rel="noopener" @click="onDownloadClick(item, $event)">下载</a>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div v-if="total > PAGE_SIZE" class="pagination-bar">
          <button class="btn sm ghost" type="button" :disabled="pageNum <= 1" @click="pageNum--; load()">上一页</button>
          <span class="cost">第 {{ pageNum }} 页 / 共 {{ Math.ceil(total / PAGE_SIZE) }} 页</span>
          <button class="btn sm ghost" type="button" :disabled="pageNum * PAGE_SIZE >= total" @click="pageNum++; load()">下一页</button>
        </div>

        <PortalLayer v-model="previewVisible" :title="previewTitle" modal big>
          <div v-loading="previewLoading" class="preview-wrap">
            <template v-if="previewItem">
              <div class="preview-meta">
                <p>作品：《{{ previewItem.workTitle || '-' }}》 · 卖家：{{ previewItem.sellerName || '-' }}</p>
                <p>交割时间：{{ previewItem.deliveryTime || '-' }} · 材料：{{ previewItem.fileName || '-' }}</p>
              </div>
              <iframe v-if="previewKind === 'pdf'" class="preview-frame" :src="previewSrc" title="版权材料预览" />
              <img v-else-if="previewKind === 'image'" class="preview-image" :src="previewSrc" :alt="previewItem.fileName || '版权材料'" />
              <div v-else class="load-state">
                <p>该文件类型暂不支持在线预览，请下载后查看</p>
                <a class="btn sm brand" :href="previewSrc" :download="previewItem.fileName || 'copyright'" target="_blank" rel="noopener">下载到本地</a>
              </div>
              <div v-if="previewKind === 'pdf' || previewKind === 'image'" class="preview-actions">
                <a class="btn sm ghost" :href="previewSrc" :download="previewItem.fileName || 'copyright'" target="_blank" rel="noopener">下载到本地</a>
              </div>
            </template>
            <div v-else class="load-state"><p>{{ previewLoading ? '加载中…' : '版权内容不可用' }}</p></div>
          </div>
        </PortalLayer>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import PortalLayer from '../../components/PortalLayer.vue'
import PortalTabs from '../../components/PortalTabs.vue'
import LoadState from '../../components/LoadState.vue'
import DeliveryPanel from './DeliveryPanel.vue'
import { usePortal } from '../../utils/portal.js'
import { asList, avatarUrl, mediaUrl } from '../../utils/enterprise.js'

const { api, handleError } = usePortal()

const tabs = [
  { value: 'delivery', label: '版权交割' },
  { value: 'materials', label: '版权材料' }
]
const tab = ref('delivery')
const deliveryRef = ref(null)
const filterTarget = ref(null)

const PAGE_SIZE = 10
const rows = ref([])
const pending = ref(false)
const error = ref('')
const keyword = ref('')
const pageNum = ref(1)
const total = ref(0)

const previewVisible = ref(false)
const previewLoading = ref(false)
const previewItem = ref(null)
const previewTitle = ref('版权详情')
const previewSrc = ref('')
const previewKind = ref('other')

const coverUrl = raw => avatarUrl(raw) || raw

async function load() {
  pending.value = true
  error.value = ''
  try {
    const result = await api.value.listBuyerCopyrights({
      keyword: keyword.value.trim(),
      pageNum: pageNum.value,
      pageSize: PAGE_SIZE
    })
    rows.value = asList(result)
    total.value = Number(result?.total) || 0
  } catch (e) {
    error.value = e.message
    await handleError(e)
  } finally {
    pending.value = false
  }
}

function reload() {
  pageNum.value = 1
  load()
}

let keywordTimer = null
watch(keyword, () => {
  clearTimeout(keywordTimer)
  keywordTimer = setTimeout(reload, 300)
})

watch(tab, value => {
  if (value === 'materials' && !rows.value.length && !pending.value) load()
})

async function openPreview(item) {
  previewTitle.value = `版权详情 · ${item.fileName || '#' + item.fileId}`
  previewItem.value = null
  previewSrc.value = ''
  previewKind.value = 'other'
  previewVisible.value = true
  previewLoading.value = true
  try {
    const detail = await api.value.getBuyerCopyright(item.fileId)
    previewItem.value = detail || item
    previewSrc.value = mediaUrl(detail?.fileUrl || item.fileUrl)
    previewKind.value = detail?.previewKind || item.previewKind || 'other'
  } catch (e) {
    await handleError(e)
    previewVisible.value = false
  } finally {
    previewLoading.value = false
  }
}

function onDownloadClick(item, event) {
  if (!item?.fileUrl) {
    event.preventDefault()
    ElMessage.warning('暂无可下载的文件地址')
  }
}

defineExpose({
  refresh() {
    if (tab.value === 'delivery') deliveryRef.value?.refresh?.()
    else load()
  },
  openDeliveryByOrder(orderId) {
    tab.value = 'delivery'
    return deliveryRef.value?.openByOrder?.(orderId)
  }
})
</script>

<style scoped>
.copyright-shell { max-width: 100%; }
.copyright-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 1px solid var(--line); }
.copyright-header > .dtabs { min-width: 0; padding-inline: 0; border-bottom: 0; }
.copyright-filter-slot { position: relative; flex: none; }
.copyright-header :deep(.copyright-filters summary) { padding: 6px 0; color: var(--brand); font-size: 13px; white-space: nowrap; cursor: pointer; }
.copyright-header :deep(.copyright-filter-fields) {
  position: absolute;
  z-index: 8;
  inset: calc(100% + 6px) 0 auto auto;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: max-content;
  max-width: calc(100vw - 58px);
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
  background: var(--surface);
  box-shadow: 0 8px 20px rgb(31 58 81 / 12%);
}
.copyright-tab-body { padding-top: 12px; }
.copyright-panel { max-width: 100%; }
.filter-input {
  box-sizing: border-box;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r);
  font-size: 13px;
  line-height: 30px;
  background: #fff;
  width: min(300px, calc(100vw - 80px));
}
.copyright-card {
  display: flex;
  gap: 12px;
  border: 1px solid var(--line);
  border-radius: var(--card-radius);
  padding: 12px;
  background: color-mix(in srgb, #fff 60%, var(--goldsoft));
  transition: box-shadow .15s;
}
.copyright-card:hover { box-shadow: 0 1px 4px rgb(31 58 81 / 8%); }
.copyright-cover {
  width: clamp(60px, 29%, 108px);
  aspect-ratio: 3 / 4;
  flex-shrink: 0;
  align-self: flex-start;
  border-radius: var(--r);
  overflow: hidden;
  background: linear-gradient(160deg, #eaf2f8 0%, #d1e0eb 100%);
  display: grid;
  place-items: center;
  border: 1px solid var(--line);
}
.copyright-cover img { width: 100%; height: 100%; object-fit: cover; }
.copyright-cover .glyph { font-size: 32px; color: rgb(31 58 81 / 18%); font-weight: 600; }
.copyright-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; overflow-wrap: anywhere; }
.copyright-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.copyright-top b { font-size: 14px; }
.mine-role { font-size: 12px; }
.copyright-meta { font-size: 12.5px; color: var(--ink-2); margin: 0; }
.link-name {
  border: 0;
  background: none;
  padding: 0;
  color: var(--brand);
  cursor: pointer;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.copyright-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 6px;
  gap: 8px;
}
.copyright-foot .cost { font-size: 12px; color: var(--muted); }
.foot-actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.foot-actions a { text-decoration: none; }
.preview-wrap { min-height: 200px; display: flex; flex-direction: column; gap: 10px; }
.preview-meta { font-size: 12.5px; color: var(--ink-2); }
.preview-meta p { margin: 0 0 4px; }
.preview-frame {
  width: 100%;
  height: min(68vh, 720px);
  border: 0;
  display: block;
  background: #fff;
}
.preview-image {
  max-width: 100%;
  max-height: min(68vh, 720px);
  display: block;
  margin: 0 auto;
  border: 1px solid var(--line);
  border-radius: 4px;
}
.preview-actions { display: flex; justify-content: flex-end; }
.pagination-bar {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: 8px 0;
  margin-top: 4px;
}
.load-state { padding: 24px 0; text-align: center; color: var(--muted); font-size: 13px; }
.empty-hint { margin-top: 6px; font-size: 12px; }
.btn { border-radius: var(--r); cursor: pointer; }
.btn.sm { padding: 4px 12px; font-size: 13px; }
.btn.quiet { background: var(--soft); border: 1px solid var(--line); color: var(--ink-2); }
.btn.ghost { background: #fff; border: 1px solid var(--line-2); color: var(--ink-2); }
.btn.brand { background: var(--brand, #244e6b); border: 1px solid var(--brand, #244e6b); color: #fff; display: inline-flex; margin-top: 10px; }
</style>
