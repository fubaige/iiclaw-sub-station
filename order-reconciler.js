/**
 * 充值订单主动对账（2026-12-07 新增）
 *
 * 背景：
 *   微信支付的结果依赖异步回调 /api/pay/notify。实际线上经常出现回调没有到达的情况
 *   （notify_url 配置错误 / HTTPS 证书或防火墙拦截 / 微信重试窗口内服务重启等），
 *   此时用户「钱已付、订单一直 pending、余额不自动到账」，需要人工查账单补款。
 *
 * 方案：
 *   1. 前端轮询 /api/pay/status 时，若订单仍为 pending，主动向微信 v3 查询一次交易状态
 *      （见 register.js 的 /pay/status）。
 *   2. 本模块提供后台兜底调度器：每 2 分钟扫描最近 24 小时内仍 pending 的订单，
 *      主动查询微信，SUCCESS 就调用 completeOrder 入账（幂等，不会重复加钱）。
 *
 * 安全：
 *   - 仅当微信返回 trade_state === 'SUCCESS' 且实付金额 >= 订单金额时才入账；
 *   - completeOrder 自身有幂等方式（同一个 orderId 只加一次余额）。
 *
 * 说明：
 *   queryTransactionByOutTradeNo 在订单不存在 / 未支付时会返回 null，这里保持 pending，
 *   等待下一轮或真实回调，不产生任何错误日志噪音。
 */

const sqlite = require('./db');
const { queryTransactionByOutTradeNo } = require('./wechatpay');

const SCAN_INTERVAL_MS = 2 * 60 * 1000;          // 后台扫描间隔：2 分钟
const LOOKBACK_MS = 24 * 60 * 60 * 1000;         // 只对账最近 24 小时内的 pending 订单
const MAX_PER_SCAN = 50;                         // 每轮最多处理 50 单，避免打爆微信接口
const QUERY_THROTTLE_MS = 5 * 1000;              // 同一订单 5 秒内不重复查询

// orderId -> 上次主动查询时间（防止前端 3 秒轮询高频打微信）
const _lastQueryAt = new Map();
let _timer = null;
let _scanning = false;

/**
 * 对单笔 pending 订单做主动对账。
 * @param {object} order  orders 表记录
 * @param {object} [opts] { throttleMs: number } —— 传 0 表示不节流（后台调度器用）
 * @returns {Promise<boolean>} 是否补入账成功
 */
async function reconcileOrder(order, opts = {}) {
    if (!order || order.status !== 'pending' || !order.orderId) return false;

    const orderId = order.orderId;
    const now = Date.now();
    const throttleMs = opts.throttleMs == null ? QUERY_THROTTLE_MS : opts.throttleMs;
    const last = _lastQueryAt.get(orderId) || 0;
    if (throttleMs > 0 && now - last < throttleMs) return false;
    _lastQueryAt.set(orderId, now);

    let tx;
    try {
        tx = await queryTransactionByOutTradeNo(orderId);
    } catch (e) {
        // 配置缺失 / 网络异常：保持 pending，不影响前端轮询
        console.warn(`[order-reconciler] 查询微信订单失败 ${orderId}: ${e.message}`);
        return false;
    }

    if (!tx || tx.trade_state !== 'SUCCESS') {
        // 微信明确返回的终态（二维码过期关闭 / 撤销 / 支付失败）→ 本地标记 closed，
        // 避免后台调度器一直重复查询同一笔无法再支付的订单。
        // 注意：tx 为 null（订单不存在 / 查询异常）时不做任何标记，保持 pending。
        const finalStates = ['CLOSED', 'REVOKED', 'PAYERROR'];
        if (tx && finalStates.includes(tx.trade_state)) {
            try {
                const closed = await sqlite.closeOrder(orderId, 'closed');
                if (closed) console.log(`[order-reconciler] 订单 ${orderId} 微信侧状态 ${tx.trade_state}，本地标记 closed`);
            } catch (e) {
                console.warn(`[order-reconciler] 关闭订单失败 ${orderId}: ${e.message}`);
            }
            _lastQueryAt.delete(orderId);
        }
        // 订单不存在 / 未支付 → 保持 pending，等回调或下一轮
        return false;
    }

    // 金额校验：实付金额必须 >= 订单金额（元 → 分）
    const paidFen = Number(tx.amount && tx.amount.total);
    const expectFen = Math.round(Number(order.amount || 0) * 100);
    if (!Number.isFinite(paidFen) || paidFen < expectFen) {
        console.warn(`[order-reconciler] 金额不一致，跳过入账 ${orderId}: 微信实付 ${paidFen} 分 / 订单 ${expectFen} 分`);
        return false;
    }

    try {
        const ok = await sqlite.completeOrder(orderId, {
            operator: 'wechat',
            transactionId: tx.transaction_id || '',
            channel: 'wechat',
            meta: {
                source: 'reconcile',
                tradeState: tx.trade_state || '',
                bankType: tx.bank_type || '',
                queryAt: now,
            },
        });
        if (ok) {
            console.log(`[order-reconciler] 主动对账补入账成功 订单: ${orderId} 微信交易号: ${tx.transaction_id || '-'} 金额: ${(expectFen / 100).toFixed(2)} 元`);
            _lastQueryAt.delete(orderId);
        }
        return ok;
    } catch (e) {
        console.error(`[order-reconciler] 入账失败 ${orderId}:`, e.message);
        return false;
    }
}

/**
 * 扫描并处理一段时间内仍 pending 的订单（后台兜底）。
 */
async function scanPendingOrders() {
    if (_scanning) return;
    _scanning = true;
    try {
        // 防止节流表无限增长：定期清理 1 小时前无活动的 orderId
        if (_lastQueryAt.size > 200) {
            const cutoff = Date.now() - 60 * 60 * 1000;
            for (const [k, t] of _lastQueryAt) {
                if (t < cutoff) _lastQueryAt.delete(k);
            }
        }

        const since = Date.now() - LOOKBACK_MS;
        const orders = await sqlite.getPendingOrdersSince(since, MAX_PER_SCAN);
        if (!orders || orders.length === 0) return;

        let credited = 0;
        for (const order of orders) {
            const ok = await reconcileOrder(order, { throttleMs: 0 });
            if (ok) credited++;
        }
        if (credited > 0) {
            console.log(`[order-reconciler] 本轮扫描 ${orders.length} 单，补入账 ${credited} 单`);
        }
    } catch (e) {
        console.error('[order-reconciler] 扫描异常:', e.message);
    } finally {
        _scanning = false;
    }
}

function startOrderReconciler() {
    if (_timer) {
        console.log('[order-reconciler] 调度器已在运行中');
        return;
    }
    console.log('[order-reconciler] 启动充值订单主动对账调度器（间隔 2 分钟，回溯 24 小时）');
    // 启动后延迟 30 秒首次执行，避免与服务启动争抢数据库连接
    setTimeout(() => {
        scanPendingOrders().catch(e => console.error('[order-reconciler] 首次执行异常:', e));
    }, 30 * 1000).unref();
    _timer = setInterval(() => {
        scanPendingOrders().catch(e => console.error('[order-reconciler] 定时执行异常:', e));
    }, SCAN_INTERVAL_MS);
    if (_timer.unref) _timer.unref();
}

function stopOrderReconciler() {
    if (_timer) {
        clearInterval(_timer);
        _timer = null;
    }
}

module.exports = {
    reconcileOrder,
    scanPendingOrders,
    startOrderReconciler,
    stopOrderReconciler,
};
