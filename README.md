# 剧云策 PC 企业端

Vue 3、Vite、Element Plus。面向版权采购和任务发布。公开首页由 `src/views/Home.vue` 渲染，采购工作台由 `src/views/PurchaseDesk.vue` 渲染。

## 开发与验证

使用 Node.js `^20.19.0 || >=22.12.0`。在仓库根目录执行 `npm ci`，再执行 `npm run dev`，打开 http://localhost:3002/enterprise/ 。

`.env.local` 中的 `VITE_API_TARGET` 默认指向 `http://localhost:8080`。开发代理会移除 `VITE_APP_BASE_API` 前缀（默认 `/dev-api`）。媒体回源由 `VITE_REMOTE_MEDIA_BASE` 和 `VITE_LOCAL_PROFILE_DIR` 控制。

`npm test` 运行 Node 单元测试，`npm run build` 生成 `dist/`，`npm run gate` 依次执行测试和构建。

## 登录与部署

`src/auth.js` 校验 `userId` 和普通用户类型 `01/02/03`。创作者端和企业端分别保存令牌，业务权限由后端校验。排查登录回跳时检查 `safeRedirect` 和 `src/router.js` 的守卫。接口见[后端联调说明](../smart-script-backend/docs/contracts/README.md)。

将 `dist/` 内容部署到 `/enterprise/`，深层链接刷新时回退到 `/enterprise/index.html`。生产网关去掉站点根路径 `/prod-api/` 的前缀后再转发，保留 `/profile/` 媒体路径和 `/ws` WebSocket 升级。下列路由均为应用内部路径。

## 业务入口

- `/dashboard` 打开个人版权采购中心，`/session` 重定向到此处。交易、消息等面板在 `src/views/panels/`。接口封装位于 `src/api/enterprise.js`，包括询盘、报价、订单、合同模板、合同正文与 PDF 上传。版权材料的访问条件见[买方版权接口](../smart-script-backend/docs/contracts/2026-11-02-enterprise-buyer-copyright.md)。
- `/demand` 跳转到 `/demand/published`。`/demand/create` 和 `/demand/:id/edit` 共用 `PublishForm.vue`，详情位于 `/demand/:id`。
- 提交任务后进入 `pending_review`，审核通过转为 `open`，驳回为 `rejected`，修改后可重提。创作者端负责接单，管理端负责审核和阶段验收。任务完成后在详情页查看最终作品。
