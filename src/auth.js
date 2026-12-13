import { portal } from './portal.js'
import { friendlyErrorMessage, networkErrorMessage } from './utils/friendly-error.js'

const BASE_API = import.meta.env?.VITE_APP_BASE_API || '/dev-api'
const inFlightGets = new Map()
const getCache = new Map()
const MAX_GET_CACHE_ENTRIES = 100

export function clearRequestCache() {
  getCache.clear()
  inFlightGets.clear()
}

export const getToken = () => localStorage.getItem(portal.tokenKey) || ''
export const clearSession = () => {
  localStorage.removeItem(portal.tokenKey)
  clearRequestCache()
}
export function isAuthFailure(error) {
  return error?.status === 401 || [401, 40100, 40301].includes(error?.code)
}
// 已实现的主体路由白名单，新增页面必须同步登记（README 的回跳约定）。
// 采购工作台 + 任务域（需求方发布侧）是两块主体页面，其余入口仍是浮层。
const IMPLEMENTED = ['/', '/session', '/session-check', '/dashboard', '/demand', '/demand/published', '/demand/create']
// 任务详情 /demand/123 与编辑 /demand/123/edit 是动态段，精确匹配命中不了，单独放行
const IMPLEMENTED_PATTERN = /^\/demand\/\d+(\/edit)?$/
export function safeRedirect(raw) {
  if (typeof raw !== 'string' || raw.includes('\\')) return '/session'
  try {
    const url = new URL(raw, 'https://portal.invalid')
    if (!raw.startsWith('/') || raw.startsWith('//') || url.origin !== 'https://portal.invalid') return '/session'
    return IMPLEMENTED.includes(url.pathname) || IMPLEMENTED_PATTERN.test(url.pathname) ? url.pathname + url.search + url.hash : '/session'
  } catch { return '/session' }
}
export function assertUser(user) {
  if (!user?.userId || !['01', '02', '03'].includes(user.userType)) {
    const error = new Error('请使用普通用户账号登录，管理员请前往运维管理端')
    error.code = 40100
    throw error
  }
  return user
}
function combineAbortSignals(timeoutMs, externalSignal) {
  const timeoutSignal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(timeoutMs)
    : undefined
  if (!externalSignal) return { signal: timeoutSignal, cleanup: null }
  if (!timeoutSignal) return { signal: externalSignal, cleanup: null }
  if (typeof AbortSignal.any === 'function') {
    return { signal: AbortSignal.any([timeoutSignal, externalSignal]), cleanup: null }
  }
  const controller = new AbortController()
  const onAbort = () => controller.abort(externalSignal.aborted ? externalSignal.reason : timeoutSignal.reason)
  if (externalSignal.aborted || timeoutSignal.aborted) {
    onAbort()
    return { signal: controller.signal, cleanup: null }
  }
  externalSignal.addEventListener('abort', onAbort, { once: true })
  timeoutSignal.addEventListener('abort', onAbort, { once: true })
  return {
    signal: controller.signal,
    cleanup() {
      externalSignal.removeEventListener('abort', onAbort)
      timeoutSignal.removeEventListener('abort', onAbort)
    }
  }
}

function setGetCache(key, value, ttlMs) {
  if (getCache.has(key)) getCache.delete(key)
  else if (getCache.size >= MAX_GET_CACHE_ENTRIES) {
    const oldest = getCache.keys().next().value
    if (oldest !== undefined) getCache.delete(oldest)
  }
  getCache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

export async function request(path, { method = 'GET', body, authenticated = true, signal, cacheTtlMs = 0, dedupe = true } = {}) {
  const upperMethod = String(method || 'GET').toUpperCase()
  const isGet = upperMethod === 'GET'
  const token = authenticated ? getToken() : ''
  const cacheKey = isGet ? `${token || 'anon'}|${path}` : ''

  if (isGet && cacheTtlMs > 0) {
    const cached = getCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) return cached.value
    if (cached) getCache.delete(cacheKey)
  }

  // 仅对不带外部 signal 的 GET 请求做并发去重，避免调用方取消影响其他复用者。
  if (isGet && dedupe && !signal && inFlightGets.has(cacheKey)) {
    return inFlightGets.get(cacheKey)
  }

  const execute = async () => {
    const headers = { Accept: 'application/json' }
    // 头像上传走 FormData，不能设置 Content-Type（边界由浏览器补），上传耗时也更长。
    const multipart = typeof FormData !== 'undefined' && body instanceof FormData
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = 'Bearer ' + token
    const { signal: combinedSignal, cleanup } = combineAbortSignals(multipart ? 60000 : 15000, signal)
    let response
    let result
    try {
      response = await fetch(BASE_API + path, {
        method: upperMethod,
        headers,
        body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
        signal: combinedSignal
      })
      result = await response.json().catch(() => null)
    } catch (failure) {
      if (signal?.aborted) {
        const abortError = new Error('请求已取消')
        abortError.name = 'AbortError'
        abortError.aborted = true
        throw abortError
      }
      throw new Error(networkErrorMessage(failure))
    } finally {
      cleanup?.()
    }
    if (!response.ok || ![200, 0].includes(result?.code)) {
      const error = new Error(friendlyErrorMessage({
        status: response.status,
        code: result?.code,
        message: result?.msg || result?.message
      }))
      error.status = response.status
      error.code = result?.code
      if (authenticated && getToken() === token && isAuthFailure(error)) clearSession()
      throw error
    }
    if (isGet && cacheTtlMs > 0 && (!authenticated || getToken() === token)) {
      setGetCache(cacheKey, result, cacheTtlMs)
    }
    // 若依认证返回 token/user/roles/permissions 顶层字段，不能只解包 data。
    return result
  }

  if (isGet && dedupe && !signal) {
    const pending = execute().finally(() => {
      if (inFlightGets.get(cacheKey) === pending) inFlightGets.delete(cacheKey)
    })
    inFlightGets.set(cacheKey, pending)
    return pending
  }
  return execute()
}
/** PC 门户在服务端登记的设备标识：注册 / 发码都要求 deviceId，Web 端固定一个即可。 */
const PC_DEVICE_ID = 'pc-web'
const PC_DEVICE_NAME = 'PC Web'

/** 当前生效的用户协议与隐私政策。注册时按服务端返回的版本提交，避免本地硬编码导致 409。 */
export async function getAgreements() {
  const result = await request('/api/v1/auth/agreements', { authenticated: false })
  // 后端 AjaxResult.success(map) 会把协议放进 data.agreements，兼容两种形态。
  const list = Array.isArray(result.agreements) ? result.agreements : Array.isArray(result.data?.agreements) ? result.data.agreements : []
  if (list.length < 2) throw new Error('协议加载失败，请稍后重试')
  return list
}

// ---- 扫码登录：PC 出码 → App 扫码确认 → PC 轮询取令牌 ----
// 令牌只由服务端在轮询命中「已确认」时签发一次，前端不参与任何凭证拼接。
//
// 后端这几个接口用的是若依 AjaxResult 信封（字段在 data 里，成功时 code=200），
// 与登录接口把 token 摊在顶层的写法不同，这里统一解包一次：
// 直接读 result.qrToken 会拿到 undefined，二维码里就只剩 t=undefined。

/** 取 200 响应里的 data；同时兼容顶层字段（以后接口改成顶层时不必再改调用方）。 */
function qrPayload(result, field) {
  return (result?.data && result.data[field] !== undefined ? result.data : result) || {}
}

/** 出码。portal 决定服务端准入口径：创作者端要求作者能力，企业端不要求。 */
export async function createQrLogin() {
  const result = await request('/api/v1/auth/qr/create', { method: 'POST', authenticated: false, body: { portal: 'enterprise' } })
  const data = qrPayload(result, 'qrToken')
  if (typeof data.qrToken !== 'string' || !data.qrToken) throw new Error('二维码生成失败，请刷新后重试')
  return data
}

/** 轮询票据状态；票据被 App 确认后，同一次响应里带回 token 与 user。 */
export async function pollQrLogin(qrToken) {
  const result = await request('/api/v1/auth/qr/poll', { method: 'POST', authenticated: false, body: { qrToken } })
  return qrPayload(result, 'status')
}

/** 拒绝一次已被扫的票据（抢扫防护）：令牌只在出码方浏览器里，无需登录身份。 */
export function abortQrLogin(qrToken) {
  return request('/api/v1/auth/qr/abort', { method: 'POST', authenticated: false, body: { qrToken } })
}

/** 扫码登录成功后的落地：与密码登录同一套校验（账号域）。 */
export function acceptQrLogin(result) {
  assertUser(result.user)
  if (typeof result.token !== 'string' || !result.token) throw new Error('登录失败，请稍后重试')
  clearSession()
  localStorage.setItem(portal.tokenKey, result.token)
  return result.user
}

/** 发送短信验证码，scene 取 LOGIN / REGISTER / RESET_PASSWORD。返回 cooldownSeconds 供倒计时使用。 */
export async function sendSmsCode({ phone, scene }) {
  return request('/api/v1/auth/sms/send', {
    method: 'POST',
    authenticated: false,
    body: { phone, scene, deviceId: PC_DEVICE_ID }
  })
}

export async function sendEmailCode(email, scene = 'REGISTER') {
  return request('/api/v1/auth/email/send', { method: 'POST', authenticated: false, body: { email: email.trim().toLowerCase(), ...(scene === 'REGISTER' ? {} : { scene }) } })
}

/** 注册个人账号：注册即完成手机号校验，服务端会同时记录当前协议版本。 */
export async function register({ phone, code, password }) {
  const agreements = await getAgreements()
  return request('/api/v1/auth/register', {
    method: 'POST',
    authenticated: false,
    body: {
      ...(phone.includes('@') ? { email: phone.trim().toLowerCase() } : { phone }),
      code,
      password,
      deviceId: PC_DEVICE_ID,
      deviceName: PC_DEVICE_NAME,
      agreementAcceptances: agreements.map(({ type, version }) => ({ type, version }))
    }
  })
}

/** 通过手机号 + 短信验证码重置密码；成功后该账号已有的 App 会话会被服务端吊销。 */
export async function resetPassword({ phone, code, newPassword }) {
  return request('/api/v1/auth/password/reset', { method: 'POST', authenticated: false, body: { ...(phone.includes('@') ? { email: phone.trim().toLowerCase() } : { phone }), code, newPassword } })
}

export async function getCaptcha() {
  const result = await request('/api/v1/auth/captchaImage', { authenticated: false })
  if (result.captchaEnabled !== false && !(result.img && result.uuid)) throw new Error('验证码加载失败，请稍后重试')
  return result
}
export async function login(body) {
  clearSession()
  const result = await request('/api/v1/auth/login', { method: 'POST', body, authenticated: false })
  assertUser(result.user)
  if (typeof result.token !== 'string' || !result.token) throw new Error('登录失败，请稍后重试')
  localStorage.setItem(portal.tokenKey, result.token)
  return result.user
}
/** 与 App 共用短信登录；固定测试码及有效期由后端校验。 */
export async function smsLogin({ phone, code }) {
  clearSession()
  const agreements = await getAgreements()
  const result = await request('/api/v1/auth/sms/login', {
    method: 'POST',
    authenticated: false,
    body: {
      ...(phone.includes('@') ? { email: phone.trim().toLowerCase() } : { phone }),
      code,
      deviceId: PC_DEVICE_ID,
      deviceName: PC_DEVICE_NAME,
      agreementAcceptances: agreements.map(({ type, version }) => ({ type, version }))
    }
  })
  assertUser(result.user)
  if (typeof result.token !== 'string' || !result.token) throw new Error('登录失败，请稍后重试')
  localStorage.setItem(portal.tokenKey, result.token)
  return result.user
}
export async function getInfo() {
  const result = await request('/api/v1/auth/getInfo')
  try { assertUser(result.user) } catch (error) { clearSession(); throw error }
  return result
}
export async function logout() {
  try {
    if (getToken()) await request('/api/v1/auth/logout', { method: 'POST' })
  } finally { clearSession() }
}

