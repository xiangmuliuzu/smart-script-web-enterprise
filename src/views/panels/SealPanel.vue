<template>
  <div class="seal-panel">
    <Teleport :to="filterTarget || 'body'" :disabled="!filterTarget"><div class="filter-bar">
      <select v-model="reviewStatus" class="filter-select" aria-label="印章审核状态">
        <option value="">全部审核状态</option>
        <option value="pending">审核中</option>
        <option value="approved">审核通过</option>
        <option value="rejected">审核驳回</option>
      </select>
      <input v-model="keyword" class="filter-input" type="search" aria-label="搜索印章" placeholder="搜索印章名称 / 编号">
    </div></Teleport>
    <Teleport :to="actionTarget || 'body'" :disabled="!actionTarget">
      <div class="seal-actions" :class="{ 'seal-actions-header': actionTarget }">
        <button class="btn sm brand" type="button" :disabled="busy" @click="openCreate">上传印章</button>
      </div>
    </Teleport>

    <TradeRecordPager v-model:page="pageNum" :page-size="pageSize" :total="filteredSeals.length" label="印章" compact
                      :pending="pending" :error="loadError" :retry="load" :empty-text="seals.length ? '没有符合筛选条件的印章' : '暂无印章'">
    <div
      v-for="item in pageSeals"
      :key="item.sealId"
      class="seal-card"
      @click="openDetail(item.sealId)"
    >
      <div class="seal-cover">
        <img v-if="item.sealImageUrl" :src="srcOf(item.sealImageUrl)" alt="印章预览" loading="lazy" decoding="async" @error="onImgError($event, item.sealImageUrl)" />
        <span v-else class="glyph">印</span>
      </div>
      <div class="seal-body">
        <div class="seal-top">
          <b>{{ item.sealName || '未命名印章' }}</b>
          <span class="status-tag" :class="'tone-' + reviewTone(item.reviewStatus)">{{ reviewStatusLabel(item.reviewStatus) }}</span>
          <span class="mine-role cost">{{ sealStatusLabel(item.sealStatus) }}</span>
        </div>
        <p class="seal-meta">印章编号：#{{ item.sealId }}</p>
        <p class="seal-meta">申请时间：{{ dateText(item.createTime) }}</p>
        <p v-if="item.reviewTime" class="seal-meta">审核时间：{{ dateText(item.reviewTime) }}</p>
        <p v-if="item.reviewStatus === 'rejected' && item.rejectReason" class="seal-meta reject">驳回原因：{{ item.rejectReason }}</p>
        <div class="seal-foot">
          <div class="foot-actions">
            <button class="btn sm quiet" type="button" @click.stop="openDetail(item.sealId)">查看详情</button>
            <button class="btn sm ghost" type="button" :disabled="busy" @click.stop="startEdit(item)">编辑</button>
            <button v-if="canEnable(item)" class="btn sm brand" type="button" :disabled="busy" @click.stop="confirmSealStatus(item, true)">启用</button>
            <button v-if="canDisable(item)" class="btn sm ghost" type="button" :disabled="busy" @click.stop="confirmSealStatus(item, false)">停用</button>
          </div>
        </div>
      </div>
    </div>

    </TradeRecordPager>

    <PortalLayer v-model="formVisible" :title="editingId ? '编辑印章' : '上传印章'" modal big :before-close="closeForm">
      <form class="edit-wrap" @submit.prevent="submitForm">
        <div class="edit-row">
          <label class="edit-label">印章名称</label>
          <input v-model="form.sealName" class="edit-input" maxlength="50" placeholder="例如：企业公章" required :disabled="formBusy" @input="formDirty = true" />
        </div>
        <div class="edit-row">
          <label class="edit-label">印章图片（必填，PNG / JPG，≤ 5 MB）</label>
          <label class="drop upload-control seal-drop" :class="{ done: !!form.sealImageUrl || !!localSealPreview }">
            <input type="file" accept="image/png,image/jpeg" :disabled="formBusy" @change="onSealImage($event.target.files[0]); $event.target.value = ''" />
            <span>{{ form.sealImageUrl || localSealPreview ? '已选择印章图片，点击可更换' : '点击上传印章图片' }}</span>
          </label>
          <img v-if="formSealPreview" class="seal-preview" :src="formSealPreview" alt="印章预览" @error="onImgError($event, form.sealImageUrl)" />
        </div>
        <div class="edit-row">
          <label class="edit-label">审核材料（选填）</label>
          <label class="drop upload-control seal-drop">
            <input type="file" accept="image/png,image/jpeg,.pdf,.doc,.docx,.txt" multiple :disabled="formBusy" @change="onMaterials($event.target.files); $event.target.value = ''" />
            <span>{{ formBusy && uploadingMaterial ? '正在上传材料…' : '可上传企业资质 / 授权相关材料' }}</span>
          </label>
          <ul v-if="form.materials.length" class="material-list">
            <li v-for="(item, index) in form.materials" :key="item.url + index">
              <button type="button" class="text-button material-name" :title="item.name" @click="openPreview(item.url, item.name)">{{ item.name }}</button>
              <button type="button" class="btn sm ghost" :disabled="formBusy" @click="form.materials.splice(index, 1); formDirty = true">移除</button>
            </li>
          </ul>
        </div>
        <p class="cost edit-note">提交后由平台审核；编辑已通过的印章会重新进入审核。启用中的印章需先停用再编辑。</p>
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <div class="edit-actions">
          <button class="btn ghost sm" type="button" :disabled="formBusy" @click="closeForm(() => { formVisible = false })">取消</button>
          <button class="btn sm brand" type="submit" :disabled="formBusy">{{ formBusy ? '提交中…' : (editingId ? '保存并重新提交审核' : '提交审核') }}</button>
        </div>
      </form>
    </PortalLayer>

    <PortalLayer v-model="detailVisible" title="印章详情" class="seal-detail-dialog" modal big>
      <LoadState :pending="detailPending" :error="detailError" :retry="() => openDetail(detailId)" />
      <template v-if="detailReady">
        <div class="seal-detail-hero">
          <button v-if="detail.sealImageUrl" type="button" class="seal-detail-image" @click="openPreview(detail.sealImageUrl, detail.sealName || '印章图片')">
            <img :src="srcOf(detail.sealImageUrl)" alt="印章" @error="onImgError($event, detail.sealImageUrl)" />
          </button>
          <div v-else class="seal-detail-image empty"><span class="glyph">印</span></div>
          <div>
            <h3>{{ detail.sealName || '未命名印章' }}</h3>
            <p>
              <span class="status-tag" :class="'tone-' + reviewTone(detail.reviewStatus)">{{ reviewStatusLabel(detail.reviewStatus) }}</span>
              <span class="status-tag" :class="'tone-' + sealTone(detail.sealStatus)">{{ sealStatusLabel(detail.sealStatus) }}</span>
            </p>
            <p class="seal-meta">申请编号 #{{ detail.sealId }} · {{ dateText(detail.createTime) }}</p>
            <p v-if="detail.reviewTime" class="seal-meta">审核时间 {{ dateText(detail.reviewTime) }}</p>
          </div>
        </div>
        <p v-if="detail.reviewStatus === 'rejected' && detail.rejectReason" class="detail-reject">驳回原因：{{ detail.rejectReason }}</p>
        <h3 class="section-head">审核材料</h3>
        <ul v-if="detailMaterials.length" class="material-list">
          <li v-for="(item, index) in detailMaterials" :key="item.url + index">
            <span class="material-name" :title="item.name">{{ item.name }}</span>
            <div class="material-actions">
              <button type="button" class="text-button" @click="openPreview(item.url, item.name)">在线预览</button>
              <button type="button" class="text-button" @click="downloadMaterial(item.url, item.name)">下载</button>
            </div>
          </li>
        </ul>
        <p v-else class="seal-meta">暂无审核材料</p>
        <h3 class="section-head">操作记录</h3>
        <ul v-if="detail.logs?.length" class="seal-logs">
          <li v-for="log in detail.logs" :key="log.logId">
            <span>{{ operationTypeLabel(log.operationType) }}</span>
            <span class="seal-meta">{{ log.operatorName || '系统' }} · {{ dateText(log.createTime) }}{{ log.reason ? ' · ' + log.reason : '' }}</span>
          </li>
        </ul>
        <p v-else class="seal-meta">暂无操作记录</p>
      </template>
      <template v-if="detailReady" #footer>
        <div class="edit-actions">
          <button v-if="canEnable(detail)" class="btn sm brand" type="button" :disabled="busy" @click="confirmSealStatus(detail, true)">启用</button>
          <button v-if="canDisable(detail)" class="btn sm ghost" type="button" :disabled="busy" @click="confirmSealStatus(detail, false)">停用</button>
          <button class="btn sm brand" type="button" :disabled="busy" @click="startEdit(detail)">编辑印章</button>
          <button class="btn sm ghost" type="button" :disabled="busy" @click="doDelete">删除</button>
        </div>
      </template>
    </PortalLayer>

    <PortalLayer v-model="previewVisible" :title="previewTitle" modal big>
      <div v-loading="previewLoading" class="preview-wrap">
        <div v-if="previewError" class="load-state">
          <p>{{ previewError }}</p>
          <div class="foot-actions" style="justify-content:center;margin-top:10px">
            <button class="btn sm brand" type="button" @click="retryPreview">重试</button>
            <button class="btn sm ghost" type="button" @click="downloadMaterial(previewRaw, previewTitle)">下载文件</button>
          </div>
        </div>
        <div v-else-if="previewKind === 'image'" class="preview-frame">
          <img :src="previewSrc" alt="预览" @error="previewError = '图片加载失败，请尝试下载查看'" @load="previewLoading = false" />
        </div>
        <iframe v-else-if="previewKind === 'pdf'" class="preview-frame pdf" :src="previewSrc" title="PDF 预览" @load="previewLoading = false" />
        <pre v-else-if="previewKind === 'text'" class="preview-text">{{ previewText }}</pre>
        <div v-else class="load-state">
          <p>{{ previewKind === 'office' ? 'Word / Excel 等 Office 文档暂不支持在线预览，请下载后用本地软件打开。' : '该文件格式暂不支持在线预览，请下载后查看。' }}</p>
          <button class="btn sm brand" type="button" style="margin-top:10px" @click="downloadMaterial(previewRaw, previewTitle)">下载文件</button>
        </div>
      </div>
    </PortalLayer>
  </div>
</template>

<script setup>
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import PortalLayer from '../../components/PortalLayer.vue'
import LoadState from '../../components/LoadState.vue'
import TradeRecordPager from '../../components/TradeRecordPager.vue'
import { useWorkPageSize } from '../../utils/workPageSize.js'
import { usePortal } from '../../utils/portal.js'
import { dateText, mediaUrl } from '../../utils/enterprise.js'
import {
  reviewStatusLabel, sealStatusLabel, operationTypeLabel, reviewTone, sealTone,
  canDisable, canEnable, needsDisableBeforeEdit, materialItems, joinMaterialUrls, materialKind, fileNameFromUrl,
  validateFile, decodeTextBuffer
} from '../../utils/seal.js'

const { api, handleError } = usePortal()
defineProps({ filterTarget: Object, actionTarget: Object })
const seals = ref([])
const pending = ref(false)
const loadError = ref('')
const busy = ref(false)
const reviewStatus = ref('')
const keyword = ref('')
const pageNum = ref(1)
const pageSize = useWorkPageSize(2)

const filteredSeals = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  return seals.value.filter(item => {
    if (reviewStatus.value && item.reviewStatus !== reviewStatus.value) return false
    if (!key) return true
    const name = (item.sealName || '').toLowerCase()
    const idText = String(item.sealId || '')
    return name.includes(key) || idText.includes(key)
  })
})
const pageSeals = computed(() => filteredSeals.value.slice((pageNum.value - 1) * pageSize.value, pageNum.value * pageSize.value))
watch([keyword, reviewStatus, pageSize], () => { pageNum.value = 1 })
watch(() => filteredSeals.value.length, total => { pageNum.value = Math.min(pageNum.value, Math.max(1, Math.ceil(total / pageSize.value))) })

const formVisible = ref(false)
const editingId = ref(null)
const form = reactive({ sealName: '', sealImageUrl: '', materials: [] })
const formError = ref('')
const formBusy = ref(false)
const uploadingMaterial = ref(false)
const formDirty = ref(false)
const localSealPreview = ref('')

const detailVisible = ref(false)
const detailId = ref(null)
const detail = ref(null)
const detailPending = ref(false)
const detailError = ref('')
const detailReady = computed(() => Boolean(detail.value) && !detailPending.value && !detailError.value)
const detailMaterials = computed(() => materialItems(detail.value?.materialUrls))

const previewVisible = ref(false)
const previewTitle = ref('材料预览')
const previewRaw = ref('')
const previewText = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const previewSrc = computed(() => mediaUrl(previewRaw.value))
const previewKind = computed(() => materialKind(previewRaw.value))
const formSealPreview = computed(() => localSealPreview.value || (form.sealImageUrl ? mediaUrl(form.sealImageUrl) : ''))

function srcOf(raw) { return mediaUrl(raw) }

function onImgError(event, raw) {
  const img = event?.target
  if (!img || img.dataset.fallback === '1') return
  const primary = mediaUrl(raw)
  const mediaIndex = String(raw || '').indexOf('/profile/')
  const bare = mediaIndex >= 0 ? String(raw).slice(mediaIndex) : (String(raw || '').startsWith('/profile/') ? String(raw) : '')
  if (!bare || bare === primary || img.src.endsWith(bare)) return
  img.dataset.fallback = '1'
  img.src = bare
}

function clearLocalPreview() {
  if (localSealPreview.value) {
    URL.revokeObjectURL(localSealPreview.value)
    localSealPreview.value = ''
  }
}

async function openPreview(url, title) {
  if (!url) return
  previewRaw.value = url
  previewTitle.value = title || '材料预览'
  previewText.value = ''
  previewError.value = ''
  previewLoading.value = true
  previewVisible.value = true
  const kind = materialKind(url)
  if (kind === 'text') {
    try {
      const response = await fetch(mediaUrl(url))
      if (!response.ok) throw new Error('文本加载失败，请稍后再试')
      const contentType = response.headers.get('content-type') || ''
      const buffer = await response.arrayBuffer()
      if (contentType.includes('application/json')) {
        const jsonText = new TextDecoder('utf-8').decode(buffer)
        if (jsonText.includes('"code"')) throw new Error('材料暂时无法访问，请稍后重试')
      }
      previewText.value = decodeTextBuffer(buffer)
      previewError.value = ''
    } catch (failure) {
      previewError.value = failure.message || '文本加载失败'
    } finally {
      previewLoading.value = false
    }
    return
  }
  if (kind === 'image' || kind === 'pdf') return
  previewLoading.value = false
}

function retryPreview() {
  openPreview(previewRaw.value, previewTitle.value)
}

async function downloadMaterial(url, name) {
  if (!url) return
  try {
    const response = await fetch(mediaUrl(url))
    if (!response.ok) throw new Error('下载失败，请稍后再试')
    const contentType = response.headers.get('content-type') || ''
    const buffer = await response.arrayBuffer()
    if (contentType.includes('application/json') || (buffer.byteLength < 200 && new TextDecoder('utf-8').decode(buffer).includes('"code"'))) {
      throw new Error('文件暂时无法下载，请稍后再试')
    }
    const blob = new Blob([buffer], { type: contentType || 'application/octet-stream' })
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = name || fileNameFromUrl(url) || 'material'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(objectUrl)
    ElMessage.success('已开始下载')
  } catch (failure) {
    ElMessage.error(failure.message || '下载失败')
  }
}

async function load({ silent = false } = {}) {
  if (!silent || !seals.value.length) pending.value = true
  loadError.value = ''
  try { seals.value = await api.value.listSeals() }
  catch (failure) { loadError.value = failure.message; await handleError(failure) }
  finally { pending.value = false }
}

function resetForm() {
  editingId.value = null
  form.sealName = ''
  form.sealImageUrl = ''
  form.materials = []
  formError.value = ''
  formDirty.value = false
  clearLocalPreview()
}

function openCreate() {
  resetForm()
  formVisible.value = true
}

async function openDetail(sealId) {
  if (!sealId) return
  detailId.value = sealId
  detailVisible.value = true
  detailPending.value = true
  detailError.value = ''
  detail.value = null
  try {
    const result = await api.value.getSeal(sealId)
    if (!result) throw new Error('印章不存在或无权限访问')
    detail.value = result
  } catch (failure) {
    detailError.value = failure.message
    await handleError(failure)
  } finally {
    detailPending.value = false
  }
}

async function closeForm(done) {
  if (formBusy.value) return
  if (formDirty.value) {
    try { await ElMessageBox.confirm('还有未提交的内容，确定关闭？', '未保存的内容', { confirmButtonText: '关闭', cancelButtonText: '继续编辑' }) }
    catch { return }
  }
  resetForm()
  done()
}

async function onSealImage(file) {
  if (!file || formBusy.value) return
  formError.value = validateFile(file, ['png', 'jpg', 'jpeg'], 5)
  if (formError.value) return
  clearLocalPreview()
  localSealPreview.value = URL.createObjectURL(file)
  formBusy.value = true
  try {
    const result = await api.value.upload(file, 'seal')
    if (!result?.url) throw new Error('印章图片上传失败，请重试')
    form.sealImageUrl = result.url
    formDirty.value = true
  } catch (failure) {
    formError.value = failure.message
    clearLocalPreview()
    await handleError(failure)
  } finally {
    formBusy.value = false
  }
}

async function onMaterials(fileList) {
  if (!fileList?.length || formBusy.value) return
  const files = [...fileList]
  for (const file of files) {
    const issue = validateFile(file, ['png', 'jpg', 'jpeg', 'pdf', 'doc', 'docx', 'txt'], 10)
    if (issue) { formError.value = issue; return }
  }
  formBusy.value = true
  uploadingMaterial.value = true
  formError.value = ''
  try {
    const baseCount = form.materials.length
    const uploaded = new Array(files.length)
    let cursor = 0
    let firstError = null
    async function worker() {
      while (cursor < files.length && !firstError) {
        const idx = cursor++
        const file = files[idx]
        try {
          const result = await api.value.upload(file, 'seal')
          if (!result?.url) throw new Error('材料上传失败，请重试')
          uploaded[idx] = {
            url: result.url,
            name: result.fileName || file.name || fileNameFromUrl(result.url) || `材料 ${baseCount + idx + 1}`
          }
        } catch (err) {
          if (!firstError) firstError = err
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, files.length) }, () => worker()))
    const succeeded = uploaded.filter(Boolean)
    if (succeeded.length) {
      form.materials.push(...succeeded)
      formDirty.value = true
    }
    if (firstError) throw firstError
  } catch (failure) {
    formError.value = failure.message
    await handleError(failure)
  } finally {
    uploadingMaterial.value = false
    formBusy.value = false
  }
}

async function submitForm() {
  if (formBusy.value) return
  formError.value = ''
  if (!form.sealName.trim()) { formError.value = '请填写印章名称'; return }
  if (!form.sealImageUrl) { formError.value = '请上传印章图片'; return }
  formBusy.value = true
  try {
    const payload = {
      sealName: form.sealName.trim(),
      sealImageUrl: form.sealImageUrl,
      materialUrls: joinMaterialUrls(form.materials)
    }
    if (editingId.value) await api.value.updateSeal(editingId.value, payload)
    else await api.value.createSeal(payload)
    ElMessage.success(editingId.value ? '已保存，请等待重新审核' : '提交成功，请等待审核')
    formDirty.value = false
    formVisible.value = false
    resetForm()
    await load()
    if (detailVisible.value && detail.value?.sealId) await openDetail(detail.value.sealId)
  } catch (failure) {
    formError.value = failure.message
    await handleError(failure)
  } finally {
    formBusy.value = false
  }
}

async function startEdit(seal) {
  if (!seal || busy.value) return
  if (needsDisableBeforeEdit(seal)) {
    try {
      await ElMessageBox.confirm('启用中的印章需先停用才能编辑，是否现在停用并继续编辑？', '编辑印章', { confirmButtonText: '停用并编辑', cancelButtonText: '取消', type: 'warning' })
    } catch { return }
    if (!await updateSealStatus(seal.sealId, false)) return
  }
  clearLocalPreview()
  editingId.value = seal.sealId
  form.sealName = seal.sealName || ''
  form.sealImageUrl = seal.sealImageUrl || ''
  form.materials = materialItems(seal.materialUrls)
  formError.value = ''
  formDirty.value = false
  formVisible.value = true
}

async function updateSealStatus(sealId, enabled) {
  if (busy.value) return false
  busy.value = true
  try {
    if (enabled) await api.value.enableSeal(sealId)
    else await api.value.disableSeal(sealId)
    ElMessage.success(enabled ? '印章已启用' : '印章已停用')
    await load()
    if (detailVisible.value && detail.value?.sealId === sealId) await openDetail(sealId)
    return true
  } catch (failure) {
    await handleError(failure)
    return false
  } finally {
    busy.value = false
  }
}

async function confirmSealStatus(seal, enabled) {
  if (busy.value) return
  const action = enabled ? '启用' : '停用'
  const message = enabled ? '启用后该印章可用于签署合同，确定启用？' : '停用后该印章将无法用于签署，确定停用？'
  try {
    await ElMessageBox.confirm(message, action + '印章', { confirmButtonText: action, cancelButtonText: '取消', type: 'warning' })
  } catch { return }
  await updateSealStatus(seal.sealId, enabled)
}

async function doDelete() {
  if (!detail.value || busy.value) return
  try {
    await ElMessageBox.confirm('删除后不可恢复，确定删除该印章？', '删除印章', { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' })
  } catch { return }
  busy.value = true
  try {
    await api.value.deleteSeal(detail.value.sealId)
    ElMessage.success('印章已删除')
    detailVisible.value = false
    detail.value = null
    await load()
  } catch (failure) {
    await handleError(failure)
  } finally {
    busy.value = false
  }
}

let deactivated = false
onMounted(load)
onDeactivated(() => { deactivated = true })
onActivated(() => { if (deactivated) { deactivated = false; load({ silent: true }) } })
onUnmounted(clearLocalPreview)
</script>

<style scoped>
/* 对齐合同栏：右侧抽屉内容区 + 统一筛选项高度；主色用头像同色 --brand */
.seal-panel { max-width: 100%; }
.seal-actions { display: flex; justify-content: flex-end; margin-bottom: 12px; }
.seal-actions-header { margin-bottom: 0; }
.seal-actions-header .btn.sm { height: var(--page-action-height, 34px); white-space: nowrap; }

.filter-bar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.filter-select,
.filter-input {
  box-sizing: border-box;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line-2);
  border-radius: 4px;
  font-size: 13px;
  line-height: 30px;
  background: #fff;
  vertical-align: middle;
}
.filter-select { min-width: 132px }
.filter-input { width: 200px }
.seal-card { display: flex; gap: 12px; border: 1px solid var(--line); border-radius: var(--card-radius); padding: 12px; margin-bottom: 10px; background: #fff; transition: box-shadow .15s; cursor: pointer }
.seal-card:hover { box-shadow: 0 1px 4px rgb(31 58 81 / 8%) }

.seal-cover {
  width: 88px; height: 88px; flex-shrink: 0; align-self: flex-start;
  border-radius: 4px; overflow: hidden;
  background: linear-gradient(160deg, #eaf2f8 0%, #d1e0eb 100%);
  display: grid; place-items: center; border: 1px solid var(--line);
}
.seal-cover img { width: 100%; height: 100%; object-fit: contain; background: #fff }
.seal-cover .glyph { font-size: 28px; color: rgb(31 58 81 / 18%); font-weight: 600 }

.seal-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px }
.seal-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap }
.seal-top b { font-size: 14px }
.mine-role { font-size: 12px }
.seal-meta { font-size: 12.5px; color: var(--ink-2); margin: 0; overflow-wrap: anywhere }
.seal-meta.reject { color: var(--red) }
.seal-foot { display: flex; align-items: center; justify-content: flex-end; margin-top: auto; padding-top: 6px }
.foot-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap }
@media (max-width: 480px) {
  .seal-card { gap: 8px; padding: 10px }
  .seal-card .seal-cover { width: 56px; height: 56px }
  .seal-foot .foot-actions { gap: 6px }
  .seal-foot .btn.sm { padding-inline: 8px; white-space: nowrap }
}

.status-tag { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 12px; font-weight: 500 }
.tone-wait { background: var(--goldsoft); color: var(--gold) }
.tone-ok { background: var(--bluesoft); color: var(--blue) }
.tone-bad { background: var(--redsoft); color: var(--red) }
.tone-off { background: var(--soft); color: var(--muted) }

.load-state { padding: 24px 0; text-align: center; color: var(--muted); font-size: 13px }

.btn { border-radius: 4px; cursor: pointer }
.btn.sm { padding: 4px 12px; font-size: 13px; height: 32px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center }
.btn.quiet { background: var(--soft); border: 1px solid var(--line); color: var(--ink-2) }
.btn.ghost { background: #fff; border: 1px solid var(--line-2); color: var(--ink-2) }
/* 主按钮：与顶栏头像圆标同色 var(--brand) */
.btn.brand,
.btn.sm.brand {
  background: var(--brand, #244e6b);
  border: 1px solid var(--brand, #244e6b);
  color: #fff;
}
.btn.brand:hover:not(:disabled),
.btn.sm.brand:hover:not(:disabled) {
  background: var(--brand2, #52758d);
  border-color: var(--brand2, #52758d);
}
.btn.brand:disabled { opacity: .55; cursor: not-allowed }

.edit-wrap { display: flex; flex-direction: column; gap: 12px; min-height: 200px }
.edit-row { display: flex; flex-direction: column; gap: 6px }
.edit-label { font-size: 13px; color: var(--ink-2) }
.edit-input {
  width: 100%; box-sizing: border-box; height: 32px; padding: 0 10px;
  border: 1px solid var(--line-2); border-radius: 4px; font-size: 13px; outline: none;
}
.edit-input:focus { border-color: var(--brand, #244e6b); box-shadow: 0 0 0 2px rgb(36 78 107 / 12%) }
.edit-note { font-size: 12px; margin: 0 }
.edit-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px }
.form-error { margin: 0; color: var(--red); font-size: 13px }

.seal-drop {
  display: block; width: 100%; box-sizing: border-box; min-height: 84px; padding: 22px 16px;
  text-align: center; background: #f5f5f5; border: 1px dashed var(--line-2);
  border-radius: 6px; color: var(--ink-2); line-height: 1.5; cursor: pointer; position: relative;
}
.seal-drop.done { border-style: solid; border-color: var(--brand, #244e6b); background: var(--brandsoft, #eaf2f8); color: var(--brand, #244e6b) }
.seal-preview { width: 120px; height: 120px; object-fit: contain; border: 1px solid var(--line); border-radius: 4px; background: #fff }

.seal-detail-hero { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px; align-items: center; margin-bottom: 12px }
.seal-detail-image { width: clamp(72px, 22vw, 140px); aspect-ratio: 1; padding: 0; border: 1px solid var(--line); border-radius: 8px; background: var(--soft); overflow: hidden; cursor: zoom-in }
.seal-detail-image.empty { display: grid; place-items: center; color: var(--muted); font-size: 22px; cursor: default }
.seal-detail-image img { width: 100%; height: 100%; object-fit: contain; display: block }
.seal-detail-hero h3 { margin: 0 0 8px; overflow-wrap: anywhere }
.seal-detail-hero .status-tag { margin-right: 6px }
.detail-reject { padding: 8px 12px; border-left: 2px solid var(--red); background: var(--redsoft); color: var(--red); overflow-wrap: anywhere }
.section-head { margin: 18px 0 10px; padding-bottom: 6px; border-bottom: 1px solid var(--line); font-size: 14px }
.seal-logs { margin: 0; padding: 0; list-style: none }
.seal-logs li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; padding: 10px 0; border-bottom: 1px solid var(--line) }
:global(.portal-modal.seal-detail-dialog) { height: auto }
:global(.portal-modal.seal-detail-dialog .el-dialog__body) { flex: 0 1 auto; padding-bottom: 18px }
:global(.portal-modal.seal-detail-dialog .el-dialog__footer) { flex: none; padding: 8px 26px 20px }
.material-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px }
.material-list li {
  display: flex; justify-content: space-between; align-items: center; gap: 8px;
  padding: 8px 10px; background: #f5f5f5; border: 1px solid var(--line); border-radius: 6px;
}
.material-name { color: var(--ink); min-width: 0; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left }
.material-actions { display: flex; flex: none; gap: 12px; align-items: center }
.text-button { border: 0; background: none; color: var(--brand2, #52758d); cursor: pointer; padding: 0; font: inherit }
.text-button:hover { color: var(--brand, #244e6b) }

.preview-wrap { min-height: 200px }
.preview-frame { display: grid; place-items: center; min-height: 360px; background: #f5f5f5; border-radius: 6px; padding: 12px }
.preview-frame img { max-width: 100%; max-height: 70vh; object-fit: contain }
.preview-frame.pdf { width: 100%; height: 70vh; border: 0; background: #fff; padding: 0 }
.preview-text { max-height: 70vh; overflow: auto; padding: 16px; background: #f5f5f5; border-radius: 6px; white-space: pre-wrap; word-break: break-word }
</style>
