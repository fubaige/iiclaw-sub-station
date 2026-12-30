/**
 * Model list helpers for the sub-station.
 *
 * Base prices come from the master catalog (synced into system_configs);
 * the only local value is the markup (fixedCost), which is applied here.
 */
'use strict';

const { collectStationModels, getUserById } = require('./db');
const { sanitizeModelDescription, sanitizeModelName } = require('./lib/sanitize');

async function isUserExempt(userId) {
    if (!userId) return false;
    try {
        const u = await getUserById(userId);
        return !!(u && Number(u.pricingExempt || 0) === 1);
    } catch (_) {
        return false;
    }
}

async function buildModels(userId) {
    const exempt = await isUserExempt(userId);
    return collectStationModels(exempt);
}

/** Shape used by the user console pricing page. */
async function consoleModels(userId) {
    const models = await buildModels(userId);
    return models.map(m => ({
        alias: m.alias,
        model: m.model,
        displayName: sanitizeModelName(m.displayName || m.alias),
        rawModel: m.rawModel || m.model || m.alias,
        category: m.category || '',
        description: sanitizeModelDescription(m.description || ''),
        endpoint: m.endpoint || '',
        pricingType: m.pricingType || 'per_request',
        displayPrice: Number(m.displayPrice || 0),
        displayLabel: m.displayLabel || '',
        inputPrice: Number(m.inputPrice || 0),
        inputCachedPrice: Number(m.inputCachedPrice || 0),
        inputCacheWritePrice: Number(m.inputCacheWritePrice || 0),
        outputPrice: Number(m.outputPrice || 0),
        // ★ 2026-12-30：GPT 6.3 Astra 长上下文档（> 272K）单价 + 阶梯价格结构（元/M tokens）
        longContextInputPrice: Number(m.longContextInputPrice || 0),
        longContextInputCachedPrice: Number(m.longContextInputCachedPrice || 0),
        longContextInputCacheWritePrice: Number(m.longContextInputCacheWritePrice || 0),
        longContextOutputPrice: Number(m.longContextOutputPrice || 0),
        contextPricing: m.contextPricing || null,
        prepaidCost: Number(m.prepaidCost || 0),
        stationAddon: Number(m.stationAddon || 0),
        resolutionPricing: m.resolutionPricing || null,
        tierPricing: m.tierPricing || null,
        seedreamPricing: m.seedreamPricing || null,
        deepseekPricing: m.deepseekPricing || null,
        deepseekChannelPricing: m.deepseekChannelPricing || null,
        note: m.note || '',
        isEmbedding: !!m.isEmbedding,
        isInputTokenPriced: !!m.isInputTokenPriced,
        // Compatibility fields used by the master user console.
        upstreamPricing: false,
        basePrice: Number(m.displayPrice || 0),
        addon: Number(m.stationAddon || 0),
        frontendVisible: 1,
        isRouterApi: false,
    }));
}

/** Shape used by GET /v1/models (OpenAI compatible + relay extensions). */
async function openAiModels(userId) {
    const models = await buildModels(userId);
    return models.map(m => {
        let finalPrice = Number(m.displayPrice || 0);
        let pricingType = m.pricingType;

        if (m.pricingType === 'per_token') {
            finalPrice = Number(m.isInputTokenPriced ? (m.inputPrice || 0) : (m.outputPrice || 0));
        }
        if (m.resolutionPricing && Array.isArray(m.resolutionPricing.rows) && m.resolutionPricing.rows.length > 0) {
            const rows = m.resolutionPricing.rows;
            const primary = rows.find(r => String(r.resolution || '').toLowerCase() === 'standard')
                || rows.find(r => String(r.resolution || '').toLowerCase() === '480p')
                || rows[0];
            finalPrice = Number(primary.totalPerSecond || 0);
            pricingType = 'per_second';
        }
        if (m.tierPricing && Array.isArray(m.tierPricing.rows) && m.tierPricing.rows.length > 0) {
            const rows = m.tierPricing.rows;
            const primary = rows.find(r => Number(r.duration) === 10 && r.mode === 'std') || rows[0];
            finalPrice = Number(primary.total || 0);
            pricingType = 'per_request';
        }
        if (m.seedreamPricing && Array.isArray(m.seedreamPricing.rows) && m.seedreamPricing.rows.length > 0) {
            const rows = m.seedreamPricing.rows;
            const primary = rows.find(r => String(r.resolution || '').toLowerCase() === '1k') || rows[0];
            finalPrice = Number(primary.total || 0);
            pricingType = 'per_request';
        }

        return {
            id: m.alias,
            object: 'model',
            owned_by: 'station',
            display_name: sanitizeModelName(m.displayName || m.alias),
            description: sanitizeModelDescription(m.description || m.alias),
            category: m.category || '',
            endpoint: m.endpoint || '',
            pricing_type: pricingType || '',
            total_price: Number(Number(finalPrice || 0).toFixed(6)),
            input_price: Number(Number(m.inputPrice || 0).toFixed(6)),
            ...(Number(m.inputCachedPrice || 0) > 0 ? { input_cached_price: Number(Number(m.inputCachedPrice).toFixed(6)) } : {}),
            ...(Number(m.inputCacheWritePrice || 0) > 0 ? { input_cache_write_price: Number(Number(m.inputCacheWritePrice).toFixed(6)) } : {}),
            output_price: Number(Number(m.outputPrice || 0).toFixed(6)),
            // ★ 2026-12-30：GPT 6.3 Astra 阶梯计费（标准档 ≤272K / 长上下文档 >272K，元/1M tokens）
            ...(m.contextPricing ? {
                context_pricing: m.contextPricing,
                price_tiers: [
                    {
                        tier: 'standard',
                        label: `标准（上下文 ≤ ${m.contextPricing.contextThreshold} tokens）`,
                        condition: `context_length <= ${m.contextPricing.contextThreshold}`,
                        unit: '元/1M tokens',
                        input: m.contextPricing.standard.input,
                        output: m.contextPricing.standard.output,
                        cache_read: m.contextPricing.standard.cacheRead,
                        cache_write: m.contextPricing.standard.cacheWrite,
                    },
                    {
                        tier: 'long_context',
                        label: `长上下文（上下文 > ${m.contextPricing.contextThreshold} tokens）`,
                        condition: `context_length > ${m.contextPricing.contextThreshold}`,
                        unit: '元/1M tokens',
                        input: m.contextPricing.longContext.input,
                        output: m.contextPricing.longContext.output,
                        cache_read: m.contextPricing.longContext.cacheRead,
                        cache_write: m.contextPricing.longContext.cacheWrite,
                    },
                ],
            } : {}),
            unit: m.displayLabel || '',
            resolution_pricing: m.resolutionPricing || null,
            tier_pricing: m.tierPricing || null,
            seedream_pricing: m.seedreamPricing || null,
            upstream_model: m.rawModel || m.model || m.alias,
        };
    });
}

module.exports = { buildModels, consoleModels, openAiModels, isUserExempt };
