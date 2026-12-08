import { getToken } from '../auth.js'
export function requireLogin(router, feature, redirect) {
  if (getToken()) return Promise.resolve(true)
  return import('element-plus')
    .then(({ ElMessageBox }) =>
      ElMessageBox.confirm(`${feature}需要登录后使用，是否前往登录？`, '请先登录', {
        confirmButtonText: '去登录',
        cancelButtonText: '稍后再说',
        type: 'info',
        closeOnClickModal: false
      })
    )
    .then(() => {
      router.push({ path: '/login', query: { redirect } })
      return false
    })
    .catch(() => false)
}
// 输入使用元，App 交易接口使用分，避免浮点乘法产生精度误差。
export function budgetToFen(text) {
  const value = String(text ?? '').trim()
  if (!value) return null
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) throw new Error('预算请输入有效金额，最多两位小数')
  const [yuan, cents = ''] = value.split('.')
  const fen = Number(yuan) * 100 + Number(cents.padEnd(2, '0'))
  if (fen <= 0) throw new Error('预算需大于 0，不确定时可以留空')
  return fen
}
export function inquiryPayload(workId, form, copyrighted) {
  const intendedUse = String(form.intendedUse || '').trim()
  if (!intendedUse) throw new Error('请填写预期用途')
  const licenseType = String(form.licenseType || '').trim()
  // 内置三档 + 作者自定义档位（后端生成 key，以 c 开头）。
  const validLicense =
    ['exclusive', 'non_exclusive', 'adaptation'].includes(licenseType) ||
    /^c[0-9A-Za-z_-]{1,30}$/.test(licenseType)
  if (copyrighted && !validLicense) throw new Error('请选择授权类型')
  return {
    workId,
    intendedUse,
    licenseType: copyrighted ? licenseType : null,
    budget: budgetToFen(form.budget),
    message: String(form.message || '').trim() || null
  }
}

// App 内容对象以 tags 下发题材，兼容旧对象的 genreName。
export function workGenre(work) {
  return (
    work.genreName ||
    work.tags
      ?.map((tag) => tag.tagName || tag.name)
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ') ||
    '原创剧本'
  )
}

// 推荐区展示首页热门精选前20部；显式搜索继续使用普通作品列表。
export function marketWorksQuery({ keyword = '', sort = '', page = 1, pageSize = 12 } = {}) {
  if (!keyword) return { recommendStatus: 'home_hot', page: 1, pageSize: 20 }
  return { keyword, sort: sort || undefined, page, pageSize }
}
export function recommendedWorks(works, { sort } = {}) {
  const selected = works.slice(0, 20)
  if (sort === 'latest')
    selected.sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')))
  return selected
}

/* ---------------- 三档授权定价（与 App BookItem 同口径） ---------------- */
export const LICENSE_TIERS = [
  { key: 'non_exclusive', label: '非独家授权', field: 'priceNonExclusive' },
  { key: 'exclusive', label: '独家授权', field: 'priceExclusive' },
  { key: 'adaptation', label: '改编授权', field: 'priceAdaptation' }
]
// 元金额展示：整数去掉 .00，小数保留两位。
export function formatYuan(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}
export function tierPrices(work) {
  // 作者自定义档位优先；旧数据回落到三档内置字段。
  const custom = Array.isArray(work?.licensePrices) ? work.licensePrices : []
  const parsed = custom
    .map((tier) => ({
      key: tier.licenseKey,
      label: tier.licenseName || tier.licenseKey,
      price: tier.price == null || tier.price === '' ? null : Number(tier.price)
    }))
    .filter((tier) => tier.key)
  if (parsed.length) return parsed
  return LICENSE_TIERS.map((tier) => {
    const raw = work?.[tier.field]
    return { key: tier.key, label: tier.label, price: raw == null || raw === '' ? null : Number(raw) }
  })
}
export function hasTierPricing(work) {
  if (Array.isArray(work?.licensePrices) && work.licensePrices.length) return true
  return tierPrices(work).every((tier) => tier.price != null)
}
export function minTierPrice(work) {
  const prices = tierPrices(work)
    .map((tier) => tier.price)
    .filter((price) => price != null)
  if (!prices.length) return null
  return Math.min(...prices)
}
// 详情页价格文案：免费 / 「¥x 起」（多档最低价）/ 单一价 / 议价。
export function workPriceText(work) {
  if (!work) return ''
  if (String(work.isFree) === '1') return '免费'
  const min = minTierPrice(work)
  if (min != null) {
    if (min <= 0) return '议价'
    const multi = tierPrices(work).filter((tier) => tier.price != null).length > 1
    return multi ? `¥${formatYuan(min)} 起` : `¥${formatYuan(min)}`
  }
  const price = Number(work.price || 0)
  return price > 0 ? `¥${formatYuan(price)}` : '议价'
}
// 直购开放条件：作者开启交易、非免费、标价有效且不是本人作品。
// 三档齐全（已确权作品）按档取价；无三档时按单一标价直售（无版权作品）。
export function canBuyNow(work, currentUserId) {
  if (!work) return false
  // 交易入口统一口径：书城能看到、且不是自己的作品，就能询盘也能直购。
  // trade_enabled 与 is_free 不再拦截（与 App 同规则）；未配标价仍不开按钮，点了服务端会拒。
  if (!(directBuyAmount(work) > 0)) return false
  if (work.authorId != null && currentUserId != null && String(work.authorId) === String(currentUserId)) return false
  return true
}
// 直购展示金额：三档最低价，或单一标价。
export function directBuyAmount(work) {
  if (!work) return 0
  const min = minTierPrice(work)
  return min != null ? min : Number(work.price || 0)
}
// 询盘预算按所选授权档预填（元，两位小数文本）；无档价时返回空串。
export function tierBudgetText(work, licenseType) {
  const tier = tierPrices(work).find((item) => item.key === licenseType)
  return tier?.price != null && tier.price > 0 ? tier.price.toFixed(2) : ''
}
