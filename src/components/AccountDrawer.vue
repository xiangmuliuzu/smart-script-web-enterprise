<template>
  <PortalLayer v-model="visible" title="账号" size="min(560px, 96vw)" :before-close="beforeClose">
    <PortalTabs v-model="tab" :items="tabs" drawer label="账号功能" />
    <div class="panel-content account-content">
      <template v-if="tab === 'profile'">
        <LoadState :pending="profileLoading" :error="profileLoadError" :retry="loadProfile" />
        <template v-if="profile && !profileLoading && !profileLoadError">
          <div class="section-head">
            <h3>个人资料</h3>
            <button v-if="!editing" class="btn ghost small" type="button" :disabled="uploading || saving" @click="editing = true">修改</button>
          </div>
          <div class="account-card">
            <div class="avatar-row">
              <label class="profile-avatar avatar-picker" title="点击更换头像">
                <input type="file" accept="image/png,image/jpeg" aria-label="更换头像" :disabled="uploading || saving" @change="pickAvatar($event.target.files[0]); $event.target.value = ''">
                <img v-if="avatar && !avatarBroken" :src="avatar" alt="" @error="avatarBroken = true">
                <span v-else>{{ avatarText(profile.nickname) }}</span>
              </label>
              <b>{{ profile.nickname || '未设置昵称' }}</b>
            </div>
            <form v-if="editing" @submit.prevent="saveProfile">
              <label class="field">笔名 / 昵称<input v-model="profileForm.nickname" maxlength="30" required></label>
              <label class="field">个人简介<textarea v-model="profileForm.bio" maxlength="200" rows="2"></textarea></label>
              <p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p>
              <div class="profile-actions">
                <button class="btn small" :disabled="saving || uploading">{{ saving ? '处理中…' : '保存修改' }}</button>
                <button class="btn ghost small" type="button" :disabled="saving || uploading" @click="setProfile(profile)">取消</button>
              </div>
            </form>
            <template v-else>
              <p class="profile-bio">{{ profile.bio || '暂无个人简介' }}</p>
              <p v-if="specialties" class="account-hint">擅长题材：{{ specialties }}</p>
              <p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p>
            </template>
          </div>

          <div class="section-head">
            <h3>实名认证</h3><span class="account-hint">{{ realNameInfo.label }}</span>
          </div>
          <div class="account-card">
            <LoadState :pending="realNameLoading" :error="realNameError" :retry="loadRealName" />
            <template v-if="realName && !realNameLoading && !realNameError">
              <p class="account-note" :data-status="realName.status">{{ realName.rejectReason || realNameInfo.note }}</p>
              <p v-if="realName.status === 'APPROVED'" class="account-hint">姓名：{{ realName.realNameMasked || '—' }} · 证件号：{{ realName.idNumberMasked || '—' }}</p>
              <form v-if="['NOT_SUBMITTED', 'REJECTED'].includes(realName.status)" @submit.prevent="verify">
                <label class="field">真实姓名<input v-model="identity.realName" maxlength="30" autocomplete="off" required></label>
                <label class="field">身份证号<input v-model="identity.idNumber" maxlength="18" autocomplete="off" required></label>
                <label class="field">身份证正面（人像面）<input type="file" accept="image/jpeg,image/png,image/gif,image/bmp" required @change="identity.front = $event.target.files[0]"></label>
                <label class="field">身份证反面（国徽面）<input type="file" accept="image/jpeg,image/png,image/gif,image/bmp" required @change="identity.back = $event.target.files[0]"></label>
                <p v-if="identityError" class="form-error" role="alert">{{ identityError }}</p>
                <button class="btn small" :disabled="verifying">{{ verifying ? '提交中…' : '提交认证' }}</button>
              </form>
            </template>
          </div>

          <div class="section-head"><h3>账号安全</h3></div>
          <ul class="security-list">
            <li><div><b>登录密码</b><span>定期修改更安全</span></div><button class="btn ghost small" type="button" @click="passwordOpen = true">修改</button></li>
            <li><div><b>绑定手机</b><span>{{ profile.phoneMasked || '未绑定' }}</span></div><button class="btn ghost small" type="button" @click="phoneOpen = true">换绑</button></li>
            <li><div><b>登录设备</b><span>当前浏览器</span></div><button class="btn ghost small" type="button" disabled>管理</button></li>
          </ul>
        </template>
      </template>

      <template v-else>
        <div class="feedback-heading">
          <PortalTabs v-model="feedbackTab" :items="feedbackTabs" label="反馈分类" />
          <div class="feedback-help" :class="{ open: helpOpen }">
            <button type="button" :aria-expanded="helpOpen" @click="helpOpen = !helpOpen">处理须知</button>
            <div class="feedback-popover">
              <p>提交后 1–3 个工作日内处理，结果会通过站内消息通知你。</p>
              <p>版权、合同类问题：请查看相关交易或合同记录。</p>
              <p>账号被盗：请先修改密码并换绑手机。</p>
            </div>
          </div>
        </div>
        <form v-if="feedbackTab === 'submit'" class="account-card" @submit.prevent="submitFeedback">
          <label class="field">反馈类型
            <select v-model="feedbackForm.category"><option value="BUG">功能异常</option><option value="EXPERIENCE">体验建议</option><option value="COMPLAINT">内容违规举报</option><option value="OTHER">其他</option></select>
          </label>
          <label class="field">描述你遇到的问题或建议<textarea v-model="feedbackForm.content" placeholder="写点什么…" maxlength="2000" required></textarea></label>
          <label class="field">相关截图（选填）<input type="file" accept="image/*" disabled></label>
          <p class="account-hint">截图上传暂未开放，可在描述中补充说明。</p>
          <label class="field">联系方式（选填）<input v-model="feedbackForm.contact" placeholder="手机号或邮箱，便于我们回复你" maxlength="100"></label>
          <p v-if="feedbackError" class="form-error" role="alert">{{ feedbackError }}</p>
          <button class="btn small" :disabled="feedbackSending">{{ feedbackSending ? '提交中…' : '提交反馈' }}</button>
        </form>
        <template v-else>
          <LoadState :pending="feedbackLoading" :error="feedbackLoadError" :retry="loadFeedback" :empty="!feedbackLoading && !feedbackLoadError && !feedback.length" />
          <ul v-if="!feedbackLoading && !feedbackLoadError && feedback.length" class="security-list feedback-list">
            <li v-for="item in feedback" :key="item.feedbackId">
              <div><b>{{ item.content }}</b><span>{{ feedbackLabels[item.status] || item.status }} · {{ dateText(item.submittedAt || item.createTime).slice(5, 10) }}</span></div>
              <button class="btn ghost small" type="button" @click="selectedFeedback = item; feedbackDetailVisible = true">查看</button>
            </li>
          </ul>
        </template>
      </template>
    </div>

    <PortalLayer v-model="passwordOpen" title="修改登录密码" modal size="min(460px, 92vw)" :before-close="closePassword">
      <form @submit.prevent="updatePassword">
        <label class="field">原密码<input v-model="password.oldPassword" type="password" autocomplete="current-password" minlength="8" maxlength="64" required></label>
        <label class="field">新密码<input v-model="password.newPassword" type="password" autocomplete="new-password" minlength="8" maxlength="64" required></label>
        <label class="field">确认新密码<input v-model="password.confirm" type="password" autocomplete="new-password" minlength="8" maxlength="64" required></label>
        <p class="account-hint">密码长度 8–64 位，修改后需要重新登录。</p>
        <p v-if="passwordError" class="form-error" role="alert">{{ passwordError }}</p>
        <button class="btn small" :disabled="passwordSaving">{{ passwordSaving ? '保存中…' : '确认修改' }}</button>
      </form>
    </PortalLayer>
    <PhoneChange v-if="phoneOpen" v-model="phoneOpen" :phone="profile?.phoneMasked" @saved="loadProfile" />
    <PortalLayer v-model="feedbackDetailVisible" title="反馈详情" modal>
      <p class="feedback-detail">{{ selectedFeedback?.content }}</p>
      <p class="account-hint">{{ feedbackLabels[selectedFeedback?.status] || selectedFeedback?.status }}</p>
      <p class="account-note">{{ selectedFeedback?.reply || '暂无平台回复，处理结果会通过站内消息通知你。' }}</p>
    </PortalLayer>
  </PortalLayer>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRouter } from 'vue-router'
import PortalLayer from './PortalLayer.vue'
import PortalTabs from './PortalTabs.vue'
import PhoneChange from './PhoneChange.vue'
import LoadState from './LoadState.vue'
import { usePortal } from '../utils/portal.js'
import { clearSession } from '../auth.js'
import { avatarText, avatarUrl, dateText, realNameStatus, state, validateImage } from '../utils/enterprise.js'

const props = defineProps({ modelValue: Boolean, initialTab: String })
const emit = defineEmits(['update:modelValue', 'verified'])
const { api, user, handleError } = usePortal()
const router = useRouter()
const visible = computed({ get: () => props.modelValue, set: value => emit('update:modelValue', value) })
const tabs = [{ value: 'profile', label: '个人资料' }, { value: 'feedback', label: '意见反馈' }]
const tab = ref('profile')
const profile = ref(null)
const profileLoading = ref(false)
const profileLoadError = ref('')
const profileForm = reactive({ nickname: '', bio: '' })
const profileError = ref('')
const editing = ref(false)
const saving = ref(false)
const uploading = ref(false)
const avatarBroken = ref(false)
const avatar = computed(() => avatarUrl(profile.value?.avatar))
const specialties = computed(() => profile.value?.creatorProfile?.specialties?.map(item => item.name || item.label || item.specialtyName).filter(Boolean).join(' · ') || '')
const realName = ref(null)
const realNameLoading = ref(false)
const realNameError = ref('')
const realNameInfo = computed(() => state(realNameStatus, realName.value?.status, '认证状态待确认'))
const verifying = ref(false)
const identity = reactive({ realName: '', idNumber: '', front: null, back: null })
const identityError = ref('')
const phoneOpen = ref(false)
const passwordOpen = ref(false)
const password = reactive({ oldPassword: '', newPassword: '', confirm: '' })
const passwordError = ref('')
const passwordSaving = ref(false)
const helpOpen = ref(false)
const feedbackTab = ref('submit')
const feedbackTabs = [{ value: 'submit', label: '提交反馈' }, { value: 'mine', label: '我的反馈' }]
const feedbackForm = reactive({ category: 'BUG', content: '', contact: '' })
const feedback = ref([])
const feedbackLoading = ref(false)
const feedbackLoadError = ref('')
const feedbackSending = ref(false)
const feedbackError = ref('')
const feedbackLabels = { SUBMITTED: '待处理', PENDING: '待处理', PROCESSING: '处理中', REPLIED: '已回复', RESOLVED: '已解决', CLOSED: '已关闭' }
const selectedFeedback = ref(null)
const feedbackDetailVisible = ref(false)

const ACCOUNT_CACHE_TTL_MS = 60_000
let profileLoadedAt = 0
let realNameLoadedAt = 0
let loadedUserId = null

function setProfile(value) {
  profile.value = value
  profileForm.nickname = value.nickname || ''
  profileForm.bio = value.bio || ''
  profileError.value = ''
  editing.value = false
}
async function loadProfile() {
  profileLoading.value = true
  profileLoadError.value = ''
  try {
    setProfile(await api.value.getProfile())
    profileLoadedAt = Date.now()
    loadedUserId = user.value?.userId ?? null
    avatarBroken.value = false
  } catch (failure) {
    profileLoadError.value = failure.message
    handleError(failure, { silent: true })
  } finally { profileLoading.value = false }
}
async function saveProfile() {
  if (saving.value || uploading.value) return
  const name = profileForm.nickname.trim()
  const description = profileForm.bio.trim()
  const nickname = name === (profile.value.nickname || '') ? undefined : name
  const bio = description === (profile.value.bio || '') ? undefined : description
  if (nickname === '') { profileError.value = '请输入笔名 / 昵称'; return }
  if (nickname && [...nickname].length > 15) { profileError.value = '笔名 / 昵称不能超过 15 个字符'; return }
  if (nickname === undefined && bio === undefined) { setProfile(profile.value); return }
  saving.value = true
  profileError.value = ''
  try {
    const saved = await api.value.saveProfile({ nickname, bio })
    setProfile(saved)
    Object.assign(user.value, { nickname: saved.nickname, avatar: saved.avatar })
    ElMessage.success('个人资料已保存')
  } catch (failure) {
    profileError.value = failure.message
    handleError(failure, { silent: true })
  } finally { saving.value = false }
}
async function pickAvatar(file) {
  if (!file || uploading.value || saving.value) return
  profileError.value = validateImage(file)
  if (profileError.value) return
  uploading.value = true
  try {
    const result = await api.value.uploadAvatar(file)
    if (!result?.url) throw new Error('头像上传响应缺少图片地址，请重试')
    const saved = await api.value.saveProfile({ avatar: result.url })
    profile.value.avatar = saved.avatar
    user.value.avatar = saved.avatar
    avatarBroken.value = false
    ElMessage.success('头像已更新')
  } catch (failure) {
    profileError.value = failure.message
    handleError(failure, { silent: true })
  } finally { uploading.value = false }
}
async function loadRealName() {
  realNameLoading.value = true
  realNameError.value = ''
  try {
    realName.value = await api.value.getRealName()
    realNameLoadedAt = Date.now()
    loadedUserId = user.value?.userId ?? null
  }
  catch (failure) {
    realNameError.value = failure.message
    handleError(failure, { silent: true })
  } finally { realNameLoading.value = false }
}
function resetIdentity() {
  Object.assign(identity, { realName: '', idNumber: '', front: null, back: null })
  identityError.value = ''
}
async function verify() {
  if (verifying.value) return
  identityError.value = ''
  if (!identity.realName.trim() || !/^\d{17}[\dXx]$/.test(identity.idNumber.trim())) { identityError.value = '请填写真实姓名和有效的 18 位身份证号'; return }
  if (!identity.front || !identity.back || identity.front.size > 5 * 1024 * 1024 || identity.back.size > 5 * 1024 * 1024) { identityError.value = '请上传不超过 5 MB 的身份证正反面图片'; return }
  const body = new FormData()
  body.append('realName', identity.realName.trim())
  body.append('idNumber', identity.idNumber.trim())
  body.append('front', identity.front)
  body.append('back', identity.back)
  verifying.value = true
  try {
    realName.value = await api.value.submitRealName(body, realName.value.status === 'REJECTED')
    resetIdentity()
    emit('verified', realName.value)
    ElMessage.success('实名申请已提交')
  } catch (failure) {
    identityError.value = failure.message
    handleError(failure, { silent: true })
  } finally { verifying.value = false }
}
function resetPassword() {
  Object.assign(password, { oldPassword: '', newPassword: '', confirm: '' })
  passwordError.value = ''
}
function closePassword(done) {
  if (passwordSaving.value) return
  resetPassword()
  done()
}
async function updatePassword() {
  if (passwordSaving.value) return
  const { oldPassword, newPassword, confirm } = password
  passwordError.value = ''
  if (newPassword.length < 8 || newPassword.length > 64 || newPassword !== confirm) { passwordError.value = '新密码需为 8–64 位，且两次输入一致'; return }
  passwordSaving.value = true
  try {
    await api.value.changePassword({ oldPassword, newPassword })
    resetPassword()
    passwordOpen.value = false
    ElMessage.success('密码已修改，请重新登录')
    clearSession()
    await router.replace('/login')
  } catch (failure) {
    passwordError.value = failure.message
    handleError(failure, { silent: true })
  } finally { passwordSaving.value = false }
}
async function loadFeedback() {
  feedbackLoading.value = true
  feedbackLoadError.value = ''
  try { feedback.value = await api.value.listFeedback() }
  catch (failure) {
    feedbackLoadError.value = failure.message
    handleError(failure, { silent: true })
  } finally { feedbackLoading.value = false }
}
async function submitFeedback() {
  if (feedbackSending.value) return
  feedbackError.value = ''
  const message = feedbackForm.content.trim()
  const contact = feedbackForm.contact.trim()
  const content = contact ? message + '\n联系方式：' + contact : message
  if (message.length < 5 || content.length > 2000) { feedbackError.value = '反馈内容至少 5 个字，含联系方式最多 2000 字'; return }
  feedbackSending.value = true
  try {
    await api.value.sendFeedback({ category: feedbackForm.category, content })
    feedbackForm.content = ''
    feedbackForm.contact = ''
    feedbackTab.value = 'mine'
    await loadFeedback()
    ElMessage.success('反馈已提交')
  } catch (failure) {
    feedbackError.value = failure.message
    handleError(failure, { silent: true })
  } finally { feedbackSending.value = false }
}
async function beforeClose(done) {
  if (uploading.value || saving.value || verifying.value || feedbackSending.value) return
  const profileDirty = editing.value && (profileForm.nickname !== (profile.value?.nickname || '') || profileForm.bio !== (profile.value?.bio || ''))
  if (profileDirty || feedbackForm.content.trim() || feedbackForm.contact.trim() || identity.realName || identity.idNumber || identity.front || identity.back) {
    try { await ElMessageBox.confirm('还有未保存的资料或表单，确定离开？', '未保存的内容', { confirmButtonText: '离开', cancelButtonText: '继续编辑' }) }
    catch { return }
  }
  resetIdentity()
  resetPassword()
  Object.assign(feedbackForm, { category: 'BUG', content: '', contact: '' })
  done()
}
function ensureProfileTabLoaded() {
  const uid = user.value?.userId ?? null
  if (uid !== loadedUserId) {
    profileLoadedAt = 0
    realNameLoadedAt = 0
    loadedUserId = uid
  }
  const now = Date.now()
  if (!profileLoading.value && (!profile.value || profileLoadError.value || now - profileLoadedAt > ACCOUNT_CACHE_TTL_MS)) {
    loadProfile()
  }
  if (!realNameLoading.value && (!realName.value || realNameError.value || now - realNameLoadedAt > ACCOUNT_CACHE_TTL_MS)) {
    loadRealName()
  }
}
watch(() => props.modelValue, open => {
  if (!open) return
  tab.value = props.initialTab || 'profile'
  helpOpen.value = false
  feedbackTab.value = 'submit'
  feedbackError.value = ''
}, { immediate: true })
watch([visible, tab], ([open, currentTab]) => {
  if (!open) return
  if (currentTab === 'profile') ensureProfileTabLoaded()
  else if (currentTab === 'feedback') loadFeedback()
}, { immediate: true })
</script>

<style scoped>
.account-content {
  --line: #dee5ea;
  --ink: #171e26;
  --muted: #626b73;
  --brand: #244e6b;
  --brand2: #52758d;
  --brandsoft: #eaf2f8;
}
.section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 24px 0 10px; }
.section-head:first-child { margin-top: 0; }
.section-head h3 { margin: 0; font: 600 16px var(--serif); }
.account-card { padding: 16px; border: 1px solid var(--line); border-radius: var(--card-radius); background: #fff; }
.account-card .field { margin: 14px 0; color: var(--muted); }
.account-card > .field:first-child { margin-top: 0; }
.account-card textarea[maxlength="200"] { min-height: 56px; }
.avatar-row { display: flex; align-items: center; gap: 12px; }
.avatar-picker { position: relative; cursor: pointer; }
.avatar-picker input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.avatar-picker:focus-within { outline: 2px solid currentColor; outline-offset: 3px; }
.profile-bio, .feedback-detail { white-space: pre-wrap; overflow-wrap: anywhere; }
.profile-bio, .account-hint { color: var(--muted); font-size: 13px; }
.profile-actions { display: flex; gap: 12px; }
.account-note { margin: 0; padding: 10px 12px; border-radius: var(--r); background: var(--brandsoft); color: var(--brand); }
.account-note[data-status="REJECTED"] { background: var(--redsoft); color: var(--red); }
.account-note[data-status="APPROVED"] { background: var(--bluesoft); color: var(--blue); }
.feedback-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.feedback-heading :deep(.tabs) { margin: 0; overflow-y: hidden; }
.feedback-help { position: relative; flex: none; color: var(--muted); font-size: 13px; }
.feedback-help button { padding: 0; border: 0; background: none; color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.feedback-popover { display: none; position: absolute; z-index: 5; top: 100%; right: 0; width: min(320px, 80vw); padding: 12px 16px; background: #fff; border: 1px solid var(--line); border-radius: var(--r); box-shadow: 0 8px 24px rgb(31 58 81 / 12%); line-height: 1.6; }
.feedback-popover p { margin: 6px 0; }
.feedback-help:hover .feedback-popover, .feedback-help.open .feedback-popover, .feedback-help:focus-within .feedback-popover { display: block; }
.feedback-list li > div { min-width: 0; }
.feedback-list li b { display: -webkit-box; overflow: hidden; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
</style>
