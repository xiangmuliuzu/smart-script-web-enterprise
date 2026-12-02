export const orderSteps = ['待签署', '付款中', '交割中', '已完成']
export const orderStepIndex = status => ({ confirmed: 0, paying: 1, escrow_pending: 1, delivering: 2, completed: 3 })[status] ?? -1

export function loadTodoOrderPage(api, { pageNum = 1, pageSize = 10 } = {}) {
  return api.listOrders({ todoOnly: true, pageNum, pageSize })
}
