/* =============================================================================
 * 在线体验（Playground）—— 算力超市 API 开发文档
 *   - 每个模型接口页面顶部「复制 Markdown」左侧提供「在线体验」按钮
 *   - 点击弹出宽屏窗口：左侧参数 / 上传，右侧请求体预览 + 响应预览
 *   - 鉴权：Bearer API Key（登录用户自动带出，也可手动输入）
 *   - 扣费：直接调用平台真实接口，由服务端按模型计费配置从用户余额扣除
 * ========================================================================== */
(function () {
  'use strict';

  var API_BASE = '';
  var LS_KEY = 'pg_api_key';
  var LS_KEY_USER = 'pg_api_key_user';
  var LS_KEY_SESSION = 'pg_session_token';      // 登录会话 Token（24 小时有效）
  var LS_KEY_SESSION_EXP = 'pg_session_expires'; // 会话过期时间戳（毫秒）

  /* ---------------- 通用字段构造 ---------------- */
  function f(key, label, type, opt) {
    var o = { key: key, label: label, type: type };
    if (opt) for (var k in opt) o[k] = opt[k];
    return o;
  }
  // 人设风格选项（2026-11-05：界面显示中文，提交 API 仍用英文 value）
var STYLE_OPTS = [
  { value: 'auto', label: '自动识别' },
  { value: 'seeding', label: '种草口播' },
  { value: 'interview', label: '访谈对话' },
  { value: 'couple', label: '情侣甜宠' },
  { value: 'selfie', label: '自拍随拍' },
  { value: 'ugc', label: '素人实拍' },
  { value: 'fixedCamera', label: '固定机位口播' },
  { value: 'liveHost', label: '直播带货主播' },
];

// 分镜风格库选项（2026-11-06：132 个预设 + auto 自动识别，仅用于 minimax-h3-prompt）
// 数据源与后端 lib/h3-ref2va/style-library.js 的 STYLE_LIBRARY 完全一致（132 条）。
// 手动选择时按风格名硬锁定「统一视觉风格」；auto 时由引擎按剧本题材行/开头/LLM 自动识别。
var STORYBOARD_STYLE_OPTS = [
  { value: 'auto', label: '自动识别（按剧本题材推断）' },
  { value: '复古叙事电影风格', label: '复古叙事电影风格' },
  { value: '紫色色调电影风格', label: '紫色色调电影风格' },
  { value: '美式经济上行风格', label: '美式经济上行风格' },
  { value: '悬疑电影风格', label: '悬疑电影风格' },
  { value: '希腊神话电影风格', label: '希腊神话电影风格' },
  { value: '美式复古好莱坞', label: '美式复古好莱坞' },
  { value: '好莱坞黑白电影风格', label: '好莱坞黑白电影风格' },
  { value: '90年代港片风格', label: '90年代港片风格' },
  { value: '蓝橙色调影视风格', label: '蓝橙色调影视风格' },
  { value: '科技感电影风格', label: '科技感电影风格' },
  { value: '美式复古影视风格', label: '美式复古影视风格' },
  { value: '工业电影风格', label: '工业电影风格' },
  { value: '荒诞高调白色色调电影风格', label: '荒诞高调白色色调电影风格' },
  { value: '中式暖调蓝辉风格', label: '中式暖调蓝辉风格' },
  { value: '荒野电影风格', label: '荒野电影风格' },
  { value: '老式工业影视风格', label: '老式工业影视风格' },
  { value: '霓虹赛博电影风格', label: '霓虹赛博电影风格' },
  { value: '韩国冷淡风电影风格', label: '韩国冷淡风电影风格' },
  { value: '橙黄色电影风格', label: '橙黄色电影风格' },
  { value: '美式复古怪异影视风格', label: '美式复古怪异影视风格' },
  { value: '恐怖电影风格', label: '恐怖电影风格' },
  { value: '复古战争电影风格', label: '复古战争电影风格' },
  { value: '像素风', label: '像素风' },
  { value: '二次元概念艺术风格', label: '二次元概念艺术风格' },
  { value: '暗黑漫画风格', label: '暗黑漫画风格' },
  { value: '黑暗原画概念风格', label: '黑暗原画概念风格' },
  { value: '黑暗奇幻插画风格', label: '黑暗奇幻插画风格' },
  { value: '美式黑暗插画风格', label: '美式黑暗插画风格' },
  { value: '东方水墨画风', label: '东方水墨画风' },
  { value: '复古Y2K奇幻风格', label: '复古Y2K奇幻风格' },
  { value: '简洁插画风格', label: '简洁插画风格' },
  { value: '黑白水墨风格', label: '黑白水墨风格' },
  { value: '高清3D真实渲染风格', label: '高清3D真实渲染风格' },
  { value: '日本黑白胶片摄影风格', label: '日本黑白胶片摄影风格' },
  { value: '复古电影摄影风格', label: '复古电影摄影风格' },
  { value: '复古半色调暗色调哥特风格', label: '复古半色调暗色调哥特风格' },
  { value: '皮影戏插画风格', label: '皮影戏插画风格' },
  { value: '定格动画风格', label: '定格动画风格' },
  { value: '粘土动画风格', label: '粘土动画风格' },
  { value: '二维卡通插画风格', label: '二维卡通插画风格' },
  { value: '超现实3D渲染风格', label: '超现实3D渲染风格' },
  { value: '90年代写实电影风格', label: '90年代写实电影风格' },
  { value: '3D卡通动画风格', label: '3D卡通动画风格' },
  { value: '3D中国奇幻动画', label: '3D中国奇幻动画' },
  { value: '3D数字雕刻风格', label: '3D数字雕刻风格' },
  { value: '3D加强版卡通渲染风格', label: '3D加强版卡通渲染风格' },
  { value: '3D魔幻角色扮演游戏', label: '3D魔幻角色扮演游戏' },
  { value: '3D西方卡通风格', label: '3D西方卡通风格' },
  { value: '3D光泽乳胶渲染风格', label: '3D光泽乳胶渲染风格' },
  { value: '3D果冻状塑料风格', label: '3D果冻状塑料风格' },
  { value: '3D国风高清渲染风格', label: '3D国风高清渲染风格' },
  { value: '90 年代中国农村电影风格', label: '90 年代中国农村电影风格' },
  { value: '美国漫画动画插画风格', label: '美国漫画动画插画风格' },
  { value: '黑白二维漫画动画风格', label: '黑白二维漫画动画风格' },
  { value: '美国游戏概念艺术风格', label: '美国游戏概念艺术风格' },
  { value: '游戏概念艺术风格', label: '游戏概念艺术风格' },
  { value: '暗色调厚涂风格插画', label: '暗色调厚涂风格插画' },
  { value: '中国神话风格', label: '中国神话风格' },
  { value: '美国卡通3D渲染风格', label: '美国卡通3D渲染风格' },
  { value: '3D厚涂风格', label: '3D厚涂风格' },
  { value: '高品质动画渲染风格', label: '高品质动画渲染风格' },
  { value: '3D人物(简约卡通风）', label: '3D人物(简约卡通风）' },
  { value: '3D西方卡通风格的绘制', label: '3D西方卡通风格的绘制' },
  { value: '3D真实感PBR渲染风格', label: '3D真实感PBR渲染风格' },
  { value: '国漫二次元常用风格', label: '国漫二次元常用风格' },
  { value: '手冢治虫时代卡通画风', label: '手冢治虫时代卡通画风' },
  { value: '复古科幻精细线稿风', label: '复古科幻精细线稿风' },
  { value: '上美画风', label: '上美画风' },
  { value: '达利风格', label: '达利风格' },
  { value: '日系平涂插画风格', label: '日系平涂插画风格' },
  { value: '高质量2D热血漫风格', label: '高质量2D热血漫风格' },
  { value: '赛博朋克数字插画风格', label: '赛博朋克数字插画风格' },
  { value: '插画蒸汽波风格', label: '插画蒸汽波风格' },
  { value: '儿童蜡笔手绘插画风', label: '儿童蜡笔手绘插画风' },
  { value: '复古肌理迷幻插画风格', label: '复古肌理迷幻插画风格' },
  { value: '3D盲盒涂装风', label: '3D盲盒涂装风' },
  { value: 'UE5写实渲染', label: 'UE5写实渲染' },
  { value: '欧美风格化3D渲染', label: '欧美风格化3D渲染' },
  { value: '3D游戏渲染风格', label: '3D游戏渲染风格' },
  { value: '动漫三渲二风格', label: '动漫三渲二风格' },
  { value: '3D风格化渲染', label: '3D风格化渲染' },
  { value: '3D美式卡通游戏美术', label: '3D美式卡通游戏美术' },
  { value: '国风3D高清渲染风格', label: '国风3D高清渲染风格' },
  { value: '3D卡通渲染风格', label: '3D卡通渲染风格' },
  { value: '3D卡通微缩景观', label: '3D卡通微缩景观' },
  { value: '国产都市写实', label: '国产都市写实' },
  { value: '韩剧都市柔光', label: '韩剧都市柔光' },
  { value: '日式生活自然', label: '日式生活自然' },
  { value: '日式青春胶片', label: '日式青春胶片' },
  { value: '古偶唯美柔光', label: '古偶唯美柔光' },
  { value: '国产悬疑冷调', label: '国产悬疑冷调' },
  { value: '宫斗权谋冷峻风格', label: '宫斗权谋冷峻风格' },
  { value: '武侠江湖写实摄影风格', label: '武侠江湖写实摄影风格' },
  { value: '复古科幻原子朋克', label: '复古科幻原子朋克' },
  { value: '半写实精致 CG 渲染', label: '半写实精致 CG 渲染' },
  { value: '古偶柔光滤镜风', label: '古偶柔光滤镜风' },
  { value: '中式志怪电影感', label: '中式志怪电影感' },
  { value: '年代乡土生活剧', label: '年代乡土生活剧' },
  { value: '国产高颜值现偶风', label: '国产高颜值现偶风' },
  { value: '韩系高颜值偶像剧风', label: '韩系高颜值偶像剧风' },
  { value: '日系高颜值恋爱剧风', label: '日系高颜值恋爱剧风' },
  { value: '美式高颜值偶像剧风', label: '美式高颜值偶像剧风' },
  { value: '国漫3D高清渲染风', label: '国漫3D高清渲染风' },
  { value: '3D卡通动画电影风', label: '3D卡通动画电影风' },
  { value: '复古DV质感风', label: '复古DV质感风' },
  { value: '欧美超现实游戏CG渲染风', label: '欧美超现实游戏CG渲染风' },
  { value: '精品古装偶像剧', label: '精品古装偶像剧' },
  { value: '美式成人卡通角色3D渲染', label: '美式成人卡通角色3D渲染' },
  { value: '美式同人动漫艺术风', label: '美式同人动漫艺术风' },
  { value: '中国神话描金风', label: '中国神话描金风' },
  { value: '黑白水墨国画风格', label: '黑白水墨国画风格' },
  { value: '美式黑暗插画风', label: '美式黑暗插画风' },
  { value: '复古哥特风暗黑漫画', label: '复古哥特风暗黑漫画' },
  { value: '黑白漫画书风格', label: '黑白漫画书风格' },
  { value: '暗黑奇幻原画概念美术', label: '暗黑奇幻原画概念美术' },
  { value: '欧美扁平儿童插画风', label: '欧美扁平儿童插画风' },
  { value: '日本昭和动漫风', label: '日本昭和动漫风' },
  { value: '复古蒸汽波插画风格', label: '复古蒸汽波插画风格' },
  { value: '复古City Pop风', label: '复古City Pop风' },
  { value: '冷调暗黑少年漫画风', label: '冷调暗黑少年漫画风' },
  { value: '浓彩日系漫画风', label: '浓彩日系漫画风' },
  { value: '90年代日本赛璐璐动画风', label: '90年代日本赛璐璐动画风' },
  { value: '复古波普艺术风', label: '复古波普艺术风' },
  { value: '美式复古好莱坞风', label: '美式复古好莱坞风' },
  { value: '华丽复古戏剧电影风', label: '华丽复古戏剧电影风' },
  { value: '富士xs10胶片风', label: '富士xs10胶片风' },
  { value: '千禧年代国产剧风', label: '千禧年代国产剧风' },
  { value: '复古棚拍武侠电影风', label: '复古棚拍武侠电影风' },
  { value: '东方写意武侠江湖电影', label: '东方写意武侠江湖电影' },
  { value: '港夜迷离胶片电影风', label: '港夜迷离胶片电影风' },
  { value: '现实悬疑冷调风', label: '现实悬疑冷调风' },
  { value: '复古Y2K潮流风', label: '复古Y2K潮流风' },
];
  var LANG_OPTS = ['auto', 'zh', 'en', 'ja', 'ko', 'vi', 'ru', 'ar', 'fr', 'de', 'es', 'pt', 'hi', 'th'];

  /* ---------------- 模型配置表 ---------------- */
  var PG_DOCS = {
    'official-chat-api': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'gpt-6-sol-max',
      // 2026-11-29：整批下线 Claude 系列与旧一批 vxvxvx 文本模型，仅保留 max/high 变体 + Gemini 系列
      // ★ 2026-12-12：gpt-6.1-sol-high / gpt-6.3-astra-high / gpt-6.3-astra-max 新增图片/视频/音频解析
      modelOpts: ['gpt-6-sol-max', 'gpt-6.1-sol-max', 'gpt-6.1-sol-high', 'gpt-6.3-astra-high', 'gpt-6.3-astra-max', 'gemini-3.8-flash-max', 'gemini-3.8-flash-high', 'gemini-4-argon-max', 'gemini-4-argon-high', 'gemini-4-carbon-max'],
      fields: [
        f('system', '系统提示词', 'textarea', { placeholder: '你是一个有用的AI助手。', desc: '可选，作为 system 角色消息前置' }),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '请用三句话介绍你自己。', desc: '必填，用户角色消息内容' }),
        f('images', '参考图片', 'images', { max: 5, desc: '选填，gpt-6.3-astra-* / gpt-6-sol-max / gpt-6.1-sol-max / Gemini 系列支持；gpt-6.1-sol-high 仅文本' }),
        f('videos', '参考视频', 'videos', { max: 1, desc: '选填，仅 gpt-6.3-astra-* / Gemini 系列支持；平台会自动解析画面与台词。单视频建议 ≤18MB' }),
        f('audios', '参考音频', 'audios', { max: 1, desc: '选填，仅 gpt-6.3-astra-* / Gemini 系列支持；平台会自动转写台词并解析声音（wav/mp3/m4a/flac/ogg，≤5 分钟）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gpt-6.3-astra-high' }),
        // ★ 2026-12-15：工具调用（function calling）测试开关
        //   勾选后请求体自动带上 tools + tool_choice=auto，可直接在面板观察 tool_calls 返回。
        f('enable_tools', '工具调用（function calling）', 'switch', {
          default: false,
          desc: '勾选后自动附带示例 tools（get_weather / get_time）并以 tool_choice=auto 提交'
        }),
        f('tool_choice', 'tool_choice', 'select', {
          options: ['auto', 'required', 'none'],
          default: 'auto',
          desc: '仅在开启工具调用时生效；required 强制模型调用工具，none 禁止调用'
        }),
        f('stream', '流式输出', 'switch', { default: false, desc: '开启后逐字返回（SSE）；视频/音频需先完成解析再开始输出' }),
        f('reasoning_effort', '思考强度', 'select', {
          options: ['', 'low', 'medium', 'high', 'xhigh'],
          default: '',
          desc: '仅 gpt-6.3-astra-* 生效；留空走默认。注意上游不支持 none（网关会自动收敛为不下发）'
        }),
        f('max_tokens', '最大输出 tokens', 'number', { default: '', min: 1, max: 200000, desc: '可选，留空则由服务端决定' }),
        f('temperature', 'temperature', 'number', { default: 1, min: 0, max: 2, step: 0.1 })
      ],
      build: function (v) {
        var model = String(v.model || '');
        var isSolHigh = model === 'gpt-6.1-sol-high';
        var supportsVideoAudio = /^gemini-/.test(model)
          || model === 'gpt-6.3-astra-high'
          || model === 'gpt-6.3-astra-max';
        var hasImages = ((v.images || []).length > 0);
        var hasVideoAudio = ((v.videos || []).length > 0) || ((v.audios || []).length > 0);
        if (isSolHigh && (hasImages || hasVideoAudio)) {
          throw new Error('gpt-6.1-sol-high 仅支持文本输入；图片 / 视频 / 音频请切换 gpt-6.3-astra-high、gpt-6.3-astra-max 或 Gemini 系列');
        }
        if (hasVideoAudio && !supportsVideoAudio) {
          throw new Error('当前模型仅支持图片输入；视频 / 音频请切换 gpt-6.3-astra-high、gpt-6.3-astra-max 或 Gemini 系列');
        }

        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { if (u) content.push({ type: 'image_url', image_url: { url: u } }); });
        if (supportsVideoAudio) {
          (v.videos || []).forEach(function (u) { if (u) content.push({ type: 'video_url', video_url: { url: u } }); });
          (v.audios || []).forEach(function (u) { if (u) content.push({ type: 'audio_url', audio_url: { url: u } }); });
        }
        if (content.length === 1 && v.prompt) msgs.push({ role: 'user', content: v.prompt });
        else msgs.push({ role: 'user', content: content });

        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        // ★ 2026-12-15：思考强度（仅 astra 系列上游接受）
        if (v.reasoning_effort && /^gpt-6\.3-astra-/.test(model)) body.reasoning_effort = v.reasoning_effort;
        if (v.enable_tools) {
          body.tools = [
            {
              type: 'function',
              function: {
                name: 'get_weather',
                description: '查询指定城市的天气',
                parameters: {
                  type: 'object',
                  properties: { city: { type: 'string', description: '城市名，例如：北京' } },
                  required: ['city']
                }
              }
            },
            {
              type: 'function',
              function: {
                name: 'get_time',
                description: '查询指定城市的当前时间',
                parameters: {
                  type: 'object',
                  properties: { city: { type: 'string', description: '城市名' } },
                  required: ['city'],
                  additionalProperties: false
                },
                strict: true
              }
            }
          ];
          body.tool_choice = v.tool_choice || 'auto';
        }
        return { path: '/v1/chat/completions', body: body };
      }
    },

    'deepseek-chat': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'deepseek-v4-pro',
      modelOpts: ['deepseek-v4-pro', 'deepseek-flash'],
      fields: [
        f('system', '系统提示词', 'textarea', { placeholder: '你是一个有帮助的助手' }),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '你好，请介绍一下你自己' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'deepseek-v4-pro' }),
        f('thinking', '思考模式', 'switch', { default: false, desc: '开启后返回 reasoning_content 思考内容' }),
        f('reasoning_effort', '推理强度', 'select', { options: ['', 'low', 'medium', 'high'], default: 'medium' }),
        f('max_tokens', '最大输出 tokens', 'number', { default: 8192, min: 1, max: 200000 }),
        f('temperature', 'temperature', 'number', { default: 1, min: 0, max: 2, step: 0.1 }),
        f('top_p', 'top_p', 'number', { default: 1, min: 0, max: 1, step: 0.05 }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        msgs.push({ role: 'user', content: v.prompt });
        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        if (v.thinking) body.thinking = { type: 'enabled' };
        if (v.reasoning_effort) body.reasoning_effort = v.reasoning_effort;
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        if (v.top_p !== '' && v.top_p != null) body.top_p = Number(v.top_p);
        return { path: '/v1/chat/completions', body: body };
      }
    },

    'gemini-38-flash-chat': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'gemini-3.8-flash',
      modelOpts: ['gemini-3.8-flash', 'gemini-3.8-flash-high', 'gemini-3.8-flash-max'],
      fields: [
        f('system', '系统提示词', 'textarea', { placeholder: '你是一个有帮助的助手' }),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '你好，请介绍一下你自己' }),
        // 2026-11-02 新增：图片理解上传（本模型不支持视频，视频请用 gemini-3.8-flash-max）
        f('images', '参考图片', 'images', { max: 5, desc: '选填，本模型仅支持图片理解（不支持视频）；支持本地上传或公网 URL' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gemini-3.8-flash' }),
        f('thinking', '思考模式 reasoning', 'switch', { default: true, desc: '关闭后强制关闭深度思考（thinking_budget=0）' }),
        f('thinking_budget', '思考预算', 'number', { default: '', min: 0, max: 32768, desc: '可选，思考模式开启时生效，非 0 时控制思考长度' }),
        f('max_tokens', '最大输出 tokens', 'number', { default: 65536, min: 1, max: 200000 }),
        f('temperature', 'temperature', 'number', { default: 1, min: 0, max: 2, step: 0.1 }),
        f('top_p', 'top_p', 'number', { default: 1, min: 0, max: 1, step: 0.05 }),
        f('responseMimeType', '响应 MIME', 'select', { options: ['', 'text/plain', 'application/json'], default: '' }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { if (u) content.push({ type: 'image_url', image_url: { url: u } }); });
        if (content.length === 1 && v.prompt) msgs.push({ role: 'user', content: v.prompt });
        else msgs.push({ role: 'user', content: content });
        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        // 思考模式开关：关闭 → thinking_budget=0 强制关闭深度思考；开启 → 有预算则透传
        if (!v.thinking) body.thinking_budget = 0;
        else if (v.thinking_budget !== '' && v.thinking_budget != null) body.thinking_budget = Number(v.thinking_budget);
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        if (v.top_p !== '' && v.top_p != null) body.top_p = Number(v.top_p);
        if (v.responseMimeType) body.responseMimeType = v.responseMimeType;
        return { path: '/v1/chat/completions', body: body };
      }
    },

    'gemini-38-flash-max-chat': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'gemini-3.8-flash-max',
      // ★ 2026-11-12：新增 Gemini 4 系列（同通道同能力，支持图片/视频/音频输入）
      // ★ 2026-11-23：新增火山引擎 doubao-seed-2-1-lite（同面板，多模态上传复用）
      // 注：GM Gemini（gm-*）为独立模型系列，使用独立文档页与独立在线体验面板，不混入本页
      modelOpts: ['gemini-3.8-flash-max', 'gemini-3.8-flash-high', 'gemini-4-argon-max', 'gemini-4-argon-high', 'gemini-4-carbon-max', 'gemini-4-hydrogen-max', 'doubao-seed-2-1-lite-260915', 'gemini-3.8-flash', 'claude-opus-5-5-high', 'claude-opus-5-5-max', 'claude-fable-5-2-max', 'claude-fable-5-2-high'],
      fields: [
        f('system', '系统提示词', 'textarea', {}),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '你好，请介绍一下你自己' }),
        // 2026-11-02 新增：多模态上传（本模型额外支持视频输入）
        f('images', '参考图片', 'images', { max: 5, desc: '选填，支持本地上传或公网 URL' }),
        f('videos', '参考视频', 'videos', { max: 1, desc: '选填，仅 Gemini 模型支持视频理解；支持本地上传或公网 URL' }),
        // ★ 2026-11-12 新增：Gemini 支持音频理解；Claude 不支持音频输入
        f('audios', '参考音频', 'audios', { max: 1, desc: '选填，仅 Gemini 模型支持音频理解（wav/mp3/m4a/flac/ogg 等）；支持本地上传或公网 URL' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gemini-3.8-flash-max' }),
        f('thinking', '思考模式 reasoning', 'switch', { default: true, desc: '仅 Gemini 生效；关闭后强制关闭深度思考（thinking_budget=0）' }),
        f('thinking_budget', '思考预算', 'number', { default: '', min: 0, max: 32768, desc: '仅 Gemini 生效；思考模式开启时生效，非 0 时控制思考长度' }),
        f('max_tokens', '最大输出 tokens', 'number', { default: 65536, min: 1, max: 200000 }),
        f('temperature', 'temperature', 'number', { default: 1, min: 0, max: 2, step: 0.1 }),
        f('top_p', 'top_p', 'number', { default: 1, min: 0, max: 1, step: 0.05 }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var isClaude = /^claude-/.test(String(v.model || ''));
        if (isClaude && (((v.videos || []).length) || ((v.audios || []).length))) {
          throw new Error('Claude 模型仅支持图片输入，请切换到 Gemini 模型使用视频 / 音频');
        }
        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { if (u) content.push({ type: 'image_url', image_url: { url: u } }); });
        if (!isClaude) {
          (v.videos || []).forEach(function (u) { if (u) content.push({ type: 'video_url', video_url: { url: u } }); });
          // ★ 2026-11-12：音频输入（audio_url 类型，网关会转成 Gemini 原生 inlineData / fileData）
          (v.audios || []).forEach(function (u) { if (u) content.push({ type: 'audio_url', audio_url: { url: u } }); });
        }
        if (content.length === 1 && v.prompt) msgs.push({ role: 'user', content: v.prompt });
        else msgs.push({ role: 'user', content: content });
        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        // Gemini 专用思考参数；Claude 使用标准 OpenAI 参数，不发送 thinking_budget
        if (!isClaude) {
          if (!v.thinking) body.thinking_budget = 0;
          else if (v.thinking_budget !== '' && v.thinking_budget != null) body.thinking_budget = Number(v.thinking_budget);
        }
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        if (v.top_p !== '' && v.top_p != null) body.top_p = Number(v.top_p);
        return { path: '/v1/chat/completions', body: body };
      }
    },

    // ★ 2026-11-12 新增：Gemini 4 系列独立面板（对应文档「文本对话（五）Gemini 4 系列」）
    //   与 gemini-38-flash-max-chat 同通道同能力，区别是默认模型为 Gemini 4 系列。
    'gemini-4-chat': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'gemini-4-argon-high',
      modelOpts: ['gemini-4-argon-max', 'gemini-4-argon-high', 'gemini-4-carbon-max', 'gemini-4-hydrogen-max', 'gemini-3.8-flash-max', 'gemini-3.8-flash-high'],
      fields: [
        f('system', '系统提示词', 'textarea', {}),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '你好，请介绍一下你自己' }),
        f('images', '参考图片', 'images', { max: 5, desc: '选填，支持本地上传或公网 URL' }),
        f('videos', '参考视频', 'videos', { max: 1, desc: '选填，支持视频理解；支持本地上传或公网 URL' }),
        f('audios', '参考音频', 'audios', { max: 1, desc: '选填，支持音频理解（wav/mp3/m4a/flac/ogg 等）；支持本地上传或公网 URL' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gemini-4-argon-high' }),
        f('thinking', '思考模式 reasoning', 'switch', { default: true, desc: '关闭后强制关闭深度思考（thinking_budget=0）' }),
        f('thinking_budget', '思考预算', 'number', { default: '', min: 0, max: 32768, desc: '可选，思考模式开启时生效，非 0 时控制思考长度' }),
        f('max_tokens', '最大输出 tokens', 'number', { default: 65536, min: 1, max: 200000 }),
        f('temperature', 'temperature', 'number', { default: 1, min: 0, max: 2, step: 0.1 }),
        f('top_p', 'top_p', 'number', { default: 1, min: 0, max: 1, step: 0.05 }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { if (u) content.push({ type: 'image_url', image_url: { url: u } }); });
        (v.videos || []).forEach(function (u) { if (u) content.push({ type: 'video_url', video_url: { url: u } }); });
        (v.audios || []).forEach(function (u) { if (u) content.push({ type: 'audio_url', audio_url: { url: u } }); });
        if (content.length === 1 && v.prompt) msgs.push({ role: 'user', content: v.prompt });
        else msgs.push({ role: 'user', content: content });
        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        if (!v.thinking) body.thinking_budget = 0;
        else if (v.thinking_budget !== '' && v.thinking_budget != null) body.thinking_budget = Number(v.thinking_budget);
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        if (v.top_p !== '' && v.top_p != null) body.top_p = Number(v.top_p);
        return { path: '/v1/chat/completions', body: body };
      }
    },

    // ★ 2026-11-23 新增：火山引擎 ARK doubao-seed-2-1-lite-260915（OpenAI 兼容端点）
    //   支持文本 / 图片 / 视频 / 音频输入（图片视频支持本地上传与公网 URL），支持流式。
    'doubao-seed-chat': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'doubao-seed-2-1-lite-260915',
      modelOpts: ['doubao-seed-2-1-lite-260915'],
      fields: [
        f('system', '系统提示词', 'textarea', {}),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '你好，请介绍一下你自己' }),
        f('images', '参考图片', 'images', { max: 5, desc: '选填，支持本地上传或公网 URL' }),
        f('videos', '参考视频', 'videos', { max: 1, desc: '选填，支持视频理解（本地上传或公网 URL）' }),
        f('audios', '参考音频', 'audios', { max: 1, desc: '选填，支持音频理解（wav/mp3/m4a/flac/ogg 等）；网关自动转 input_audio' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'doubao-seed-2-1-lite-260915' }),
        f('thinking', '思考模式', 'switch', { default: true, desc: '关闭后 thinking.type=disabled（减少延迟与思考 token）' }),
        // ★ 2026-11-23：模型官方限制：上下文 1024k / 最大输入 1024k / 最大输出 256k / 最大思考 256k
        f('max_tokens', '最大输出 tokens', 'number', { default: 262144, min: 1, max: 262144, desc: '可选，默认取模型最大输出（256k = 262144）' }),
        f('temperature', 'temperature', 'number', { default: 0.7, min: 0, max: 2, step: 0.1 }),
        f('top_p', 'top_p', 'number', { default: 1, min: 0, max: 1, step: 0.05 }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { if (u) content.push({ type: 'image_url', image_url: { url: u } }); });
        (v.videos || []).forEach(function (u) { if (u) content.push({ type: 'video_url', video_url: { url: u } }); });
        (v.audios || []).forEach(function (u) { if (u) content.push({ type: 'audio_url', audio_url: { url: u } }); });
        if (content.length === 1 && v.prompt) msgs.push({ role: 'user', content: v.prompt });
        else msgs.push({ role: 'user', content: content });
        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        body.thinking = { type: v.thinking ? 'enabled' : 'disabled' };
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        if (v.top_p !== '' && v.top_p != null) body.top_p = Number(v.top_p);
        return { path: '/v1/chat/completions', body: body };
      }
    },

    // ★ 2026-12-03 新增：GM Gemini 系列（gm-*）
    //   独立在线体验面板，默认选择更均衡、响应更快的 gm-3.8-flash。
    'gm-gemini-chat': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'gm-3.8-flash',
      modelOpts: ['gm-3.8-flash', 'gm-3.1-pro-preview', 'gm-4-hydrogen', 'gm-4-neon', 'gm-4-carbon', 'gm-4-argon'],
      fields: [
        f('system', '系统提示词', 'textarea', { placeholder: '你是一个有帮助的助手' }),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '你好，请介绍一下你自己' }),
        f('images', '参考图片', 'images', { max: 5, desc: '选填，支持本地上传或公网 URL；网关会转为 Gemini inlineData' }),
        f('videos', '参考视频', 'videos', { max: 1, desc: '选填，支持视频理解；建议使用公网 URL 控制体积（≤18MB）' }),
        f('audios', '参考音频', 'audios', { max: 1, desc: '选填，支持音频理解（wav/mp3/m4a/flac/ogg 等）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gm-3.8-flash', desc: 'gm-3.1-pro-preview / gm-4-argon 思考耗时较长，请耐心等待' }),
        f('thinking', '思考模式 reasoning', 'switch', { default: true, desc: '关闭后发送 thinking_budget=0，强制关闭深度思考' }),
        f('thinking_budget', '思考预算', 'number', { default: '', min: 0, max: 32768, desc: '可选，思考模式开启时生效，非 0 时控制思考长度' }),
        f('max_tokens', '最大输出 tokens', 'number', { default: 65536, min: 1, max: 200000, desc: '思考模型请勿设置过小，避免输出预算不足' }),
        f('temperature', 'temperature', 'number', { default: 1, min: 0, max: 2, step: 0.1 }),
        f('top_p', 'top_p', 'number', { default: 1, min: 0, max: 1, step: 0.05 }),
        f('responseMimeType', '响应 MIME', 'select', { options: ['', 'text/plain', 'application/json'], default: '' }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { if (u) content.push({ type: 'image_url', image_url: { url: u } }); });
        (v.videos || []).forEach(function (u) { if (u) content.push({ type: 'video_url', video_url: { url: u } }); });
        (v.audios || []).forEach(function (u) { if (u) content.push({ type: 'audio_url', audio_url: { url: u } }); });
        if (content.length === 1 && v.prompt) msgs.push({ role: 'user', content: v.prompt });
        else msgs.push({ role: 'user', content: content });
        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        if (!v.thinking) body.thinking_budget = 0;
        else if (v.thinking_budget !== '' && v.thinking_budget != null) body.thinking_budget = Number(v.thinking_budget);
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        if (v.top_p !== '' && v.top_p != null) body.top_p = Number(v.top_p);
        if (v.responseMimeType) body.responseMimeType = v.responseMimeType;
        return { path: '/v1/chat/completions', body: body };
      }
    },

    // ★ 2026-12-19 新增：字节跳动AI（airandian）GLM 文本对话系列
    //   标准 OpenAI 格式，支持 Function Calling、结构化输出、流式返回、上下文缓存
    'glm-chat': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'glm-5.3-flash',
      modelOpts: ['glm-5.3', 'glm-5.3-flash', 'glm-5.3-flashx', 'glm-5.4'],
      fields: [
        f('system', '系统提示词', 'textarea', { placeholder: '你是一个简洁专业的技术助手。' }),
        f('prompt', '用户消息', 'textarea', { required: true, placeholder: '用三句话介绍什么是 Prompt Caching。' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'glm-5.3-flash' }),
        f('reasoning_effort', '思考强度（reasoning_effort）', 'select', {
          options: ['', 'low', 'medium', 'high', 'xhigh', 'max', 'none'],
          default: '',
          desc: 'glm-5.3 / glm-5.3-flashx 仅支持 low / high / max；glm-5.3-flash 支持 low~max；none 仅 glm-5.4 可用（关闭思考）'
        }),
        f('response_format', '结构化输出（response_format）', 'select', {
          options: ['', 'json_object'],
          default: '',
          desc: '选 json_object 时以 JSON 对象返回（提示词中请说明字段）；json_schema 请直接调用 API'
        }),
        f('max_tokens', '最大输出 tokens', 'number', { default: 2048, min: 1, max: 393216, desc: '思考模型建议 ≥ 2048，避免思考占满预算' }),
        f('temperature', 'temperature', 'number', { default: 0.7, min: 0, max: 2, step: 0.1 }),
        f('stream', '流式输出', 'switch', { default: false, desc: 'SSE 流式返回，最后一条 chunk 携带 usage 与 x_costs' })
      ],
      build: function (v) {
        var msgs = [];
        if (v.system) msgs.push({ role: 'system', content: v.system });
        msgs.push({ role: 'user', content: v.prompt });
        var body = { model: v.model, messages: msgs, stream: !!v.stream };
        if (v.reasoning_effort) body.reasoning_effort = v.reasoning_effort;
        if (v.response_format) body.response_format = { type: v.response_format };
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        if (v.temperature !== '' && v.temperature != null) body.temperature = Number(v.temperature);
        return { path: '/v1/chat/completions', body: body };
      }
    },

    'dashscope-embedding': {
      method: 'POST', path: '/v1/embeddings', kind: 'sync', model: 'qwen3.7-text-embedding',
      modelOpts: ['qwen3.7-text-embedding'],
      fields: [
        f('input', '输入文本', 'textarea', { required: true, placeholder: '衣服的质量杠杠的，很漂亮，不枉我等了这么久啊，喜欢，以后还来这里买', desc: '必填，支持单条文本' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'qwen3.7-text-embedding' }),
        f('dimensions', '向量维度', 'number', { default: 1024, min: 64, max: 4096 }),
        f('encoding_format', '编码格式', 'select', { options: ['float', 'base64'], default: 'float' })
      ],
      build: function (v) {
        var body = { model: v.model, input: v.input };
        if (v.dimensions) body.dimensions = Number(v.dimensions);
        if (v.encoding_format) body.encoding_format = v.encoding_format;
        return { path: '/v1/embeddings', body: body };
      }
    },

    'dashscope-rerank': {
      method: 'POST', path: '/v1/rerank', kind: 'sync', model: 'qwen3.7-text-rerank',
      modelOpts: ['qwen3.7-text-rerank'],
      fields: [
        f('query', '查询 query', 'textarea', { required: true, placeholder: '什么是文本排序模型' }),
        f('documents', '候选文档（每行一条）', 'textarea', { required: true, placeholder: '文本排序模型广泛用于搜索引擎和推荐系统中…\n量子计算是计算科学的一个前沿领域', desc: '必填，每行一条文档' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'qwen3.7-text-rerank' }),
        f('top_n', '返回条数 top_n', 'number', { default: '', min: 1, max: 100, desc: '留空返回全部' }),
        f('instruct', 'instruct 指令', 'textarea', { placeholder: 'Given a product search query, retrieve relevant product descriptions…' })
      ],
      build: function (v) {
        var docs = String(v.documents || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        var body = { model: v.model, input: { query: v.query, documents: docs } };
        var p = {};
        if (v.top_n) p.top_n = Number(v.top_n);
        if (v.instruct) p.instruct = v.instruct;
        if (Object.keys(p).length) body.parameters = p;
        return { path: '/v1/rerank', body: body };
      }
    },

    'web-search-api': {
      method: 'POST', path: '/v1/tools/search', kind: 'sync', model: 'web-search',
      fields: [
        f('query', '搜索词', 'textarea', { required: true, placeholder: 'DeepSeek V4 模型 发布', desc: '1～128 个 Unicode 字符，不能全为空白，支持 site:/lang:/after: 等搜索语法' }),
        f('count', '返回条数', 'number', { default: 5, min: 1, max: 50 }),
        f('ori_question', '用户原始问题', 'textarea', { placeholder: '选填，触发搜索的原始问题，有助于理解搜索意图' }),
        f('localization', '本地化 IP', 'text', { placeholder: '选填，用于优先返回本地化搜索结果的 IP 地址' }),
        f('need_content', '返回网页正文', 'switch', { default: false, desc: '开启后在 content 中返回网页正文' })
      ],
      build: function (v) {
        var body = { query: v.query, count: Number(v.count || 5) };
        if (v.ori_question) body.ori_question = v.ori_question;
        if (v.localization) body.localization = v.localization;
        body.need_content = !!v.need_content;
        return { path: '/v1/tools/search', body: body };
      }
    },

    'web-fetch-api': {
      method: 'POST', path: '/v1/tools/fetch', kind: 'sync', model: 'web-fetch',
      fields: [
        f('url', '网页地址', 'text', { required: true, placeholder: 'https://example.com/article', desc: '≤8192 字符，必须为含 host 的 HTTP/HTTPS URL，不能携带用户名或密码' })
      ],
      build: function (v) {
        return { path: '/v1/tools/fetch', body: { url: String(v.url || '').trim() } };
      }
    },

    // 2026-11-14 新增：DeepSeek OCR / TTS / ASR 在线体验
    'deepseek-ocr-api': {
      method: 'POST', path: '/v1/tools/ocr', kind: 'sync', model: 'deepseek-ocr',
      fields: [
        f('file', '待识别文件', 'file', {
          required: true,
          accept: '.pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff',
          maxSize: 100 * 1024 * 1024,
          desc: '支持 PDF / Word / PowerPoint / 图片，文件 ≤ 100 MiB、≤ 1,000 页'
        }),
        f('purpose', '识别模式', 'select', {
          default: 'text_recognition',
          options: [
            { value: 'text_recognition', label: 'text_recognition · 纯文本提取' },
            { value: 'rich_layout_recognition', label: 'rich_layout_recognition · 含版面坐标' }
          ],
          desc: '不含图片的 Word/PPT 在 text_recognition 下直接提取文字'
        })
      ],
      build: function (v) {
        var file = v.file;
        var form = new FormData();
        if (file) form.append('file', file, file.name || 'upload');
        form.append('purpose', v.purpose || 'text_recognition');
        return {
          path: '/v1/tools/ocr',
          form: form,
          preview: 'multipart/form-data\nfile: ' + (file ? file.name : '(未选择)') + '\npurpose: ' + (v.purpose || 'text_recognition')
        };
      }
    },

    'deepseek-tts-api': {
      method: 'POST', path: '/v1/tools/tts', kind: 'audio', model: 'deepseek-tts',
      fields: [
        f('text', '朗读文本', 'textarea', { required: true, placeholder: '你好，我是 DeepSeek。', desc: '最多 10,000 计费字符（汉字算 2 字符，其他算 1 字符）' }),
        f('voice_id', '音色', 'select', {
          default: 'stella',
          options: [
            { value: 'stella', label: 'stella · 女声（默认）' },
            { value: 'tide', label: 'tide · 男声' }
          ]
        }),
        f('format', '音频格式', 'select', {
          default: 'wav',
          options: [
            { value: 'wav', label: 'wav · audio/wav' },
            { value: 'pcm', label: 'pcm · 24kHz / 16bit / 单声道' }
          ]
        }),
        f('filter_markdown', '去除 Markdown', 'switch', { default: true, desc: '朗读前是否去除文本中的 Markdown 格式' })
      ],
      build: function (v) {
        return {
          path: '/v1/tools/tts',
          body: {
            text: v.text,
            voice_id: v.voice_id || 'stella',
            format: v.format || 'wav',
            filter_markdown: !!v.filter_markdown
          }
        };
      }
    },

    'deepseek-asr-api': {
      method: 'POST', path: '/v1/tools/asr', kind: 'sync', model: 'deepseek-asr',
      fields: [
        f('file', '待识别音频', 'file', {
          required: true,
          accept: '.wav,.ogg,.opus,audio/wav,audio/ogg',
          maxSize: 8 * 1024 * 1024,
          desc: '16 位 PCM WAV 或 Ogg Opus，文件 ≤ 8 MiB、时长 ≤ 120 秒'
        })
      ],
      build: function (v) {
        var file = v.file;
        var form = new FormData();
        if (file) form.append('file', file, file.name || 'audio.wav');
        return {
          path: '/v1/tools/asr',
          form: form,
          preview: 'multipart/form-data\nfile: ' + (file ? file.name : '(未选择)')
        };
      }
    },

    'vision-router-img': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'vision-image',
      modelOpts: ['vision-image'],
      fields: [
        // 提问内容非必填：后端在 content 不含 text 时自动注入 8 维度图片逆向解构 system prompt
        f('prompt', '提问内容', 'textarea', { placeholder: '选填，不填则由后端自动套用图片逆向解构提示词' }),
        f('images', '参考图', 'images', { required: true, max: 5, desc: '支持本地上传或填写公网 URL' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'vision-image' }),
        f('max_tokens', '最大输出 tokens', 'number', { default: 65536, min: 1, max: 200000 }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { content.push({ type: 'image_url', image_url: { url: u } }); });
        var body = { model: v.model, messages: [{ role: 'user', content: content }], stream: !!v.stream };
        if (v.max_tokens) body.max_tokens = Number(v.max_tokens);
        return { path: '/v1/chat/completions', body: body };
      }
    },

    'vision-router-video': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'vision-video',
      modelOpts: ['vision-video'],
      fields: [
        // 2026-12-17：支持图片 / 视频 / 音频自动解析；视频默认提示词「逐帧解析视频分镜提示词内容」
        f('prompt', '提示词', 'textarea', { placeholder: '选填，视频留空时默认使用「逐帧解析视频分镜提示词内容」' }),
        f('images', '参考图片', 'images', { max: 5, desc: '选填，支持本地上传或填写公网 URL' }),
        f('videos', '参考视频', 'videos', { max: 1, desc: '选填，支持本地上传或填写公网 URL' }),
        f('audios', '参考音频', 'audios', { max: 1, desc: '选填，支持本地上传或填写公网 URL' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'vision-video' }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var content = [];
        if (v.prompt) content.push({ type: 'text', text: v.prompt });
        (v.images || []).forEach(function (u) { if (u) content.push({ type: 'image_url', image_url: { url: u } }); });
        (v.videos || []).forEach(function (u) { if (u) content.push({ type: 'video_url', video_url: { url: u } }); });
        (v.audios || []).forEach(function (u) { if (u) content.push({ type: 'audio_url', audio_url: { url: u } }); });
        if (!content.length) content.push({ type: 'text', text: '逐帧解析视频分镜提示词内容' });
        var body = { model: v.model, messages: [{ role: 'user', content: content }], stream: !!v.stream };
        return { path: '/v1/chat/completions', body: body };
      }
    },

    'minimax-h3-prompt-api': {
      method: 'POST', path: '/v1/chat/completions', kind: 'chat', model: 'minimax-h3-prompt',
      modelOpts: ['minimax-h3-prompt'],
      fields: [
        f('prompt', '文案 / 剧本', 'textarea', { required: true, placeholder: '美女手持产品向顾客："记住这款中成补品，一养二补三调..."' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'minimax-h3-prompt' }),
        f('aspect_ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1', '3:4', '4:3'], default: '9:16' }),
        f('output_language', '输出语言', 'select', { options: ['zh', 'en', 'ja', 'ko'], default: 'zh' }),
        // 2026-11-08：单分镜最长时长改为固定 15/30 秒下拉
        f('max_shot_duration', '单分镜最长时长（秒）', 'select', { options: ['15', '30'], default: '15' }),
        // 2026-11-06：style 语义改为「统一视觉风格」——132 分镜风格库手选 + auto 自动识别；
        //   达人口播人设风格（seeding/interview/…）仅属于数字人四模型，已从这里移除
        f('style', '分镜风格（统一视觉风格）', 'select', { options: STORYBOARD_STYLE_OPTS, default: 'auto', desc: 'auto=按剧本题材自动识别；手选后硬锁定该风格（132 个分镜风格库预设）' }),
        f('stream', '流式输出', 'switch', { default: false })
      ],
      build: function (v) {
        var body = {
          model: v.model,
          messages: [{ role: 'user', content: v.prompt || '' }],
          stream: !!v.stream
        };
        if (v.aspect_ratio) body.aspect_ratio = v.aspect_ratio;
        if (v.output_language) body.output_language = v.output_language;
        if (v.max_shot_duration) body.max_shot_duration = Number(v.max_shot_duration);
        if (v.style) body.style = v.style;
        return { path: '/v1/chat/completions', body: body };
      }
    },

    'router-api-img': {
      method: 'POST', path: '/v1/router/generate', kind: 'async', poll: '/v1/router/generate/',
      model: 'image-2-pro',
      modelOpts: ['image-2-pro'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一只在太空漫步的柴犬，写实风格' }),
        f('images', '参考图', 'images', { max: 10 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'image-2-pro' }),
        f('aspectRatio', '宽高比', 'select', { options: ['1:1', '9:16', '16:9', '4:3', '3:4'], default: '1:1' }),
        f('imageSize', '图片尺寸', 'select', { options: ['1K', '2K', '4K'], default: '2K' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, aspectRatio: v.aspectRatio, imageSize: v.imageSize };
        if ((v.images || []).length) body.images = v.images;
        return { path: '/v1/router/generate', body: body };
      }
    },

    'agnes-image-api': {
      method: 'POST', path: '/v1/agnes/generate', kind: 'async', poll: '/v1/agnes/generate/',
      model: 'agnes-image-2.5-flash',
      modelOpts: ['agnes-image-2.5-flash'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '生成一个中国女人照片，自然光，写实人像摄影风格' }),
        f('images', '参考图（图生图 / 多图融合）', 'images', { max: 10, desc: '图生图时必填，服务端统一按数组收集' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'agnes-image-2.5-flash' }),
        f('size', '分辨率', 'select', { options: ['1K', '2K', '4K'], default: '2K' }),
        f('ratio', '宽高比', 'select', { options: ['1:1', '9:16', '16:9', '4:3', '3:4'], default: '9:16' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, size: v.size, ratio: v.ratio };
        if ((v.images || []).length) body.image = v.images;
        return { path: '/v1/agnes/generate', body: body };
      }
    },

    'lconai-image-api': {
      method: 'POST', path: '/v1/lconai/image', kind: 'async', poll: '/v1/lconai/image/',
      model: 'gpt-image-2.6-flare',
      modelOpts: ['gpt-image-2', 'gpt-image-2-pro', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一只在太空漫步的柴犬，写实风格' }),
        f('images', '参考图', 'images', { max: 10 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gpt-image-2.6-flare' }),
        f('n', '生成数量', 'number', { default: 1, min: 1, max: 10 }),
        f('size', '尺寸', 'select', { options: ['1024x1024', '1024x1536', '1536x1024', 'auto'], default: '1024x1536' }),
        f('quality', '渲染质量', 'select', { options: ['auto', 'high', 'medium', 'low'], default: 'auto' }),
        f('background', '背景', 'select', { options: ['auto', 'transparent', 'opaque'], default: 'auto' }),
        f('output_format', '输出格式', 'select', { options: ['png', 'jpeg', 'webp'], default: 'png' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, n: Number(v.n || 1), size: v.size, quality: v.quality, background: v.background, output_format: v.output_format };
        if ((v.images || []).length) body.image = v.images;
        return { path: '/v1/lconai/image', body: body };
      }
    },

    'tt-image-api': {
      method: 'POST', path: '/v1/xingba/image', kind: 'async', poll: '/v1/xingba/image/',
      model: 'gpt-image-2-guan',
      modelOpts: ['gpt-image-2-guan', 'banana-3', 'gemini-3.1-flash-image-preview', 'gemini-3-pro-image-preview'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一个女人手持手机在打电话' }),
        f('images', '参考图', 'images', { max: 14 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gpt-image-2-guan' }),
        f('params.aspect_ratio', '宽高比（GPT 系列）', 'select', { options: ['1:1', '9:16', '16:9', '4:3', '3:4'], default: '1:1', desc: 'params.aspect_ratio，Gemini / banana-3 系列忽略' }),
        f('params.aspectRatio', '宽高比（Gemini / banana-3 系列）', 'select', { options: ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9', '1:4', '4:1', '1:8', '8:1'], default: '1:1', desc: 'params.aspectRatio，GPT 系列忽略' }),
        f('params.resolution', '分辨率（GPT 系列）', 'select', { options: ['1K', '2K', '4K'], default: '1K', desc: 'params.resolution' }),
        f('params.imageSize', '分辨率（Gemini / banana-3 系列）', 'select', { options: ['1K', '2K', '4K', '8K'], default: '2K', desc: 'params.imageSize；8K 仅 banana-3 支持' }),
        f('params.thinkingLevel', '思考等级（banana-3）', 'select', { options: ['minimal', 'medium', 'high'], default: 'minimal', desc: 'params.thinkingLevel，仅 banana-3 支持' }),
        f('params.background', '背景（banana-3）', 'select', { options: ['AUTO', 'OPAQUE', 'TRANSPARENT'], default: 'AUTO', desc: 'params.background，TRANSPARENT 输出透明背景 PNG，仅 banana-3 支持' }),
        f('params.web_search', '联网搜索（banana-3）', 'select', { options: ['true', 'false'], default: 'false', desc: 'params.web_search，开启后允许模型联网检索素材，仅 banana-3 支持' }),
        f('params.quality', '渲染质量', 'select', { options: ['auto', 'high', 'medium', 'low'], default: 'auto', desc: 'params.quality，GPT 系列使用' }),
        f('params.n', '生成数量', 'number', { default: 1, min: 1, max: 10, desc: 'params.n' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, params: {} };
        var p = body.params;
        if (v['params.aspect_ratio']) p.aspect_ratio = v['params.aspect_ratio'];
        if (v['params.aspectRatio']) p.aspectRatio = v['params.aspectRatio'];
        if (v['params.resolution']) p.resolution = v['params.resolution'];
        if (v['params.imageSize']) p.imageSize = v['params.imageSize'];
        if (v.model === 'banana-3') {
          if (v['params.thinkingLevel']) p.thinkingLevel = v['params.thinkingLevel'];
          if (v['params.background']) p.background = v['params.background'];
          if (v['params.web_search'] === 'true') p.web_search = true;
        } else {
          if (v['params.quality']) p.quality = v['params.quality'];
        }
        if (v['params.n']) p.n = Number(v['params.n']);
        if ((v.images || []).length) p.images = v.images;
        return { path: '/v1/xingba/image', body: body };
      }
    },

    'seedream-5-image-api': {
      method: 'POST', path: '/v1/images/generations', kind: 'async', poll: '/v1/images/generations/',
      model: 'doubao-seedream-5-0-pro',
      modelOpts: ['doubao-seedream-5-0-pro', 'doubao-seedream-5-0-flash', 'doubao-seedream-5-5'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一只橘猫在阳光下的草地上奔跑', desc: '300 字以内效果最佳' }),
        f('images', '参考图', 'images', { max: 10, desc: '留空则为文生图；最多 10 张参考图' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'doubao-seedream-5-0-pro', desc: 'Seedream 5.5（doubao-seedream-5-5，即梦 5.5）支持 1K/2K/4K；Seedream 5.0 pro 支持 1K/2K；Seedream 5.0 flash 仅 2K' }),
        // 2026-12-19：按模型动态给分辨率选项（flash 仅 2K；pro 1K/2K；5.5 1K/2K/4K）；也可传宽高像素 宽x高
        f('size', '分辨率', 'select', {
          options: function (v) {
            if (v.model === 'doubao-seedream-5-0-flash') return ['2K'];
            if (v.model === 'doubao-seedream-5-5') return ['1K', '2K', '4K'];
            return ['1K', '2K'];
          },
          default: '1K',
          desc: 'Seedream 5.0 flash 仅支持 2K；Seedream 5.0 pro 支持 1K / 2K；Seedream 5.5（doubao-seedream-5-5，即梦 5.5）支持 1K / 2K / 4K；也可传宽高像素 宽x高'
        }),
        f('n', '生成数量', 'number', { default: 1, min: 1, max: 10, desc: 'n' })
      ],
      // 2026-12-19：模型切换 → size 校正到新模型支持的档位，并重渲染下拉选项
      modelOnChange: function (cfg, newModel) {
        var v = state.values;
        if (newModel === 'doubao-seedream-5-0-flash') v.size = '2K';
        else if (newModel === 'doubao-seedream-5-0-pro') { if (v.size !== '1K' && v.size !== '2K') v.size = '1K'; }
        else if (newModel === 'doubao-seedream-5-5') { if (v.size !== '1K' && v.size !== '2K' && v.size !== '4K') v.size = '1K'; }
        renderFields();
      },
      build: function (v) {
        var size = v.size;
        if (v.model === 'doubao-seedream-5-0-flash') {
          size = '2K';   // 2026-12-19：flash 仅支持 2K
        } else if (v.model === 'doubao-seedream-5-0-pro') {
          if (size !== '1K' && size !== '2K') size = '1K';
        } else if (v.model === 'doubao-seedream-5-5') {
          if (size !== '1K' && size !== '2K' && size !== '4K') size = '1K';
        }
        var body = {
          model: v.model,
          prompt: v.prompt,
          size: size,
          n: Number(v.n || 1)
        };
        if ((v.images || []).length) body.image = v.images;
        return { path: '/v1/images/generations', body: body };
      }
    },

    'texpress-image-api': {
      method: 'POST', path: '/v1/texpress/image', kind: 'async', poll: '/v1/texpress/image/',
      model: 'gpt-2.6-flare',
      modelOpts: ['gpt-2.6-flare', 'gpt-2.6-sunburst'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一个女人站在海边，夕阳西下，电影质感' }),
        f('images', '参考图', 'images', { max: 10, desc: '填写后自动切换到 /v1/texpress/image/edit 图生图接口' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'gpt-2.6-flare' }),
        f('n', '生成数量', 'number', { default: 1, min: 1, max: 10 }),
        f('quality', '质量', 'select', { options: ['high', 'medium', 'low'], default: 'high' }),
        f('size', '尺寸', 'select', { options: ['1024x1024', '1024x1536', '1536x1024', '1440x2560', '2560x1440'], default: '1440x2560' }),
        f('transparent', '透明背景', 'switch', { default: false, desc: '仅 PNG 生效' }),
        f('moderation', '审核级别', 'select', { options: ['low', 'auto'], default: 'low' }),
        f('input_fidelity', '参考图保真度', 'number', { default: 1, min: 0, max: 1 })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, n: Number(v.n || 1), quality: v.quality, size: v.size, transparent: !!v.transparent, moderation: v.moderation, input_fidelity: Number(v.input_fidelity || 1) };
        var path = '/v1/texpress/image';
        if ((v.images || []).length) {
          path = '/v1/texpress/image/edit';
          body.images = v.images.map(function (u) { return { image_url: u }; });
        }
        return { path: path, body: body };
      }
    },

    // 2026-12-18：router-api 特价视频模型（3 个独立页面，各自独立对接）
    'router-seedance-2.5': {
      method: 'POST', path: '/v1/router/generate', kind: 'async', poll: '/v1/router/generate/',
      model: 'seedance-2.5-router',
      modelOpts: ['seedance-2.5-router'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '镜头缓慢绕过山间木屋，远处群山被晨光照亮' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'seedance-2.5-router' }),
        f('ratio', '画面比例', 'select', { options: ['16:9', '9:16', '1:1'], default: '16:9' }),
        f('duration', '时长（秒）', 'number', { default: 15, min: 1, max: 60, desc: '目标时长（秒），建议显式指定' }),
        f('generateAudio', '生成音频', 'switch', { default: true }),
        f('images', '参考图片', 'images', { max: 9, desc: '参考图片 URL（字符串数组 referenceImages）' }),
        f('videos', '参考视频', 'videos', { max: 3, desc: '参考视频 URL（字符串数组 referenceVideos）' }),
        f('audios', '参考音频', 'audios', { max: 3, desc: '参考音频 URL（字符串数组 referenceAudios）' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, ratio: v.ratio, duration: Number(v.duration || 15), generateAudio: !!v.generateAudio };
        if ((v.images || []).length) body.referenceImages = v.images;
        if ((v.videos || []).length) body.referenceVideos = v.videos;
        if ((v.audios || []).length) body.referenceAudios = v.audios;
        return { path: '/v1/router/generate', body: body };
      }
    },

    'router-happywan': {
      method: 'POST', path: '/v1/router/generate', kind: 'async', poll: '/v1/router/generate/',
      model: 'happywan-router',
      modelOpts: ['happywan-router'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '杯中的咖啡冒出热气，镜头平稳推近' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'happywan-router' }),
        f('ratio', '画面比例', 'select', { options: ['16:9', '9:16', '1:1'], default: '16:9' }),
        f('duration', '时长（秒）', 'number', { default: 15, min: 1, max: 60, desc: '目标时长（秒），建议显式指定' }),
        f('generateAudio', '生成音频', 'switch', { default: true }),
        f('images', '参考图片', 'images', { max: 9, desc: '参考图片 URL（字符串数组 referenceImages）' }),
        f('videos', '参考视频', 'videos', { max: 3, desc: '参考视频 URL（字符串数组 referenceVideos）' }),
        f('audios', '参考音频', 'audios', { max: 3, desc: '参考音频 URL（字符串数组 referenceAudios）' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, ratio: v.ratio, duration: Number(v.duration || 15), generateAudio: !!v.generateAudio };
        if ((v.images || []).length) body.referenceImages = v.images;
        if ((v.videos || []).length) body.referenceVideos = v.videos;
        if ((v.audios || []).length) body.referenceAudios = v.audios;
        return { path: '/v1/router/generate', body: body };
      }
    },

    'router-seedance-2.0-full': {
      method: 'POST', path: '/v1/router/generate', kind: 'async', poll: '/v1/router/generate/',
      model: 'seedance-2.0-full-router',
      modelOpts: ['seedance-2.0-full-router'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '沿着参考图中的林间小路向前推进，树叶在微风中轻轻摇动' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'seedance-2.0-full-router' }),
        f('resolution', '分辨率', 'select', { options: ['720p'], default: '720p', desc: '特价模型仅支持 720p' }),
        f('ratio', '画面比例', 'select', { options: ['16:9', '9:16', '1:1'], default: '16:9' }),
        f('duration', '时长（秒）', 'number', { default: 4, min: 1, max: 30, desc: '目标时长（秒）' }),
        f('images', '参考图片', 'images', { max: 9, desc: '参考图片 URL（字符串数组 referenceImages）' }),
        f('videos', '参考视频', 'videos', { max: 3, desc: '参考视频 URL（字符串数组 referenceVideos）' }),
        f('audios', '参考音频', 'audios', { max: 3, desc: '参考音频 URL（字符串数组 referenceAudios）' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, resolution: v.resolution || '720p', ratio: v.ratio, duration: Number(v.duration || 4) };
        if ((v.images || []).length) body.referenceImages = v.images;
        if ((v.videos || []).length) body.referenceVideos = v.videos;
        if ((v.audios || []).length) body.referenceAudios = v.audios;
        return { path: '/v1/router/generate', body: body };
      }
    },

    'router-api-vod': {
      method: 'POST', path: '/v1/router/generate', kind: 'async', poll: '/v1/router/generate/',
      model: 'minimax-h3-news',
      modelOpts: ['minimax-h3-news'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一条介绍新能源汽车的新闻短视频' }),
        f('images', '参考图', 'images', { max: 9 }),
        f('audios', '参考音频', 'audios', { max: 3 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'minimax-h3-news' }),
        f('ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '9:16' }),
        f('duration', '时长（秒）', 'number', { default: 10, min: 1, max: 60 })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, ratio: v.ratio, duration: Number(v.duration || 10) };
        if ((v.images || []).length) body.referenceImages = v.images;
        if ((v.audios || []).length) body.referenceAudios = v.audios;
        return { path: '/v1/router/generate', body: body };
      }
    },

    'enhance': {
      method: 'POST', path: '/v1/enhance', kind: 'async', poll: '/v1/enhance/',
      model: 'eh-fast',
      modelOpts: ['eh-std', 'eh-pro', 'eh-fast', 'eh-llm'],
      fields: [
        f('videos', '待增强视频', 'videos', { required: true, max: 1, desc: '单个视频文件，公网 URL' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'eh-fast' }),
        f('resolution', '目标分辨率', 'select', { options: ['480p', '540p', '720p', '1080p', '2k', '4k'], default: '1080p' }),
        f('bitrate_level', '码率等级', 'select', { options: ['high', 'medium', 'low'], default: 'high' }),
        f('fps', '目标帧率', 'number', { default: '', min: 15, max: 120, desc: '留空则保持原帧率' })
      ],
      build: function (v) {
        var body = { model: v.model, video_url: (v.videos || [])[0] || '' };
        if (v.resolution) body.resolution = v.resolution;
        if (v.bitrate_level) body.bitrate_level = v.bitrate_level;
        if (v.fps !== '' && v.fps != null) body.fps = Number(v.fps);
        return { path: '/v1/enhance', body: body };
      }
    },

    'Seedance': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'sd-2.0-fast',
      modelOpts: ['sd-2.0-fast', 'sd-2.0-full', 'sd-2.0-mini', 'sd-2.5'],
      // 2026-11-01：火山 SD2.0 系列参考素材必须先入库方舟资产库并通过内容审核，
      //   上传/填写后自动换成 asset://<assetId>，禁止把公网地址传给上游 ARK。
      assetAudit: { images: 'Image', videos: 'Video', audios: 'Audio' },
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一只小猫在月光下奔跑，电影感镜头' }),
        f('images', '参考图', 'images', { max: 10 }),
        f('videos', '参考视频', 'videos', { max: 3 }),
        f('audios', '参考音频', 'audios', { max: 3 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'sd-2.0-fast' }),
        f('resolution', '分辨率', 'select', { options: ['480p', '720p', '1080p'], default: '720p' }),
        f('ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1', '4:3', '3:4', '21:9'], default: '16:9' }),
        f('duration', '时长（秒）', 'number', { default: 5, min: 1, max: 30 }),
        f('generate_audio', '生成音频', 'switch', { default: true }),
        f('omni_reference_task_type', '参考生任务类型', 'select', { options: ['', 'auto', 'first_last_frame', 'reference_to_video'], default: '' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, resolution: v.resolution, ratio: v.ratio, duration: Number(v.duration || 5), generate_audio: !!v.generate_audio };
        // 2026-11-01：只允许 asset:// 素材 ID 进入请求体，公网地址一律拦截
        var imgs = onlyAssetUrls(v.images, '参考图');
        var vids = onlyAssetUrls(v.videos, '参考视频');
        var auds = onlyAssetUrls(v.audios, '参考音频');
        if (imgs.length) body.referenceImages = imgs;
        if (vids.length) body.referenceVideos = vids;
        if (auds.length) body.referenceAudios = auds;
        if (v.omni_reference_task_type) body.omni_reference_task_type = v.omni_reference_task_type;
        return { path: '/v1/generate', body: body };
      }
    },

    // 2026-12-20：Seedance 2.6 / Seedance 2.6 Flash 视频生成（字节跳动AI/airandian 上游 /v1/videos）
    //   支持 文生视频 / 首尾帧 / 全能参考（图+视频+音频）；只按秒计费（参考视频总秒数 + 生成视频秒数）
    //   seconds 整数 4~30（默认 4，不支持 -1）；ratio 不支持 adaptive；rd-2.6 支持 720p/1080p/4k；rd-2.6-flash 支持 720p/1080p
    'seedance-2.6': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'rd-2.6',
      modelOpts: ['rd-2.6', 'rd-2.6-flash'],
      assetAudit: { images: 'Image', videos: 'Video', audios: 'Audio' },
      assetAuditChannel: 'randian',
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '雨夜霓虹街道，镜头平稳向前推进。', desc: '所有模式必填，非空，最长 15,000 字符' }),
        f('mode', '生成模式', 'select', {
          options: [
            { value: 'text', label: '文生视频（无素材）' },
            { value: 'first_last_frames', label: '首尾帧（首帧 / 首帧+尾帧）' },
            { value: 'omni_reference', label: '全能参考（图 + 视频 + 音频）' }
          ],
          default: 'text', desc: '按所传素材选择对应模式；首尾帧与全能参考素材不可混用'
        }),
        f('first_frame', '首帧图片', 'images', {
          max: 1, desc: '首尾帧模式必填 1 张首帧图片（公网 HTTPS 直链；上传走素材库审核会还原为原始公网地址）',
          visibleWhen: function (v) { return v.mode === 'first_last_frames'; }
        }),
        f('last_frame', '尾帧图片（可选）', 'images', {
          max: 1, desc: '可选 1 张尾帧图片，必须与首帧成对使用',
          visibleWhen: function (v) { return v.mode === 'first_last_frames'; }
        }),
        f('images', '参考图', 'images', {
          max: 30, desc: '全能参考图片（rd-2.6 最多 30 张；rd-2.6-flash 最多 10 张）',
          visibleWhen: function (v) { return v.mode === 'omni_reference'; }
        }),
        f('videos', '参考视频', 'videos', {
          max: 10, desc: '全能参考视频（rd-2.6 最多 10 段；rd-2.6-flash 最多 5 段；单文件 ≤ 50MB、总时长 ≤ 30.2 秒；计入计费秒数）',
          visibleWhen: function (v) { return v.mode === 'omni_reference'; }
        }),
        f('audios', '参考音频', 'audios', {
          max: 10, desc: '全能参考音频（rd-2.6 最多 10 段；rd-2.6-flash 最多 5 段；可单独使用）',
          visibleWhen: function (v) { return v.mode === 'omni_reference'; }
        }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'rd-2.6' }),
        f('resolution', '分辨率', 'select', { options: ['720p', '1080p', '4k'], default: '720p', desc: 'rd-2.6 支持 720p / 1080p / 4k；rd-2.6-flash 仅支持 720p / 1080p' }),
        f('ratio', '画面比例', 'select', { options: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'], default: '16:9', desc: '具体比例（不支持 adaptive）' }),
        f('duration', '时长（秒）', 'number', { default: 5, min: 4, max: 30, desc: '整数 4~30；默认 4；不支持自动时长 -1' })
      ],
      fieldOnChange: function (cfg, key, newValue) {
        if (key === 'mode') {
          var v0 = state.values;
          if (newValue !== 'omni_reference') { v0.videos = []; v0.audios = []; v0.images = []; }
          if (newValue !== 'first_last_frames') { v0.first_frame = []; v0.last_frame = []; }
        } else if (key === 'model') {
          var v1 = state.values;
          if (newValue === 'rd-2.6-flash' && v1.resolution === '4k') v1.resolution = '1080p';
        }
        renderFields();
      },
      build: function (v) {
        var model = v.model || 'rd-2.6';
        var isFlash = (model === 'rd-2.6-flash');
        var prompt = String(v.prompt || '').trim();
        if (!prompt) throw new Error(model + ' 提示词必填');
        if (prompt.length > 15000) throw new Error(model + ' 提示词最长 15,000 字符（当前 ' + prompt.length + ' 字符）');
        var seconds = Number(v.duration);
        if (!isFinite(seconds) || Math.floor(seconds) !== seconds || seconds < 4 || seconds > 30) {
          throw new Error(model + ' seconds 必须是 4~30 的整数（不支持自动时长 -1）');
        }
        var resolution = v.resolution || '720p';
        var allowedRes = isFlash ? ['720p', '1080p'] : ['720p', '1080p', '4k'];
        if (allowedRes.indexOf(resolution) < 0) throw new Error(model + ' resolution 仅支持 ' + allowedRes.join(' / '));
        var ratios = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'];
        var ratio = v.ratio || '16:9';
        if (ratios.indexOf(ratio) < 0) throw new Error(model + ' ratio 不支持 adaptive，请选择具体比例');
        var mode = v.mode || 'text';
        var mapUrls = function (arr) {
          return (arr || []).map(function (u) { return String(u || '').trim(); }).filter(Boolean);
        };
        var body = { model: model, prompt: prompt, seconds: seconds, resolution: resolution, ratio: ratio };
        if (mode === 'first_last_frames') {
          var ff = mapUrls(v.first_frame);
          var lf = mapUrls(v.last_frame);
          if (ff.length !== 1) throw new Error(model + ' 首尾帧模式必须上传 1 张首帧图片');
          if (lf.length > 1) throw new Error(model + ' 尾帧图片最多 1 张');
          body.mode = 'first_last_frames';
          body.first_frame_image_url = ff[0];
          if (lf.length) body.last_frame_image_url = lf[0];
        } else if (mode === 'omni_reference') {
          var imgs = mapUrls(v.images);
          var vids = mapUrls(v.videos);
          var auds = mapUrls(v.audios);
          if (!imgs.length && !vids.length && !auds.length) throw new Error('全能参考模式至少需要 1 项参考素材（图 / 视频 / 音频）');
          var maxImg = isFlash ? 10 : 30;
          var maxVid = isFlash ? 5 : 10;
          var maxAud = isFlash ? 5 : 10;
          if (imgs.length > maxImg) throw new Error(model + ' 参考图最多 ' + maxImg + ' 张');
          if (vids.length > maxVid) throw new Error(model + ' 参考视频最多 ' + maxVid + ' 段');
          if (auds.length > maxAud) throw new Error(model + ' 参考音频最多 ' + maxAud + ' 段');
          body.mode = 'omni_reference';
          if (imgs.length) body.reference_image_url = imgs;
          if (vids.length) body.reference_video_url = vids;
          if (auds.length) body.reference_audio_url = auds;
        }
        return { path: '/v1/generate', body: body };
      }
    },

    // 字节跳动AI 视频生成（2026-11-13 新增）：独立上游，支持文生/首帧/首尾帧/全能参考
    //   参考素材走字节跳动AI国内素材接口审核（素材经本系统 OSS 中转，24h 自动清理）
    //   ★ 任务场景切换（scene）：文生 / 首帧 / 首尾帧 / 全能参考（含视频编辑/延长子任务）
    //     ratio：首帧/首尾帧、视频编辑、视频延长用 adaptive（所有 rd 模型）；文生/全能参考具体比例
    //     duration：2.5/2.5-flash 首帧/首尾帧支持 -1 或 4~30 秒；编辑/延长 -1；其余具体时长
    'Randian': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'rd-2.0-mini',
      modelOpts: ['rd-2.0-mini', 'rd-2.0-fast', 'rd-2.0-full', 'rd-2.5', 'rd-2.5-flash'],
      // 字节跳动渠道：参考素材强制走字节跳动国内素材接口审核（OSS 中转 24h 清理），asset:// 引用
      assetAudit: { images: 'Image', videos: 'Video', audios: 'Audio' },
      assetAuditChannel: 'randian',
      fields: [
        f('scene', '任务场景', 'select', {
          options: [
            { value: 'text',      label: '文生视频（纯文本）' },
            { value: 'first_frame', label: '首帧生视频（1 张图）' },
            { value: 'first_last',  label: '首尾帧生视频（2 张图）' },
            { value: 'omni_auto',   label: '全能参考生视频（auto·图+视频+音频）' },
            { value: 'omni_edit',   label: '视频编辑（edit·需参考视频）' },
            { value: 'omni_extend', label: '视频延长（extend·需参考视频）' }
          ],
          default: 'text', desc: '切换场景后自动调整表单字段与 ratio/时长；编辑/延长任务输出比例与时长自动跟随参考视频'
        }),
        f('prompt', '提示词', 'textarea', {
          required: true, placeholder: '一只小猫在月光下奔跑，电影感镜头',
          visibleWhen: function (v) { return v.scene !== 'omni_edit' && v.scene !== 'omni_extend'; }
        }),
        f('prompt', '提示词（需含编辑关键词）', 'textarea', {
          required: true, placeholder: '把 @video1 的人物修改为穿着汉服的女子；删掉 @video1 的背景音乐',
          visibleWhen: function (v) { return v.scene === 'omni_edit'; },
          desc: '提示词中需包含至少一个关键词：编辑视频、增加/加上、删除/去掉、修改/替换/改成'
        }),
        f('prompt', '提示词（需含延长关键词）', 'textarea', {
          required: true, placeholder: '向后延长 @video1，新的角色从右侧入画说你好',
          visibleWhen: function (v) { return v.scene === 'omni_extend'; },
          desc: '提示词中需包含至少一个关键词：向前/向后延长、延续、续写'
        }),
        f('images', '首帧图片', 'images', {
          max: 1, desc: '必填 1 张：作为视频起始帧（宽高比 0.4~2.5，宽 300~6000px）；上传后自动提交字节跳动AI素材审核',
          visibleWhen: function (v) { return v.scene === 'first_frame'; }
        }),
        f('images', '首帧 / 尾帧图片', 'images', {
          max: 2, desc: '必填 2 张：第 1 张为首帧、第 2 张为尾帧，模型在两帧间平滑过渡',
          visibleWhen: function (v) { return v.scene === 'first_last'; }
        }),
        f('images', '参考图', 'images', {
          max: 30, desc: '选填：角色 / 主体 / 风格参考（rd-2.5 最多 30 张；rd-2.5-flash 最多 10 张；其它模型最多 9 张）；上传后自动提交字节跳动AI素材审核',
          visibleWhen: function (v) { return v.scene === 'omni_auto'; }
        }),
        f('videos', '参考视频', 'videos', {
          max: 10, desc: '选填：动作 / 运镜参考（rd-2.5 最多 10 个；rd-2.5-flash 最多 5 个；其它模型最多 3 个）',
          visibleWhen: function (v) { return v.scene === 'omni_auto'; }
        }),
        f('audios', '参考音频', 'audios', {
          max: 10, desc: '选填：配音 / 音效 / 背景音乐参考（rd-2.5 最多 10 段；rd-2.5-flash 最多 5 段；其它模型最多 3 段）',
          visibleWhen: function (v) { return v.scene === 'omni_auto'; }
        }),
        f('videos', '待编辑视频', 'videos', {
          max: 3, desc: '必填 1~3 段（4~30 秒）：待编辑的原视频，输出比例与时长自动跟随该视频',
          visibleWhen: function (v) { return v.scene === 'omni_edit'; }
        }),
        f('images', '编辑参考图', 'images', {
          max: 9, desc: '选填 0~9 张：如「把人物修改为 @image1」场景中的替换素材',
          visibleWhen: function (v) { return v.scene === 'omni_edit'; }
        }),
        f('audios', '编辑参考音频', 'audios', {
          max: 10, desc: '选填 0~10 段：rd-2.0-* 最多 3 段；rd-2.5 最多 10 段；rd-2.5-flash 最多 5 段。用于配音 / 音效 / 背景音乐参考',
          visibleWhen: function (v) { return v.scene === 'omni_edit'; }
        }),
        f('videos', '待延长视频', 'videos', {
          max: 3, desc: '必填 1~3 段：待延长（向前/向后延续）的原视频，输出比例自动跟随该视频',
          visibleWhen: function (v) { return v.scene === 'omni_extend'; }
        }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'rd-2.0-mini' }),
        f('resolution', '分辨率', 'select', { options: ['480p', '720p', '1080p', '4k'], default: '720p', desc: 'rd-2.6 支持 720p / 1080p / 4k；rd-2.6-flash 仅支持 720p / 1080p；rd-2.0-mini / rd-2.0-fast / rd-2.5-flash 仅支持 480p / 720p；rd-2.5 不支持 4k' }),
        f('ratio', '画面比例', 'select', {
          options: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'adaptive'], default: '16:9',
          desc: '首帧/首尾帧、视频编辑、视频延长必须 adaptive；文生视频/全能参考必须具体比例'
        }),
        f('duration', '时长（秒）', 'number', { default: 5, min: -1, max: 30, desc: '-1 为自动时长（仅 rd-2.0-* / rd-2.5 支持；编辑必须 -1）；rd-2.6 / rd-2.6-flash：4~30 整数秒（默认 4，不支持 -1）；rd-2.5 / 2.5-flash 4~30 秒，rd-2.0-* 4~15 秒。与 frames 二选一' }),
        f('frames', '帧数（可选）', 'number', { default: '', min: 29, max: 289, desc: '与 duration 二选一；须满足 25+4n（29/33/37 … 289）。填写后优先使用帧数控制时长' }),
        f('watermark', '水印', 'switch', { default: false }),
        f('return_last_frame', '返回尾帧', 'switch', { default: true }),
        f('generate_audio', '生成音频', 'switch', { default: true })
      ],
      // 场景切换钩子：联动 ratio / duration 推荐值 + 清空不适用的素材字段
      // 2026-12-14 官方口径：首帧/首尾帧、编辑、延长 → ratio=adaptive；
      //   编辑、延长 duration=-1；首帧/首尾帧可为 -1 或模型区间秒数；文生/全能参考必须具体比例
      fieldOnChange: function (cfg, key, newValue) {
        if (key === 'scene') {
          var v0 = state.values;
          if (newValue === 'first_frame' || newValue === 'first_last') {
            v0.ratio = 'adaptive';
            v0.duration = 5;
          } else if (newValue === 'omni_edit') {
            // 编辑任务：所有模型 ratio=adaptive、duration=-1
            v0.ratio = 'adaptive';
            v0.duration = -1;
          } else if (newValue === 'omni_extend') {
            // 延长任务：所有模型 ratio=adaptive、duration=-1
            v0.ratio = 'adaptive';
            v0.duration = -1;
          } else {
            // 文生视频/全能参考：必须具体比例，duration 具体秒数（-1 仅用于编辑/延长/首帧/首尾帧）
            if (v0.ratio === 'adaptive') v0.ratio = '16:9';
            if (Number(v0.duration) === -1) v0.duration = 5;
          }
          // 清空其它场景的素材残留，避免误提交
          if (newValue !== 'omni_auto' && newValue !== 'omni_edit' && newValue !== 'omni_extend') { v0.videos = []; v0.audios = []; }
        } else if (key === 'model') {
          // 切换模型时按当前场景重新校正 ratio / duration
          var v1 = state.values;
          var scene1 = v1.scene || 'text';
          var isSeedance26m = newValue === 'rd-2.6' || newValue === 'rd-2.6-flash';
          var isSd25m = newValue === 'rd-2.5' || newValue === 'rd-2.5-flash';
          if (isSeedance26m) {
            // 2026-12-20：rd-2.6 / rd-2.6-flash：首尾帧/全能参考/文生均用具体比例（不支持 adaptive）；不支持 -1 / 编辑 / 延长
            if (v1.ratio === 'adaptive') v1.ratio = '16:9';
            if (Number(v1.duration) === -1 || !(Number(v1.duration) >= 4 && Number(v1.duration) <= 30)) v1.duration = 4;
            if (scene1 === 'omni_edit' || scene1 === 'omni_extend') { v1.scene = 'text'; }
            if (newValue === 'rd-2.6-flash' && (v1.resolution === '4k' || !v1.resolution)) { v1.resolution = '720p'; }
          } else if (scene1 === 'first_frame' || scene1 === 'first_last') {
            v1.ratio = 'adaptive';
            v1.duration = 5;
          } else if (scene1 === 'omni_edit' || scene1 === 'omni_extend') {
            v1.ratio = 'adaptive';
            v1.duration = -1;
          } else {
            if (v1.ratio === 'adaptive') v1.ratio = '16:9';
            if (Number(v1.duration) === -1) v1.duration = 5;
          }
          // 切换模型后秒数超出新模型区间时回落到 5 秒（rd-2.6 系列 4~30 秒）
          var mx = (isSd25m || isSeedance26m) ? 30 : 15;
          var dv = Number(v1.duration);
          if (!isSeedance26m && dv !== -1 && (dv < 4 || dv > mx)) v1.duration = 5;
        }
        renderFields();
      },
      // ★ 面板级字段附加渲染钩子：ratio 提示（仅 rd-2.5 首帧/首尾帧/编辑/延长锁定 adaptive）
      renderFieldExtra: function (fd, values) {
        if (fd.key === 'ratio') {
          var scene = values.scene || 'text';
          if (values.model === 'rd-2.6' || values.model === 'rd-2.6-flash') {
            return '<div class="pg-field-desc" style="color:#d97706;">⚠ Seedance 2.6 / 2.6 Flash：ratio 不支持 adaptive，必须选择具体比例（21:9 / 16:9 / 4:3 / 1:1 / 3:4 / 9:16）；秒数为 4~30 整数（默认 4，不支持 -1）</div>';
          }
          // 2026-12-14 官方口径：首帧/首尾帧、编辑、延长 → adaptive（所有模型）
          if (scene === 'first_frame' || scene === 'first_last') {
            return '<div class="pg-field-desc" style="color:#d97706;">🔒 首帧/首尾帧：ratio 必须为 adaptive（输出比例跟随首帧图）；duration 可传 -1 或模型区间内秒数</div>';
          }
          if (scene === 'omni_edit') return '<div class="pg-field-desc" style="color:#d97706;">🔒 视频编辑：ratio=adaptive、duration=-1（输出比例/时长跟随待编辑视频）</div>';
          if (scene === 'omni_extend') return '<div class="pg-field-desc" style="color:#d97706;">🔒 视频延长：ratio=adaptive，duration 可传 -1 或具体秒数（输出比例跟随待延长视频）</div>';
          if (scene === 'omni_auto') return '<div class="pg-field-desc" style="color:#d97706;">⚠ 全能参考任务：禁止 adaptive，必须选择具体比例（16:9 / 9:16 / 1:1 / 4:3 / 3:4 / 21:9）</div>';
        }
        return null;
      },
      build: function (v) {
        var scene = v.scene || 'text';

        // ★ 2026-12-20：Seedance 2.6 / Seedance 2.6 Flash（rd-2.6 / rd-2.6-flash）专属构建：
        //   只支持 文生视频 / 首尾帧 / 全能参考（不支持 编辑 edit、延长 extend）；
        //   seconds 整数 4~30（默认 4，不支持 -1）；ratio 不支持 adaptive；
        //   rd-2.6 支持 720p/1080p/4k；rd-2.6-flash 支持 720p/1080p；参考素材上限 30/10/10 或 10/5/5
        //   远程素材仅支持公网 HTTPS 直链（不支持 asset://），不走字节跳动素材审核
        var isS26 = (v.model === 'rd-2.6' || v.model === 'rd-2.6-flash');
        if (isS26) {
          // 2026-12-20：参考视频支持：videos 字段（仅 omni_auto 场景可见）中允许 asset:// → 由服务端还原为
          //   原始公网地址；纯公网 https 原样透传；其余（http / 非链接）直接报错提示
          var s26RawVids = (Array.isArray(v.videos) ? v.videos : []).map(function (u) { return String(u || '').trim(); }).filter(Boolean);
          var s26RawImgs = (Array.isArray(v.images) ? v.images : []).map(function (u) { return String(u || '').trim(); }).filter(Boolean);
          var s26RawAuds = (Array.isArray(v.audios) ? v.audios : []).map(function (u) { return String(u || '').trim(); }).filter(Boolean);
          var s26Flash = (v.model === 'rd-2.6-flash');
          if (scene === 'omni_edit' || scene === 'omni_extend') {
            throw new Error(v.model + ' 仅支持 文生视频 / 首尾帧 / 全能参考 三种模式，不支持视频编辑 / 视频延长，请切换任务场景');
          }
          var s26Dur = Number(v.duration);
          if (!isFinite(s26Dur) || Math.floor(s26Dur) !== s26Dur || s26Dur < 4 || s26Dur > 30) {
            throw new Error(v.model + ' 时长必须是 4~30 的整数秒（不支持自动时长 -1，当前: ' + v.duration + '）');
          }
          var s26AllowedRes = s26Flash ? ['720p', '1080p'] : ['720p', '1080p', '4k'];
          if (s26AllowedRes.indexOf(v.resolution) < 0) {
            throw new Error(v.model + ' 分辨率仅支持 ' + s26AllowedRes.join(' / ') + '（当前: ' + v.resolution + '）');
          }
          var s26Ratios = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'];
          if (s26Ratios.indexOf(v.ratio) < 0) {
            throw new Error(v.model + ' 画面比例仅支持 ' + s26Ratios.join(' / ') + '（不支持 adaptive，当前: ' + v.ratio + '）');
          }
          var s26Prompt = String(v.prompt || '').trim();
          if (!s26Prompt) throw new Error(v.model + ' 提示词必填');
          if (s26Prompt.length > 15000) throw new Error(v.model + ' 提示词最长 15,000 字符（当前 ' + s26Prompt.length + ' 字符）');
          var s26Imgs = s26RawImgs;
          var s26Vids = s26RawVids;
          var s26Auds = s26RawAuds;
          var s26MaxImg = s26Flash ? 10 : 30;
          var s26MaxVid = s26Flash ? 5 : 10;
          var s26MaxAud = s26Flash ? 5 : 10;
          var s26CheckUrl = function (u, label) {
            if (/^asset:\/\//i.test(u)) {
              // 上传走字节跳动素材审核产生的 asset:// 引用：服务端会还原为素材原始公网地址再提交上游
              return;
            }
            if (!/^https:\/\//i.test(u)) throw new Error(v.model + ' ' + label + ' 必须是公网可访问的 HTTPS 直链：' + u.slice(0, 60));
          };
          s26Imgs.forEach(function (u) { s26CheckUrl(u, '参考图'); });
          s26Vids.forEach(function (u) { s26CheckUrl(u, '参考视频'); });
          s26Auds.forEach(function (u) { s26CheckUrl(u, '参考音频'); });
          var s26Body = { model: v.model, prompt: s26Prompt, seconds: s26Dur, resolution: v.resolution, ratio: v.ratio };
          if (scene === 'text') {
            if (s26Imgs.length || s26Vids.length || s26Auds.length) {
              throw new Error('文生视频场景不需要参考素材，请切换到首尾帧 / 全能参考场景或清空素材');
            }
          } else if (scene === 'first_frame') {
            if (s26Imgs.length !== 1) throw new Error(v.model + ' 首尾帧模式必须且只能上传 1 张首帧图片（当前 ' + s26Imgs.length + ' 张）');
            if (s26Vids.length || s26Auds.length) throw new Error(v.model + ' 首尾帧模式不可与参考视频 / 参考音频混用，请切换到全能参考场景');
            s26Body.mode = 'first_last_frames';
            s26Body.first_frame_image_url = s26Imgs[0];
          } else if (scene === 'first_last') {
            if (s26Imgs.length !== 2) throw new Error(v.model + ' 首尾帧模式必须且只能上传 2 张图片（第 1 张首帧、第 2 张尾帧，当前 ' + s26Imgs.length + ' 张）');
            if (s26Vids.length || s26Auds.length) throw new Error(v.model + ' 首尾帧模式不可与参考视频 / 参考音频混用，请切换到全能参考场景');
            s26Body.mode = 'first_last_frames';
            s26Body.first_frame_image_url = s26Imgs[0];
            s26Body.last_frame_image_url = s26Imgs[1];
          } else if (scene === 'omni_auto') {
            if (!s26Imgs.length && !s26Vids.length && !s26Auds.length) throw new Error('全能参考场景必须至少提供 1 项参考素材（图 / 视频 / 音频）');
            if (s26Imgs.length > s26MaxImg) throw new Error(v.model + ' 参考图最多 ' + s26MaxImg + ' 张（当前 ' + s26Imgs.length + ' 张）');
            if (s26Vids.length > s26MaxVid) throw new Error(v.model + ' 参考视频最多 ' + s26MaxVid + ' 段（当前 ' + s26Vids.length + ' 段）');
            if (s26Auds.length > s26MaxAud) throw new Error(v.model + ' 参考音频最多 ' + s26MaxAud + ' 段（当前 ' + s26Auds.length + ' 段）');
            s26Body.mode = 'omni_reference';
            if (s26Imgs.length) s26Body.reference_image_url = s26Imgs;
            if (s26Vids.length) s26Body.reference_video_url = s26Vids;
            if (s26Auds.length) s26Body.reference_audio_url = s26Auds;
          }
          return { path: '/v1/generate', body: s26Body };
        }

        var imgs = onlyAssetUrls(v.images, '参考图');
        var vids = onlyAssetUrls(v.videos, '参考视频');
        var auds = onlyAssetUrls(v.audios, '参考音频');

        // ★ SD2.5 系列专属校验（2026-11-15）：
        //   rd-2.5：时长 4~30、不支持 4k、参考素材总数≤50（图30+视频10+音频10）
        //   rd-2.5-flash：时长 4~30、仅 480p/720p、参考素材总数≤20（图10+视频5+音频5）
        var isSd25Model = (v.model === 'rd-2.5');
        var isSd25FlashModel = (v.model === 'rd-2.5-flash');
        var isSd25FamilyModel = isSd25Model || isSd25FlashModel;
        if (isSd25FamilyModel) {
          var dur = Number(v.duration || 0);
          if (dur !== -1 && (dur < 4 || dur > 30)) throw new Error(v.model + ' 时长需在 4~30 秒之间（当前: ' + dur + '）');
          var totalRefs = imgs.length + vids.length + auds.length;
          if (isSd25Model) {
            if (v.resolution === '4k') throw new Error('rd-2.5 不支持 4k 分辨率（仅支持 480p / 720p / 1080p）');
            if (imgs.length > 30) throw new Error('rd-2.5 参考图最多 30 张（当前 ' + imgs.length + ' 张）');
            if (vids.length > 10) throw new Error('rd-2.5 参考视频最多 10 个（当前 ' + vids.length + ' 个）');
            if (auds.length > 10) throw new Error('rd-2.5 参考音频最多 10 段（当前 ' + auds.length + ' 段）');
            if (totalRefs > 50) throw new Error('rd-2.5 参考素材总数最多 50 个（图30+视频10+音频10），当前共 ' + totalRefs + ' 个');
          } else {
            if (v.resolution !== '480p' && v.resolution !== '720p') throw new Error('rd-2.5-flash 仅支持 480p / 720p 分辨率');
            if (imgs.length > 10) throw new Error('rd-2.5-flash 参考图最多 10 张（当前 ' + imgs.length + ' 张）');
            if (vids.length > 5) throw new Error('rd-2.5-flash 参考视频最多 5 个（当前 ' + vids.length + ' 个）');
            if (auds.length > 5) throw new Error('rd-2.5-flash 参考音频最多 5 段（当前 ' + auds.length + ' 段）');
            if (totalRefs > 20) throw new Error('rd-2.5-flash 参考素材总数最多 20 个（图10+视频5+音频5），当前共 ' + totalRefs + ' 个');
          }
        } else {
          // 其它模型：时长 4~15（编辑固定 -1）
          var dur0 = Number(v.duration || 0);
          if (dur0 !== -1 && (dur0 < 4 || dur0 > 15)) throw new Error(v.model + ' 时长需在 4~15 秒之间（当前: ' + dur0 + '）');
        }

        // ★ 2026-12-14：场景级时长规则（官方口径：-1 为自动时长）
        //   编辑 → 必须 -1；其它场景 -1（自动）或模型区间内具体秒数
        var sceneDuration = Number(v.duration);
        if (scene === 'omni_edit') {
          if (sceneDuration !== -1) throw new Error(v.model + ' 视频编辑场景时长必须为 -1（自动跟随参考视频）');
        } else if (sceneDuration !== -1
            && (sceneDuration < 4 || sceneDuration > (isSd25FamilyModel ? 30 : 15))) {
          throw new Error(v.model + ' 时长需为 -1（自动）或 ' + (isSd25FamilyModel ? '4~30' : '4~15') + ' 秒之间（当前: ' + sceneDuration + '）');
        }

        // 2026-12-14 官方口径：编辑（edit）/ 延长（extend）无论哪个模型都必须 adaptive
        //   （首帧/首尾帧同样 adaptive；文生/全能参考必须具体比例）
        if (scene === 'omni_edit' || scene === 'omni_extend') {
          v.ratio = 'adaptive';
        }

        // 场景校验与素材映射
        var omniTaskType = null;
        if (scene === 'text') {
          if (imgs.length || vids.length || auds.length) {
            throw new Error('文生视频场景不需要参考素材，请切换到对应场景或清空素材');
          }
          if (v.ratio === 'adaptive') {
            throw new Error(v.model + ' 文生视频必须选择具体比例（16:9 / 9:16 / 1:1 / 4:3 / 3:4 / 21:9），不能使用 adaptive');
          }
        } else if (scene === 'first_frame') {
          if (!imgs.length) throw new Error('首帧生视频必须上传 1 张首帧图片');
          if (vids.length || auds.length) throw new Error('首帧生视频场景不支持参考视频 / 音频，请切换到全能参考场景');
          if (imgs.length > 1) throw new Error('首帧生视频只允许 1 张首帧图片');
          // ★ 首帧/首尾帧：所有模型 ratio 必须 adaptive（输出比例跟随首帧图）
          //   duration：rd-2.5 系列 -1；rd-2.0-* 传具体时长（4~15 秒）
          if (v.ratio !== 'adaptive') throw new Error(v.model + ' 首帧场景 ratio 必须为 adaptive（输出比例跟随首帧图）');
        } else if (scene === 'first_last') {
          if (imgs.length !== 2) throw new Error('首尾帧生视频必须上传 2 张图片（第 1 张首帧、第 2 张尾帧）');
          if (vids.length || auds.length) throw new Error('首尾帧生视频场景不支持参考视频 / 音频，请切换到全能参考场景');
          if (v.ratio !== 'adaptive') throw new Error(v.model + ' 首尾帧场景 ratio 必须为 adaptive（输出比例跟随首帧图）');
        } else if (scene === 'omni_auto') {
          if (!imgs.length && !vids.length && !auds.length) {
            throw new Error('全能参考场景必须至少提供 1 项参考素材（图 / 视频 / 音频）');
          }
          // ★ 2026-11-14：全能参考所有模型都必须具体比例（禁止 adaptive）
          if (v.ratio === 'adaptive') throw new Error('全能参考场景禁止使用 adaptive，必须选择具体比例（16:9 / 9:16 / 1:1 / 4:3 / 3:4 / 21:9）');
        } else if (scene === 'omni_edit') {
          if (!vids.length) throw new Error('视频编辑必须上传至少 1 段待编辑视频');
          // 2026-12-14 官方口径：编辑任务 ratio 必须 adaptive（所有模型）
          if (v.ratio !== 'adaptive') throw new Error(v.model + ' 视频编辑场景 ratio 必须为 adaptive（输出比例跟随待编辑视频）');
          omniTaskType = 'edit';
        } else if (scene === 'omni_extend') {
          if (!vids.length) throw new Error('视频延长必须上传至少 1 段待延长视频');
          // 2026-12-14 官方口径：延长任务 ratio 必须 adaptive（所有模型）
          if (v.ratio !== 'adaptive') throw new Error(v.model + ' 视频延长场景 ratio 必须为 adaptive（输出比例跟随待延长视频）');
          omniTaskType = 'extend';
        }

        var body = {
          model: v.model,
          prompt: v.prompt,
          resolution: v.resolution,
          ratio: v.ratio,
          duration: Number(v.duration),
          generate_audio: !!v.generate_audio
        };
        // ★ 2026-12-14：新增官方参数
        //   frames（25+4n / 29~289，与 duration 二选一，填写后优先）、watermark、return_last_frame
        var framesVal = Number(v.frames);
        if (v.frames !== '' && v.frames != null && Number.isFinite(framesVal) && framesVal > 0) {
          if (!((framesVal - 25) % 4 === 0 && framesVal >= 29 && framesVal <= 289)) {
            throw new Error('帧数必须满足 25+4n（29/33/37 … 289），当前: ' + framesVal);
          }
          body.frames = framesVal;
          delete body.duration;
        }
        body.watermark = !!v.watermark;
        body.return_last_frame = v.return_last_frame !== undefined ? !!v.return_last_frame : true;
        if (omniTaskType) body.omni_reference_task_type = omniTaskType;
        // ★ 2026-12-10：全能参考场景显式传 auto，避免「1~2 张图、无视频/音频」被后端判为首帧任务
        if (scene === 'omni_auto') body.omni_reference_task_type = 'auto';
        // ★ 2026-11-14：请求体按 Seedance 对外格式（对象数组含 role）：
        //   首帧/首尾帧 → referenceImages: [{url, role: first_frame/last_frame}]
        //   全能参考 → referenceImages / referenceVideos / referenceAudios（role: reference_*）
        //   （后端会转换成上游格式并自动审核入库）
        var roleImgs = imgs.map(function (u, i) {
          var role = 'reference_image';
          if (scene === 'first_frame') role = 'first_frame';
          else if (scene === 'first_last') role = (i === 0 ? 'first_frame' : 'last_frame');
          return { url: u, role: role };
        });
        if ((scene === 'first_frame' || scene === 'first_last' || scene === 'omni_auto' || scene === 'omni_edit') && imgs.length) {
          body.referenceImages = roleImgs;
        }
        if ((scene === 'omni_auto' || scene === 'omni_edit' || scene === 'omni_extend') && vids.length) {
          body.referenceVideos = vids.map(function (u) {
            var item = { url: u, role: 'reference_video' };
            // 2026-12-20：上传本地视频后记录的文件时长（秒）随请求提交，便于服务端计费（参考视频总秒数 + 生成秒数）
            var d = (state.videoDurations && state.videoDurations[u]) || 0;
            if (d > 0) item.duration = Number(Number(d).toFixed(3));
            return item;
          });
        }
        if ((scene === 'omni_auto' || scene === 'omni_edit') && auds.length) {
          body.referenceAudios = auds.map(function (u) { return { url: u, role: 'reference_audio' }; });
        }
        return { path: '/v1/generate', body: body };
      }
    },

    // crunai-video-1.5 图生视频（2026-11-13 新增面板）：独立上游 crunai
    'crunai-video-1.5': {
      method: 'POST', path: '/v1/crunai/generate', kind: 'async', poll: '/v1/crunai/generate/',
      model: 'crunai-video-1.5',
      modelOpts: ['crunai-video-1.5'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '让画面中的少女自然微笑并轻轻挥手，镜头缓慢推进' }),
        f('img_urls', '参考图', 'images', { max: 3, desc: '必填 1 张参考图（首帧），最多 3 张；支持公网 URL 或本地上传' }),
        f('resolution', '分辨率', 'select', { options: ['480p', '720p'], default: '480p' }),
        f('aspect_ratio', '画面比例', 'select', { options: ['auto', '16:9', '9:16', '1:1', '4:3', '3:4'], default: 'auto' }),
        f('duration', '时长（秒）', 'number', { default: 6, min: 3, max: 15, desc: '3~15 秒' })
      ],
      build: function (v) {
        if (!(v.img_urls || []).length) throw new Error('crunai-video-1.5 必须提供至少 1 张参考图（img_urls）');
        var body = {
          model: 'crunai-video-1.5',
          prompt: v.prompt,
          img_urls: v.img_urls,
          resolution: v.resolution || '480p',
          aspect_ratio: v.aspect_ratio || 'auto',
          duration: Number(v.duration || 6)
        };
        return { path: '/v1/crunai/generate', body: body };
      }
    },

    // aicost-video-1.5 图生视频（2026-11-13 新增面板）：独立上游 aicost.me（grok-imagine-video-1.5）
    'aicost-video-1.5-api': {
      method: 'POST', path: '/v1/aicost/generate', kind: 'async', poll: '/v1/aicost/generate/',
      model: 'aicost-video-1.5',
      modelOpts: ['aicost-video-1.5'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '少女开始说话，表情自然生动，镜头缓慢拉近' }),
        f('images', '参考图', 'images', { max: 1, desc: '必填 1 张参考图（视频首帧）；支持公网 URL 或本地上传' }),
        f('aspect_ratio', '画面比例', 'select', { options: ['16:9', '9:16', '1:1'], default: '16:9' }),
        f('seconds', '时长（秒）', 'number', { default: 15, min: 4, max: 15, desc: '4~15 秒，默认 15 秒' })
      ],
      build: function (v) {
        if (!(v.images || []).length) throw new Error('aicost-video-1.5 必须提供参考图（image，仅支持 1 张）');
        var body = {
          model: 'aicost-video-1.5',
          prompt: v.prompt,
          image: v.images[0],
          aspect_ratio: v.aspect_ratio || '16:9',
          seconds: Number(v.seconds || 15)
        };
        return { path: '/v1/aicost/generate', body: body };
      }
    },

    'wanxiang30-api': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'wan3.0-video-prime',
      modelOpts: ['wan3.0-video-prime', 'wan3.0-video', 'wan3.0th'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '一只小猫在月光下奔跑，电影感镜头' }),
        f('images', '参考图', 'images', { max: 10, desc: '最多 10 张' }),
        f('videos', '参考视频', 'videos', { max: 5, desc: '最多 5 段' }),
        f('audios', '参考音频', 'audios', { max: 5, desc: '最多 5 段' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'wan3.0-video-prime' }),
        f('seconds', '时长（秒）', 'number', { default: 10, min: 5, max: 30 }),
        f('resolution', '分辨率', 'select', { options: ['720p', '1080p'], default: '720p' }),
        f('aspect_ratio', '画面比例', 'select', { options: ['16:9', '9:16', '1:1', '4:3', '3:4'], default: '16:9' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, seconds: Number(v.seconds || 10), resolution: v.resolution, aspect_ratio: v.aspect_ratio };
        if ((v.images || []).length) body.images = v.images;
        if ((v.videos || []).length) body.reference_videos = v.videos;
        if ((v.audios || []).length) body.reference_audios = v.audios;
        return { path: '/v1/generate', body: body };
      }
    },

    // 智能剪辑（算力超市）2026-11-08 新增
    //   三个模型：smart-clip-realman（真人口播混剪）/ smart-clip-mixcut（素材混剪）/ smart-clip-news（新闻体视频）
    //   模板列表由 /v1/smart-clip/template?scene=... 动态加载（按模型切换 scene 自动刷新模板下拉），
    //   字段随模型动态显隐（renderFields 的 modelOnChange 钩子），提交统一走 POST /v1/generate。
    //   注：数字人对口型（lipsync）是独立文档页 + 独立面板，见下方 'lipsync-api'。
    'smart-clip-api': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'smart-clip-realman',
      modelOpts: [
        { value: 'smart-clip-realman', label: '真人口播混剪（smart-clip-realman）' },
        { value: 'smart-clip-mixcut',  label: '素材混剪（smart-clip-mixcut）' },
        { value: 'smart-clip-news',    label: '新闻体视频（smart-clip-news）' },
      ],
      styleOpts: [],           // 模板下拉（openPlayground 时按 scene 动态加载）
      styleLoaded: {},         // scene → 是否已加载（避免重复请求）
      styleRaw: {},            // scene → 模板原始列表（保留 id/name/scene）
      fields: [
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'smart-clip-realman', desc: '切换模型后模板列表与表单字段自动更新' }),
        f('styleId', '视频模板', 'select', { optionsFrom: 'styleOpts', default: '', required: true, desc: '模板列表来自智能剪辑模板库，scene 与模型自动对应' }),
        f('videoUrl', '真人视频', 'media', { placeholder: '公网 URL，或点击右侧上传按钮选择本地 mp4/mov（音频需能语音转文本）', desc: '仅 smart-clip-realman 必填：时长 < 5 分钟，文件 < 500MB，单边分辨率 < 2000px' }),
        f('audioUrl', '驱动音频', 'media', { placeholder: '公网 URL，或点击右侧上传按钮选择本地 mp3/wav/m4a（< 5 分钟，≤ 100MB）', desc: '仅 smart-clip-mixcut：音频驱动链路；不填则走纯素材链路' }),
        f('materials', '素材', 'smartMaterials', { max: 20, desc: 'mixcut / news 必填：图片（计 2 秒/张）与视频（单个 ≤ 60 秒）素材，总时长 ≤ 5 分钟' }),
        f('title', '标题', 'text', { placeholder: '新闻体视频必填（3-1800 字符）；其他模型不填则视频不显示标题' }),
        f('language', '语种', 'select', { options: ['', 'zh-CN', 'en-US', 'ja-JP', 'ko-KR', 'yue'], default: '', desc: '输入媒体语种（realman / mixcut 音频驱动时建议填写）' }),
        f('videoDuration', '视频时长（秒）', 'number', { min: 5, max: 300, desc: '仅 smart-clip-news：不填则跟随素材时长' }),
        f('materialComposition', '素材组合方式', 'select', { options: ['', 'random', 'order'], default: '', desc: '仅 smart-clip-news：random 随机 / order 顺序' }),
        f('introduceName', '身份栏名称', 'text', { placeholder: '选填，如：廖志勇' }),
        f('introduceDesc', '身份栏描述', 'text', { placeholder: '选填，如：AI行业领军人物' }),
        f('watermarkShow', '添加AI生成水印', 'switch', { default: false }),
        f('bgmUrl', '背景音乐', 'media', { placeholder: '公网 URL，或点击上传选择本地 mp3/wav/m4a（≤ 120MB，≤ 5 分钟）', desc: '选填：模板内置背景音乐优先级低于此自定义音乐' }),
        f('bgmVolume', '背景音乐音量', 'number', { min: 0, max: 1, step: 0.1, default: 0.3 })
      ],
      build: function (v) {
        var m = v.model;

        var body = { model: m, styleId: v.styleId };

        // 分模型专属字段
        if (m === 'smart-clip-realman') {
          if (!v.videoUrl) throw new Error('smart-clip-realman 必须填写或上传真人视频（videoUrl）');
          body.videoUrl = v.videoUrl;
          if (v.materialSoundSwitch !== undefined) body.materialSoundSwitch = false;
        } else if (m === 'smart-clip-mixcut') {
          if (v.audioUrl) body.audioUrl = v.audioUrl;
          var mats = smartClipMaterials(v);
          if (!mats.length) throw new Error('smart-clip-mixcut 必须至少添加一个素材（图片或视频）');
          body.materials = mats;
        } else if (m === 'smart-clip-news') {
          if (!v.title || !String(v.title).trim()) throw new Error('smart-clip-news 必须填写标题（title，3-1800 字符）');
          body.title = String(v.title).trim();
          var mats2 = smartClipMaterials(v);
          if (!mats2.length) throw new Error('smart-clip-news 必须至少添加一个素材（图片或视频）');
          body.materials = mats2;
          var prNews = {};
          if (v.videoDuration) prNews.videoDuration = Number(v.videoDuration);
          if (v.materialComposition) prNews.materialComposition = v.materialComposition;
          if (v.watermarkShow) prNews.watermarkShow = true;
          if (Object.keys(prNews).length) body.processRules = prNews;
        }

        // 公共字段
        if (v.title && m !== 'smart-clip-news') body.title = String(v.title).trim();
        if (v.language) body.language = v.language;
        if (m === 'smart-clip-realman' && (v.materials || []).length) body.materials = smartClipMaterials(v);
        if (m === 'smart-clip-realman' && v.watermarkShow) {
          body.processRules = body.processRules || {};
          body.processRules.watermarkShow = true;
        }
        if (v.introduceName || v.introduceDesc) {
          body.introduceCard = {};
          if (v.introduceName) body.introduceCard.name = String(v.introduceName).trim();
          if (v.introduceDesc) body.introduceCard.description = String(v.introduceDesc).trim();
        }
        if (v.bgmUrl) {
          body.packRules = body.packRules || {};
          body.packRules.backgroundMusic = { audioSwitch: true, audioUrl: v.bgmUrl, volume: Number(v.bgmVolume != null && v.bgmVolume !== '' ? v.bgmVolume : 0.3) };
        }
        return { path: '/v1/generate', body: body };
      },
      // 打开面板时按默认模型加载模板列表；加载完成后若已有选中模板则渲染详情预览
      onOpen: function (cfg, done) {
        var m0 = state.values.model || cfg.model;
        loadSmartClipTemplates(cfg, m0, function () {
          renderFields();
          if (state.values.styleId) showSmartClipTemplateDetail(cfg, state.values.styleId);
          if (done) done();
        });
      },
      // 模型切换钩子：立即重渲染字段（显隐专属字段，双保险防止模板加载失败导致不刷新），
      //   模板列表加载完成后再次渲染（更新模板下拉选项）+ 刷新模板详情预览
      modelOnChange: function (cfg, newModel) {
        console.log('[smart-clip] model changed →', newModel);
        renderFields();
        if (state.values.styleId) showSmartClipTemplateDetail(cfg, state.values.styleId);
        loadSmartClipTemplates(cfg, newModel, function () {
          renderFields();
          if (state.values.styleId) showSmartClipTemplateDetail(cfg, state.values.styleId);
        });
      }
    },

    // 数字人对口型（算力超市）2026-11-09 新增（独立文档页 + 独立面板）
    //   三个模型：lipsync-xiaojiayu-1.0/2.0/3.0（音频 + 视频驱动口型，无模板）
    //   提交走 POST /v1/generate（model 分流到 lipsync 上游应用）
    'lipsync-api': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'lipsync-xiaojiayu-1.0',
      modelOpts: [
        { value: 'lipsync-xiaojiayu-1.0', label: '小佳域 1.0 · 性价比档（lipsync-xiaojiayu-1.0）' },
        { value: 'lipsync-xiaojiayu-2.0', label: '小佳域 2.0 · 标准档（lipsync-xiaojiayu-2.0）' },
        { value: 'lipsync-xiaojiayu-3.0', label: '小佳域 3.0 · 高品质档（lipsync-xiaojiayu-3.0）' },
      ],
      fields: [
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'lipsync-xiaojiayu-1.0', desc: '1.0 性价比 / 2.0 标准 / 3.0 高品质，口型效果依次提升' }),
        f('lipsyncAudio', '驱动语音（audio_url）', 'media', { required: true, placeholder: '公网 URL，或点击上传选择本地音频文件（驱动口型的语音，wav/mp3 等）', desc: '按音频时长与视频时长中较长者计费；需公网可访问' }),
        f('lipsyncVideo', '数字人视频（video_url）', 'media', { required: true, placeholder: '公网 URL，或点击上传选择本地 mp4/mov（数字人原始视频）', desc: '正面口播画面效果最佳；单边分辨率 < 2000px；与 audio_url 地址不能相同' })
      ],
      build: function (v) {
        if (!v.lipsyncAudio) throw new Error('必须填写或上传驱动语音（audio_url）');
        if (!v.lipsyncVideo) throw new Error('必须填写或上传数字人视频（video_url）');
        if (v.lipsyncAudio === v.lipsyncVideo) throw new Error('audio_url 与 video_url 两个地址不能相同，否则任务会失败');
        return { path: '/v1/generate', body: { model: v.model, audio_url: v.lipsyncAudio, video_url: v.lipsyncVideo, mode: 'async_query' } };
      }
    },

    // 全驱动数字人（算力超市）2026-11-09 新增（独立文档页 + 独立面板）
    //   图片 + 音频驱动口型数字人；mode 同时是生成模式与计费档位（fast/standard/2k/4k）
    //   提交走 POST /v1/generate（model 分流到 image_human 上游应用）
    'image-human-api': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'image-human',
      modelOpts: ['image-human'],
      fields: [
        f('ihImage', '人物图片（file_url）', 'media', { required: true, placeholder: '公网 URL，或点击上传选择本地 jpg/png（人物图片）', desc: '单边分辨率 < 2000px；与音频地址不能相同' }),
        f('ihAudio', '参考音频（ref_file_url）', 'media', { required: true, placeholder: '公网 URL，或点击上传选择本地音频文件', desc: '平台按该音频时长计费；系统无法自动解析时长时须在下方填写 duration' }),
        f('ihMode', '生成模式/清晰度', 'select', { options: ['standard', 'fast', '2k', '4k'], default: 'standard', desc: 'mode 同时是计费档位：fast 3点/秒 · standard 4点/秒 · 2K 7点/秒 · 4K 12点/秒' }),
        f('ihPrompt', '提示词', 'textarea', { placeholder: '选填，如：一个男人在说话；不填则使用默认提示词' }),
        f('ihDuration', '音频时长（秒）', 'number', { min: 1, max: 3600, desc: '选填：仅当系统无法自动解析音频时长时必须传入' })
      ],
      build: function (v) {
        if (!v.ihImage) throw new Error('必须填写或上传人物图片（file_url）');
        if (!v.ihAudio) throw new Error('必须填写或上传参考音频（ref_file_url）');
        if (v.ihImage === v.ihAudio) throw new Error('file_url 与 ref_file_url 两个地址不能相同，否则任务会失败');
        var body = { file_url: v.ihImage, ref_file_url: v.ihAudio, mode: v.ihMode || 'standard' };
        if (v.ihPrompt && String(v.ihPrompt).trim()) body.prompt = String(v.ihPrompt).trim();
        if (v.ihDuration) body.duration = Number(v.ihDuration);
        return { path: '/v1/generate', body: body };
      }
    },

    'oiovideo-api': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'happywan',
      modelOpts: ['happywan', 'happywan-deal', 'happywan-prime'],
      fields: [
        f('mode', '生成模式', 'select', {
          options: [
            { value: 'text', label: '文生视频' },
            { value: 'image', label: '图生视频（多图）' },
            { value: 'omni', label: '全能生视频（图+视频+音频）' }
          ],
          default: 'text',
          desc: '文生视频=无素材；图生视频=仅图片（可多图）；全能生视频=图片/视频/音频任意组合'
        }),
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '清晨山路，镜头缓慢前推，薄雾从林间散开' }),
        f('images', '图片素材', 'images', { max: 50, desc: '图生视频 / 全能生视频使用，多图按上传顺序传递（0–50 张）' }),
        f('videos', '视频素材', 'videos', { max: 10, desc: '仅全能生视频使用（0–10 个）' }),
        f('audios', '音频素材', 'audios', { max: 10, desc: '仅全能生视频使用（0–10 个）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'happywan' }),
        f('seconds', '时长（秒）', 'number', { default: 5, min: 4, max: 45, desc: 'happywan / happywan-prime 4–45 秒，happywan-deal 5–45 秒' }),
        f('resolution', '分辨率', 'select', { options: ['480p', '720p', '1080p'], default: '480p', desc: 'happywan 三款均支持 480p / 720p / 1080p' }),
        f('ratio', '画幅比例', 'select', { options: ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9'], default: '16:9' })
      ],
      build: function (v) {
        var mode = v.mode || 'text';
        var images = v.images || [];
        var videos = v.videos || [];
        var audios = v.audios || [];
        var media = [];

        if (mode === 'text') {
          if (images.length || videos.length || audios.length) {
            throw new Error('文生视频不携带素材；有图片请选择「图生视频」，含视频/音频请选择「全能生视频」');
          }
        } else if (mode === 'image') {
          if (!images.length) throw new Error('图生视频至少需要 1 张图片');
          if (videos.length || audios.length) throw new Error('图生视频只接受图片；含视频/音频请选择「全能生视频」');
          images.forEach(function (u) { media.push({ type: 'reference_image', url: u }); });
        } else if (mode === 'omni') {
          images.forEach(function (u) { media.push({ type: 'reference_image', url: u }); });
          videos.forEach(function (u) { media.push({ type: 'reference_video', url: u }); });
          audios.forEach(function (u) { media.push({ type: 'audio', url: u }); });
          if (!media.length) throw new Error('全能生视频至少需要 1 个素材（图片 / 视频 / 音频）');
        }

        var input = {
          prompt: v.prompt,
          mode: mode,
          ratio: v.ratio || '16:9',
          duration: Number(v.seconds || 5),
          resolution: v.resolution || '480p'
        };
        if (media.length) input.media = media;
        return { path: '/v1/generate', body: { model: v.model, input: input } };
      }
    },

    'minimax-h3-dmc': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'MiniMax-H3-DMC',
      modelOpts: ['MiniMax-H3-DMC'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: 'A cinematic view of ocean waves at sunset' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'MiniMax-H3-DMC' }),
        f('duration', '时长（秒）', 'number', { default: 5, min: 1, max: 30 }),
        f('ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '9:16' })
      ],
      build: function (v) {
        return { path: '/v1/generate', body: { model: v.model, prompt: v.prompt, duration: Number(v.duration || 5), ratio: v.ratio } };
      }
    },

    'magi-2': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'MAGI-2',
      modelOpts: ['MAGI-2'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '清晨的海岸，镜头沿着礁石缓缓前移，海浪泛起白色泡沫。' }),
        f('images', '参考图', 'images', { max: 10, desc: '公网 HTTPS 直链，最多 10 张' }),
        f('videos', '参考视频', 'videos', { max: 5, desc: '公网 HTTPS 直链，最多 5 段' }),
        f('audios', '参考音频', 'audios', { max: 5, desc: '公网 HTTPS 直链，最多 5 段' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'MAGI-2' }),
        f('duration', '时长（秒）', 'number', { default: 5, min: 4, max: 30, desc: '整数 4~30 秒' }),
        f('aspectRatio', '画面比例', 'select', { options: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'], default: '16:9' }),
        f('resolution', '分辨率', 'select', { options: ['1080p'], default: '1080p', desc: '目前仅支持 1080p' }),
        f('generateAudio', '生成音频', 'switch', { default: true }),
        f('enhancePrompt', '提示词增强', 'switch', { default: false, desc: '是否自动润色增强提示词' }),
        f('seed', '随机种子', 'number', { default: -1, desc: '-1 为随机；0~4294967295 为固定种子' })
      ],
      build: function (v) {
        var body = {
          model: v.model,
          prompt: v.prompt,
          duration: Number(v.duration || 5),
          aspectRatio: v.aspectRatio,
          resolution: v.resolution || '1080p',
          generateAudio: !!v.generateAudio,
          seed: v.seed === '' || v.seed === undefined ? -1 : Number(v.seed)
        };
        if (v.enhancePrompt) body.enhancePrompt = true;
        if ((v.images || []).length) body.images = v.images;
        if ((v.videos || []).length) body.referenceVideos = v.videos;
        if ((v.audios || []).length) body.referenceAudios = v.audios;
        return { path: '/v1/generate', body: body };
      }
    },

    // 2026-12-19：PixVerse V7（pixverse-video-v7-y）视频生成（字节跳动AI/airandian 上游）
    //   扁平字段：first_frame_image_url（单张首帧）/ reference_image_url / reference_video_url / reference_audio_url
    //   （按所传素材自动切换文生 / 首帧图生 / 全能参考，不传 mode；不支持 ratio / size）
    'pixverse-v7': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'pixverse-video-v7-y',
      modelOpts: ['pixverse-video-v7-y'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '海浪缓慢拍打礁石，镜头从低处平稳向前推进。', desc: '必填，最长 20,000 字符；所有模式均必填' }),
        f('first_frame_image_url', '首帧图片', 'images', { max: 1, desc: '首帧图生视频：单张首帧（不可与参考素材混用）' }),
        f('images', '参考图片（全能参考）', 'images', { max: 10, desc: '全能参考：最多 10 张，与参考视频/音频合计不超过 20 项' }),
        f('videos', '参考视频（全能参考）', 'videos', { max: 5, desc: '全能参考：最多 5 段；参考视频按实测秒数 × 分辨率单价计费（不叠加输出秒）' }),
        f('audios', '参考音频（全能参考）', 'audios', { max: 5, desc: '全能参考：最多 5 段' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'pixverse-video-v7-y' }),
        f('seconds', '时长（秒）', 'number', { default: 5, min: 3, max: 60, desc: '整数 3~60 秒，默认 5 秒（不支持自动时长）' }),
        f('resolution', '分辨率', 'select', { options: ['480p', '720p', '1080p', '2k'], default: '480p', desc: '默认 480p' }),
        f('generate_audio', '生成音轨', 'switch', { default: true, desc: '关闭后生成静音视频（generate_audio=false）' })
      ],
      build: function (v) {
        var first = (v.first_frame_image_url || []).length ? v.first_frame_image_url[0] : '';
        var imgs = v.images || [];
        var vids = v.videos || [];
        var auds = v.audios || [];
        if (first && (imgs.length || vids.length || auds.length)) {
          throw new Error('首帧图片（first_frame_image_url）不可与全能参考素材混用，请二选一');
        }
        var body = {
          model: v.model || 'pixverse-video-v7-y',
          prompt: v.prompt,
          seconds: v.seconds === '' || v.seconds == null ? 5 : Number(v.seconds),
          resolution: v.resolution || '480p',
          generate_audio: !!v.generate_audio
        };
        if (first) {
          body.first_frame_image_url = first;
        } else if (imgs.length || vids.length || auds.length) {
          body.mode = 'omni_reference';
          if (imgs.length) body.reference_image_url = imgs;
          if (vids.length) body.reference_video_url = vids;
          if (auds.length) body.reference_audio_url = auds;
        }
        return { path: '/v1/generate', body: body };
      }
    },

    'kling-v3-omni-cankao': {
      method: 'POST', path: '/v1/xingba/generate', kind: 'async', poll: '/v1/xingba/generate/',
      model: 'kling-v3-omni-cankao',
      modelOpts: ['kling-v3-omni-cankao'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '美女说话，表情自然，声音清晰' }),
        f('images', '参考图', 'images', { max: 5 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'kling-v3-omni-cankao' }),
        f('params.aspect_ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '9:16', desc: 'params.aspect_ratio' }),
        f('params.duration', '时长（秒）', 'number', { default: 10, min: 3, max: 30, desc: 'params.duration' }),
        f('params.mode', '模式', 'select', { options: ['std', 'pro'], default: 'std', desc: 'params.mode' })
      ],
      build: function (v) {
        var p = { aspect_ratio: v['params.aspect_ratio'], duration: String(v['params.duration'] || 10), mode: v['params.mode'] };
        if ((v.images || []).length) p.images = v.images;
        return { path: '/v1/xingba/generate', body: { model: v.model, prompt: v.prompt, params: p } };
      }
    },

    'omni-flash': {
      method: 'POST', path: '/v1/xingba/generate', kind: 'async', poll: '/v1/xingba/generate/',
      model: 'omni-flash',
      modelOpts: ['omni-flash'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '阳光洒在波光粼粼的湖面，一只白鹭缓缓掠过水面' }),
        f('images', '参考图', 'images', { max: 5 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'omni-flash' }),
        f('params.aspect_ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '16:9', desc: 'params.aspect_ratio' }),
        f('params.duration', '时长（秒）', 'number', { default: 6, min: 3, max: 30, desc: 'params.duration' }),
        f('params.enhance_prompt', '提示词增强', 'switch', { default: false, desc: 'params.enhance_prompt' }),
        f('params.enable_upsample', '超分放大', 'switch', { default: false, desc: 'params.enable_upsample' })
      ],
      build: function (v) {
        var p = { aspect_ratio: v['params.aspect_ratio'], duration: String(v['params.duration'] || 6), enhance_prompt: !!v['params.enhance_prompt'], enable_upsample: !!v['params.enable_upsample'] };
        if ((v.images || []).length) p.images = v.images;
        return { path: '/v1/xingba/generate', body: { model: v.model, prompt: v.prompt, params: p } };
      }
    },

    'omni-flash-10s': {
      method: 'POST', path: '/v1/xingba/generate', kind: 'async', poll: '/v1/xingba/generate/',
      model: 'omni_flash-10s',
      modelOpts: ['omni_flash-10s'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '阳光洒在波光粼粼的湖面，一只白鹭缓缓掠过水面' }),
        f('images', '参考图', 'images', { max: 5 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'omni_flash-10s' }),
        f('params.aspect_ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '16:9', desc: 'params.aspect_ratio' }),
        f('params.enhance_prompt', '提示词增强', 'switch', { default: false, desc: 'params.enhance_prompt' }),
        f('params.enable_upsample', '超分放大', 'switch', { default: false, desc: 'params.enable_upsample' })
      ],
      build: function (v) {
        var p = { aspect_ratio: v['params.aspect_ratio'], duration: '10', enhance_prompt: !!v['params.enhance_prompt'], enable_upsample: !!v['params.enable_upsample'] };
        if ((v.images || []).length) p.images = v.images;
        return { path: '/v1/xingba/generate', body: { model: v.model, prompt: v.prompt, params: p } };
      }
    },

    'minimax-h3-v1-api': {
      method: 'POST', path: '/v1/runninghub/generate', kind: 'async', poll: '/v1/runninghub/generate/',
      model: 'minimax-h3-v1',
      modelOpts: ['minimax-h3-v1'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '图1：客厅场景。\n图2：角色A（棕色衣服女人），参考音频1的音色说话。' }),
        f('images', '参考图', 'images', { required: true, max: 9 }),
        f('audios', '参考音频', 'audios', { max: 3, desc: 'ref_audios，wav / mp3 / flac' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'minimax-h3-v1' }),
        f('negative_prompt', '反向提示词', 'textarea', { placeholder: 'blurry, low quality, distorted' }),
        f('aspect_ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '9:16' }),
        f('ref_image_size', '参考图尺寸策略', 'select', { options: ['match', 'max'], default: 'match' }),
        f('duration', '时长（秒）', 'number', { default: 10, min: 1, max: 30 }),
        f('megapixels', '像素质量', 'select', { options: ['0.6', '1.0', '1.5', '2.0'], default: '0.6' })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, ref_images: v.images || [] };
        if ((v.audios || []).length) body.ref_audios = v.audios;
        if (v.negative_prompt) body.negative_prompt = v.negative_prompt;
        if (v.aspect_ratio) body.aspect_ratio = v.aspect_ratio;
        if (v.ref_image_size) body.ref_image_size = v.ref_image_size;
        if (v.duration) body.duration = Number(v.duration);
        if (v.megapixels) body.megapixels = v.megapixels;
        return { path: '/v1/runninghub/generate', body: body };
      }
    },

    'minimax-h3-v2-api': {
      method: 'POST', path: '/v1/runninghub/generate', kind: 'async', poll: '/v1/runninghub/generate/',
      model: 'minimax-h3-v2',
      modelOpts: ['minimax-h3-v2'],
      fields: [
        f('prompt', '提示词', 'textarea', { required: true, placeholder: '图1：角色B。参考音频1的音色说话。\n图2：角色A。参考音频2的音色说话。' }),
        f('images', '参考图', 'images', { required: true, max: 9 }),
        f('audios', '参考音频', 'audios', { max: 3, desc: 'ref_audios' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'minimax-h3-v2' }),
        f('ratio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '9:16' }),
        f('max_size', '最大尺寸', 'number', { default: 1920, min: 512, max: 4096 }),
        f('duration', '时长（秒）', 'number', { default: 15, min: 1, max: 30 })
      ],
      build: function (v) {
        var body = { model: v.model, prompt: v.prompt, ref_images: v.images || [] };
        if ((v.audios || []).length) body.ref_audios = v.audios;
        if (v.ratio) body.ratio = v.ratio;
        if (v.max_size) body.max_size = Number(v.max_size);
        if (v.duration) body.duration = Number(v.duration);
        return { path: '/v1/runninghub/generate', body: body };
      }
    },

    'fddhuman-api': {
      method: 'POST', path: '/v1/video-h3-human/preview', kind: 'twostep', model: 'video-h3-human',
      modelOpts: ['video-h3-human'],
      previewPath: '/v1/video-h3-human/preview',
      generatePath: '/v1/video-h3-human/generate',
      poll: '/v1/video-h3-human/generate/',
      fields: [
        f('prompt', '台词内容', 'textarea', { required: true, placeholder: '记住这款中成补品，一养二补三调，睡眠浅要补足气血...', desc: '必填，只填台词/口播原文；不要写人物、动作、场景描述，也不要加引号包裹' }),
        f('images', '参考图', 'images', { required: true, max: 7, desc: '1~7 张，第 1 张建议为人物图' }),
        f('audios', '参考音频', 'audios', { max: 1, desc: 'audio_url，作为音色参考（最多 1 个文件/URL）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-h3-human' }),
        f('aspectRatio', '视频比例', 'select', { options: ['9:16', '16:9'], default: '9:16' }),
        f('style', '人设风格', 'select', { options: STYLE_OPTS, default: 'auto' }),
        f('action', '全局动作约束', 'textarea', { placeholder: '全程保持一种音色，4K 高清画质…' })
      ],
      buildPreview: function (v) {
        var body = { model: v.model, prompt: v.prompt, referenceImages: v.images || [], aspectRatio: v.aspectRatio };
        if ((v.audios || []).length) body.audio_url = v.audios[0];
        if (v.style) body.style = v.style;
        if (v.action) body.action = v.action;
        return { path: '/v1/video-h3-human/preview', body: body };
      },
      buildGenerate: function (v, prev) {
        var body = {
          model: v.model,
          preview_id: prev.preview_id,
          referenceImages: prev.referenceImages || v.images || [],
          aspectRatio: v.aspectRatio,
          shots: (prev.shots || []).map(function (s, i) {
            return { index: s.index != null ? s.index : i, prompt: s.prompt, duration: s.duration, images: s.images };
          })
        };
        if ((v.audios || []).length) body.audio_url = v.audios[0];
        if (v.action) body.action = v.action;
        return { path: '/v1/video-h3-human/generate', body: body };
      }
    },

    'video-DMC-human-api': {
      method: 'POST', path: '/v1/preview', kind: 'twostep', model: 'video-DMC-human',
      modelOpts: ['video-DMC-human'],
      previewPath: '/v1/preview',
      generatePath: '/v1/generate',
      poll: '/v1/generate/',
      fields: [
        f('prompt', '口播文案', 'textarea', { required: true, placeholder: '欢迎来到我们的直播间！今天给大家带来一款超值的商品…' }),
        f('images', '参考图', 'images', { required: true, max: 9 }),
        f('audios', '参考音频', 'audios', { max: 1, desc: 'referenceAudio，音色参考（最多 1 个文件/URL）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-DMC-human' }),
        f('aspectRatio', '视频比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '9:16' }),
        f('language', '口播语言', 'select', { options: LANG_OPTS, default: 'auto' }),
        f('style', '人设风格', 'select', { options: STYLE_OPTS, default: 'auto' }),
        f('action', '动作描述词', 'textarea', { placeholder: '全程视频保持一种音色，4K 高清画质…' })
      ],
      buildPreview: function (v) {
        var body = { model: v.model, prompt: v.prompt, referenceImages: v.images || [], aspectRatio: v.aspectRatio };
        if (v.language) body.language = v.language;
        if (v.style) body.style = v.style;
        if (v.action) body.action = v.action;
        if ((v.audios || []).length) body.referenceAudio = v.audios[0];
        return { path: '/v1/preview', body: body };
      },
      buildGenerate: function (v, prev) {
        var body = {
          model: v.model,
          preview_id: prev.preview_id,
          referenceImages: prev.referenceImages || v.images || [],
          aspectRatio: v.aspectRatio,
          shots: (prev.shots || []).map(function (s, i) {
            return { index: s.index != null ? s.index : i, prompt: s.prompt, duration: s.duration, images: s.images };
          })
        };
        if ((v.audios || []).length) body.referenceAudio = v.audios[0];
        return { path: '/v1/generate', body: body };
      }
    },

    'video-SD-human-api': {
      method: 'POST', path: '/v1/preview', kind: 'twostep', model: 'video-SD-human',
      modelOpts: ['video-SD-human'],
      previewPath: '/v1/preview',
      generatePath: '/v1/generate',
      poll: '/v1/generate/',
      fields: [
        f('prompt', '口播文案', 'textarea', { required: true, placeholder: '欢迎来到我们的直播间！今天给大家带来一款超值的商品…' }),
        f('images', '参考图', 'images', { required: true, max: 9 }),
        f('audios', '参考音频', 'audios', { max: 1, desc: 'referenceAudio，3~14 秒音色参考（最多 1 个文件/URL）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-SD-human' }),
        f('aspectRatio', '视频比例', 'select', { options: ['9:16', '16:9', '1:1'], default: '9:16' }),
        f('resolution', '输出分辨率', 'select', { options: ['480p', '720p'], default: '720p' }),
        f('sd_model', 'SD 模型', 'select', { options: ['rd-2.0-fast', 'rd-2.0-mini'], default: 'rd-2.0-fast' }),
        f('language', '口播语言', 'select', { options: LANG_OPTS, default: 'auto' }),
        f('style', '人设风格', 'select', { options: STYLE_OPTS, default: 'auto' }),
        f('action', '动作描述词', 'textarea', {})
      ],
      buildPreview: function (v) {
        var body = { model: v.model, prompt: v.prompt, referenceImages: v.images || [], aspectRatio: v.aspectRatio };
        if (v.resolution) body.resolution = v.resolution;
        if (v.sd_model) body.sd_model = v.sd_model;
        if ((v.audios || []).length) body.referenceAudio = v.audios[0];
        if (v.language) body.language = v.language;
        if (v.style) body.style = v.style;
        if (v.action) body.action = v.action;
        return { path: '/v1/preview', body: body };
      },
      buildGenerate: function (v, prev) {
        var body = {
          model: v.model,
          preview_id: prev.preview_id,
          referenceImages: prev.assetImages || prev.referenceImages || v.images || [],
          aspectRatio: v.aspectRatio,
          shots: (prev.shots || []).map(function (s, i) {
            return { index: s.index != null ? s.index : i, prompt: s.prompt, duration: s.duration, images: s.images };
          })
        };
        if (v.resolution) body.resolution = v.resolution;
        if ((v.audios || []).length) body.referenceAudio = v.audios[0];
        return { path: '/v1/generate', body: body };
      }
    },

    'video-crunai-human-api': {
      method: 'POST', path: '/v1/video-crunai-human/preview', kind: 'twostep', model: 'video-crunai-human',
      modelOpts: ['video-crunai-human'],
      previewPath: '/v1/video-crunai-human/preview',
      generatePath: '/v1/video-crunai-human/generate',
      poll: '/v1/video-crunai-human/generate/',
      fields: [
        f('prompt', '口播文案', 'textarea', { required: true, placeholder: '宝妈们别划走！今年夏天超火的女童碎花裙…' }),
        f('images', '参考图', 'images', { required: true, max: 7 }),
        f('audios', '替换音频', 'audios', { max: 1 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-crunai-human' }),
        f('aspectRatio', '画面比例', 'select', { options: ['9:16', '16:9', '1:1', 'auto'], default: 'auto' }),
        f('resolution', '视频画质', 'select', { options: ['480p', '720p'], default: '720p' }),
        f('style', '人设风格', 'select', { options: STYLE_OPTS, default: 'auto' }),
        f('replace_audio', '替换音频', 'switch', { default: false }),
        f('action', '全局动作约束', 'textarea', {})
      ],
      buildPreview: function (v) {
        var body = { model: v.model, prompt: v.prompt, referenceImages: v.images || [] };
        if (v.aspectRatio) body.aspectRatio = v.aspectRatio;
        if (v.resolution) body.resolution = v.resolution;
        if (v.style) body.style = v.style;
        if (v.action) body.action = v.action;
        if (v.replace_audio) { body.replace_audio = true; if ((v.audios || []).length) body.audio_url = v.audios[0]; }
        return { path: '/v1/video-crunai-human/preview', body: body };
      },
      buildGenerate: function (v, prev) {
        var body = {
          model: v.model,
          preview_id: prev.preview_id,
          shots: (prev.shots || []).map(function (s, i) {
            return { index: s.index != null ? s.index : i, prompt: s.prompt, duration: s.duration, images: s.images };
          })
        };
        if (v.replace_audio) { body.replace_audio = true; if ((v.audios || []).length) body.audio_url = v.audios[0]; }
        return { path: '/v1/video-crunai-human/generate', body: body };
      }
    },

    'suno-api': {
      method: 'POST', path: '/v1/suno/generate', kind: 'async', poll: '/v1/suno/generate/',
      model: 'suno-v6',
      modelOpts: ['suno-v6', 'suno-v4.5'],
      fields: [
        f('prompt', '歌曲描述 / 歌词', 'textarea', { required: true, placeholder: 'A dreamy lo-fi track about neon city nights…（suno-v6 填风格描述，suno-v4.5 填歌词）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'suno-v6' }),
        f('params.lyrics', '歌词（suno-v6）', 'textarea', { placeholder: '[Verse]\n夏夜的风吹过街角…（仅 suno-v6 使用，留空则 AI 自动作词）', desc: 'params.lyrics' }),
        f('params.mv', '版本 / 曲风', 'select', { options: ['v6', 'v6-wild', 'v6-mini', 'chirp-v4-5', 'chirp-v4-5-plus', 'chirp-v4', 'chirp-v3-5'], default: 'v6', desc: 'params.mv' }),
        f('params.make_instrumental', '纯音乐', 'select', { options: ['song', 'instrumental'], default: 'song', desc: 'params.make_instrumental' }),
        f('params.vocal_gender', '人声性别', 'select', { options: ['auto', 'm', 'f', 'male', 'female'], default: 'auto', desc: 'params.vocal_gender' }),
        f('params.sample_rate', '采样率', 'select', { options: ['44100', '48000'], default: '44100', desc: 'params.sample_rate' }),
        f('params.bitrate', '比特率', 'select', { options: ['128000', '192000', '256000', '320000'], default: '192000', desc: 'params.bitrate' })
      ],
      build: function (v) {
        var params = {
          mv: v['params.mv'], make_instrumental: v['params.make_instrumental'],
          vocal_gender: v['params.vocal_gender'], sample_rate: v['params.sample_rate'], bitrate: v['params.bitrate']
        };
        // suno-v6：歌词单独走 params.lyrics
        if (v.model === 'suno-v6' && v['params.lyrics']) params.lyrics = v['params.lyrics'];
        return {
          path: '/v1/suno/generate',
          body: { model: v.model, prompt: v.prompt, params: params }
        };
      }
    },

    'doubao-tts-api': {
      method: 'POST', path: '/v1/doubao-tts/generate', kind: 'async', poll: '/v1/doubao-tts/generate/',
      model: 'doubao-tts-2.0',
      modelOpts: ['doubao-tts-2.0'],
      fields: [
        f('prompt', '合成文本', 'textarea', { required: true, placeholder: '欢迎来到算力超市，让每一次创作都更简单。' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'doubao-tts-2.0' }),
        f('params.speaker', '音色', 'text', { default: 'zh_female_vv_uranus_bigtts', desc: 'params.speaker' }),
        f('params.speech_rate', '语速', 'number', { default: 0, min: -2, max: 2, step: 0.1, desc: 'params.speech_rate' }),
        f('params.emotion', '情感', 'select', { options: ['auto', 'happy', 'sad', 'angry', 'surprised'], default: 'auto', desc: 'params.emotion' }),
        f('params.emotion_scale', '情感强度', 'number', { default: 4, min: 1, max: 5, desc: 'params.emotion_scale' }),
        f('params.format', '音频格式', 'select', { options: ['mp3', 'wav', 'pcm'], default: 'mp3', desc: 'params.format' })
      ],
      build: function (v) {
        return {
          path: '/v1/doubao-tts/generate',
          body: {
            model: v.model, prompt: v.prompt,
            params: {
              speaker: v['params.speaker'], speech_rate: Number(v['params.speech_rate'] || 0),
              emotion: v['params.emotion'], emotion_scale: Number(v['params.emotion_scale'] || 4), format: v['params.format']
            }
          }
        };
      }
    },

    'mimo-api': {
      method: 'POST', path: '/v1/mimo/generate', kind: 'async', poll: '/v1/mimo/generate/',
      model: 'mimo-v2.5-asr',
      modelOpts: ['mimo-v2.5-asr', 'mimo-v2.5-tts'],
      fields: [
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'mimo-v2.5-asr', desc: 'asr 语音识别 / tts 语音合成' }),
        f('asr_audio', '待识别音频（asr）', 'audios', { max: 1, desc: 'asr 模式必填，本地文件将自动转 base64' }),
        f('tts_style', '语音风格（tts）', 'textarea', { placeholder: 'Bright, bouncy, slightly sing-song tone…' }),
        f('tts_text', '合成文本（tts）', 'textarea', { placeholder: 'Hey boss — guess what?' }),
        f('asr_options.language', '识别语言', 'select', { options: ['auto', 'zh', 'en', 'ja', 'ko'], default: 'auto', desc: 'asr_options.language' }),
        f('audio.format', '音频格式（tts）', 'select', { options: ['wav', 'mp3'], default: 'wav', desc: 'audio.format' }),
        f('audio.voice', '音色（tts）', 'text', { default: 'mimo_default', desc: 'audio.voice' })
      ],
      build: function (v) {
        if (v.model === 'mimo-v2.5-tts') {
          return {
            path: '/v1/mimo/generate',
            body: {
              model: 'mimo-v2.5-tts',
              messages: [
                { role: 'user', content: v.tts_style || '' },
                { role: 'assistant', content: v.tts_text || '' }
              ],
              audio: { format: v['audio.format'] || 'wav', voice: v['audio.voice'] || 'mimo_default' }
            }
          };
        }
        var data = state.b64.asr_audio || '';
        var body = {
          model: 'mimo-v2.5-asr',
          messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: data } }] }],
          asr_options: { language: v['asr_options.language'] || 'auto' }
        };
        return { path: '/v1/mimo/generate', body: body };
      }
    },

    'video-audio': {
      method: 'POST', path: '/v1/runninghub/generate', kind: 'async', poll: '/v1/runninghub/generate/',
      model: 'video-audio', modelOpts: ['video-audio'],
      fields: [
        f('audios', '音频文件', 'audios', { required: true, max: 1, desc: 'mp3 / wav / m4a' }),
        f('videos', '视频文件', 'videos', { required: true, max: 1, desc: 'mp4 / webm' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-audio' })
      ],
      build: function (v) {
        return { path: '/v1/runninghub/generate', body: { model: v.model, audio_url: (v.audios || [])[0] || '', video_url: (v.videos || [])[0] || '' } };
      }
    },

    'vmouth-shape': {
      method: 'POST', path: '/v1/runninghub/generate', kind: 'async', poll: '/v1/runninghub/generate/',
      model: 'vmouth-shape', modelOpts: ['vmouth-shape'],
      fields: [
        f('videos', '视频文件', 'videos', { required: true, max: 1 }),
        f('audios', '音频文件', 'audios', { required: true, max: 1 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'vmouth-shape' }),
        f('width', '输出宽度', 'number', { default: 720, min: 1, max: 4096 }),
        f('height', '输出高度', 'number', { default: 1280, min: 1, max: 4096 }),
        f('instance_type', '实例类型', 'select', { options: ['plus'], default: 'plus' })
      ],
      build: function (v) {
        return {
          path: '/v1/runninghub/generate',
          body: {
            model: v.model, video_url: (v.videos || [])[0] || '', audio_url: (v.audios || [])[0] || '',
            width: Number(v.width || 720), height: Number(v.height || 1280), instance_type: v.instance_type
          }
        };
      }
    },

    'img2video': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'img2video', modelOpts: ['img2video'],
      fields: [
        f('images', '参考人物图', 'images', { required: true, max: 7, desc: 'png / jpg / webp；多图参考配合处理人数' }),
        f('videos', '输入视频', 'videos', { required: true, max: 1, desc: '动作来源，也是计费时长来源' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'img2video' }),
        f('prompt', '提示词', 'textarea', { desc: '动作 / 人物 / 场景补充描述（可选）' }),
        f('mode', '生成模式', 'select', { options: ['fast', 'standard', 'max'], default: 'standard' }),
        f('face_count', '处理人数', 'number', { default: 1, min: 1, max: 7 }),
        f('duration', '视频时长（秒）', 'number', { default: 0, min: 0, max: 600, desc: '通常不传，由平台自动探测' })
      ],
      build: function (v) {
        var files = v.images || [];
        return {
          path: '/v1/generate',
          body: {
            model: v.model,
            file_url: files.length > 1 ? files : (files[0] || ''),
            video_url: (v.videos || [])[0] || '',
            prompt: v.prompt || '',
            mode: v.mode || 'standard',
            face_count: Number(v.face_count || 1),
            duration: Number(v.duration || 0)
          }
        };
      }
    },

    'baokuan': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'baokuan', modelOpts: ['baokuan'],
      fields: [
        f('images', '参考人物图', 'images', { required: true, max: 7, desc: 'png / jpg / webp；多图参考配合处理人数' }),
        f('videos', '输入视频', 'videos', { required: true, max: 1, desc: '计费时长来源' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'baokuan' }),
        f('prompt', '提示词', 'textarea', { desc: '动作 / 人物 / 场景补充描述（可选）' }),
        f('mode', '生成模式', 'select', { options: ['fast', 'standard', 'max'], default: 'standard' }),
        f('face_count', '处理人数', 'number', { default: 1, min: 1, max: 7 }),
        f('duration', '视频时长（秒）', 'number', { default: 0, min: 0, max: 600, desc: '通常不传，由平台自动探测' })
      ],
      build: function (v) {
        var files = v.images || [];
        return {
          path: '/v1/generate',
          body: {
            model: v.model,
            file_url: files.length > 1 ? files : (files[0] || ''),
            video_url: (v.videos || [])[0] || '',
            prompt: v.prompt || '',
            mode: v.mode || 'standard',
            face_count: Number(v.face_count || 1),
            duration: Number(v.duration || 0)
          }
        };
      }
    },

    'role-reversal': {
      method: 'POST', path: '/v1/runninghub/generate', kind: 'async', poll: '/v1/runninghub/generate/',
      model: 'role-reversal', modelOpts: ['role-reversal'],
      fields: [
        f('videos', '参考视频', 'videos', { required: true, max: 1 }),
        f('images', '角色图片', 'images', { required: true, max: 1 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'role-reversal' }),
        f('width', '输出宽度', 'number', { default: 720, min: 1, max: 4096 }),
        f('height', '输出高度', 'number', { default: 1280, min: 1, max: 4096 }),
        f('fps', '帧率', 'number', { default: 24, min: 1, max: 120 }),
        f('duration', '时长（秒）', 'number', { default: 15, min: 1, max: 600 }),
        f('instance_type', '实例类型', 'select', { options: ['plus'], default: 'plus' })
      ],
      build: function (v) {
        return {
          path: '/v1/runninghub/generate',
          body: {
            model: v.model, video_url: (v.videos || [])[0] || '', image_url: (v.images || [])[0] || '',
            width: Number(v.width || 720), height: Number(v.height || 1280),
            fps: Number(v.fps || 24), duration: Number(v.duration || 15), instance_type: v.instance_type
          }
        };
      }
    },

    'video-to-depth': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'video-to-depth', modelOpts: ['video-to-depth'],
      fields: [
        f('videos', '输入视频', 'videos', { required: true, max: 1, desc: '待处理视频，时长 ≤ 10 分钟、分辨率 ≤ 2K' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-to-depth', desc: '火山引擎 MediaKit 深度动作捕捉（上游档位固定 standard）' })
      ],
      build: function (v) {
        return {
          path: '/v1/generate',
          body: { model: v.model, video_url: (v.videos || [])[0] || '' }
        };
      }
    },

    'image-cutout': {
      method: 'POST', path: '/v1/runninghub/generate', kind: 'async', poll: '/v1/runninghub/generate/',
      model: 'image-cutout', modelOpts: ['image-cutout'],
      fields: [
        f('images', '输入图片', 'images', { required: true, max: 1 }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'image-cutout' }),
        f('background', '输出背景', 'select', { options: ['0', '1'], default: '0', desc: '0=PNG 透明背景，1=白底图' }),
        f('subject', '抠图主体', 'text', { default: '主体', placeholder: '人物 / 商品 / 车辆' }),
        f('resolution', '处理分辨率', 'text', { default: '1024' }),
        f('instance_type', '实例类型', 'select', { options: ['plus', 'default'], default: 'plus' })
      ],
      build: function (v) {
        return {
          path: '/v1/runninghub/generate',
          body: {
            model: v.model, image_url: (v.images || [])[0] || '',
            background: v.background, subject: v.subject, resolution: v.resolution, instance_type: v.instance_type
          }
        };
      }
    },

    'video-greenscreen-matte': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'video-greenscreen-matte', modelOpts: ['video-greenscreen-matte'],
      fields: [
        f('videos', '输入视频', 'videos', { required: true, max: 1, desc: '待抠图的绿幕/纯色背景视频' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-greenscreen-matte' }),
        f('output_mode', '输出模式', 'select', {
          options: ['MOV（透明背景）', 'WEBM（透明背景）', 'MP4（黑色背景）', 'MP4（白色背景）', 'MP4（绿色背景）'],
          default: 'MP4（黑色背景）',
          desc: '透明背景请选 MOV/WEBM；纯色背景请选 MP4 + 颜色（background_color 仅 MP4 生效）'
        })
      ],
      build: function (v) {
        var body = { model: v.model, video_url: (v.videos || [])[0] || '' };
        var mode = v.output_mode || 'MP4（黑色背景）';
        if (mode === 'MOV（透明背景）') {
          body.format = 'MOV';
        } else if (mode === 'WEBM（透明背景）') {
          body.format = 'WEBM';
        } else {
          body.format = 'MP4';
          if (mode === 'MP4（白色背景）') body.background_color = 'white';
          else if (mode === 'MP4（绿色背景）') body.background_color = 'green';
          else body.background_color = 'black';
        }
        return { path: '/v1/generate', body: body };
      }
    },

    'video-portrait-matte': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'video-portrait-matte', modelOpts: ['video-portrait-matte'],
      fields: [
        f('videos', '输入视频', 'videos', { required: true, max: 1, desc: '待抠图的人像视频' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'video-portrait-matte' }),
        f('output_mode', '输出模式', 'select', {
          options: ['MOV（透明背景）', 'WEBM（透明背景）', 'MP4（黑色背景）', 'MP4（白色背景）', 'MP4（绿色背景）'],
          default: 'MP4（绿色背景）',
          desc: '透明背景请选 MOV/WEBM；纯色背景请选 MP4 + 颜色（background_color 仅 MP4 生效）'
        })
      ],
      build: function (v) {
        var body = { model: v.model, video_url: (v.videos || [])[0] || '' };
        var mode = v.output_mode || 'MP4（绿色背景）';
        if (mode === 'MOV（透明背景）') {
          body.format = 'MOV';
        } else if (mode === 'WEBM（透明背景）') {
          body.format = 'WEBM';
        } else {
          body.format = 'MP4';
          if (mode === 'MP4（黑色背景）') body.background_color = 'black';
          else if (mode === 'MP4（白色背景）') body.background_color = 'white';
          else body.background_color = 'green';
        }
        return { path: '/v1/generate', body: body };
      }
    },

    'r-watermark': {
      method: 'POST', path: '/v1/generate', kind: 'async', poll: '/v1/generate/',
      model: 'r-watermark', modelOpts: ['r-watermark'],
      fields: [
        f('upload_id', '上传标识 upload_id', 'qiyun_upload', { required: true, desc: '上传本地视频（mp4 / mov / m4v / webm，单文件 ≤50MB），自动换取 upload_id 并回填视频时长' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'r-watermark' }),
        f('mode', '识别模式', 'select', { options: ['auto', 'regions'], default: 'auto' }),
        f('regions', '识别区域（JSON）', 'textarea', { placeholder: '[{"x":0.1,"y":0.05,"width":0.3,"height":0.1}]', desc: 'mode=regions 时必填' }),
        f('duration', '视频时长（秒）', 'number', { required: true, min: 0.1, step: 0.1, desc: '必填（支持小数，如 19.6），上传完成后自动回填' })
      ],
      build: function (v) {
        var body = { model: v.model, upload_id: v.upload_id || '', duration: Number(v.duration) };
        if (v.mode) body.mode = v.mode;
        if (v.regions) body.regions = v.regions;
        return { path: '/v1/generate', body: body };
      }
    },

    'qiyun': {
      method: 'POST', path: '/v1/generate', kind: 'hybrid', poll: '/v1/generate/',
      model: 'short-video-download', modelOpts: ['short-video-download'],
      fields: [
        f('url', '分享链接 / 视频直链', 'text', { required: true, placeholder: 'https://v.douyin.com/xxxxx/', desc: '平台分享链接走同步解析；视频直链走 AI 异步去水印' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'short-video-download' }),
        f('mode', '识别模式（AI 模式）', 'select', { options: ['auto', 'regions'], default: 'auto' }),
        f('regions', '识别区域（JSON）', 'textarea', { placeholder: '[{"x":0.1,"y":0.05,"width":0.3,"height":0.1}]' }),
        f('duration', '视频时长（秒）', 'number', { default: '', min: 0, step: 0.1 })
      ],
      build: function (v) {
        var body = { model: v.model, url: v.url };
        if (v.mode) body.mode = v.mode;
        if (v.regions) body.regions = v.regions;
        if (v.duration !== '' && v.duration != null) body.duration = Number(v.duration);
        return { path: '/v1/generate', body: body };
      }
    },

    'audio-ocr': {
      method: 'POST', path: '/v1/generate', kind: 'sync',
      model: 'audio-ocr', modelOpts: ['audio-ocr'],
      fields: [
        f('file', '音视频文件公网 URL', 'media', { required: true, placeholder: 'https://example.com/media/demo.mp4', desc: '支持填写公网直链，或点击「上传」选择本地音视频文件（自动换取本站直链）' }),
        f('model', '模型', 'select', { optionsFrom: 'modelOpts', default: 'audio-ocr' })
      ],
      build: function (v) {
        return { path: '/v1/generate', body: { model: v.model, file: v.file } };
      }
    },

    'ad-prompts': {
      method: 'POST', path: '/v1/ad-prompts', kind: 'sync',
      fields: [
        f('brand', '品牌', 'text', { required: true, placeholder: '韩束' }),
        f('product', '产品', 'text', { required: true, placeholder: '面霜' }),
        f('selling_points', '核心卖点', 'text', { placeholder: '抗衰、熬夜修护' }),
        f('audience', '目标人群', 'text', { placeholder: '经常熬夜的年轻女性' }),
        f('usage_scene', '使用场景', 'text', {}),
        f('topic', '指定题材', 'text', { placeholder: '留空自动推荐' }),
        f('fixed_script', '固定口播脚本', 'textarea', { placeholder: '熬夜抗衰不垮脸，修护就选韩束面霜！' }),
        f('must_include', '必须包含', 'textarea', {}),
        f('forbidden', '禁止内容', 'textarea', {}),
        f('commerce_mode', '带货模式', 'select', { options: ['auto', 'commerce', 'non-commerce'], default: 'auto' }),
        f('model', '文本模型', 'text', { default: 'gemini-3.8-flash' })
      ],
      build: function (v) {
        var body = { brand: v.brand, product: v.product };
        ['selling_points', 'audience', 'usage_scene', 'topic', 'fixed_script', 'must_include', 'forbidden', 'commerce_mode', 'model'].forEach(function (k) {
          if (v[k] !== '' && v[k] != null) body[k] = v[k];
        });
        return { path: '/v1/ad-prompts', body: body };
      }
    },

    'user-stats-api': {
      method: 'GET', path: '/v1/user/stats', kind: 'get',
      fields: [
        f('username', '查询用户名', 'text', { required: true, placeholder: 'user@example.com', desc: 'URL 查询参数 username' })
      ],
      build: function (v) {
        return { path: '/v1/user/stats?username=' + encodeURIComponent(v.username || ''), body: null };
      }
    },

    'models-list': {
      method: 'GET', path: '/v1/models', kind: 'get',
      fields: [
        f('category', '按分类过滤', 'select', { options: [
          { value: '', label: '(全部分类)' },
          { value: 'chat', label: '文本对话' },
          { value: 'embedding', label: '文本向量' },
          { value: 'rerank', label: '文档重排' },
          { value: 'image', label: '图像生成' },
          { value: 'video', label: '视频生成' },
          { value: 'enhance', label: '画质增强' },
          { value: 'audio', label: '音频' },
          { value: 'music', label: '音乐' },
          { value: 'tool', label: '工具 / 其他' }
        ], default: '', desc: '留空返回全部分类' })
      ],
      build: function (v) {
        return { path: '/v1/models' + (v.category ? '?category=' + encodeURIComponent(v.category) : ''), body: null };
      }
    }
  };

  /* ---------------- 状态 ---------------- */
  var state = {
    docId: null,
    cfg: null,
    values: {},
    b64: {},           // key -> dataURL（ASR 等需要本地 base64 的场景）
    localKeys: {},     // key -> 本地素材 key 列表（请求完成后清理）
    videoDurations: {},// url -> 参考视频时长（秒，上传/填写时探测，计费随请求提交）
    taskRunning: false,// 异步生成中（暂不清理素材，等任务终态）
    apiKey: '',
    userId: '',
    balance: null,
    sessionToken: '',       // 登录会话 Token
    sessionExpiresAt: 0,    // 会话过期时间戳
    // ★ 2026-12-10：素材审核模式（true=开启 / false=禁用 / null=未知）
    //   禁用时参考素材允许直接使用公网地址（不再强制 asset://）
    assetAuditMode: null,
    assetAuditPublicModels: [],
    running: false,
    abort: false,
    startedAt: 0,
    // 轮询起点（毫秒时间戳）：上限按「总时长」计，不做次数上限
    pollStartedAt: 0,
    timer: null
  };

  /* ---------------- 工具函数 ---------------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtCost(c) {
    if (c == null || c === '') return '';
    var n = Number(c);
    if (isNaN(n)) return String(c);
    return '¥' + n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  }
  function mdEscape(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // 只保留可用素材地址（2026-11-01）
  //   2026-12-14：素材处理策略改为「按模型能力」
  //     auto    → full / 2.5 的图片可直传公网 URL；mini / fast / 2.5-flash 必须 asset://
  //     force_on → 全部必须 asset://
  //     force_off→ 全部允许直传公网 URL
  function onlyAssetUrls(list, label) {
    var arr = Array.isArray(list) ? list : [];
    var out = [];
    var cfgChannel = state.cfg && state.cfg.assetAuditChannel;
    var modelAlias = (state.values && state.values.model) || '';
    arr.forEach(function (u) {
      var s = String(u || '').trim();
      if (!s) return;
      if (s.indexOf('asset://') === 0) { out.push(s); return; }
      var allowPublic = cfgChannel === 'randian' && canDirectUploadAsset(modelAlias, 'Image');
      if (allowPublic && /^https?:\/\//i.test(s)) { out.push(s); return; }
      setStatus('err', (label || '参考素材') + '尚未通过素材审核，已阻止提交公网地址——请删除后重新上传/加入，审核通过会自动换成 asset:// 引用（' + s.slice(0, 60) + '）');
    });
    return out;
  }

  function authHeaders() {
    var h = { 'Content-Type': 'application/json' };
    if (state.apiKey) h['Authorization'] = 'Bearer ' + state.apiKey;
    return h;
  }

  /* ---------------- 构建 DOM ---------------- */
  function buildOverlay() {
    if ($('pgOverlay')) return;
    var d = document.createElement('div');
    d.className = 'pg-overlay';
    d.id = 'pgOverlay';
    d.hidden = true;
    d.innerHTML =
      '<div class="pg-modal" role="dialog" aria-modal="true">' +
      '  <div class="pg-head">' +
      '    <div class="pg-head-left">' +
      '      <span class="pg-badge">在线体验</span>' +
      '      <span class="pg-title" id="pgTitle">—</span>' +
      '      <span class="pg-endpoint" id="pgEndpoint"></span>' +
      '    </div>' +
      '    <div class="pg-head-right">' +
      '      <span class="pg-balance" id="pgBalance">余额 <b>—</b></span>' +
      '      <button class="pg-icon-btn" id="pgRefresh" title="刷新余额">↻</button>' +
      '      <button class="pg-icon-btn" id="pgClose" title="关闭">✕</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="pg-body">' +
      '    <div class="pg-left">' +
      '      <div class="pg-auth">' +
      '        <div class="pg-auth-row">' +
      '          <label>登录账号</label>' +
      '          <input class="pg-input" id="pgUserId" placeholder="user@example.com" autocomplete="username">' +
      '        </div>' +
      '        <div class="pg-auth-row">' +
      '          <label>登录密码</label>' +
      '          <input class="pg-input" id="pgPassword" type="password" placeholder="请输入密码" autocomplete="current-password">' +
      '          <button class="pg-mini-btn pg-mini-primary" id="pgLogin">登录</button>' +
      '        </div>' +
      '        <div class="pg-auth-tip" id="pgAuthTip">需输入账号密码登录后方可读取该账号的 API Key 与余额；登录状态 24 小时后自动失效，需重新登录。提交将按模型计费配置从该账户余额扣除。</div>' +
      '      </div>' +
      '      <div class="pg-fields" id="pgFields"></div>' +
      '      <div class="pg-left-foot">' +
      '        <span class="pg-foot-hint" id="pgFootHint">提交将真实调用接口并从余额扣费</span>' +
      '        <button class="pg-reset" id="pgReset">重置</button>' +
      '        <button class="pg-submit" id="pgSubmit">发送请求</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="pg-right">' +
      '      <div class="pg-status">' +
      '        <span class="pg-dot" id="pgDot"></span>' +
      '        <span id="pgStatusText">就绪</span>' +
      '        <span class="spacer"></span>' +
      '        <span class="pg-cost" id="pgCost"></span>' +
      '        <span class="pg-elapsed" id="pgElapsed"></span>' +
      '      </div>' +
      '      <div class="pg-tabs">' +
      '        <button class="pg-tab active" data-pane="paneResult">响应预览</button>' +
      '        <button class="pg-tab" data-pane="paneReq">请求体</button>' +
      '        <button class="pg-tab" data-pane="paneRaw">原始 JSON</button>' +
      '      </div>' +
      '      <div class="pg-tab-body">' +
      '        <div class="pg-pane" id="paneResult"></div>' +
      '        <div class="pg-pane" id="paneReq" hidden><pre id="pgReqPre">—</pre></div>' +
      '        <div class="pg-pane" id="paneRaw" hidden><pre id="pgRawPre">—</pre></div>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(d);

    $('pgClose').onclick = closeOverlay;
    $('pgRefresh').onclick = function () { loadUserInfo(true); };
    // 账号输入：仅记录账号，不再自动读取（必须登录成功才能读取 Key / 余额）
    $('pgUserId').addEventListener('input', function () {
      state.userId = this.value.trim();
    });
    // 密码输入：回车直接登录
    $('pgPassword').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); doLogin(); }
    });
    $('pgLogin').onclick = function () {
      // 已登录时该按钮变为「退出」
      if (state.sessionToken) { doLogout(); return; }
      doLogin();
    };
    $('pgReset').onclick = function () {
      state.values = defaultValues(state.cfg);
      state.b64 = {};
      renderFields();
      setStatus('', '已重置表单');
      clearResult();
    };
    $('pgSubmit').onclick = function () { run(); };
    d.addEventListener('click', function (e) { if (e.target === d) closeOverlay(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('pgOverlay').hidden) closeOverlay();
    });
    Array.prototype.forEach.call(d.querySelectorAll('.pg-tab'), function (btn) {
      btn.onclick = function () {
        Array.prototype.forEach.call(d.querySelectorAll('.pg-tab'), function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        Array.prototype.forEach.call(d.querySelectorAll('.pg-pane'), function (p) { p.hidden = true; });
        var pane = $(btn.dataset.pane);
        if (pane) pane.hidden = false;
      };
    });
  }

  /* ---------------- 表单渲染 ---------------- */
  // ── 智能剪辑（smart-clip-api）辅助 ─────────────────────────
  // 素材值结构：[{ type: 'image'|'video', fileUrl: '...' }]，UI 用换行分隔的 URL 列表 + 类型自动识别
  function smartClipMaterials(v) {
    var raw = v.materials;
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (m) { return m && m.fileUrl; }).map(function (m) {
      var t = m.type || mediaType(m.fileUrl) || 'image';
      return { type: t === 'video' ? 'video' : 'image', fileUrl: m.fileUrl };
    });
  }

  // 模板 scene 与模型的对应关系（与后端 SMART_CLIP_SCENE_MAP 一致）
  var SMART_CLIP_SCENE_BY_MODEL = {
    'smart-clip-realman': 'realMan',
    'smart-clip-mixcut': 'oralMixCutting',
    'smart-clip-news': 'newsMixCutting',
  };
  // scene 中文标签（模板下拉分组展示）
  var SMART_CLIP_SCENE_LABEL = {
    realMan: '真人口播',
    oralMixCutting: '素材混剪',
    newsMixCutting: '新闻体',
  };

  // 等待 API Key 就绪（登录后 loadUserInfo 异步回填，最多等 8 秒）
  function waitForApiKey(cb, tried) {
    tried = tried || 0;
    if (state.apiKey) { cb(true); return; }
    if (tried >= 16) { cb(false); return; }   // 16 × 500ms = 8s
    setTimeout(function () { waitForApiKey(cb, tried + 1); }, 500);
  }

  // 从 /v1/smart-clip/template 拉取模板列表并写入 cfg.styleOpts（下拉数据源）
  function loadSmartClipTemplates(cfg, model, done) {
    var scene = SMART_CLIP_SCENE_BY_MODEL[model] || 'realMan';
    if (cfg.styleLoaded && cfg.styleLoaded[scene]) { if (done) done(); return; }
    cfg.styleOpts = [{ value: '', label: '加载模板列表中…' }];
    waitForApiKey(function (ready) {
      if (!ready) {
        cfg.styleOpts = [{ value: '', label: '尚未获取到登录凭据，请重新登录后重试（或点击右上角刷新）' }];
        if (cfg.styleLoaded) cfg.styleLoaded[scene] = true;
        if (done) done();
        return;
      }
      httpJson('/v1/smart-clip/template?scene=' + encodeURIComponent(scene) + '&pageSize=50', null, 'GET').then(function (res) {
        var data = (res.json && res.json.data) || {};
        var list = (data.results || []);
        if (!res.ok || !list.length) {
          cfg.styleOpts = [{ value: '', label: (res.ok ? '该场景暂无可用模板' : '模板列表加载失败（HTTP ' + res.status + '，请点击右上角刷新重试）') }];
        } else {
          var sceneLabel = SMART_CLIP_SCENE_LABEL[scene] || scene;
          cfg.styleOpts = list.map(function (t) { return { value: t.id, label: (t.name || t.id) + ' · ' + sceneLabel }; });
          cfg.styleRaw = cfg.styleRaw || {};
          cfg.styleRaw[scene] = list;
        }
        if (cfg.styleLoaded) cfg.styleLoaded[scene] = true;
        // 若当前值无效（不在新列表里），重置为第一个可用模板
        var v = state.values;
        if (v && v.model === model) {
          var valid = cfg.styleOpts.some(function (o) { return o.value === v.styleId && o.value !== ''; });
          if (!valid) v.styleId = (cfg.styleOpts[0] && cfg.styleOpts[0].value !== '') ? cfg.styleOpts[0].value : '';
        }
        if (done) done();
      }).catch(function (e) {
        cfg.styleOpts = [{ value: '', label: '模板列表加载失败：' + e.message }];
        if (cfg.styleLoaded) cfg.styleLoaded[scene] = true;
        if (done) done();
      });
    });
  }

  // 模板详情缓存：id → detail 数据（coverUrl / demoUrl / canvas / 图层信息）
  var SMART_CLIP_DETAIL_CACHE = {};

  // 拉取并渲染模板详情预览卡（封面 / 画布 / 图层 / 示例视频），插到 styleId 字段下方
  function showSmartClipTemplateDetail(cfg, tplId) {
    var host = $('pgFields');
    if (!host) return;
    // 移除旧预览卡
    var old = document.getElementById('pgScTplDetail');
    if (old) old.remove();
    if (!tplId) return;

    var card = document.createElement('div');
    card.className = 'pg-field';
    card.id = 'pgScTplDetail';
    // 插到 styleId 字段（第一个下拉）后面
    var styleWrap = null;
    Array.prototype.forEach.call(host.querySelectorAll('.pg-field'), function (w) {
      if (!styleWrap && w.querySelector('select[data-k="styleId"]')) styleWrap = w;
    });
    if (styleWrap && styleWrap.nextSibling) host.insertBefore(card, styleWrap.nextSibling);
    else if (styleWrap) host.appendChild(card);
    else host.appendChild(card);

    function renderCard(d) {
      var layers = [];
      var edit = d && d.videoStructInfo && d.videoStructInfo.editInfo;
      var canvas = edit && edit.canvas;
      var LAYER_LABEL = { headerLayer: '标题', subtitleLayer: '字幕', ipLayer: '身份栏', figureLayer: '数字人', backgroundLayer: '背景' };
      if (edit) {
        Object.keys(LAYER_LABEL).forEach(function (k) {
          if (edit[k] && edit[k].width) layers.push(LAYER_LABEL[k] + ' ' + edit[k].width + '×' + edit[k].height);
        });
      }
      var ratio = d.ratio || (canvas && canvas.width && canvas.height ? (canvas.width + ':' + canvas.height) : '') || '';
      // 排版（2026-11-08 重排）：窄栏自适应，避免 dt/dd 与封面图挤压错位
      //   ┌──────────────────────────┐
      //   │ [封面 72px]  模板名       │  ← 顶部横排：图左 + 名称/场景徽章右
      //   │              ID          │
      //   ├──────────────────────────┤
      //   │ 画布 720×1280（9:16）    │  ← 信息行：每行一个「标签: 值」，不再用 grid 强行两列
      //   │ 图层 标题 · 字幕 · 背景  │
      //   ├──────────────────────────┤
      //   │ ▶ 示例片（整行 video）   │
      //   └──────────────────────────┘
      var infoRow = function (label, value) {
        return '<div style="display:flex;gap:8px;font-size:12px;line-height:1.55;padding:2px 0;">' +
          '<span style="flex:none;color:var(--text-muted);min-width:44px;">' + esc(label) + '</span>' +
          '<span style="flex:1;min-width:0;color:var(--text-main);word-break:break-all;">' + value + '</span>' +
          '</div>';
      };
      var html = '<div class="pg-card" style="border:1px solid rgba(99,102,241,.35);background:rgba(99,102,241,.06);">' +
        '<div class="pg-card-title">模板预览</div>' +
        // 顶部：封面 + 名称/场景
        '<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;">';
      if (d.coverUrl) {
        html += '<a href="' + esc(d.coverUrl) + '" target="_blank" rel="noopener" style="flex:none;">' +
          '<img src="' + esc(d.coverUrl) + '" alt="模板封面" style="width:72px;height:72px;object-fit:cover;border-radius:8px;display:block;" ' +
          'onerror="this.style.display=\'none\'"></a>';
      }
      html += '<div style="flex:1;min-width:0;">' +
        '<div style="font-size:13.5px;font-weight:700;color:var(--text-main);margin-bottom:5px;word-break:break-all;">' + esc(d.name || tplId) + '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">';
      if (d.scene) {
        html += '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;background:rgba(99,102,241,.14);color:#4f46e5;">' + esc(SMART_CLIP_SCENE_LABEL[d.scene] || d.scene) + '</span>';
      }
      if (ratio) {
        html += '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;background:rgba(37,99,235,.1);color:#2563eb;">' + esc(ratio) + '</span>';
      }
      html += '</div></div></div>';
      // 信息行
      if (canvas && canvas.width) {
        html += infoRow('画布', esc(canvas.width + '×' + canvas.height));
      }
      if (layers.length) {
        html += infoRow('图层', esc(layers.join(' · ')));
      }
      html += infoRow('模板 ID', '<span style="font-family:ui-monospace,Monaco,monospace;font-size:11px;">' + esc(d.id || tplId) + '</span>');
      // 示例片
      if (d.demoUrl) {
        html += '<div style="margin-top:10px;">' +
          '<div class="pg-field-desc" style="margin-bottom:4px;">▶ 示例片（该模板效果）</div>' +
          '<video src="' + esc(d.demoUrl) + '" controls preload="metadata" style="width:100%;max-height:200px;border-radius:8px;background:#000;"></video>' +
          '</div>';
      }
      html += '</div>';
      card.innerHTML = html;
    }

    // 缓存命中直接渲染
    if (SMART_CLIP_DETAIL_CACHE[tplId]) { renderCard(SMART_CLIP_DETAIL_CACHE[tplId]); return; }

    card.innerHTML = '<div class="pg-card"><div class="pg-card-title">模板预览加载中…</div></div>';
    waitForApiKey(function (ready) {
      if (!ready) { card.innerHTML = '<div class="pg-field-desc" style="color:#b45309">模板详情需登录后加载</div>'; return; }
      httpJson('/v1/smart-clip/template/detail?id=' + encodeURIComponent(tplId), null, 'GET').then(function (res) {
        var d = (res.json && res.json.data) || null;
        if (!res.ok || !d || !d.id) {
          var msg = (res.json && (res.json.error && res.json.error.message || res.json.message)) || ('HTTP ' + res.status);
          card.innerHTML = '<div class="pg-field-desc" style="color:#e5484d">模板详情加载失败：' + esc(msg) + '</div>';
          return;
        }
        SMART_CLIP_DETAIL_CACHE[tplId] = d;
        // 补充 demoUrl/ratio：模板列表结果里有（详情响应有时不含）
        var raw = null;
        (cfg.styleRaw || {});
        Object.keys(cfg.styleRaw || {}).forEach(function (sc) {
          (cfg.styleRaw[sc] || []).forEach(function (t) { if (t.id === tplId) raw = t; });
        });
        if (raw) {
          if (!d.demoUrl && raw.demoUrl) d.demoUrl = raw.demoUrl;
          if (!d.ratio && raw.ratio) d.ratio = raw.ratio;
          if (!d.coverUrl && raw.coverUrl) d.coverUrl = raw.coverUrl;
        }
        renderCard(d);
      }).catch(function (e) {
        card.innerHTML = '<div class="pg-field-desc" style="color:#e5484d">模板详情加载失败：' + esc(e.message) + '</div>';
      });
    });
  }

  // 素材多值控件（智能剪辑专用）：URL 列表 + 类型切换（image / video），本地上传自动识别类型
  function renderSmartMaterials(fd) {
    return '<div class="pg-up" data-k="' + esc(fd.key) + '">' +
      '<div class="pg-up-head">' +
      '<input class="pg-input" type="text" data-k="' + esc(fd.key) + '_url" placeholder="公网 URL，可多条逗号分隔（按扩展名自动识别图片/视频）" list="pgUrlList">' +
      '<button class="pg-mini-btn" data-act="add-url">加入</button>' +
      '<button class="pg-mini-btn" data-act="upload">上传</button>' +
      '</div>' +
      '<div class="pg-up-list"></div><div class="pg-up-thumbs"></div>' +
      '</div>';
  }

  function bindSmartMaterials(wrap, fd) {
    var box = wrap.querySelector('.pg-up');
    var listEl = box.querySelector('.pg-up-list');
    var thumbEl = box.querySelector('.pg-up-thumbs');
    var urlEl = box.querySelector('input[type=text]');
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*,video/*,.jpg,.jpeg,.png,.webp,.mp4,.mov';
    fileInput.multiple = true;
    fileInput.style.display = 'none';
    wrap.appendChild(fileInput);

    function getArr() { return state.values[fd.key] || (state.values[fd.key] = []); }

    function redraw() {
      var arr = getArr();
      listEl.innerHTML = arr.map(function (m, i) {
        return '<div class="pg-up-item" style="display:flex;gap:6px;align-items:center;">' +
          '<select class="pg-select" data-mtype="' + i + '" style="width:86px;flex:none;">' +
          '<option value="image"' + (m.type === 'image' ? ' selected' : '') + '>图片</option>' +
          '<option value="video"' + (m.type === 'video' ? ' selected' : '') + '>视频</option>' +
          '</select>' +
          '<input class="pg-input" type="text" value="' + esc(m.fileUrl) + '" data-murl="' + i + '" style="flex:1;">' +
          '<button class="pg-up-del" data-del="' + i + '">✕</button>' +
          '</div>';
      }).join('');
      Array.prototype.forEach.call(listEl.querySelectorAll('select[data-mtype]'), function (sel) {
        sel.addEventListener('change', function () { getArr()[Number(sel.dataset.mtype)].type = sel.value; });
      });
      Array.prototype.forEach.call(listEl.querySelectorAll('input[data-murl]'), function (inp) {
        inp.addEventListener('change', function () { getArr()[Number(inp.dataset.murl)].fileUrl = inp.value.trim(); });
      });
      Array.prototype.forEach.call(listEl.querySelectorAll('button[data-del]'), function (btn) {
        btn.onclick = function () { getArr().splice(Number(btn.dataset.del), 1); redraw(); };
      });
      thumbEl.innerHTML = arr.map(function (m) {
        if (m.type === 'image') return '<div class="pg-up-thumb"><img src="' + esc(m.fileUrl) + '" onerror="this.parentNode.innerHTML=\'<span>加载失败</span>\'"></div>';
        return '<div class="pg-up-thumb"><span>视频</span></div>';
      }).join('');
    }
    state._redraw = state._redraw || {};
    state._redraw[fd.key] = redraw;
    redraw();

    box.querySelector('[data-act="add-url"]').onclick = function () {
      var raw = (urlEl.value || '').trim();
      if (!raw) return;
      var parts = raw.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (!parts.length) return;
      urlEl.value = '';
      // 2026-12-20：手动填写的参考视频先探测时长（秒），提交时作为 referenceVideos[].duration
      if (fd.type === 'videos') { parts.forEach(function (pu) { probeVideoDuration(pu, function () {}); }); }
      var arr = getArr();
      parts.forEach(function (p) {
        if (fd.max && arr.length >= fd.max) return;
        var t = mediaType(p) === 'video' ? 'video' : 'image';
        arr.push({ type: t, fileUrl: p });
      });
      redraw();
    };
    box.querySelector('[data-act="upload"]').onclick = function () { fileInput.click(); };
    fileInput.onchange = function () {
      var files = Array.prototype.slice.call(fileInput.files || []);
      fileInput.value = '';
      if (!files.length) return;
      if (!state.apiKey) { setStatus('err', '正在读取账号的 API Key，请稍候后再上传素材'); return; }
      setUploading(true);
      setStatus('run', '正在上传素材…');
      var chain = Promise.resolve();
      files.forEach(function (file) {
        chain = chain.then(function () {
          return new Promise(function (resolve) {
            var form = new FormData();
            form.append('file', file);
            fetch(API_BASE + '/api/playground/upload', {
              method: 'POST',
              headers: { 'Authorization': 'Bearer ' + state.apiKey },
              body: form
            }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
              .then(function (res) {
                if (!res.ok || !res.j || !res.j.url) {
                  setStatus('err', '素材上传失败：' + ((res.j && res.j.error && res.j.error.message) || '未知错误'));
                  resolve();
                  return;
                }
                if (res.j.key) {
                  state.localKeys = state.localKeys || {};
                  (state.localKeys[fd.key] = state.localKeys[fd.key] || []).push(res.j.key);
                }
                var arr = getArr();
                if (!(fd.max && arr.length >= fd.max)) {
                  var isVideo = /\.(mp4|mov|webm|mkv|avi)$/i.test(file.name) || (file.type && file.type.indexOf('video') === 0);
                  arr.push({ type: isVideo ? 'video' : 'image', fileUrl: res.j.url });
                }
                redraw();
                resolve();
              }).catch(function (e) { setStatus('err', '素材上传失败：' + e.message); resolve(); });
          });
        });
      });
      chain.then(function () { redraw(); setUploading(false); setStatus('ok', '素材上传完成'); });
    };
  }

  function defaultValues(cfg) {
    var v = {};
    (cfg.fields || []).forEach(function (fd) {
      if (fd.type === 'images' || fd.type === 'audios' || fd.type === 'videos') { v[fd.key] = []; return; }
      if (fd.type === 'file') { v[fd.key] = null; return; }
      if (fd.type === 'smartMaterials') { v[fd.key] = []; return; }
      if (fd.type === 'media') { v[fd.key] = ''; return; }
      if (fd.type === 'switch') { v[fd.key] = !!fd.default; return; }
      if (fd.type === 'select') {
        var rawOpts = fd.options || (fd.optionsFrom ? cfg[fd.optionsFrom] : []) || [];
        if (typeof rawOpts === 'function') {
          v[fd.key] = (fd.default != null) ? fd.default : '';
          return;
        }
        var opts = rawOpts;
        v[fd.key] = (fd.default != null) ? fd.default : (opts[0] || '');
        return;
      }
      v[fd.key] = fd.default != null ? fd.default : '';
    });
    return v;
  }

  function renderFields() {
    var cfg = state.cfg;
    var host = $('pgFields');
    host.innerHTML = '';
    var currentModel = state.values.model || cfg.model || '';
    (cfg.fields || []).forEach(function (fd) {
      // 智能剪辑：按模型显隐专属字段 + 按模型动态匹配字段描述（2026-11-08）
      //   注：数字人对口型（lipsync-api）是独立面板，无需在此处理
      if (cfg === PG_DOCS['smart-clip-api']) {
        if (fd.key === 'videoUrl' && currentModel !== 'smart-clip-realman') return;
        if (fd.key === 'audioUrl' && currentModel !== 'smart-clip-mixcut') return;
        if ((fd.key === 'videoDuration' || fd.key === 'materialComposition') && currentModel !== 'smart-clip-news') return;
        if (fd.key === 'styleId') {
          fd = Object.assign({}, fd, {
            desc: currentModel === 'smart-clip-realman' ? '真人口播模板（scene=realMan），选择后自动加载模板预览'
                : currentModel === 'smart-clip-mixcut' ? '素材混剪模板（scene=oralMixCutting），选择后自动加载模板预览'
                : '新闻体模板（scene=newsMixCutting），选择后自动加载模板预览'
          });
        }
        if (fd.key === 'materials') {
          fd = Object.assign({}, fd, {
            desc: currentModel === 'smart-clip-realman' ? 'realman 可选：辅助素材（图片/视频）智能匹配，单边分辨率 < 2000px'
                : currentModel === 'smart-clip-mixcut' ? 'mixcut 必填：图片（计 2 秒/张，单边 < 2000px）与视频（单个 ≤ 60 秒）素材，总时长 ≤ 5 分钟'
                : 'news 必填：图片（计 2 秒/张，单边 < 2000px）与视频（单个 ≤ 60 秒）素材，总时长 ≤ 5 分钟'
          });
        }
        if (fd.key === 'title') {
          fd = Object.assign({}, fd, {
            placeholder: currentModel === 'smart-clip-news' ? '必填（3-1800 字符），视频标题' : '选填：不填则视频不显示标题'
          });
        }
        if (fd.key === 'audioUrl' && currentModel === 'smart-clip-mixcut') {
          fd = Object.assign({}, fd, {
            desc: 'mixcut 选填：音频驱动链路（< 5 分钟，≤ 100MB）；不填则按素材时长计费'
          });
        }
        if (fd.key === 'language') {
          fd = Object.assign({}, fd, {
            desc: currentModel === 'smart-clip-realman' ? '真人视频中的语种（音频驱动 ASR 识别用）'
                : currentModel === 'smart-clip-mixcut' ? '驱动音频的语种（ASR 识别用）'
                : '新闻体视频一般无需填写'
          });
        }
      }
      // ★ 2026-11-13：通用字段显隐钩子 fd.visibleWhen(values) 返回 false 时跳过渲染
      //   （字节跳动AI面板：任务场景切换 → 只显示当前场景需要的素材字段）
      if (typeof fd.visibleWhen === 'function' && !fd.visibleWhen(state.values)) return;
      var wrap = document.createElement('div');
      wrap.className = 'pg-field';
      var head = '<div class="pg-field-label"><span>' + esc(fd.label) + '</span>' +
        (fd.required ? '<span class="req">*</span>' : '') +
        '<span class="fname">' + esc(fd.key) + '</span></div>';
      var ctrl = '';
      var val = state.values[fd.key];

      if (fd.type === 'textarea') {
        ctrl = '<textarea class="pg-textarea" data-k="' + esc(fd.key) + '" placeholder="' + esc(fd.placeholder || '') + '"></textarea>';
      } else if (fd.type === 'text') {
        ctrl = '<input class="pg-input" type="text" data-k="' + esc(fd.key) + '" placeholder="' + esc(fd.placeholder || '') + '">';
      } else if (fd.type === 'number') {
        ctrl = '<input class="pg-input" type="number" data-k="' + esc(fd.key) + '"' +
          (fd.min != null ? ' min="' + fd.min + '"' : '') + (fd.max != null ? ' max="' + fd.max + '"' : '') +
          (fd.step != null ? ' step="' + fd.step + '"' : '') + '>';
      } else if (fd.type === 'select') {
        var opts = fd.options || (fd.optionsFrom ? cfg[fd.optionsFrom] : []) || [];
        if (typeof opts === 'function') opts = opts(state.values) || [];
        ctrl = '<select class="pg-select" data-k="' + esc(fd.key) + '">' +
          opts.map(function (o) {
          var val, label;
          if (o && typeof o === 'object') { val = o.value; label = o.label || o.value; }
          else { val = o; label = (o === '' ? '(不传)' : o); }
          return '<option value="' + esc(val) + '">' + esc(label) + '</option>';
        }).join('') +
          '</select>';
      } else if (fd.type === 'switch') {
        ctrl = '<label class="pg-switch"><input type="checkbox" data-k="' + esc(fd.key) + '"' + (val ? ' checked' : '') + '><span>' + esc(fd.desc || '启用') + '</span></label>';
        wrap.innerHTML = head + ctrl;
        host.appendChild(wrap);
        bindField(wrap, fd);
        return;
      } else if (fd.type === 'qiyun_upload') {
        // AI 上传换 upload_id 专用控件：只保留本地上传按钮，不提供公网 URL 输入
        ctrl = '<div class="pg-up pg-up-only" data-k="' + esc(fd.key) + '">' +
          '<div class="pg-up-head">' +
          '<input class="pg-input" type="text" data-k="' + esc(fd.key) + '" placeholder="点击右侧上传按钮选择本地视频，自动换取 upload_id" readonly>' +
          '<button class="pg-mini-btn" data-act="upload">本地上传</button>' +
          '</div>' +
          '<div class="pg-up-list"></div><div class="pg-up-status"></div>' +
          '</div>';
        wrap.innerHTML = head + ctrl + (fd.desc ? '<div class="pg-field-desc">' + esc(fd.desc) + '</div>' : '');
        host.appendChild(wrap);
        bindQiyunUpload(wrap, fd);
        return;
      } else if (fd.type === 'file') {
        // 2026-11-14：直传本地文件（OCR / ASR 使用），选择后随请求以 multipart/form-data 提交
        ctrl = '<div class="pg-up" data-k="' + esc(fd.key) + '">' +
          '<div class="pg-up-head">' +
          '<input class="pg-input" type="text" data-k="' + esc(fd.key) + '" placeholder="未选择文件" readonly>' +
          '<button class="pg-mini-btn" data-act="pick">选择文件</button>' +
          '</div>' +
          '<div class="pg-up-status"></div>' +
          '</div>';
        wrap.innerHTML = head + ctrl + (fd.desc ? '<div class="pg-field-desc">' + esc(fd.desc) + '</div>' : '');
        host.appendChild(wrap);
        bindLocalFile(wrap, fd);
        return;
      } else if (fd.type === 'media') {
        // 音视频单文件控件（audio-ocr 使用）：支持本地上传或直接填写公网直链
        ctrl = '<div class="pg-up" data-k="' + esc(fd.key) + '">' +
          '<div class="pg-up-head">' +
          '<input class="pg-input" type="text" data-k="' + esc(fd.key) + '" placeholder="' + esc(fd.placeholder || '公网 URL，或点击右侧上传按钮选择本地音视频') + '">' +
          '<button class="pg-mini-btn" data-act="upload">上传</button>' +
          '</div>' +
          '<div class="pg-up-status"></div>' +
          '</div>';
        wrap.innerHTML = head + ctrl + (fd.desc ? '<div class="pg-field-desc">' + esc(fd.desc) + '</div>' : '');
        host.appendChild(wrap);
        bindMedia(wrap, fd);
        return;
      } else if (fd.type === 'smartMaterials') {
        ctrl = renderSmartMaterials(fd);
        wrap.innerHTML = head + ctrl + (fd.desc ? '<div class="pg-field-desc">' + esc(fd.desc) + '</div>' : '');
        host.appendChild(wrap);
        bindSmartMaterials(wrap, fd);
        return;
      } else if (fd.type === 'images' || fd.type === 'audios' || fd.type === 'videos') {
        ctrl = '<div class="pg-up" data-k="' + esc(fd.key) + '">' +
          '<div class="pg-up-head">' +
          '<input class="pg-input" type="text" data-k="' + esc(fd.key) + '" placeholder="公网 URL，可多条逗号分隔" list="pgUrlList">' +
          '<button class="pg-mini-btn" data-act="add-url">加入</button>' +
          '<button class="pg-mini-btn" data-act="upload">上传</button>' +
          '</div>' +
          '<div class="pg-up-list"></div><div class="pg-up-thumbs"></div>' +
          '</div>';
        var sizeHint = fd.type === 'videos' ? '<div class="pg-field-desc">支持本地上传或公网 URL；单个参考视频 ≤ 300MB</div>' : '';
        wrap.innerHTML = head + ctrl + (fd.desc ? '<div class="pg-field-desc">' + esc(fd.desc) + '</div>' : '') + sizeHint;
        host.appendChild(wrap);
        bindUpload(wrap, fd);
        return;
      }

      // ★ 2026-11-13：面板级字段附加渲染钩子 renderFieldExtra(fd, values)（字节跳动AI面板：ratio 锁定提示）
      var extraHtml = (state.cfg && typeof state.cfg.renderFieldExtra === 'function')
        ? (state.cfg.renderFieldExtra(fd, state.values) || '') : '';
      wrap.innerHTML = head + ctrl + (fd.desc && fd.type !== 'switch' ? '<div class="pg-field-desc">' + esc(fd.desc) + '</div>' : '') + extraHtml;
      host.appendChild(wrap);
      bindField(wrap, fd);
    });

    // 回填值
    Array.prototype.forEach.call(host.querySelectorAll('[data-k]'), function (el) {
      var k = el.dataset.k;
      if (el.type === 'checkbox') { el.checked = !!state.values[k]; return; }
      if (el.tagName === 'SELECT') {
        el.value = state.values[k] != null ? state.values[k] : '';
        // 2026-11-08：回填后同步旧值记录（el._pgPrev），否则下次切换时旧值判断错误
        el._pgPrev = el.value;
        return;
      }
      if (el.closest('.pg-up')) return;   // 上传控件单独处理（含 qiyun_upload 的 bindQiyunUpload）
      el.value = state.values[k] != null ? state.values[k] : '';
    });
  }

  function bindField(wrap, fd) {
    var el = wrap.querySelector('[data-k]');
    if (!el) return;
    // 2026-11-08 修复（第三轮）：prevValue 存在元素上（el._pgPrev）。
    //   此前 bindField 闭包初始化 prevValue = el.value（此时 select 是默认第一个 option），
    //   而 renderFields 尾部回填 el.value = state.values[k] 不触发事件、也不会同步闭包值，
    //   导致「切回上一个模型」时旧值判断错误（oldValue === newValue）→ 联动不触发。
    //   改为：prevValue 统一挂 el._pgPrev，回填时同步更新。
    el._pgPrev = el.value;
    el.addEventListener('input', function () {
      if (el.tagName === 'SELECT' && el._pgPrev !== el.value) {
        var oldValue = el._pgPrev;   // ★ 先保存旧值
        el._pgPrev = el.value;       // 再更新记录
        state.values[fd.key] = el.value;
        // select：input 即视为选择完成，直接处理模型切换 / 模板切换联动
        handleFieldChange(fd, oldValue);
        return;
      }
      state.values[fd.key] = el.type === 'checkbox' ? el.checked : el.value;
    });
    el.addEventListener('change', function () {
      state.values[fd.key] = el.type === 'checkbox' ? el.checked : el.value;
      if (el.tagName === 'SELECT') {
        // select 的 change 兜底（部分浏览器只触发 change）：旧值判断用 el._pgPrev
        var old = el._pgPrev;
        el._pgPrev = el.value;
        // input 已处理过联动（oldValue !== newValue 成立过），这里 old === el.value 会跳过重复触发
        handleFieldChange(fd, old);
        return;
      }
    });
  }

  // 字段联动处理（智能剪辑：模型切换 → 重载模板列表+重渲染；模板切换 → 模板详情预览）
  function handleFieldChange(fd, oldValue) {
    var newValue = state.values[fd.key];
    // 智能剪辑：模型切换 → 按新模型 scene 重载模板列表 + 重渲染字段（显隐专属字段）
    if (fd.key === 'model' && state.cfg && typeof state.cfg.modelOnChange === 'function' && oldValue !== newValue) {
      state.cfg.modelOnChange(state.cfg, newValue);
      return;
    }
    // ★ 2026-11-13：通用字段联动钩子 fieldOnChange（字节跳动AI面板：任务场景切换 → 重渲染字段显隐）
    if (state.cfg && typeof state.cfg.fieldOnChange === 'function' && oldValue !== newValue) {
      state.cfg.fieldOnChange(state.cfg, fd.key, newValue);
      return;
    }
    // 智能剪辑：模板切换 → 拉取模板详情渲染预览卡（封面 / 画布 / 图层 / 示例片）
    if (fd.key === 'styleId' && state.cfg && state.cfg === PG_DOCS['smart-clip-api'] && oldValue !== newValue) {
      showSmartClipTemplateDetail(state.cfg, newValue);
    }
  }

  // 选择本地文件（不预上传，提交时直接放进 FormData）
  function bindLocalFile(wrap, fd) {
    var box = wrap.querySelector('.pg-up');
    var nameEl = box.querySelector('input[data-k]');
    var statusEl = box.querySelector('.pg-up-status');
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    if (fd.accept) fileInput.accept = fd.accept;
    fileInput.style.display = 'none';
    wrap.appendChild(fileInput);

    function fmtSize(n) {
      if (!n && n !== 0) return '';
      if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(2) + ' MB';
      if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
      return n + ' B';
    }

    box.querySelector('[data-act="pick"]').onclick = function () { fileInput.click(); };
    fileInput.onchange = function () {
      var file = (fileInput.files || [])[0] || null;
      fileInput.value = '';
      state.values[fd.key] = file;
      nameEl.value = file ? file.name : '';
      statusEl.textContent = file ? ('已选择：' + file.name + ' · ' + fmtSize(file.size)) : '';
      if (file && fd.maxSize && file.size > fd.maxSize) {
        setStatus('err', '文件超过大小限制（' + fmtSize(fd.maxSize) + '）');
      }
    };
  }

  function bindUpload(wrap, fd) {
    var box = wrap.querySelector('.pg-up');
    var listEl = box.querySelector('.pg-up-list');
    var thumbEl = box.querySelector('.pg-up-thumbs');
    var urlEl = box.querySelector('input[type=text]');
    var accept = fd.type === 'images' ? 'image/*' : (fd.type === 'audios' ? 'audio/*' : 'video/*');
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = accept;
    fileInput.multiple = fd.max > 1;
    fileInput.style.display = 'none';
    wrap.appendChild(fileInput);

    function redraw() {
      var arr = state.values[fd.key] || [];
      listEl.innerHTML = arr.map(function (u, i) {
        return '<div class="pg-up-item"><input class="pg-input" type="text" value="' + esc(u) + '" data-idx="' + i + '">' +
          '<button class="pg-up-del" data-del="' + i + '">✕</button></div>';
      }).join('');
      Array.prototype.forEach.call(listEl.querySelectorAll('input[data-idx]'), function (inp) {
        inp.addEventListener('change', function () {
          state.values[fd.key][Number(inp.dataset.idx)] = inp.value.trim();
        });
      });
      Array.prototype.forEach.call(listEl.querySelectorAll('button[data-del]'), function (btn) {
        btn.onclick = function () {
          state.values[fd.key].splice(Number(btn.dataset.del), 1);
          redraw();
        };
      });
      thumbEl.innerHTML = arr.map(function (u) {
        // asset:// 是方舟素材 ID，不是可直连的 URL，用占位样式展示
        if (typeof u === 'string' && u.indexOf('asset://') === 0) {
          return '<div class="pg-up-thumb"><span>素材ID</span></div>';
        }
        if (fd.type === 'images') return '<div class="pg-up-thumb"><img src="' + esc(u) + '" onerror="this.parentNode.innerHTML=\'<span>加载失败</span>\'"></div>';
        return '<div class="pg-up-thumb"><span>' + (fd.type === 'audios' ? '音频' : '视频') + '</span></div>';
      }).join('');
    }
    state._redraw = state._redraw || {};
    state._redraw[fd.key] = redraw;
    redraw();

    box.querySelector('[data-act="add-url"]').onclick = function () {
      var raw = (urlEl.value || '').trim();
      if (!raw) return;
      var parts = raw.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (!parts.length) return;
      urlEl.value = '';
      // 2026-12-20：手动填写的参考视频先探测时长（秒），提交时作为 referenceVideos[].duration
      if (fd.type === 'videos') { parts.forEach(function (pu) { probeVideoDuration(pu, function () {}); }); }
      // 2026-11-01：火山 SD2.0 系列需要先把公网 URL 送审换成 asset:// 素材 ID
      var auditType = assetAuditTypeFor(fd);
      if (!auditType) {
        var arr0 = state.values[fd.key] || (state.values[fd.key] = []);
        parts.forEach(function (p) {
          if (fd.max && arr0.length >= fd.max) return;
          arr0.push(p);
        });
        redraw();
        return;
      }
      setUploading(true);
      auditUrlsToAssets(fd, parts, function (assetUrls) {
        var arr = state.values[fd.key] || (state.values[fd.key] = []);
        assetUrls.forEach(function (p) {
          if (!p) return;                       // 审核失败的条目直接丢弃
          if (fd.max && arr.length >= fd.max) return;
          arr.push(p);
        });
        setUploading(false);
        redraw();
      });
    };
    box.querySelector('[data-act="upload"]').onclick = function () { fileInput.click(); };
    fileInput.onchange = function () {
      var files = Array.prototype.slice.call(fileInput.files || []);
      if (!files.length) return;
      uploadFiles(fd, files, redraw);
      fileInput.value = '';
    };
  }

  // 音视频单文件控件绑定（audio-ocr 使用）
  //   - 支持两种输入方式，二选一：
  //     ① 直接填写公网直链（上游服务器需能直接下载）；
  //     ② 点击「上传」选择本地音视频 → 走 /api/playground/upload 换取本站直链，
  //        上传后自动回填到输入框，并记录 localKey 以便请求完成后清理。
  //   - 与 images/audios/videos 多值控件不同：这里只承载**一个**文件，值是字符串。
  function bindMedia(wrap, fd) {
    var box = wrap.querySelector('.pg-up');
    var inputEl = box.querySelector('input[data-k]');
    var statusEl = box.querySelector('.pg-up-status');
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'audio/*,video/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.mp4,.mov,.webm,.mkv,.avi';
    fileInput.style.display = 'none';
    wrap.appendChild(fileInput);

    function setStatusText(txt, isErr) {
      if (!statusEl) return;
      statusEl.innerHTML = txt ? '<div class="pg-field-desc"' + (isErr ? ' style="color:#e5484d"' : '') + '>' + esc(txt) + '</div>' : '';
    }

    function redraw() {
      inputEl.value = state.values[fd.key] || '';
    }
    state._redraw = state._redraw || {};
    state._redraw[fd.key] = redraw;
    redraw();

    // 手动改写输入框时同步回 state，并清掉上一次的本地素材记录
    inputEl.addEventListener('input', function () {
      state.values[fd.key] = inputEl.value;
    });

    box.querySelector('[data-act="upload"]').onclick = function () { fileInput.click(); };
    fileInput.onchange = function () {
      var files = Array.prototype.slice.call(fileInput.files || []);
      fileInput.value = '';
      if (!files.length) return;
      if (!state.apiKey) {
        setStatus('err', '正在读取账号的 API Key，请稍候后再上传素材');
        return;
      }
      var file = files[0];
      // ★ 2026-11-23：与服务端 /api/playground/upload 上限保持一致
      //   参考视频 300MB；音频 100MB（前端先拦一道，减少无效上传）
      var isVideo = /^video\//i.test(file.type || '') || /\.(mp4|mov|webm|mkv|avi)$/i.test(file.name || '');
      var MAX_MB = isVideo ? 300 : 100;
      if (file.size > MAX_MB * 1024 * 1024) {
        var mbNow = (file.size / 1024 / 1024).toFixed(1);
        var msg = '文件过大（' + mbNow + 'MB），单个文件不能超过 ' + MAX_MB + 'MB，请压缩后再上传';
        setStatus('err', msg);
        setStatusText(msg, true);
        return;
      }
      setUploading(true);
      setStatus('run', '正在上传音视频…');
      setStatusText('上传中：' + (file.name || 'media') + '，请稍候…');
      var fdForm = new FormData();
      fdForm.append('file', file);
      fetch(API_BASE + '/api/playground/upload', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + state.apiKey },
        body: fdForm
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
        .then(function (res) {
          if (!res.ok || !res.j || !res.j.url) {
            var msg = ((res.j && res.j.error && res.j.error.message) || ('HTTP ' + res.status));
            setStatus('err', '音视频上传失败：' + msg);
            setStatusText('音视频上传失败：' + msg, true);
            setUploading(false);
            return;
          }
          // 回填直链
          state.values[fd.key] = res.j.url;
          // 记录本地素材 key，请求完成后自动清理
          if (res.j.key) {
            state.localKeys = state.localKeys || {};
            (state.localKeys[fd.key] = state.localKeys[fd.key] || []).push(res.j.key);
          }
          redraw();
          setStatus('ok', '音视频上传成功，已自动填入直链');
          setStatusText('上传成功：' + (res.j.filename || file.name) + ' → ' + (res.j.storage === 'dataurl' ? 'data URL（OSS 不可用）' : res.j.url));
          setUploading(false);
        })
        .catch(function (e) {
          setStatus('err', '音视频上传失败：' + e.message);
          setStatusText('音视频上传失败：' + e.message, true);
          setUploading(false);
        });
    };
  }

  // AI 上传换 upload_id 专用绑定：只保留本地上传，上传后回填 upload_id + duration
  function bindQiyunUpload(wrap, fd) {
    var box = wrap.querySelector('.pg-up');
    var inputEl = box.querySelector('input[data-k]');
    var statusEl = box.querySelector('.pg-up-status');
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.m4v,.webm';
    fileInput.style.display = 'none';
    wrap.appendChild(fileInput);

    function setStatusText(txt, isErr) {
      if (!statusEl) return;
      statusEl.innerHTML = txt ? '<div class="pg-field-desc"' + (isErr ? ' style="color:#e5484d"' : '') + '>' + esc(txt) + '</div>' : '';
    }

    function redraw() {
      inputEl.value = state.values[fd.key] || '';
    }
    state._redraw = state._redraw || {};
    state._redraw[fd.key] = redraw;
    redraw();

    box.querySelector('[data-act="upload"]').onclick = function () { fileInput.click(); };
    fileInput.onchange = function () {
      var files = Array.prototype.slice.call(fileInput.files || []);
      fileInput.value = '';
      if (!files.length) return;
      if (!state.apiKey) {
        setStatus('err', '正在读取账号的 API Key，请稍候后再上传素材');
        return;
      }
      var file = files[0];
      // 2026-10-31：上游 nginx 限制约 50MB，前端先拦一道，避免白跑一次上传
      var MAX_MB = 50;
      if (file.size > MAX_MB * 1024 * 1024) {
        var mbNow = (file.size / 1024 / 1024).toFixed(1);
        setStatus('err', '文件过大（' + mbNow + 'MB），单个文件不能超过 ' + MAX_MB + 'MB，请压缩后再上传');
        setStatusText('文件过大（' + mbNow + 'MB），单个文件不能超过 ' + MAX_MB + 'MB，请压缩后再上传', true);
        return;
      }
      setStatus('run', '正在上传视频并换取 upload_id…');
      setStatusText('上传中：' + (file.name || 'video') + '，请稍候…');
      var fdForm = new FormData();
      fdForm.append('file', file);
      // 浏览器端先读一遍时长用于展示，服务端会用 ffprobe 重新精确探测
      var localDur = 0;
      try {
        var tmpUrl = URL.createObjectURL(file);
        var v = document.createElement('video');
        v.preload = 'metadata';
        v.src = tmpUrl;
        v.onloadedmetadata = function () {
          try { if (v.duration && isFinite(v.duration)) localDur = Number(v.duration.toFixed(3)); } catch (_) {}
          try { URL.revokeObjectURL(tmpUrl); } catch (_) {}
        };
      } catch (_) {}
      fetch(API_BASE + '/api/ai/video/upload-file', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + state.apiKey },
        body: fdForm
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
        .then(function (res) {
          if (!res.ok || !res.j || !res.j.upload_id) {
            var msg = ((res.j && res.j.error && res.j.error.message) || ('HTTP ' + res.status));
            setStatus('err', '上传失败：' + msg);
            setStatusText('上传失败：' + msg, true);
            return;
          }
          var uid = String(res.j.upload_id);
          var dur = Number(res.j.duration || localDur || 0);
          state.values[fd.key] = uid;
          if (dur > 0 && state.cfg) {
            // 自动回填时长字段
            state.values.duration = Number(dur.toFixed(3));
            var durEl = document.querySelector('#pgFields [data-k="duration"]');
            if (durEl) durEl.value = state.values.duration;
          }
          redraw();
          setStatus('ok', '上传成功，已换取 upload_id');
          setStatusText('上传成功：upload_id=' + uid + (dur > 0 ? '，时长 ' + dur + ' 秒（已自动回填）' : ''));
        }).catch(function (e) {
          setStatus('err', '上传失败：' + e.message);
          setStatusText('上传失败：' + e.message, true);
        });
    };
  }

  /* ---------------- 上传 ---------------- */
  // 2026-11-01：火山 SD2.0 系列（sd-2.0-fast / sd-2.0-full / sd-2.0-mini / sd-2.5）
  //   参考图 / 参考视频 / 参考音频上传后必须自动提交火山 SD2.0 素材审核，
  //   审核通过后拿到 asset://<assetId> 再提交生成任务（禁止把公网地址传给上游）。
  function assetAuditTypeFor(fd) {
    var cfg = state.cfg || {};
    var map = cfg.assetAudit || {};
    if (!map || !map[fd.type]) return '';
    return map[fd.type];
  }

  // 2026-12-14：读取服务端素材入库策略（auto / force_on / force_off）
  //   auto：full / 2.5 图片可直传公网 URL，mini / fast / 2.5-flash 走素材库
  //   force_off：全部直传公网地址
  function refreshAssetAuditMode() {
    fetch(API_BASE + '/api/playground/asset-audit-mode', { headers: { 'Authorization': 'Bearer ' + (state.apiKey || '') } })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && typeof j.mode === 'string') {
          state.assetAuditMode = j.mode;
          state.assetAuditPublicModels = Array.isArray(j.publicUrlModels) ? j.publicUrlModels : [];
        } else if (j && typeof j.enabled === 'boolean') {
          // 兼容旧响应
          state.assetAuditMode = j.enabled ? 'auto' : 'force_off';
        }
      })
      .catch(function () { /* 读取失败保持未知 → 按需审核（仅 asset://）处理 */ });
  }

  // 判断当前模型是否可以对该类型素材直传公网 URL（免素材库）
  function canDirectUploadAsset(modelAlias, assetType) {
    if (state.assetAuditMode === 'force_off') return true;
    if (state.assetAuditMode !== 'auto') return false;
    // 官方仅声明「图片」在 full / 2.5 通道可直传；视频/音频仍走素材库更稳
    if (String(assetType || '').toLowerCase() !== 'image') return false;
    return (state.assetAuditPublicModels || []).indexOf(modelAlias) >= 0;
  }

  // 轮询素材审核状态，直到 Approved / Rejected / 超时
  //   channel: 'volc'（默认，火山 SD2.0）/ 'randian'（字节跳动AI 国内素材接口，2026-11-13 新增）
  //   review_status: Pending / Reviewing / Processing → 继续等
  //   Approved / Active → 通过
  //   Failed / Rejected → 拒绝
  function pollAssetApproval(assetId, onDone, maxWaitMs, channel) {
    var limit = maxWaitMs || 6 * 60 * 1000;   // 最多等 6 分钟
    var start = Date.now();
    var timer = null;
    var chQs = channel === 'randian' ? '&channel=randian' : '';

    function tick() {
      fetch(API_BASE + '/api/playground/asset-status?asset_id=' + encodeURIComponent(assetId) + chQs, {
        headers: { 'Authorization': 'Bearer ' + state.apiKey }
      }).then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.approved) {
            onDone({ ok: true, asset_url: j.asset_url, status: j.review_status });
            return;
          }
          if (j && j.rejected) {
            onDone({ ok: false, error: j.error || '素材审核未通过，请更换素材后重试', status: j.review_status });
            return;
          }
          var waited = Math.round((Date.now() - start) / 1000);
          if (Date.now() - start > limit) {
            onDone({ ok: false, error: '素材审核超时（已等待 ' + waited + ' 秒），请稍后重试', status: (j && j.review_status) || 'Pending' });
            return;
          }
          setStatus('run', '素材审核中（' + ((j && j.review_status) || 'Pending') + '），已等待 ' + waited + ' 秒…');
          timer = setTimeout(tick, 5000);
        })
        .catch(function (e) {
          var waited = Math.round((Date.now() - start) / 1000);
          if (Date.now() - start > limit) {
            onDone({ ok: false, error: '素材审核查询失败：' + e.message, status: 'Unknown' });
            return;
          }
          setStatus('run', '素材审核查询重试中…（' + waited + ' 秒）');
          timer = setTimeout(tick, 5000);
        });
    }
    tick();
    return function cancel() { if (timer) clearTimeout(timer); };
  }

  // ★ 2026-12-10：本地图片尺寸预检（字节跳动素材审核：宽度 300~6000px、宽高比 0.4~2.5）
  function validateImageDims(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || 0;
        var h = img.naturalHeight || 0;
        try { URL.revokeObjectURL(url); } catch (_) {}
        if (!w || !h) { resolve({ ok: true }); return; }
        if (w < 300 || w > 6000) { resolve({ ok: false, error: '图片宽度 ' + w + 'px 超出范围（' + w + 'x' + h + '）' }); return; }
        var r = w / h;
        if (r < 0.4 || r > 2.5) { resolve({ ok: false, error: '图片宽高比 ' + r.toFixed(2) + ' 超出 0.4~2.5（' + w + 'x' + h + '）' }); return; }
        resolve({ ok: true });
      };
      img.onerror = function () { try { URL.revokeObjectURL(url); } catch (_) {} resolve({ ok: true }); };
      img.src = url;
    });
  }

  function uploadFiles(fd, files, redraw) {
    if (!state.apiKey) {
      setStatus('err', '正在读取账号的 API Key，请稍候后再上传素材');
      return;
    }
    setUploading(true);   // 锁定发送按钮，显示「上传中…」
    setStatus('run', '正在上传素材…');
    var arr = state.values[fd.key] || (state.values[fd.key] = []);
    var auditType = assetAuditTypeFor(fd);
    // ★ 2026-11-13：素材审核渠道（字节跳动AI面板走国内素材接口 + OSS 中转）
    var auditChannel = (state.cfg && state.cfg.assetAuditChannel) || 'volc';
    // ★ 2026-11-23：与服务端上限保持一致 —— 参考视频 300MB，图片/音频 100MB
    var maxMb = fd.type === 'videos' ? 300 : 100;
    var chain = Promise.resolve();
    files.forEach(function (file) {
      // ★ 2026-12-10：上传前先校验图片尺寸（上游素材审核要求：宽度 300~6000px、宽高比 0.4~2.5）
      chain = chain.then(function () {
        if (fd.type !== 'images' || !/^image\//i.test(file.type || '')) return null;
        return validateImageDims(file).then(function (vr) {
          if (!vr.ok) {
            setStatus('err', file.name + '：' + vr.error + '（上游素材审核要求宽度 300~6000px、宽高比 0.4~2.5），已跳过上传');
          }
          return vr;
        });
      }).then(function (vr) {
        if (vr && vr.ok === false) return;
        return new Promise(function (resolve) {
          if (file.size > maxMb * 1024 * 1024) {
            setStatus('err', '文件过大（' + (file.size / 1024 / 1024).toFixed(1) + 'MB），单个' + (fd.type === 'videos' ? '参考视频' : '图片/音频') + '不能超过 ' + maxMb + 'MB，请压缩后再上传');
            resolve();
            return;
          }
          var fdForm = new FormData();
          fdForm.append('file', file);
          if (auditType) fdForm.append('asset_type', auditType);
          if (auditType && auditChannel === 'randian') fdForm.append('channel', 'randian');
          // 2026-12-20：递交当前模型别名（服务端据此判断该模型是否直传公网 URL，如 rd-2.6 / rd-2.6-flash 仅支持 HTTPS 直链）
          if (auditType && auditChannel === 'randian' && state.values && state.values.model) {
            fdForm.append('model', String(state.values.model));
          }
          fetch(API_BASE + '/api/playground/upload', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + state.apiKey },
            body: fdForm
          }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
            .then(function (res) {
              if (!res.ok || !res.j || !res.j.url) {
                setStatus('err', '素材上传失败：' + ((res.j && res.j.error && res.j.error.message) || '未知错误'));
                resolve();
                return;
              }
              // 记录本地素材 key，请求完成后用于清理
              if (res.j.key) {
                state.localKeys = state.localKeys || {};
                (state.localKeys[fd.key] = state.localKeys[fd.key] || []).push(res.j.key);
              }
              if (fd.key === 'asr_audio') {
                // ASR 需要 base64 内联，读取本地文件转 dataURL
                var fr = new FileReader();
                fr.onload = function () {
                  state.b64[fd.key] = fr.result;
                  redraw();
                };
                fr.readAsDataURL(file);
              }

              // 2026-12-20：参考视频时长（上传接口返回 video_duration；缺省时本地探测）
              var uploadDur = res.j && fd.type === 'videos' ? (Number(res.j.video_duration || 0) || 0) : 0;

              // 需要审核：先占位（素材 ID），审核通过后再正式入列
              if (auditType && res.j.asset_url) {
                var assetUrl = res.j.asset_url;
                var assetId = res.j.asset_id || assetUrl.replace('asset://', '');
                // 2026-12-20：记录上传响应返回的参考视频时长（秒），提交时作为 referenceVideos[].duration
                if (uploadDur > 0) state.videoDurations[assetUrl] = Number(uploadDur.toFixed(3));
                // 服务端判定该模型通道可直传公网 URL（full / 2.5 图片）：记录模式，提交时放行
                if (/^https?:\/\//i.test(assetUrl)) state.assetAuditMode = 'auto';
                if (res.j.audited) {
                  // 服务端已确认素材可用（直传公网 URL 或审核通过），直接入列
                  if (!(fd.max && arr.length >= fd.max)) arr.push(assetUrl);
                  setStatus('ok', '素材已就绪：' + assetUrl);
                  redraw();
                  resolve();
                  return;
                }
                // 审核中：轮询确认后再入列（避免把未通过的素材塞进请求体）
                if (fd.max && arr.length >= fd.max) { resolve(); return; }
                arr.push(assetUrl);
                redraw();
                var chLabel2 = auditChannel === 'randian' ? '字节跳动AI' : '火山 SD2.0';
                setStatus('run', '素材已提交' + chLabel2 + '审核：' + assetUrl + '，等待审核结果…');
                pollAssetApproval(assetId, function (r2) {
                  if (!r2.ok) {
                    // 审核失败/超时：从列表移除该素材
                    var idx = arr.indexOf(assetUrl);
                    if (idx >= 0) arr.splice(idx, 1);
                    setStatus('err', '素材审核未通过：' + r2.error);
                    redraw();
                    resolve();
                    return;
                  }
                  setStatus('ok', '素材审核通过：' + r2.asset_url);
                  redraw();
                  resolve();
                }, 0, auditChannel);
                return;              }

              // 不需要审核的模型：直接入列
              if (!(fd.max && arr.length >= fd.max)) arr.push(res.j.url);
              if (uploadDur > 0) state.videoDurations[res.j.url] = Number(uploadDur.toFixed(3));
              if (fd.type === 'videos' && !(uploadDur > 0)) probeVideoDuration(res.j.url, function () {});
              redraw();
              resolve();
            }).catch(function (e) { setStatus('err', '素材上传失败：' + e.message); resolve(); });
        });
      });
    });
    chain.then(function () {
      redraw();
      setUploading(false);  // 上传完成，解锁发送按钮
      setStatus('ok', '素材上传完成');
    });
  }


  /* ---------------- 参考视频时长探测（2026-12-20） ----------------
     在线体验上传/填写参考视频后，若能拿到时长（秒）则缓存到 state.videoDurations[url]
     提交生成请求时随 referenceVideos[].duration 传给服务端参与计费（参考视频总秒数 + 生成秒数）。
     服务端另有 ffprobe 兜底实测，前端探测仅为了减少一次服务端探测等待。 */
  function probeVideoDuration(url, cb) {
    if (!url || /^asset:/.test(url)) { if (cb) cb(0); return; }
    try {
      var v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      v.style.display = 'none';
      var done = false;
      function finish(d) {
        if (done) return; done = true;
        try { v.removeAttribute('src'); v.load(); v.parentNode && v.parentNode.removeChild(v); } catch (_) {}
        if (cb) cb(Number(d) > 0 ? Number(d) : 0);
      }
      var timer = setTimeout(function () { finish(0); }, 8000);
      v.addEventListener('loadedmetadata', function () {
        clearTimeout(timer);
        var d = Number(v.duration);
        if (isFinite(d) && d > 0 && d < 7200) {
          state.videoDurations[url] = Number(d.toFixed(3));
          finish(d);
        } else finish(0);
      });
      v.addEventListener('error', function () { clearTimeout(timer); finish(0); });
      v.src = url;
      document.body.appendChild(v);
    } catch (_) { if (cb) cb(0); }
  }


  /* ---------------- 参考视频时长探测（2026-12-20） ----------------
     在线体验上传/填写参考视频后探测时长（秒）缓存到 state.videoDurations[url]，
     提交生成请求时随 referenceVideos[].duration 传给服务端参与计费（参考视频总秒数 + 生成秒数）。
     服务端另有 ffprobe 兜底实测。 */
  function probeVideoDuration(url, cb) {
    if (!url || /^asset:/.test(url)) { if (cb) cb(0); return; }
    try {
      var v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      v.style.display = 'none';
      var done = false;
      function finish(d) {
        if (done) return; done = true;
        try { v.removeAttribute('src'); v.load(); v.parentNode && v.parentNode.removeChild(v); } catch (_) {}
        if (cb) cb(Number(d) > 0 ? Number(d) : 0);
      }
      var timer = setTimeout(function () { finish(0); }, 8000);
      v.addEventListener('loadedmetadata', function () {
        clearTimeout(timer);
        var d = Number(v.duration);
        if (isFinite(d) && d > 0 && d < 7200) {
          state.videoDurations[url] = Number(d.toFixed(3));
          finish(d);
        } else finish(0);
      });
      v.addEventListener('error', function () { clearTimeout(timer); finish(0); });
      v.src = url;
      document.body.appendChild(v);
    } catch (_) { if (cb) cb(0); }
  }

  /* ---------------- 公网 URL → asset:// 审核 ---------------- */
  // 手动填写的公网 URL 同样需要先过素材审核，再把素材 ID 写回输入框。
  //   ★ 2026-11-13：渠道由面板配置 assetAuditChannel 决定（volc / randian）
  function auditUrlsToAssets(fd, urls, done) {
    var auditType = assetAuditTypeFor(fd);
    if (!auditType) { done(urls); return; }
    var auditChannel = (state.cfg && state.cfg.assetAuditChannel) || 'volc';
    var chLabel = auditChannel === 'randian' ? '字节跳动AI' : '火山 SD2.0';
    setStatus('run', '正在提交' + chLabel + '素材审核…');
    var out = [];
    var chain = Promise.resolve();
    urls.forEach(function (u) {
      chain = chain.then(function () {
        return fetch(API_BASE + '/api/playground/asset-audit', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + state.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: u, asset_type: auditType, channel: auditChannel })
        }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (res) {
            if (!res.ok || !res.j || !res.j.asset_url) {
              setStatus('err', '素材入库失败：' + ((res.j && res.j.error && res.j.error.message) || '未知错误'));
              out.push('');
              return;
            }
            var assetUrl = res.j.asset_url;
            var assetId = res.j.asset_id || assetUrl.replace('asset://', '');
            // 2026-12-20：手动 URL 审核成 asset:// 后，参考视频时长映射跟随 assetUrl
            if (fd.type === 'videos' && assetUrl) { if (state.videoDurations[u] > 0) state.videoDurations[assetUrl] = state.videoDurations[u]; else probeVideoDuration(u, function (d) { if (d > 0) state.videoDurations[assetUrl] = Number(d.toFixed(3)); }); }
            // 该模型通道可直传公网 URL（full / 2.5 图片）
            if (/^https?:\/\//i.test(assetUrl)) state.assetAuditMode = 'auto';
            if (res.j.review_status === 'Approved' || res.j.review_status === 'Active') {
              out.push(assetUrl);
              return;
            }
            // 审核中 → 轮询确认（返回 Promise，确保 chain 等待审核结束）
            return new Promise(function (resolve) {
              pollAssetApproval(assetId, function (r2) {
                if (!r2.ok) {
                  setStatus('err', '素材审核未通过：' + r2.error);
                  out.push('');
                } else {
                  out.push(r2.asset_url);
                }
                resolve();
              }, 0, auditChannel);
            });
          }).catch(function (e) {
            setStatus('err', '素材入库失败：' + e.message);
            out.push('');
          });
      });
    });
    chain.then(function () {
      setStatus('ok', '素材审核完成');
      done(out);
    });
  }

  /* ---------------- 本地素材清理 ---------------- */
  // 请求完成（成功或失败）后立即删除服务器上的临时素材，避免磁盘堆积
  function cleanupLocalAssets() {
    var map = state.localKeys || {};
    var keys = [];
    Object.keys(map).forEach(function (k) {
      (map[k] || []).forEach(function (v) { if (v) keys.push(v); });
    });
    if (!keys.length || !state.apiKey) return;
    state.localKeys = {};
    fetch(API_BASE + '/api/playground/cleanup', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + state.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys: keys })
    }).catch(function () { /* 清理失败由服务端 TTL 兜底 */ });
  }

  /* ---------------- 登录 / 会话 / 余额 ---------------- */
  // 登录鉴权流程：
  //   1. POST /api/playground/login  { userId, password } → 服务端校验密码并签发会话 Token
  //   2. GET  /api/playground/userinfo?token=xxx → 读取余额 + API Key（明文）
  //   3. 会话 Token 有效期 24 小时，过期后服务端拒绝，需重新输入账号密码登录
  function applyBalance(balance) {
    state.balance = Number(balance || 0);
    $('pgBalance').innerHTML = '余额 <b>' + esc('¥' + state.balance.toFixed(4)) + '</b>';
    writeCache('pg_balance', String(state.balance));
  }

  // 更新登录区 UI（已登录 / 未登录 / 已过期）
  function renderAuthState(loggedIn, expired) {
    var btn = $('pgLogin');
    var pw = $('pgPassword');
    var uid = $('pgUserId');
    if (!btn || !pw || !uid) return;
    if (loggedIn) {
      btn.textContent = '退出';
      btn.classList.remove('pg-mini-primary');
      btn.classList.add('pg-mini-danger');
      pw.disabled = true;
      uid.disabled = true;
      pw.value = '';
      $('pgAuthTip').innerHTML = '已登录：<b>' + esc(state.userId) + '</b>，会话有效期至 <b>' +
        esc(new Date(state.sessionExpiresAt || 0).toLocaleString('zh-CN')) + '</b>（24 小时后自动失效，需重新登录）。';
    } else {
      btn.textContent = '登录';
      btn.classList.add('pg-mini-primary');
      btn.classList.remove('pg-mini-danger');
      pw.disabled = false;
      uid.disabled = false;
      $('pgAuthTip').textContent = expired
        ? '登录已超过 24 小时自动失效，请重新输入账号密码登录。'
        : '需输入账号密码登录后方可读取该账号的 API Key 与余额；登录状态 24 小时后自动失效，需重新登录。提交将按模型计费配置从该账户余额扣除。';
    }
  }

  // 保存会话到 localStorage（不含密码）
  function saveSession(token, expiresAt, userId) {
    try {
      localStorage.setItem(LS_KEY_SESSION, token);
      localStorage.setItem(LS_KEY_SESSION_EXP, String(expiresAt));
      localStorage.setItem(LS_KEY_USER, userId);
    } catch (e) {}
    state.sessionToken = token;
    state.sessionExpiresAt = expiresAt;
    state.userId = userId;
  }

  // 清除会话
  function clearSession() {
    try {
      localStorage.removeItem(LS_KEY_SESSION);
      localStorage.removeItem(LS_KEY_SESSION_EXP);
      localStorage.removeItem(LS_KEY);
    } catch (e) {}
    state.sessionToken = '';
    state.sessionExpiresAt = 0;
    state.apiKey = '';
    state.balance = null;
    $('pgBalance').innerHTML = '余额 <b>—</b>';
  }

  // 执行登录
  function doLogin() {
    var uid = ($('pgUserId').value || '').trim();
    var pwd = $('pgPassword').value || '';
    if (!uid || !pwd) {
      setStatus('err', '请输入账号和密码');
      return;
    }
    setStatus('', '登录中…');
    fetch(API_BASE + '/api/playground/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: uid, password: pwd })
    })
      .then(function (r) {
        return r.json().then(function (j) { return { status: r.status, j: j }; });
      })
      .then(function (res) {
        var j = res.j || {};
        if (res.status >= 400 || j.error || j.ok === false) {
          var msg = (j.error && (j.error.message || j.error)) || (j.message) || ('HTTP ' + res.status);
          setStatus('err', '登录失败：' + msg);
          renderAuthState(false, false);
          return;
        }
        // 登录成功：保存会话（密码不落盘），随后读取余额与 API Key
        saveSession(j.token, j.expiresAt, j.userId || uid);
        $('pgUserId').value = state.userId;
        renderAuthState(true, false);
        setStatus('ok', '登录成功，正在读取余额与 API Key…');
        loadUserInfo(true);
      })
      .catch(function (e) { setStatus('err', '登录失败：' + e.message); });
  }

  // 退出登录
  function doLogout() {
    clearSession();
    renderAuthState(false, false);
    setStatus('', '已退出登录');
  }

  // 读取余额与 API Key（必须携带有效会话 Token）
  function loadUserInfo(manual) {
    var token = state.sessionToken || '';
    if (!token) {
      $('pgBalance').innerHTML = '余额 <b>—</b>';
      if (manual) setStatus('err', '请先登录');
      return;
    }

    fetch(API_BASE + '/api/playground/userinfo?token=' + encodeURIComponent(token))
      .then(function (r) {
        return r.json().then(function (j) { return { status: r.status, j: j }; });
      })
      .then(function (res) {
        var j = res.j || {};
        if (res.status >= 400 || j.error || j.ok === false) {
          var msg = (j.error && (j.error.message || j.error)) || (j.message) || ('HTTP ' + res.status);
          // 401 = 会话过期（超过 24 小时），清除本地会话并要求重新登录
          if (res.status === 401) {
            clearSession();
            renderAuthState(false, true);
            if (manual) setStatus('err', '登录已过期（24 小时），请重新登录');
          } else if (manual) {
            setStatus('err', '读取用户信息失败：' + msg);
          }
          return;
        }
        handleUserInfo(res, manual);
      })
      .catch(function (e) { if (manual) setStatus('err', '读取用户信息失败：' + e.message); });
  }

  function handleUserInfo(res, manual) {
    var j = res.j || {};
    var balance = j.balance != null ? j.balance : (j.data && j.data.balance);
    if (balance != null) applyBalance(balance);

    // 回填真实账号（数据库存储的 userId / email）
    var realUser = j.userId || j.email || (j.data && (j.data.userId || j.data.email));
    if (realUser && realUser !== state.userId) {
      state.userId = realUser;
      $('pgUserId').value = realUser;
      try { localStorage.setItem(LS_KEY_USER, realUser); } catch (e) {}
    }
    if (j.expiresAt) {
      state.sessionExpiresAt = Number(j.expiresAt);
      try { localStorage.setItem(LS_KEY_SESSION_EXP, String(j.expiresAt)); } catch (e) {}
    }

    // 自动带出该账号的 API Key（会话校验通过后返回完整明文 Key）
    var keys = j.keys || [];
    var picked = '';
    for (var i = 0; i < keys.length; i++) {
      var k = String((keys[i] && keys[i].apiKey) || '');
      if (k && k.indexOf('****') < 0 && k.indexOf('*') < 0) { picked = k; break; }
    }
    if (picked) {
      state.apiKey = picked;
      try { localStorage.setItem(LS_KEY, picked); } catch (e) {}
    }
    if (manual) {
      setStatus('ok', (balance != null ? ('余额 ¥' + Number(balance).toFixed(4)) : '') + (picked ? '，已读取 API Key' : ''));
    }
  }

  /* ---------------- 状态 / 结果 ---------------- */
  function setStatus(kind, text) {
    var dot = $('pgDot');
    dot.className = 'pg-dot' + (kind ? ' ' + kind : '');
    $('pgStatusText').textContent = text || '';
  }
  function setCost(c) { $('pgCost').textContent = c ? '扣费 ' + fmtCost(c) : ''; }
  function setElapsed(ms) { $('pgElapsed').textContent = ms ? (ms / 1000).toFixed(1) + 's' : ''; }
  // 清空结果区（不动「请求体」页签，由调用方按需写入）
  function clearResult() {
    revokeAudioUrls();
    $('paneResult').innerHTML = '<div class="pg-empty">提交请求后，响应结果将在此展示</div>';
    $('pgRawPre').textContent = '—';
    setCost('');
    setElapsed('');
  }
  function switchTab(paneId) {
    Array.prototype.forEach.call(document.querySelectorAll('#pgOverlay .pg-tab'), function (b) {
      b.classList.toggle('active', b.dataset.pane === paneId);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#pgOverlay .pg-pane'), function (p) { p.hidden = true; });
    var pane = $(paneId);
    if (pane) pane.hidden = false;
  }

  /* ---------------- 请求执行 ---------------- */
  function run() {
    // 任务执行中锁定提交按钮，不允许中途停止/取消（后端任务仍在继续，轮询只做状态展示）
    if (state.running) { return; }
    // 必须已登录（会话有效）才能提交
    if (!state.sessionToken) {
      setStatus('err', '请先输入账号密码登录');
      $('pgUserId').focus();
      $('pgPassword').focus();
      return;
    }
    // 会话已超过 24 小时 → 立即失效，要求重新登录
    if (state.sessionExpiresAt && state.sessionExpiresAt < Date.now()) {
      clearSession();
      renderAuthState(false, true);
      setStatus('err', '登录已过期（24 小时），请重新登录');
      $('pgPassword').focus();
      return;
    }
    if (!state.apiKey) {
      setStatus('err', '正在读取该账号的 API Key，请稍候');
      loadUserInfo(true);
      return;
    }
    // 素材上传中：禁止提交（按钮此时应已锁定显示「上传中…」）
    if (state.uploading) {
      setStatus('err', '素材正在上传中，请稍候再提交');
      return;
    }
    var cfg = state.cfg;
    var built;
    try {
      built = (cfg.kind === 'twostep') ? cfg.buildPreview(state.values) : cfg.build(state.values);
    }
    catch (e) { setStatus('err', '参数构建失败：' + e.message); return; }

    // 必填校验
    for (var i = 0; i < (cfg.fields || []).length; i++) {
      var fd = cfg.fields[i];
      if (!fd.required) continue;
      var v = state.values[fd.key];
      var empty = (v == null || v === '' || (Array.isArray(v) && !v.length));
      if (empty) { setStatus('err', '请填写必填项：' + fd.label); return; }
    }

    state.running = true;
    state.abort = false;
    state.startedAt = Date.now();
    state.pollStartedAt = 0;   // 新任务：重置轮询计时（120 分钟上限从进入轮询起算）
    // 记住本次请求参数，下次打开同一接口自动回填
    saveLastRequest(state.docId, state.values);
    var submitBtn = $('pgSubmit');
    submitBtn.textContent = '进行中…';
    submitBtn.disabled = true;
    // 注意：必须先 clearResult() 再写请求体，否则 clearResult 会把 pgReqPre 重置为 '—'
    clearResult();
    $('pgReqPre').textContent = built.form ? (built.preview || 'multipart/form-data') : (built.body ? JSON.stringify(built.body, null, 2) : '(GET 无请求体)');
    switchTab('paneReq');
    $('paneResult').innerHTML = '<div class="pg-empty">请求中…</div>';

    if (cfg.kind === 'twostep') runTwostep(built);
    else if (cfg.kind === 'async' || cfg.kind === 'hybrid') runAsync(cfg, built);
    else if (cfg.kind === 'chat') runChat(cfg, built);
    else if (cfg.kind === 'audio') runAudio(cfg, built);
    else runSync(cfg, built);
  }

  function httpJson(path, body, method) {
    var opt = { method: method || 'POST', headers: authHeaders() };
    if (body !== null && body !== undefined) opt.body = JSON.stringify(body);
    return fetch(API_BASE + path, opt).then(function (r) {
      return r.text().then(function (txt) {
        var j = null;
        try { j = JSON.parse(txt); } catch (e) { j = { _raw: txt }; }
        return { ok: r.ok, status: r.status, json: j };
      });
    });
  }

  function finish(ok, msg) {
    state.running = false;
    state.taskRunning = false;
    var btn = $('pgSubmit');
    if (btn) { btn.textContent = '发送请求'; btn.disabled = false; }
    setElapsed(Date.now() - state.startedAt);
    if (ok) setStatus('ok', msg || '请求完成');
    // 请求完成 → 立即清理本次上传的本地临时素材
    cleanupLocalAssets();
  }

  // 素材上传中：锁定发送按钮并显示「上传中」，防止上传未完成就提交请求
  function setUploading(isUploading) {
    state.uploading = !!isUploading;
    var btn = $('pgSubmit');
    if (btn) {
      if (state.uploading) { btn.textContent = '上传中…'; btn.disabled = true; }
      else if (!state.running) { btn.textContent = '发送请求'; btn.disabled = false; }
    }
  }

  function extractCost(j) {
    if (!j) return null;
    if (j.cost != null) return j.cost;
    if (j.finalCost != null) return j.finalCost;
    if (j.x_costs && j.x_costs.total_cost != null) return j.x_costs.total_cost;
    return null;
  }

  function authOnlyHeaders() {
    var h = {};
    if (state.apiKey) h['Authorization'] = 'Bearer ' + state.apiKey;
    return h;
  }

  function runSync(cfg, built) {
    setStatus('run', '请求中…');
    var req;
    if (built.form) {
      // multipart/form-data：Content-Type 由浏览器自动带 boundary，不能手写 JSON 头
      req = fetch(API_BASE + built.path, {
        method: cfg.method || 'POST',
        headers: authOnlyHeaders(),
        body: built.form
      }).then(function (r) {
        return r.text().then(function (txt) {
          var j = null;
          try { j = JSON.parse(txt); } catch (e) { j = { _raw: txt }; }
          if (j && j._raw) $('pgRawPre').textContent = txt;
          return { ok: r.ok, status: r.status, json: j };
        });
      });
    } else {
      req = httpJson(built.path, built.body, cfg.method);
    }
    req.then(function (res) {
      $('pgRawPre').textContent = JSON.stringify(res.json, null, 2);
      if (!res.ok) {
        renderError(res);
        finish(false, '请求失败（HTTP ' + res.status + '）');
        return;
      }
      setCost(extractCost(res.json));
      safeRender(function () { renderResult(cfg, res.json); });
      switchTab('paneResult');
      finish(true, '请求成功');
      loadUserInfo(false);
    }).catch(function (e) {
      $('pgRawPre').textContent = String(e);
      renderError({ json: { message: e.message } });
      finish(false, '网络异常：' + e.message);
    });
  }

  // TTS：响应为音频二进制，播放 + 下载，并从响应头读取计费信息
  function runAudio(cfg, built) {
    setStatus('run', '合成中…');
    fetch(API_BASE + built.path, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(built.body || {})
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (txt) {
          var j = null;
          try { j = JSON.parse(txt); } catch (e) { j = { message: txt || ('HTTP ' + r.status) }; }
          renderError({ json: j, status: r.status });
          finish(false, '请求失败（HTTP ' + r.status + '）');
        });
      }
      var cost = r.headers.get('X-Cost-Total');
      var chars = r.headers.get('X-Billing-Chars');
      var voice = r.headers.get('X-Voice-Id');
      var ctype = r.headers.get('Content-Type') || '';
      return r.blob().then(function (blob) {
        revokeAudioUrls();
        var url = URL.createObjectURL(blob);
        state.audioUrls = [url];
        var isPcm = ctype.indexOf('pcm') >= 0;
        var fname = 'deepseek-tts-' + Date.now() + (isPcm ? '.pcm' : '.wav');
        var html = '<div class="pg-card"><div class="pg-card-title">语音合成结果' +
          (chars ? ' · ' + esc(chars) + ' 计费字符' : '') + '</div>' +
          '<audio controls autoplay src="' + url + '" style="width:100%;margin:6px 0"></audio>' +
          '<div class="pg-field-desc">格式：' + esc(ctype || 'audio') + ' · 大小：' + (blob.size / 1024).toFixed(1) + ' KB' +
          (voice ? ' · 音色：' + esc(voice) : '') +
          (isPcm ? '<br>PCM 为原始音频，浏览器可能无法直接播放，请下载后处理。' : '') +
          '</div>' +
          '<a class="pg-mini-btn" style="display:inline-block;margin-top:8px;text-decoration:none" href="' + url + '" download="' + fname + '">下载音频</a>' +
          '</div>';
        $('paneResult').innerHTML = html;
        setCost(cost);
        $('pgRawPre').textContent = JSON.stringify({
          'Content-Type': ctype,
          'X-Cost-Total': cost,
          'X-Billing-Chars': chars,
          'X-Voice-Id': voice,
          bytes: blob.size
        }, null, 2);
        switchTab('paneResult');
        finish(true, '合成完成');
        loadUserInfo(false);
      });
    }).catch(function (e) {
      $('pgRawPre').textContent = String(e);
      renderError({ json: { message: e.message } });
      finish(false, '网络异常：' + e.message);
    });
  }

  function revokeAudioUrls() {
    (state.audioUrls || []).forEach(function (u) {
      try { URL.revokeObjectURL(u); } catch (e) {}
    });
    state.audioUrls = [];
  }

  function runChat(cfg, built) {
    setStatus('run', '请求中…');
    var body = built.body || {};
    if (body.stream) {
      // SSE 流式
      var ctrl = new AbortController();
      state.abortCtrl = ctrl;
      var acc = '';
      var accReasoning = '';   // 2026-11-02：思考过程（reasoning_content）单独累积
      // ★ 2026-12-15：流式 tool_calls 分片按 index 累积（function calling 时 content 可能为空）
      var accTools = {};
      var streamHasToolCalls = function () { return Object.keys(accTools).length > 0; };
      var paintStream = function () {
        if (!outEl) return;
        var txt = (accReasoning ? '【思考过程】\n' + accReasoning + '\n\n【回答】\n' : '') + acc;
        outEl.textContent = txt;
        if (streamHasToolCalls()) {
          var rows = '';
          Object.keys(accTools).sort().forEach(function (k, i) {
            var t = accTools[k];
            rows += '<div class="pg-tool-call">'
              + '<div class="pg-tool-call-head">#' + (i + 1) + ' ' + esc(t.name || '(未命名)')
              + '<span class="pg-tool-call-id">' + esc(t.id || '') + '</span></div>'
              + '<pre class="pg-tool-call-args">' + esc(t.args || '') + '</pre>'
              + '</div>';
          });
          outEl.innerHTML = esc(txt).replace(/\n/g, '<br>')
            + '<div class="pg-tool-calls" style="margin-top:10px">' + rows + '</div>';
        }
      };
      $('paneResult').innerHTML = '<div class="pg-text-out" id="pgStreamOut"></div>';
      var outEl = $('pgStreamOut');
      switchTab('paneResult');
      fetch(API_BASE + built.path, {
        method: 'POST', headers: authHeaders(), body: JSON.stringify(body), signal: ctrl.signal
      }).then(function (r) {
        // 2026-12-10：先校验响应是不是 SSE。上游空流/报错时后端会回 JSON，
        //   旧代码不检查状态码，直接把空 body 当「流式响应结束」，预览一片空白。
        var ctype = (r.headers.get('Content-Type') || '').toLowerCase();
        if (!r.ok || ctype.indexOf('text/event-stream') < 0) {
          return r.text().then(function (txt) {
            var j = null;
            try { j = JSON.parse(txt); } catch (e) { j = null; }
            $('pgRawPre').textContent = txt || '(空响应)';
            renderError({ json: j || { message: txt ? txt.slice(0, 500) : ('上游返回空响应（HTTP ' + r.status + '）') }, status: r.status });
            finish(false, '请求失败（HTTP ' + r.status + '）');
          });
        }
        var reader = r.body.getReader();
        var dec = new TextDecoder();
        var buf = '';
        function pump() {
          return reader.read().then(function (res) {
            if (res.done) {
              var raw = buf;
              $('pgRawPre').textContent = raw || '(空响应)';
              var last = raw.split('\n').filter(function (l) { return l.indexOf('data:') === 0; }).map(function (l) {
                try { return JSON.parse(l.slice(5).trim()); } catch (e) { return null; }
              }).filter(Boolean).pop();
              if (last) setCost(extractCost(last));
              // 2026-12-10：整条流没有任何文本 → 提示空响应，不再显示「流式响应结束」误导用户
              // ★ 2026-12-15：但若收到 tool_calls，则属于正常结束（content 本来就可能为空）
              if (!acc && !accReasoning && !streamHasToolCalls()) {
                if (outEl) {
                  outEl.innerHTML = '<div class="pg-empty">上游没有返回任何内容（空响应）。请查看「原始 JSON」，或稍后重试 / 改用非流式输出。</div>';
                }
                finish(false, '上游返回空响应');
                return;
              }
              paintStream();
              finish(true, streamHasToolCalls() ? '流式响应结束（含工具调用）' : '流式响应结束');
              return;
            }
            buf += dec.decode(res.value, { stream: true });
            var lines = buf.split('\n');
            buf = lines.pop();
            lines.forEach(function (line) {
              if (line.indexOf('data:') !== 0) return;
              var payload = line.slice(5).trim();
              if (!payload || payload === '[DONE]') return;
              try {
                var j = JSON.parse(payload);
                var ch = j.choices && j.choices[0];
                var delta = ch && (ch.delta || (ch.message && ch.message.content));
                if (typeof delta === 'string') acc += delta;
                else if (delta && typeof delta.content === 'string') acc += delta.content;
                else if (delta && typeof delta.reasoning_content === 'string') accReasoning += delta.reasoning_content;
                // ★ 2026-12-15：累积流式 tool_calls（按 index 拼装 id / name / arguments）
                if (delta && Array.isArray(delta.tool_calls)) {
                  delta.tool_calls.forEach(function (tc) {
                    var i = (tc.index != null ? tc.index : 0);
                    if (!accTools[i]) accTools[i] = { id: '', name: '', args: '' };
                    if (tc.id) accTools[i].id = tc.id;
                    if (tc.function && tc.function.name) accTools[i].name += tc.function.name;
                    if (tc.function && tc.function.arguments) accTools[i].args += tc.function.arguments;
                  });
                }
                paintStream();
              } catch (e) {}
            });
            return pump();
          });
        }
        return pump();
      }).catch(function (e) {
        if (e.name === 'AbortError') { finish(false, '已停止'); }
        else { renderError({ json: { message: e.message } }); finish(false, '网络异常：' + e.message); }
      });
      return;
    }
    httpJson(built.path, built.body, 'POST').then(function (res) {
      $('pgRawPre').textContent = JSON.stringify(res.json, null, 2);
      if (!res.ok) { renderError(res); finish(false, '请求失败（HTTP ' + res.status + '）'); return; }
      setCost(extractCost(res.json));
      safeRender(function () { renderResult(cfg, res.json); });
      switchTab('paneResult');
      finish(true, '请求成功');
      loadUserInfo(false);
    }).catch(function (e) {
      renderError({ json: { message: e.message } });
      finish(false, '网络异常：' + e.message);
    });
  }

  function runAsync(cfg, built) {
    setStatus('run', '提交任务中…');
    httpJson(built.path, built.body, 'POST').then(function (res) {
      if (!res.ok) { renderError(res); finish(false, '提交失败（HTTP ' + res.status + '）'); return; }
      var j = res.json;
      $('pgRawPre').textContent = JSON.stringify(j, null, 2);
      var taskId = j.task_id != null ? j.task_id : (j.id != null ? j.id : null);
      var status = String(j.status || '').toLowerCase();
      if (cfg.kind === 'hybrid' && (status === 'succeeded' || !taskId)) {
        setCost(extractCost(j));
        safeRender(function () { renderResult(cfg, j); });
        switchTab('paneResult');
        finish(true, '同步返回成功');
        loadUserInfo(false);
        return;
      }
      if (!taskId) {
        setCost(extractCost(j));
        safeRender(function () { renderResult(cfg, j); });
        switchTab('paneResult');
        finish(true, '请求成功');
        return;
      }
      renderTaskPending(j);
      state.taskRunning = true;   // 异步任务：上游可能在生成过程中拉取素材，暂不清理
      poll(cfg, taskId, 0);
    }).catch(function (e) {
      renderError({ json: { message: e.message } });
      finish(false, '网络异常：' + e.message);
    });
  }

  // 轮询总上限：120 分钟（与后端 sweeper 硬超时一致；按实际累计时长判断，不按次数）
  var POLL_MAX_MS = 120 * 60 * 1000;

  function poll(cfg, taskId, attempt) {
    if (!state.pollStartedAt) state.pollStartedAt = Date.now();
    var pollElapsed = Date.now() - state.pollStartedAt;
    if (pollElapsed > POLL_MAX_MS) {
      finish(false, '轮询超时（已轮询 ' + Math.floor(pollElapsed / 60000) + ' 分钟，上限 120 分钟）');
      return;
    }
    var path = cfg.poll + taskId;
    setStatus('run', '生成中…（已轮询 ' + attempt + ' 次 / ' + Math.floor(pollElapsed / 1000) + ' 秒）');
    setTimeout(function () {
      httpJson(path, null, 'GET').then(function (res) {
        if (!res.ok) { renderError(res); finish(false, '轮询失败（HTTP ' + res.status + '）'); return; }
        var j = res.json;
        $('pgRawPre').textContent = JSON.stringify(j, null, 2);
        var st = String(j.status || '').toLowerCase();
        if (st === 'succeeded' || st === 'success' || st === 'completed' || st === 'finished' || st === 'partial_success') {
          setCost(extractCost(j));
        safeRender(function () { renderResult(cfg, j); });
          switchTab('paneResult');
          var _pm = Date.now() - (state.pollStartedAt || Date.now());
          var _ptxt = '（实际轮询 ' + Math.floor(_pm / 60000) + ' 分 ' + Math.floor((_pm % 60000) / 1000) + ' 秒）';
          finish(true, (st === 'partial_success' ? '生成完成（部分分镜失败，已合成可用视频）' : '生成成功') + _ptxt);
          loadUserInfo(false);
          return;
        }
        if (st === 'failed' || st === 'error' || st === 'cancelled') {safeRender(function () { renderResult(cfg, j); });
          switchTab('paneResult');
          finish(false, '生成失败：' + (j.error_msg || j.error_detail || j.error || '未知错误'));
          loadUserInfo(false);
          return;
        }
        renderTaskPending(j);
        poll(cfg, taskId, attempt + 1);
      }).catch(function (e) {
        if (attempt > 3) { renderError({ json: { message: e.message } }); finish(false, '轮询异常：' + e.message); return; }
        poll(cfg, taskId, attempt + 1);
      });
    }, attempt < 3 ? 1500 : 3000);
  }

  function runTwostep(built) {
    var cfg = state.cfg;
    setStatus('run', '第一步：智能编排（5~60 秒）…');
    httpJson(cfg.previewPath, built.body, 'POST').then(function (res) {
      if (!res.ok) { renderError(res); finish(false, '编排失败（HTTP ' + res.status + '）'); return; }
      var prev = res.json;
      $('pgRawPre').textContent = JSON.stringify(prev, null, 2);
      if (!prev.shots || !prev.shots.length) {
        safeRender(function () { renderResult(cfg, prev); });
        switchTab('paneResult');
        finish(true, '编排完成（未生成分镜）');
        return;
      }
      renderShots(prev);
      switchTab('paneResult');
      setStatus('run', '编排完成（' + prev.shots.length + ' 个分镜），正在提交生成…');
      state.taskRunning = true;   // 生成阶段：上游可能拉取素材，暂不清理
      var gen = cfg.buildGenerate(state.values, prev);
      $('pgReqPre').textContent = JSON.stringify(gen.body, null, 2);
      return httpJson(gen.path, gen.body, 'POST').then(function (res2) {
        if (!res2.ok) { renderError(res2); finish(false, '提交生成失败（HTTP ' + res2.status + '）'); return; }
        var j = res2.json;
        var taskId = j.task_id != null ? j.task_id : null;
        if (!taskId) {safeRender(function () { renderResult(cfg, j); });
          switchTab('paneResult');
          finish(true, '提交完成');
          return;
        }
        poll(cfg, taskId, 0);
      });
    }).catch(function (e) {
      renderError({ json: { message: e.message } });
      finish(false, '网络异常：' + e.message);
    });
  }
  /* ---------------- 渲染 ---------------- */
  function renderError(res) {
    var j = res && res.json;
    var msg = '';
    if (j) {
      if (j.error) {
        msg = typeof j.error === 'string' ? j.error : (j.error.message || j.error.type || JSON.stringify(j.error));
      } else if (j.message) msg = j.message;
      else msg = JSON.stringify(j).slice(0, 800);
    }
    $('paneResult').innerHTML = '<div class="pg-err-box"><strong>请求失败</strong><br>' + esc(msg || '未知错误') + '</div>';
    $('pgRawPre').textContent = JSON.stringify(j, null, 2);
    switchTab('paneResult');
  }

  function renderTaskPending(j) {
    var st = j.status || 'pending';
    var extra = '';
    if (j.total_shots != null) extra += '分镜 ' + (j.succeeded_shots || 0) + '/' + j.total_shots + '　';
    if (j.total_duration != null) extra += '总时长 ' + j.total_duration + 's　';
    if (j.task_id != null) extra += '任务 ID ' + j.task_id;
    $('paneResult').innerHTML =
      '<div class="pg-card"><div class="pg-card-title">任务进行中</div>' +
      '<div class="pg-kv"><dt>status</dt><dd>' + esc(st) + '</dd>' +
      (extra ? '<dt>进度</dt><dd>' + esc(extra) + '</dd>' : '') + '</div>' +
      '<div class="pg-pbar"><i></i></div></div>';
  }

  function renderShots(prev) {
    var html = '<div class="pg-card"><div class="pg-card-title">第一步 · 智能编排结果（' + (prev.shots || []).length + ' 个分镜）</div>' +
      '<div class="pg-kv">' +
      '<dt>preview_id</dt><dd>' + esc(prev.preview_id || '—') + '</dd>' +
      '<dt>total_shots</dt><dd>' + esc(prev.total_shots != null ? prev.total_shots : '—') + '</dd>' +
      '<dt>total_duration</dt><dd>' + esc(prev.total_duration != null ? prev.total_duration + ' 秒' : '—') + '</dd>' +
      '<dt>language</dt><dd>' + esc(prev.language || '—') + '</dd>' +
      '<dt>plan_mode</dt><dd>' + esc(prev.plan_mode || '—') + '</dd>' +
      '</div></div>';
    html += '<div class="pg-shots">';
    (prev.shots || []).forEach(function (s, i) {
      html += '<div class="pg-shot"><div class="pg-shot-head"><b>分镜 ' + (i + 1) + '</b>' +
        (s.duration ? '<span>时长 ' + esc(s.duration) + 's</span>' : '') +
        (s.speaker ? '<span>说话人 ' + esc(s.speaker) + '</span>' : '') +
        (s.image_source ? '<span>' + esc(s.image_source) + '</span>' : '') + '</div>' +
        '<textarea readonly>' + esc(s.prompt || '') + '</textarea></div>';
    });
    html += '</div>';
    $('paneResult').innerHTML = html;
  }

  /* URL / 媒体识别 */
  function mediaType(url) {
    var u = String(url).split('?')[0].toLowerCase();
    // 2026-11-28：DMC 上游成片地址为无扩展名的 /artifacts/video/content，
    // 不能仅靠 .mp4 后缀识别，否则 MAGI-2 / MiniMax-H3-DMC 结果不会显示视频预览
    if (/\/artifacts\/video\/content(\/|$)/.test(u)) return 'video';
    if (/\/artifacts\/audio\/content(\/|$)/.test(u)) return 'audio';
    if (/\/artifacts\/image\/content(\/|$)/.test(u)) return 'image';
    if (/\.(png|jpe?g|webp|gif|bmp|svg)(\/|$)/.test(u)) return 'image';
    if (/\.(mp3|wav|m4a|aac|flac|ogg|opus)(\/|$)/.test(u)) return 'audio';
    if (/\.(mp4|mov|webm|mkv|avi)(\/|$)/.test(u)) return 'video';
    return null;
  }

  // 2026-11-28：无扩展名地址按字段名兜底识别
  //   - video_url / resultVideoUrl 等 → video
  //   - audio_url / voice_url 等 → audio
  //   - image_url / cover_url / last_frame_url 等 → image
  //   - result_url / output_url 再结合 result_type 判断
  function mediaTypeByKey(key, obj) {
    var k = String(key || '').toLowerCase();
    if (/video|movie/.test(k)) return 'video';
    if (/audio|voice|music|sound/.test(k)) return 'audio';
    if (/image|img|photo|cover|poster|thumb|frame|picture/.test(k)) return 'image';
    if (k === 'result_url' || k === 'output_url' || k === 'file_url' || k === 'content_url' || k === 'url') {
      var rt = String((obj && obj.result_type) || (obj && obj.type) || '').toLowerCase();
      if (rt === 'video' || rt === 'audio' || rt === 'image') return rt;
    }
    return null;
  }

  function collectMedia(obj, out, depth) {
    if (!obj || depth > 6) return out;
    if (typeof obj === 'string') {
      if (/^https?:\/\//.test(obj)) {
        var t = mediaType(obj);
        if (t) { out.push({ type: t, url: obj }); }
      }
      return out;
    }
    if (Array.isArray(obj)) { obj.forEach(function (x) { collectMedia(x, out, depth + 1); }); return out; }
    if (typeof obj === 'object') {
      Object.keys(obj).forEach(function (k) {
        var v = obj[k];
        var key = k.toLowerCase();
        if (typeof v === 'string' && /^https?:\/\//.test(v)) {
          var t = mediaType(v) || mediaTypeByKey(k, obj);
          if (t) { out.push({ type: t, url: v, key: k }); return; }
        }
        if (key.indexOf('url') >= 0 || key.indexOf('image') >= 0 || key.indexOf('video') >= 0 || key.indexOf('audio') >= 0 || key === 'cover_url' || key === 'last_frame_url') {
          collectMedia(v, out, depth + 1);
        }
      });
    }
    return out;
  }

  function dedupMedia(list) {
    var seen = {}, out = [];
    list.forEach(function (m) {
      if (!m.url || seen[m.url]) return;
      seen[m.url] = 1; out.push(m);
    });
    return out;
  }

  function renderMedia(list) {
    if (!list.length) return '';
    var html = '<div class="pg-card"><div class="pg-card-title">产物预览</div><div class="pg-media-grid">';
    list.forEach(function (m) {
      html += '<div class="pg-media-item">';
      if (m.type === 'image') html += '<img src="' + esc(m.url) + '" alt="结果图片" onerror="this.style.display=\'none\'">';
      else if (m.type === 'video') html += '<video src="' + esc(m.url) + '" controls preload="metadata"></video>';
      else html += '<audio src="' + esc(m.url) + '" controls preload="metadata"></audio>';
      var urlLabel = /^data:/.test(String(m.url || '')) ? 'data URL（OSS 不可用）' : String(m.url || '').slice(0, 120);
      html += '<div class="pg-media-cap">' + esc(m.key || m.type) + ' · ' + esc(urlLabel) + '</div></div>';
    });
    html += '</div></div>';
    return html;
  }

  function renderText(j) {
    var text = '';
    if (j && j.choices && j.choices[0]) {
      var msg = j.choices[0].message || j.choices[0].delta || {};
      if (msg.reasoning_content) text += '【思考过程】\n' + msg.reasoning_content + '\n\n';
      if (msg.content) text += msg.content;
    }
    if (j && j.data && j.data.final_prompt) text = j.data.final_prompt;
    if (!text && j && j.result_url && j.result_type === 'text') text = j.result_url;
    // audio-ocr（音视频转文本）等同步接口直接返回 content 字段
    if (!text && j && typeof j.content === 'string') text = j.content;
    if (!text) return '';
    return '<div class="pg-card"><div class="pg-card-title">文本结果</div><div class="pg-text-out">' + mdEscape(text) + '</div></div>';
  }

  // ★ 2026-12-15：工具调用结果渲染
  //   模型发起 function calling 时 message.content 可能为空，仅返回 tool_calls；
  //   此前面板只会渲染 content → 看起来像"空响应"。这里把 tool_calls 单独成卡片展示。
  function renderToolCalls(j) {
    var msg = (j && j.choices && j.choices[0])
      ? (j.choices[0].message || j.choices[0].delta || {}) : null;
    var calls = msg && Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (!calls.length) return '';
    var rows = '';
    calls.forEach(function (tc, i) {
      var fn = tc.function || {};
      rows += '<div class="pg-tool-call">'
        + '<div class="pg-tool-call-head">#' + (i + 1) + ' ' + esc(fn.name || '(未命名)')
        + '<span class="pg-tool-call-id">' + esc(tc.id || '') + '</span></div>'
        + '<pre class="pg-tool-call-args">' + esc(String(fn.arguments || '')) + '</pre>'
        + '</div>';
    });
    return '<div class="pg-card"><div class="pg-card-title">工具调用（tool_calls）</div>'
      + '<div class="pg-tool-calls">' + rows + '</div>'
      + '<div class="pg-field-desc">把 tool 执行结果以 <code>{"role":"tool","tool_call_id":"..." ,"content":"..."}</code> 回传即可继续对话。</div>'
      + '</div>';
  }

  // ★ 2026-12-15：x_media（图片 / 视频 / 音频产物）渲染
  //   模型把媒体写在 content 里，网关归一化成 x_media；这里直接给出可预览的产物卡片。
  function renderOutputMedia(j) {
    var m = j && j.x_media;
    if (!m || !Array.isArray(m.items) || !m.items.length) return '';
    var html = '<div class="pg-card"><div class="pg-card-title">非文本产物（' + m.items.length + '）</div>'
      + '<div class="pg-media-grid">';
    m.items.forEach(function (it) {
      var url = it && it.url;
      if (!url) return;
      html += '<div class="pg-media-item">';
      if (it.type === 'image') html += '<img src="' + esc(url) + '" alt="' + esc(it.alt || '产物图片') + '" onerror="this.style.display=\'none\'">';
      else if (it.type === 'video') html += '<video src="' + esc(url) + '" controls preload="metadata"></video>';
      else html += '<audio src="' + esc(url) + '" controls preload="metadata"></audio>';
      var label = String(url);
      if (/^data:/.test(label)) label = label.slice(0, 40) + '…（内联 ' + label.length + ' 字符）';
      else label = label.slice(0, 110);
      html += '<div class="pg-media-cap">' + esc(it.type) + ' · ' + esc(it.source || '') + '<br>' + esc(label) + '</div></div>';
    });
    html += '</div></div>';
    return html;
  }

  function renderKV(j, skip) {
    skip = skip || [];
    var rows = '';
    Object.keys(j || {}).forEach(function (k) {
      if (skip.indexOf(k) >= 0) return;
      var v = j[k];
      if (v === null || v === undefined) return;
      if (typeof v === 'object') return;
      rows += '<dt>' + esc(k) + '</dt><dd>' + esc(String(v)) + '</dd>';
    });
    if (!rows) return '';
    return '<div class="pg-card"><div class="pg-card-title">响应字段</div><dl class="pg-kv">' + rows + '</dl></div>';
  }

  function renderResult(cfg, j) {
    var html = '';
    var media = dedupMedia(collectMedia(j, [], 0));
    // 模型列表（Models）：专用渲染 —— 分类分组表格展示（2026-11-09 修复：
    //   此前 { object:'list', data:[...] } 被 embeddings 通用分支误渲染成「向量结果 · 维度 0」）
    if (state.docId === 'models-list' && j && Array.isArray(j.data) && j.object === 'list') {
      var CAT_LABEL = { chat: '文本对话', embedding: '文本向量', rerank: '文档排序', image: '图像生成', video: '视频生成', enhance: '画质增强', audio: '语音', music: '音乐', tool: '图像/视频处理工具' };
      var groups = {};
      (j.data || []).forEach(function (m) {
        var cat = m.category || 'other';
        (groups[cat] = groups[cat] || []).push(m);
      });
      var catOrder = ['chat', 'image', 'video', 'enhance', 'audio', 'music', 'tool', 'embedding', 'rerank'];
      var total = j.data.length;
      html += '<div class="pg-card"><div class="pg-card-title">模型列表（' + total + ' 个模型' + (state.values && state.values.category ? ' · 分类 ' + esc(state.values.category) : ' · 全部分类') + '）</div>';
      catOrder.forEach(function (cat) {
        var list = groups[cat];
        if (!list || !list.length) return;
        delete groups[cat];
        html += '<div style="margin:10px 0 4px;font-size:12.5px;font-weight:700;color:var(--text-main,#0f172a)">' + esc(CAT_LABEL[cat] || cat) + '（' + list.length + '）</div>';
        html += '<table style="width:100%;border-collapse:collapse;font-size:12px">';
        html += '<thead><tr>' +
          '<th style="text-align:left;padding:6px;border-bottom:1px solid #e5e7eb">模型 ID</th>' +
          '<th style="text-align:left;padding:6px;border-bottom:1px solid #e5e7eb">端点</th>' +
          '<th style="text-align:right;padding:6px;border-bottom:1px solid #e5e7eb">单价</th>' +
          '</tr></thead><tbody>';
        list.forEach(function (m) {
          var priceHtml = '';
          // 2026-11-10：RunningHub 工具类 6 模型移除「动态计费」硬编码，
          //   改为服务端下发的按秒公式单价（total_price = 每秒对外单价，即 基础价/秒 + 加价/次折算），
          //   显示「¥X.XXXX/秒」，与「支持的模型与价格」页口径一致。实际扣费仍按上游算力结算。
          //   image-cutout 按运行秒数（taskCostTime）计费，total_price = 基础价/秒 + 加价/秒。
          var RH_PERSEC_MODELS = ['baokuan', 'img2video', 'role-reversal', 'video-audio', 'vmouth-shape'];
          if (Array.isArray(m.price_tiers) && m.price_tiers.length) {
            // 多档位最终单价（如 Seedream 5.0 生图：1K / 2K，元/张，已含成本价 + 加价）
            priceHtml = m.price_tiers.map(function (t) {
              // 单位由「元/张」转成「/张」，与 ¥ 前缀组合显示为 ¥0.2030/张
              var unit = String(t.unit || m.unit || '元/张').replace(/^元/, '');
              return '<div style="font-weight:600">' + esc(t.label || t.resolution || '') + ' ¥' +
                Number(t.total_price || 0).toFixed(4) + esc(unit) + '</div>';
            }).join('');
          } else if (RH_PERSEC_MODELS.indexOf(m.id) >= 0) {
            priceHtml = esc((Number(m.total_price) > 0) ? '¥' + Number(m.total_price).toFixed(4) + '/秒' : '按实际秒数计费');
          } else if (m.total_price != null) {
            if (m.pricing_type === 'per_token') {
              // 2026-11-12：per_token 模型同时展示输入/输出单价（元/M tokens，均为用户实付口径）——
              //   输入价 = input_price（输入部分无加价，加价按 1M 输出 tokens 计入输出价），
              //   输出价 = total_price；embedding/rerank 计费 = 输入价格 + 按1M加价，仍只展示输入口径一行
              var inpP = Number(m.input_price || 0);
              var outP = Number(m.total_price || 0);
              if (m.id === 'qwen3.7-text-embedding' || m.id === 'qwen3.7-text-rerank') {
                priceHtml = esc('¥' + outP.toFixed(4) + '/M tokens（输入）');
              } else if (inpP > 0) {
                priceHtml = '<div style="color:#64748b">输入 ¥' + inpP.toFixed(4) + '/M tokens</div>' +
                  '<div style="font-weight:600">输出 ¥' + outP.toFixed(4) + '/M tokens</div>';
              } else {
                priceHtml = esc('¥' + outP.toFixed(4) + '/M tokens（输出）');
              }
            } else {
              var price = '¥' + Number(m.total_price).toFixed(4);
              if (m.pricing_type === 'per_second') price += '/秒';
              else if (m.pricing_type === 'per_request' || m.pricing_type === 'per_fixed') price += '/次';
              else if (m.pricing_type === 'per_hour') price += '/小时';
              else if (m.pricing_type === 'per_1k_pages') price += '/千页';
              else if (m.pricing_type === 'per_10k_chars') price += '/万字符';
              else if (m.pricing_type === 'per_minute') price += '/分钟';
              priceHtml = esc(price);
            }
          }
          html += '<tr>' +
            '<td style="padding:6px;border-bottom:1px solid #f1f5f9;word-break:break-all"><b>' + esc(m.id || '') + '</b>' +
            (m.description ? '<div style="font-size:11px;color:#64748b;margin-top:2px">' + esc(String(m.description).slice(0, 80)) + '</div>' : '') +
            '</td>' +
            '<td style="padding:6px;border-bottom:1px solid #f1f5f9;font-family:ui-monospace,Monaco,monospace;font-size:11px">' + esc(m.endpoint || '') + '</td>' +
            '<td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap">' + (priceHtml || '—') + '</td>' +
            '</tr>';
        });
        html += '</tbody></table>';
      });
      // 未归入常见分类的剩余分组
      Object.keys(groups).forEach(function (cat) {
        var list = groups[cat];
        if (!list || !list.length) return;
        html += '<div style="margin:10px 0 4px;font-size:12.5px;font-weight:700">' + esc(CAT_LABEL[cat] || cat) + '（' + list.length + '）</div>';
        list.forEach(function (m) {
          html += '<div style="font-size:12px;padding:3px 0;border-bottom:1px solid #f1f5f9">' + esc(m.id || '') + '</div>';
        });
      });
      html += '</div>';
      return finish2(html);
    }
    // audio-ocr（音视频转文本）：专用渲染，突出转写文本 + 无语音提示
    if (j && j.model === 'audio-ocr') {
      var txt = typeof j.content === 'string' ? j.content : '';
      if (txt) {
        html += '<div class="pg-card"><div class="pg-card-title">转写文本（' + txt.length + ' 字符）</div>' +
          '<div class="pg-text-out">' + mdEscape(txt) + '</div></div>';
      } else if (j.emptyResult) {
        html += '<div class="pg-card"><div class="pg-card-title">转写结果</div>' +
          '<div class="pg-field-desc" style="color:#b45309">未识别到有效语音（emptyResult = true）。上游已完成处理，' +
          '本次调用仍按次计费。如需再次尝试，请确认音视频中含有人声。</div></div>';
      } else {
        html += '<div class="pg-card"><div class="pg-card-title">转写结果</div>' +
          '<div class="pg-field-desc">未返回文本内容，请查看「原始 JSON」确认完整响应。</div></div>';
      }
      html += renderKV(j, ['content', 'text']);
      return finish2(html);
    }
    // DeepSeek OCR：逐页展示识别文本
    if (j && j.object === 'ocr.result' && Array.isArray(j.pages)) {
      html += '<div class="pg-card"><div class="pg-card-title">OCR 识别结果 · ' + (j.page_count || j.pages.length) + ' 页</div>' +
        '<div class="pg-field-desc">模式：' + esc(j.purpose || '—') + (j.x_costs ? ' · 扣费 ¥' + Number(j.x_costs.total_cost || 0).toFixed(8) : '') + '</div></div>';
      j.pages.forEach(function (p, idx) {
        html += '<div class="pg-card"><div class="pg-card-title">第 ' + ((p.index != null ? p.index : idx) + 1) + ' 页' +
          (p.finish_reason === 'length' ? ' · 输出达到上限（文本不完整）' : '') + '</div>' +
          '<div class="pg-text-out">' + esc(String(p.text || '')) + '</div></div>';
      });
      html += renderKV(j, ['pages', 'text']);
      return finish2(html);
    }

    // DeepSeek ASR：突出转写文本与时长
    if (j && typeof j.text === 'string' && j.duration_ms != null && j.request_id) {
      html += '<div class="pg-card"><div class="pg-card-title">ASR 识别结果 · ' + (Number(j.duration_ms) / 1000).toFixed(1) + ' 秒</div>' +
        '<div class="pg-text-out">' + esc(j.text || '（未识别到文本）') + '</div>' +
        (j.x_costs ? '<div class="pg-field-desc" style="margin-top:8px">按 ' + esc(j.x_costs.billed_seconds || 0) +
          ' 秒计费 · 扣费 ¥' + Number(j.x_costs.total_cost || 0).toFixed(8) + '</div>' : '') +
        '</div>';
      html += renderKV(j, ['text', 'duration_ms']);
      return finish2(html);
    }

    if (cfg && cfg.kind === 'twostep' && j && j.shots && j.shots.length) {
      html += renderKV(j, ['shots']);
      html += renderMedia(media);
      return finish2(html);
    }
    if (j && j.results && Array.isArray(j.results) && (j.results[0] && j.results[0].relevance_score != null)) {
      // rerank
      html += '<div class="pg-card"><div class="pg-card-title">排序结果</div><table style="width:100%;border-collapse:collapse;font-size:12.5px">' +
        '<thead><tr><th style="text-align:left;padding:6px;border-bottom:1px solid #e5e7eb">#</th><th style="text-align:left;padding:6px;border-bottom:1px solid #e5e7eb">相关度</th><th style="text-align:left;padding:6px;border-bottom:1px solid #e5e7eb">文档</th></tr></thead><tbody>';
      j.results.forEach(function (r, i) {
        html += '<tr><td style="padding:6px;border-bottom:1px solid #f1f5f9">' + (r.index != null ? r.index : i) + '</td>' +
          '<td style="padding:6px;border-bottom:1px solid #f1f5f9">' + esc(r.relevance_score) + '</td>' +
          '<td style="padding:6px;border-bottom:1px solid #f1f5f9">' + esc(r.document || '') + '</td></tr>';
      });
      html += '</tbody></table></div>';
      html += renderKV(j, ['results']);
      return finish2(html);
    }
    if (j && j.results && Array.isArray(j.results)) {
      // web-search：结构化搜索结果（title / url / rerank_score / snippet / summary …）
      var hasUrl = j.results.length && j.results[0].url != null;
      if (!hasUrl) {
        // 无 url 的 results 视为未知格式，走默认渲染
        html += renderText(j);
        html += renderKV(j, ['results']);
        return finish2(html);
      }
      html += '<div class="pg-card"><div class="pg-card-title">搜索结果（' + j.results.length + ' 条）</div>';
      j.results.forEach(function (r, i) {
        html += '<div class="pg-shot">' +
          '<div class="pg-shot-head"><b>' + (i + 1) + '. ' + esc(r.title || '(无标题)') + '</b>' +
          (r.rerank_score != null ? '<span>评分 ' + esc(Number(r.rerank_score).toFixed(2)) + '</span>' : '') +
          (r.authority != null && r.authority >= 0 ? '<span>权威性 ' + esc(r.authority) + '</span>' : '') +
          (r.date ? '<span>' + esc(r.date) + '</span>' : '') +
          '</div>' +
          '<div style="margin:4px 0"><a href="' + esc(r.url) + '" target="_blank" rel="noopener" style="font-size:12px;color:#2563eb;word-break:break-all">' + esc(r.url) + '</a>' +
          (r.site_name ? ' <span style="font-size:11px;color:#94a3b8">· ' + esc(r.site_name) + '</span>' : '') + '</div>';
        if (r.snippet) html += '<div class="pg-field-desc">' + esc(r.snippet) + '</div>';
        if (r.summary) html += '<div class="pg-text-out" style="max-height:140px;font-size:12px">' + esc(r.summary) + '</div>';
        if (r.content) html += '<div class="pg-text-out" style="max-height:220px;font-size:12px">' + esc(String(r.content).slice(0, 2000)) + (r.content.length > 2000 ? ' …' : '') + '</div>';
        html += '</div>';
      });
      html += '</div>';
      html += renderKV(j, ['results']);
      return finish2(html);
    }
    if (j && typeof j.content === 'string' && j.title !== undefined && j.x_costs) {
      // web-fetch：Markdown 正文
      html += '<div class="pg-card"><div class="pg-card-title">页面标题</div><div class="pg-text-out">' + esc(j.title || '(无标题)') + '</div></div>';
      html += '<div class="pg-card"><div class="pg-card-title">Markdown 正文（' + j.content.length + ' 字符）</div><textarea readonly style="width:100%;min-height:320px;font-family:ui-monospace,Monaco,monospace;font-size:12px;border:1px solid #e5e7eb;border-radius:6px;padding:8px;box-sizing:border-box">' + esc(j.content) + '</textarea></div>';
      html += renderKV(j, ['title', 'content']);
      return finish2(html);
    }
    if (j && j.data && Array.isArray(j.data) && j.data[0] && Array.isArray(j.data[0].embedding)) {
      // embeddings（仅当 data[].embedding 存在时才走向量渲染；图片类 data[].url 走下方媒体预览）
      html += '<div class="pg-card"><div class="pg-card-title">向量结果</div>';
      (j.data || []).forEach(function (d, i) {
        var vec = d.embedding || [];
        var preview = Array.isArray(vec) ? vec.slice(0, 12).map(function (n) { return Number(n).toFixed(6); }).join(', ') : String(vec);
        html += '<div style="font-size:12px;color:#64748b;margin-bottom:4px">index ' + (d.index != null ? d.index : i) + ' · 维度 ' + (Array.isArray(vec) ? vec.length : '?') + '</div>' +
          '<div class="pg-text-out" style="max-height:120px;font-family:ui-monospace,Monaco,monospace;font-size:12px">' + esc(preview) + (Array.isArray(vec) && vec.length > 12 ? ' …' : '') + '</div>';
      });
      html += '</div>';
      html += renderKV(j, ['data']);
      return finish2(html);
    }
    if (j && j.data && Array.isArray(j.data)) { /* noop */ }
    if (j && Array.isArray(j.data)) { /* handled above */ }
    if (j && j.data && j.data.timeline) {
      // ad-prompts
      var d = j.data;
      html += '<div class="pg-card"><div class="pg-card-title">题材与创意</div><div class="pg-kv">' +
        '<dt>题材</dt><dd>' + esc(d.topic && d.topic.selected) + '</dd>' +
        '<dt>理由</dt><dd>' + esc(d.topic && d.topic.reason) + '</dd>' +
        '<dt>创意方向</dt><dd>' + esc((d.directions || []).map(function (x) { return x.name + '（' + (x.prototype || '') + '）'; }).join('、')) + '</dd>' +
        '<dt>采用创意</dt><dd>' + esc(d.chosen_direction) + '</dd>' +
        '<dt>带货模式</dt><dd>' + esc(d.commerce_mode) + '</dd>' +
        '<dt>模型</dt><dd>' + esc(d.model) + '</dd>' +
        '<dt>耗时</dt><dd>' + esc(d.elapsed_ms) + ' ms</dd>' +
        '</div></div>';
      if (d.timeline) {
        html += '<div class="pg-card"><div class="pg-card-title">六段导演时间轴</div>';
        d.timeline.forEach(function (t) {
          html += '<div class="pg-shot"><div class="pg-shot-head"><b>' + esc(t.time) + '</b><span>' + esc(t.title) + '</span></div>' +
            '<div class="pg-text-out" style="max-height:200px;font-size:12.5px">' + mdEscape(t.content || '') + '</div>' +
            '<div class="pg-field-desc">视觉：' + mdEscape(t.visual || '') + '</div></div>';
        });
        html += '</div>';
      }
      if (d.final_prompt) {
        html += '<div class="pg-card"><div class="pg-card-title">最终提示词</div><div class="pg-text-out">' + mdEscape(d.final_prompt) + '</div></div>';
      }
      return finish2(html);
    }
    html += renderText(j);
    html += renderOutputMedia(j);
    html += renderToolCalls(j);
    html += renderMedia(media);
    html += renderKV(j, []);
    if (!html) html = '<div class="pg-empty">暂无可视化内容，请查看「原始 JSON」</div>';
    return finish2(html);
  }

  function finish2(html) { $('paneResult').innerHTML = html; }

  /* 渲染兜底：渲染层异常不应伪装成"请求失败"，原始 JSON 仍可查看 */
  function safeRender(fn) {
    try {
      fn();
    } catch (e) {
      console.error('[playground] 渲染失败:', e);
      $('paneResult').innerHTML =
        '<div class="pg-err-box"><strong>响应渲染失败</strong><br>' + esc(e.message) +
        '<br>请查看「原始 JSON」标签页</div>';
    }
  }

  /* ---------------- 打开 / 关闭 ---------------- */
  function openPlayground(docId) {
    var cfg = PG_DOCS[docId];
    if (!cfg) return;
    buildOverlay();
    state.docId = docId;
    state.cfg = cfg;
    state.values = defaultValues(cfg);
    state.files = {};
    state.localKeys = {};   // 本次会话上传的本地素材 key（请求完成后清理）
    state.audioUrls = [];   // 2026-11-14：TTS 生成的本地音频 Blob URL（关闭/重开时释放）
    state.taskRunning = false;
    state.assetAuditMode = null;
    state.assetAuditPublicModels = [];
    refreshAssetAuditMode();

    var h1 = document.querySelector('#contentInner h1');
    var docTitle = (h1 && h1.textContent.trim()) || '';
    $('pgTitle').textContent = docTitle || docId;
    $('pgEndpoint').textContent = cfg.method + ' ' + cfg.path;
    $('pgReqPre').textContent = '—';
    $('pgRawPre').textContent = '—';
    clearResult();

    // 2026-11-09 修复：缓存恢复必须先于 renderFields()
    //   原顺序是 renderFields() → 恢复缓存，导致 select 的 DOM 显示默认值
    //   而 state.values 里是被恢复的旧值（如已改名的 qiyun-video-watermark），
    //   提交时用旧值 → 服务端报「不支持的模型」。
    //   先恢复值（并做 select 合法性校验），再渲染字段，保证 DOM 与提交值一致。
    var last = readCache('pg_last_' + docId);
    if (last) {
      try {
        var obj = JSON.parse(last);
        if (obj && obj.values) {
          Object.keys(obj.values).forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(state.values, k)) state.values[k] = obj.values[k];
          });
          // select 字段恢复值合法性校验：不在当前 options 里 → 回退默认值
          //   场景：模型改名（qiyun-video-watermark → short-video-download）后，
          //   localStorage 仍存旧模型名，若不校验会把已下线模型发到服务端。
          var defaults = defaultValues(cfg);
          (cfg.fields || []).forEach(function (fd) {
            if (fd.type !== 'select') return;
            if (!Object.prototype.hasOwnProperty.call(state.values, fd.key)) return;
            var opts = fd.options || (fd.optionsFrom ? cfg[fd.optionsFrom] : []) || [];
            if (typeof opts === 'function') opts = opts(state.values) || [];
            var legal = opts.some(function (o) {
              var v = (o && typeof o === 'object') ? o.value : o;
              return v === state.values[fd.key];
            });
            if (!legal) {
              // 2026-12-19：回退值也必须是当前选项之一（如按模型动态 options 的 size 档位）
              var defVal = defaults[fd.key];
              var optVal = function (o) { return (o && typeof o === 'object') ? o.value : o; };
              var defLegal = opts.some(function (o) { return optVal(o) === defVal; });
              state.values[fd.key] = defLegal ? defVal : (opts.length ? optVal(opts[0]) : defVal);
            }
          });
        }
      } catch (e) {}
    }

    renderFields();
    switchTab('paneResult');

    // 会话恢复：读取本地保存的登录 Token，超过 24 小时自动失效
    //   - 有效：直接带出余额与 API Key，无需重复输入密码
    //   - 过期/无效：清除本地会话，要求重新输入账号密码登录
    var savedUser = '';
    var savedToken = '';
    var savedExp = 0;
    try {
      savedUser = localStorage.getItem(LS_KEY_USER) || '';
      savedToken = localStorage.getItem(LS_KEY_SESSION) || '';
      savedExp = Number(localStorage.getItem(LS_KEY_SESSION_EXP) || 0);
    } catch (e) {}

    state.userId = savedUser;
    // 2026-11-08 修复：从 localStorage 恢复上次登录读取的 API Key，
    //   避免已登录会话下 onOpen 钩子（智能剪辑模板列表等）立即请求时 state.apiKey 为空导致 401。
    try { state.apiKey = localStorage.getItem(LS_KEY) || ''; } catch (e) { state.apiKey = ''; }
    state.sessionToken = '';
    state.sessionExpiresAt = 0;
    $('pgUserId').value = savedUser;

    var cachedBal = readCache('pg_balance');
    if (cachedBal != null) applyBalance(cachedBal);
    else $('pgBalance').innerHTML = '余额 <b>—</b>';

    if (savedToken && savedExp && savedExp > Date.now()) {
      // 本地未过期，先用本地 Token 试读服务端（服务端是最终裁决方）
      state.sessionToken = savedToken;
      state.sessionExpiresAt = savedExp;
      renderAuthState(true, false);
      loadUserInfo(false);
    } else {
      // 本地已过期（超过 24 小时）→ 清除，要求重新登录
      if (savedToken) { clearSession(); }
      renderAuthState(false, !!savedToken);
      setStatus('', '请输入账号密码登录后开始体验');
    }

    // 恢复上次该接口的请求参数（已提前到 renderFields() 之前执行，见上）

    // 智能剪辑等接口的 onOpen 钩子：面板打开时按当前模型加载模板列表，加载完成后渲染字段
    if (typeof cfg.onOpen === 'function') {
      cfg.onOpen(cfg, function () { renderFields(); });
    }

    $('pgOverlay').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  /* ---------------- 本地缓存（余额 / 上次请求） ---------------- */
  function readCache(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function writeCache(k, v) {
    try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {}
  }
  function saveLastRequest(docId, values) {
    try {
      // File / Blob 无法序列化，跳过（下次打开时需重新选择文件）
      var safe = {};
      Object.keys(values || {}).forEach(function (k) {
        var v = values[k];
        if (typeof File !== 'undefined' && v instanceof File) return;
        if (typeof Blob !== 'undefined' && v instanceof Blob) return;
        safe[k] = v;
      });
      writeCache('pg_last_' + docId, JSON.stringify({ values: safe, at: Date.now() }));
    } catch (e) {}
  }

  function closeOverlay() {
    var ov = $('pgOverlay');
    if (!ov) return;
    ov.hidden = true;
    document.body.style.overflow = '';
    state.running = false;
    // 关闭弹窗不中断后端任务：轮询仅做状态展示后端任务仍在继续下次打开可重新轮询
    state.abort = false;
    // 关闭弹窗也清理本地临时素材，避免磁盘残留
    // 注意：任务仍在运行时不清理（上游 worker 可能还在拉取素材），交由 finish() 兜底
    if (!state.taskRunning) cleanupLocalAssets();
    revokeAudioUrls();
    if (state.abortCtrl) { try { state.abortCtrl.abort(); } catch (e) {} }
    var btn = $('pgSubmit');
    if (btn) { btn.textContent = '发送请求'; btn.disabled = false; }
  }

  /* ---------------- 对外接口 ---------------- */
  window.openPlayground = openPlayground;
  window.PG_DOCS = PG_DOCS;
  // 注：数字人对口型（lipsync-api）已是有独立配置的文档页（见上方 'lipsync-api' 条目），
  //   不再与智能剪辑（smart-clip-api）共用面板。

  document.addEventListener('DOMContentLoaded', function () {
    // 「在线体验」按钮由 index.html 在每个模型接口页面直接输出，
    // 这里只做兜底：若某些页面缺少按钮则补一个。
    setTimeout(function () {
      var btn = document.getElementById('copyMdBtn');
      if (!btn || document.getElementById('playgroundBtn')) return;
      // 2026-12-03：仅对已配置在线体验的接口页补按钮，无配置页面不再显示无效入口
      var id = window.location.hash.slice(1);
      if (!PG_DOCS[id]) return;
      var pb = document.createElement('button');
      pb.className = 'playground-btn';
      pb.id = 'playgroundBtn';
      pb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="6 3 20 12 6 21 6 3"/></svg>在线体验';
      pb.onclick = function () { openPlayground(id); };
      btn.parentNode.insertBefore(pb, btn);
    }, 300);
  });
})();
