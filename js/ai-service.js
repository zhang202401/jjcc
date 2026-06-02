/**
 * AI Service
 * Handles API calls for guidance, photo recognition, and analysis.
 * Designed to minimize token consumption.
 */

const AIService = (() => {
  'use strict';

  // ──── Encryption (XOR + base64 — weak obfuscation, not crypto) ────
  const ENC_KEY = 'frac@2026#ai';

  function encrypt(text) {
    if (!text) return '';
    try {
      const chars = text.split('').map((c, i) =>
        String.fromCharCode(c.charCodeAt(0) ^ ENC_KEY.charCodeAt(i % ENC_KEY.length))
      ).join('');
      return btoa(encodeURIComponent(chars));
    } catch (e) { return text; }
  }

  function decrypt(encoded) {
    if (!encoded) return '';
    try {
      const chars = decodeURIComponent(atob(encoded));
      return chars.split('').map((c, i) =>
        String.fromCharCode(c.charCodeAt(0) ^ ENC_KEY.charCodeAt(i % ENC_KEY.length))
      ).join('');
    } catch (e) { return ''; }
  }

  // ──── Settings (loaded from localStorage) ────
  let config = {
    provider: 'anthropic',    // 'anthropic' | 'openai'
    apiUrl: 'https://api.anthropic.com/v1/messages',
    apiKey: '',
    model: 'claude-sonnet-4-6',
    terseMode: true,
    useLocalGen: true
  };

  function loadSettings() {
    try {
      const saved = localStorage.getItem('fraction-ai-settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Decrypt API key if present
        if (parsed.apiKey) {
          parsed.apiKey = decrypt(parsed.apiKey);
        }
        Object.assign(config, parsed);
      }
    } catch (e) { /* ignore */ }
  }

  function getSettings() {
    return { ...config };
  }

  function saveSettings(newSettings) {
    Object.assign(config, newSettings);
    try {
      // Encrypt API key before saving
      const toSave = { ...config };
      if (toSave.apiKey) {
        toSave.apiKey = encrypt(toSave.apiKey);
      }
      localStorage.setItem('fraction-ai-settings', JSON.stringify(toSave));
    } catch (e) { /* ignore */ }
  }

  // ──── Response Cache (simple in-memory LRU) ────
  const cache = new Map();
  const CACHE_MAX = 30;

  function cacheKey(prefix, input) {
    return `${prefix}:${typeof input === 'string' ? input.substring(0, 100) : JSON.stringify(input)}`;
  }

  function getCached(key) {
    const val = cache.get(key);
    if (val) {
      // Move to end (most recently used)
      cache.delete(key);
      cache.set(key, val);
      return val;
    }
    return null;
  }

  function setCache(key, value) {
    if (cache.size >= CACHE_MAX) {
      // Delete oldest (first inserted)
      const firstKey = cache.keys().next().value;
      cache.delete(firstKey);
    }
    cache.set(key, value);
  }

  // ──── Compress image for upload ────
  function compressImage(base64Data, maxWidth = 800, quality = 0.7) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxWidth) {
          h = h * maxWidth / w;
          w = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed);
      };
      img.onerror = () => resolve(base64Data);
      img.src = base64Data;
    });
  }

  // ──── Check if current model supports vision ────
  function supportsVision() {
    loadSettings();
    const model = config.model.toLowerCase();
    const provider = config.provider.toLowerCase();

    // DeepSeek models do NOT support vision
    if (model.includes('deepseek')) return false;

    // Claude models all support vision
    if (provider === 'anthropic') return true;

    // OpenAI: 4o and 4o-mini support vision, older models may not
    if (provider === 'openai' || provider === 'openai-compatible') {
      if (model.includes('gpt-4o') || model.includes('gpt-4.1')) return true;
      // For unknown OpenAI-compatible models, assume vision is possible
      // (user would know their model's capabilities)
      return true;
    }

    // Default: assume no vision
    return false;
  }

  // ──── API Call ────
  // Tries Netlify function first, falls back to direct API
  async function callAI(messages, systemPrompt, opts = {}) {
    const {
      maxTokens = 300,
      temperature = 0.3,
      model = config.model,
      provider = config.provider,
      stream = false
    } = opts;

    loadSettings();

    // Determine API URL and key
    let apiUrl = config.apiUrl;
    let apiKey = config.apiKey;
    let useProxy = false;

    // Try proxy first (Netlify function)
    const proxyUrl = '/api/ai-proxy';
    try {
      const proxyTest = await fetch(proxyUrl, { method: 'HEAD' }).catch(() => null);
      if (proxyTest && proxyTest.ok !== false) useProxy = true;
    } catch (e) { /* proxy not available */ }

    // Build request
    let requestBody, requestHeaders;

    if (provider === 'anthropic') {
      requestBody = {
        model,
        max_tokens: maxTokens,
        temperature,
        system: systemPrompt,
        messages
      };
      requestHeaders = {
        'Content-Type': 'application/json',
        ...(useProxy ? {} : { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' })
      };
    } else {
      // OpenAI-compatible format
      const fullMessages = systemPrompt
        ? [{ role: 'system', content: systemPrompt }, ...messages]
        : messages;
      requestBody = {
        model,
        max_tokens: maxTokens,
        temperature,
        messages: fullMessages
      };
      requestHeaders = {
        'Content-Type': 'application/json',
        ...(useProxy ? {} : { 'Authorization': `Bearer ${apiKey}` })
      };
    }

    // Send request
    let response;
    if (useProxy) {
      response = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          apiKey: config.apiKey || '',  // Pass key through proxy if user set it
          requestBody
        })
      });
    } else {
      response = await fetch(apiUrl, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(requestBody)
      });
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`API error (${response.status}): ${errText.substring(0, 200)}`);
    }

    const data = await response.json();

    // Extract text from response based on provider format
    let text = '';
    if (provider === 'anthropic') {
      text = data.content?.map(c => c.text).filter(Boolean).join('') || '';
    } else {
      text = data.choices?.[0]?.message?.content || '';
    }

    return text.trim();
  }

  // ──── Get Guidance / Hint ────
  // This is the main token-consumer. Prompts are kept VERY short.
  async function getHint(questionText, operands, steps, studentAnswer) {
    loadSettings();
    const terse = config.terseMode;

    // Check cache
    const cacheInput = `${questionText}|${studentAnswer || 'none'}|${terse}`;
    const cKey = cacheKey('hint', cacheInput);
    const cached = getCached(cKey);
    if (cached) return cached;

    const systemPrompt = terse
      ? `你是小学数学老师。用简短几步引导学生自己算出分数题答案。只给思路不给最终答案。用中文，每步不超过20字。最多4步。`
      : `你是耐心的五年级数学老师。引导学生一步步计算分数题。不要直接给答案，而是给提示和方法。用中文。`;

    const userMsg = studentAnswer
      ? `题目：${questionText}\n我的答案：${studentAnswer}\n请给引导提示帮助我检查是否正确。`
      : `题目：${questionText}\n请给解题提示。`;

    try {
      const hint = await callAI(
        [{ role: 'user', content: userMsg }],
        systemPrompt,
        { maxTokens: terse ? 200 : 400, temperature: 0.3 }
      );
      setCache(cKey, hint);
      return hint;
    } catch (e) {
      // Fallback: provide a pre-built hint from the steps
      return formatFallbackHint(steps);
    }
  }

  function formatFallbackHint(steps) {
    if (!steps || steps.length === 0) return '💡 试试通分后再计算，注意约分化简。';
    return steps.map((s, i) => `第${i + 1}步：${s}`).join('\n');
  }

  // ──── Photo Recognition ────
  async function recognizeAnswer(imageDataUrl, questionText) {
    loadSettings();

    const cacheInput = `${questionText}|${imageDataUrl.substring(0, 50)}`;
    const cKey = cacheKey('photo', cacheInput);
    const cached = getCached(cKey);
    if (cached) return cached;

    // Compress to reduce tokens
    const compressed = await compressImage(imageDataUrl, 600, 0.6);

    const systemPrompt = `你是一个数学作业批改助手。图片中是学生手写的分数运算答案。你只需要提取出答案的数字，以 "a/b"或整数格式返回，不要多余文字。如果是带分数用 "a b/c" 格式。`;

    let userContent;
    if (config.provider === 'anthropic') {
      userContent = [
        { type: 'text', text: `识别图片中这道题的答案：${questionText}\n返回答案数字：` },
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: compressed.split(',')[1] || compressed } }
      ];
    } else {
      // OpenAI format
      userContent = [
        { type: 'text', text: `识别图片中这道题的答案：${questionText}\n返回答案数字：` },
        { type: 'image_url', image_url: { url: compressed, detail: 'low' } }
      ];
    }

    try {
      const result = await callAI(
        [{ role: 'user', content: userContent }],
        systemPrompt,
        { maxTokens: 50, temperature: 0 }
      );
      // Clean up result - extract just the fraction
      const cleaned = result.replace(/[≈=]/g, '').replace(/[答案：:]/g, '').trim();
      setCache(cKey, cleaned);
      return cleaned;
    } catch (e) {
      throw new Error(`拍照识别失败：${e.message}`);
    }
  }

  // ──── Quiz Analysis ────
  async function analyzeResults(questions, userAnswers) {
    loadSettings();

    const wrongOnes = questions
      .map((q, i) => ({
        index: i + 1,
        question: q.question,
        correctAnswer: q.answer.toString(),
        userAnswer: userAnswers[i] || '未作答',
        correct: q.userCorrect
      }))
      .filter(q => !q.correct);

    if (wrongOnes.length === 0) {
      return '🎉 全部正确！你已经很好地掌握了分数运算。继续加油！';
    }

    const total = questions.length;
    const correct = total - wrongOnes.length;
    const pct = Math.round((correct / total) * 100);

    const systemPrompt = config.terseMode
      ? `你是小学数学老师。根据错题数据给出简短学习建议（50字内）。用中文。`
      : `你是小学数学老师。分析学生的错题给出针对性建议。用中文，100字内。`;

    const wrongSummary = wrongOnes
      .map(w => `第${w.index}题：${w.question} 正确答案=${w.correctAnswer} 你的答案=${w.userAnswer}`)
      .join('\n');

    const prompt = `得分${correct}/${total}（${pct}%）。错误：\n${wrongSummary}\n\n请给学习建议。`;

    try {
      const analysis = await callAI(
        [{ role: 'user', content: prompt }],
        systemPrompt,
        { maxTokens: config.terseMode ? 150 : 300, temperature: 0.3 }
      );
      return analysis;
    } catch (e) {
      // Fallback analysis
      const weakTypes = [...new Set(wrongOnes.map(w => {
        const q = questions[w.index - 1];
        return FractionEngine.typeLabel(q.type);
      }))];
      return `你答对了 ${correct}/${total} 题（${pct}%）。${
        weakTypes.length > 0
          ? `建议加强 ${weakTypes.join('、')} 的练习。`
          : '建议多做练习巩固。'
      } 错题已记录，可以查看练习记录重新练习。`;
    }
  }

  // ──── Check if AI is configured ────
  function isConfigured() {
    loadSettings();
    return !!(config.apiUrl && config.apiKey);
  }

  // ──── Initialize ────
  loadSettings();

  // ──── Public API ────
  return {
    getHint,
    recognizeAnswer,
    analyzeResults,
    isConfigured,
    getSettings,
    saveSettings,
    loadSettings,
    encrypt,
    decrypt,
    supportsVision
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AIService;
}
