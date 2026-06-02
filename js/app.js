/**
 * Application Controller
 * Manages navigation, practice/quiz flow, camera, history, and settings.
 */

(function () {
  'use strict';

  // ──── State ────
  const state = {
    currentPage: 'home',
    mode: null,                 // 'practice' | 'quiz'

    // Practice
    practiceQuestions: [],
    practiceIndex: 0,
    practiceCorrect: 0,
    practiceAnswered: false,
    practiceMode: 'add',
    practiceDifficulty: 'medium',
    practiceCount: 10,

    // Quiz
    quizQuestions: [],
    quizIndex: 0,
    quizCorrect: 0,
    quizAnswered: false,
    quizAnswers: [],
    quizTotal: 10,
    quizTypes: ['add', 'sub', 'mul', 'div'],
    quizDifficulty: 'medium',

    // Camera
    cameraStream: null,
    cameraMode: null,           // 'practice' | 'quiz'
    cameraCapturedImage: null,
    cameraRecognized: null,
    cameraResolve: null,

    // History
    historyRecords: [],
    historyFilter: 'all',

    // Stats
    totalQuestions: 0,
    totalCorrect: 0,

    // Security
    settingsUnlocked: false
  };

  // ──── DOM References ────
  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => document.querySelectorAll(sel);

  // ──── App Object (exposed globally as `app`) ────
  const app = {
    // =====================================================
    // NAVIGATION
    // =====================================================
    navigate(page) {
      // 设置页需要密码验证
      if (page === 'settings' && !state.settingsUnlocked) {
        this.openSettingsPassword();
        return;
      }
      // Reset unlock when leaving settings
      if (page !== 'settings') {
        state.settingsUnlocked = false;
      }

      // Hide all pages
      $$('.page').forEach(p => p.classList.remove('active'));
      // Show target
      const target = $(`page-${page}`);
      if (target) {
        target.classList.add('active');
        state.currentPage = page;
        window.scrollTo(0, 0);
      }
      // Page-specific init
      if (page === 'history') this.renderHistory();
      if (page === 'settings') this.loadSettingsUI();
    },

    // =====================================================
    // HELPERS
    // =====================================================
    showToast(msg, type = '') {
      const toast = $('toast');
      toast.textContent = msg;
      toast.className = `toast ${type}`;
      toast.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => toast.classList.add('hidden'), 2500);
    },

    showLoading(text = '处理中...') {
      $('loading-text').textContent = text;
      $('loading-overlay').classList.remove('hidden');
    },

    hideLoading() {
      $('loading-overlay').classList.add('hidden');
    },

    // Option card selection
    initOptionCards(containerId, multi = false, linkedGroup = null) {
      const container = $(containerId);
      if (!container) return;
      container.addEventListener('click', (e) => {
        const card = e.target.closest('.option-card');
        if (!card) return;
        if (multi) {
          card.classList.toggle('selected');
          const cb = card.querySelector('input[type="checkbox"]');
          if (cb) cb.checked = card.classList.contains('selected');
        } else {
          container.querySelectorAll('.option-card').forEach(c => c.classList.remove('selected'));
          card.classList.add('selected');
          const rb = card.querySelector('input[type="radio"]');
          if (rb) rb.checked = true;
          // Clear linked group (same radio name across containers)
          if (linkedGroup) {
            const linked = $(linkedGroup);
            if (linked) {
              linked.querySelectorAll('.option-card').forEach(c => c.classList.remove('selected'));
            }
          }
        }
      });
    },

    getSelectedValue(containerId) {
      const sel = $(containerId)?.querySelector('.option-card.selected input');
      return sel ? sel.value : null;
    },

    getSelectedValues(containerId) {
      return Array.from($(containerId)?.querySelectorAll('.option-card.selected input') || [])
        .map(inp => inp.value);
    },

    // Render fraction display with proper formatting
    renderFraction(containerId, html) {
      $(containerId).innerHTML = html;
    },

    // Convert fraction text like "3/4" or "1 2/3" to HTML with fraction bars
    formatFrac(text) {
      if (!text) return '';
      if (text.includes(' 和 ')) {
        return text.split(' 和 ').map(t => this.formatFrac(t)).join('<span style="margin:0 6px;">和</span>');
      }
      const m = text.match(/^(-?\d+)\s+(\d+)\/(\d+)$/);
      if (m) return `${m[1]}&nbsp;<span class="frac-display"><span class="num">${m[2]}</span><span class="den">${m[3]}</span></span>`;
      const f = text.match(/^(-?\d+)\/(\d+)$/);
      if (f) return `<span class="frac-display"><span class="num">${f[1]}</span><span class="den">${f[2]}</span></span>`;
      return text;
    },

    // Replace inline fraction patterns within a larger string
    formatFracInline(text) {
      if (!text) return '';
      let r = text.replace(/(\d+)\s+(\d+)\/(\d+)/g, (_, w, n, d) =>
        `${w}&nbsp;<span class="frac-display"><span class="num">${n}</span><span class="den">${d}</span></span>`
      );
      r = r.replace(/(\d+)\/(\d+)/g, (_, n, d) =>
        `<span class="frac-display"><span class="num">${n}</span><span class="den">${d}</span></span>`
      );
      return r;
    },

    // =====================================================
    // PRACTICE MODE
    // =====================================================
    startPractice() {
      // Find selected type across both practice groups (they share name="p-type")
      const selectedType = document.querySelector('input[name="p-type"]:checked');
      state.practiceMode = selectedType ? selectedType.value : 'add';
      state.practiceDifficulty = this.getSelectedValue('practice-difficulty') || 'medium';
      state.practiceCount = parseInt(this.getSelectedValue('practice-count') || '10', 10);

      state.practiceQuestions = FractionEngine.generateQuestions(
        state.practiceCount,
        state.practiceMode,
        state.practiceDifficulty
      );
      state.practiceIndex = 0;
      state.practiceCorrect = 0;
      state.practiceAnswered = false;

      this.navigate('practice');
      this.renderPracticeQuestion();
      this.updatePracticeStats();
    },

    renderPracticeQuestion() {
      const q = state.practiceQuestions[state.practiceIndex];
      if (!q) return;

      $('p-q-index').textContent = state.practiceIndex + 1;

      // Set proper question text based on type
      const transformTypes = ['simplify', 'commonDen', 'improperToMixed', 'mixedToImproper'];
      if (transformTypes.includes(q.type)) {
        $('p-question-text').textContent = `${FractionEngine.typeSymbol(q.type)} ${FractionEngine.typeLabel(q.type)}训练：`;
      } else {
        $('p-question-text').textContent = `计算${FractionEngine.typeLabel(q.type)}：`;
      }
      this.renderFraction('p-question-display', q.displayHTML);

      // Update placeholder for commonDen (通分)
      const input = $('p-answer-input');
      if (q.type === 'commonDen') {
        input.placeholder = '例: 4/12,3/12 或 4/12 和 3/12';
      } else {
        input.placeholder = '例: 3/4 或 1 2/3';
      }

      // Reset input and feedback
      input.value = '';
      input.disabled = false;
      $('p-feedback').classList.add('hidden');
      $('p-hint-box').classList.add('hidden');
      $('practice-frac-panel').classList.add('hidden');
      $('p-answer-preview').innerHTML = '';
      $('p-next-btn').classList.add('hidden');
      state.practiceAnswered = false;
      input.focus();
      // Clear preview on manual input
      input.oninput = () => { $('p-answer-preview').innerHTML = ''; };
    },

    updatePracticeStats() {
      $('practice-progress').textContent = `${state.practiceIndex + 1}/${state.practiceQuestions.length}`;
      $('practice-score').textContent = state.practiceCorrect;
    },

    async submitPracticeAnswer() {
      if (state.practiceAnswered) return;
      const input = $('p-answer-input').value.trim();
      if (!input) {
        this.showToast('请输入答案', 'error');
        return;
      }

      const q = state.practiceQuestions[state.practiceIndex];
      let result;

      // 通分题需要特殊处理（双答案）
      if (q.type === 'commonDen') {
        result = FractionEngine.gradeCommonDenAnswer(input, q.answer);
      } else {
        const improperDisplay = q.type === 'mixedToImproper';
        result = FractionEngine.gradeAnswer(input, q.answer, improperDisplay);
      }

      state.practiceAnswered = true;
      $('p-answer-input').disabled = true;

      // Track stats
      state.totalQuestions++;
      if (result.correct) {
        state.practiceCorrect++;
        state.totalCorrect++;
      }

      this.updatePracticeStats();
      this.showFeedback('p-feedback', result, q);
      $('p-next-btn').classList.remove('hidden');

      // Save progress
      this.saveProgress();
    },

    async getPracticeHint() {
      if (state.practiceAnswered) {
        this.showToast('本题已作答，翻看下方步骤回顾吧', '');
        return;
      }

      const q = state.practiceQuestions[state.practiceIndex];
      $('p-hint-box').classList.remove('hidden');

      // Always show detailed local steps (zero token cost, most detailed)
      $('p-hint-content').innerHTML = q.steps.map(line =>
        `<div class="step">${app.formatFracInline(line)}</div>`
      ).join('');
    },

    nextPracticeQuestion() {
      state.practiceIndex++;
      if (state.practiceIndex >= state.practiceQuestions.length) {
        this.endPractice(true);
        return;
      }
      this.renderPracticeQuestion();
      this.updatePracticeStats();
    },

    skipPracticeQuestion() {
      if (state.practiceAnswered) {
        this.nextPracticeQuestion();
        return;
      }
      // Mark as skipped
      const q = state.practiceQuestions[state.practiceIndex];
      let displayAnswer;
      if (q.type === 'commonDen') {
        displayAnswer = q._answerDisplay || (q.answer[0].toString() + ' 和 ' + q.answer[1].toString());
      } else {
        displayAnswer = q.type === 'mixedToImproper'
          ? q.answer.toStringImproper()
          : q.answer.toString();
      }
      state.totalQuestions++;
      state.practiceAnswered = true;
      $('p-answer-input').disabled = true;
      this.showFeedback('p-feedback', { correct: false, parsed: null, displayAnswer }, q);
      $('p-next-btn').classList.remove('hidden');
      this.updatePracticeStats();
      this.saveProgress();
    },

    endPractice(completed = false) {
      if (completed && state.practiceQuestions.length > 0) {
        const total = state.practiceQuestions.length;
        const correct = state.practiceCorrect;
        const pct = Math.round((correct / total) * 100);
        this.showToast(`🎉 练习完成！${correct}/${total} (${pct}%)`, correct === total ? 'success' : '');
      }
      this.navigate('home');
    },

    // =====================================================
    // QUIZ MODE
    // =====================================================
    startQuiz() {
      state.quizTypes = this.getSelectedValues('quiz-types');
      if (state.quizTypes.length === 0) {
        this.showToast('请至少选择一种题型', 'error');
        return;
      }
      state.quizTotal = parseInt(this.getSelectedValue('quiz-count') || '10', 10);
      state.quizDifficulty = this.getSelectedValue('quiz-difficulty') || 'medium';

      state.quizQuestions = FractionEngine.generateQuestions(
        state.quizTotal,
        state.quizTypes,
        state.quizDifficulty
      );
      state.quizIndex = 0;
      state.quizCorrect = 0;
      state.quizAnswered = false;
      state.quizAnswers = [];

      this.navigate('quiz');
      this.renderQuizQuestion();
      this.updateQuizStats();
    },

    renderQuizQuestion() {
      const q = state.quizQuestions[state.quizIndex];
      if (!q) return;

      $('q-q-index').textContent = state.quizIndex + 1;

      // Set proper question text
      const transformTypes = ['simplify', 'commonDen', 'improperToMixed', 'mixedToImproper'];
      if (transformTypes.includes(q.type)) {
        $('q-question-text').textContent = `${FractionEngine.typeSymbol(q.type)} ${FractionEngine.typeLabel(q.type)}：`;
      } else {
        $('q-question-text').textContent = `计算${FractionEngine.typeLabel(q.type)}：`;
      }
      this.renderFraction('q-question-display', q.displayHTML);

      // Update placeholder
      const input = $('q-answer-input');
      if (q.type === 'commonDen') {
        input.placeholder = '例: 4/12,3/12 或 4/12 和 3/12';
      } else {
        input.placeholder = '例: 3/4 或 1 2/3';
      }

      input.value = '';
      input.disabled = false;
      $('q-feedback').classList.add('hidden');
      $('q-hint-box').classList.add('hidden');
      $('quiz-frac-panel').classList.add('hidden');
      $('q-answer-preview').innerHTML = '';
      $('q-next-btn').classList.add('hidden');
      state.quizAnswered = false;
      input.focus();
      $('q-total').textContent = state.quizTotal;
      input.oninput = () => { $('q-answer-preview').innerHTML = ''; };
    },

    updateQuizStats() {
      $('q-score').textContent = state.quizCorrect;
    },

    async submitQuizAnswer() {
      if (state.quizAnswered) return;
      const input = $('q-answer-input').value.trim();
      if (!input) {
        this.showToast('请输入答案', 'error');
        return;
      }

      const q = state.quizQuestions[state.quizIndex];
      let result;
      if (q.type === 'commonDen') {
        result = FractionEngine.gradeCommonDenAnswer(input, q.answer);
      } else {
        const improperDisplay = q.type === 'mixedToImproper';
        result = FractionEngine.gradeAnswer(input, q.answer, improperDisplay);
      }

      state.quizAnswered = true;
      $('q-answer-input').disabled = true;

      // Track
      q.userCorrect = result.correct;
      q.userAnswerStr = input;
      state.quizAnswers.push(input);
      state.totalQuestions++;
      if (result.correct) {
        state.quizCorrect++;
        state.totalCorrect++;
      }

      this.updateQuizStats();
      this.showFeedback('q-feedback', result, q);
      $('q-next-btn').classList.remove('hidden');
      $('q-next-btn').textContent =
        state.quizIndex >= state.quizQuestions.length - 1 ? '📊 查看结果' : '下一题 →';
      this.saveProgress();
    },

    skipQuizQuestion() {
      if (state.quizAnswered) {
        this.nextQuizQuestion();
        return;
      }
      const q = state.quizQuestions[state.quizIndex];
      q.userCorrect = false;
      q.userAnswerStr = '(跳过)';
      state.quizAnswers.push('');
      state.totalQuestions++;
      state.quizAnswered = true;
      $('q-answer-input').disabled = true;
      let displayAnswer;
      if (q.type === 'commonDen') {
        displayAnswer = q._answerDisplay || (q.answer[0].toString() + ' 和 ' + q.answer[1].toString());
      } else {
        displayAnswer = q.type === 'mixedToImproper'
          ? q.answer.toStringImproper()
          : q.answer.toString();
      }
      this.showFeedback('q-feedback', { correct: false, parsed: null, displayAnswer }, q);
      $('q-next-btn').classList.remove('hidden');
      $('q-next-btn').textContent =
        state.quizIndex >= state.quizQuestions.length - 1 ? '📊 查看结果' : '下一题 →';
      this.saveProgress();
    },

    getQuizHint() {
      if (state.quizAnswered) {
        this.showToast('本题已作答，翻看下方步骤回顾吧', '');
        return;
      }
      const q = state.quizQuestions[state.quizIndex];
      $('q-hint-box').classList.remove('hidden');
      $('q-hint-content').innerHTML = q.steps.map(line =>
        `<div class="step">${app.formatFracInline(line)}</div>`
      ).join('');
    },

    // =====================================================
    // FRACTION INPUT PANEL
    // =====================================================
    toggleFractionInput(mode) {
      const panelId = mode === 'practice' ? 'practice-frac-panel' : 'quiz-frac-panel';
      const panel = $(panelId);
      if (!panel) return;
      panel.classList.toggle('hidden');
      // Focus numerator when opening
      if (!panel.classList.contains('hidden')) {
        const numId = mode === 'practice' ? 'p-frac-num' : 'q-frac-num';
        setTimeout(() => $(numId).focus(), 100);
      }
    },

    insertFraction(mode) {
      const prefix = mode === 'practice' ? 'p' : 'q';
      const whole = $(`${prefix}-frac-whole`).value.trim();
      const num = $(`${prefix}-frac-num`).value.trim();
      const den = $(`${prefix}-frac-den`).value.trim();

      if (!num || !den) {
        this.showToast('请填写分子和分母', 'error');
        return;
      }

      const denVal = parseInt(den, 10);
      if (denVal === 0) {
        this.showToast('分母不能为 0', 'error');
        return;
      }

      // Build fraction string
      let result;
      if (whole && parseInt(whole, 10) !== 0) {
        result = `${whole} ${num}/${den}`;
      } else {
        result = `${num}/${den}`;
      }

      // Insert into answer field
      const inputId = mode === 'practice' ? 'p-answer-input' : 'q-answer-input';
      $(inputId).value = result;

      // Show visual preview next to input
      const previewId = mode === 'practice' ? 'p-answer-preview' : 'q-answer-preview';
      $(previewId).innerHTML = app.formatFrac(result);

      // Close panel
      this.toggleFractionInput(mode);
      this.clearFractionInput(mode);
    },

    clearFractionInput(mode) {
      const prefix = mode === 'practice' ? 'p' : 'q';
      $(`${prefix}-frac-whole`).value = '';
      $(`${prefix}-frac-num`).value = '';
      $(`${prefix}-frac-den`).value = '';
    },

    nextQuizQuestion() {
      state.quizIndex++;
      if (state.quizIndex >= state.quizQuestions.length) {
        this.showResults();
        return;
      }
      this.renderQuizQuestion();
      this.updateQuizStats();
    },

    endQuiz() {
      if (state.quizAnswered) {
        this.showResults();
        return;
      }
      this.navigate('home');
    },

    async showResults() {
      const questions = state.quizQuestions;
      const total = questions.length;
      const correct = state.quizCorrect;
      const pct = Math.round((correct / total) * 100);

      // Summary
      $('result-score-big').textContent = `${correct}/${total}`;
      $('result-percent').textContent = `${pct}%`;

      let msg = '继续加油！💪';
      if (pct === 100) msg = '🏆 完美！你真棒！';
      else if (pct >= 80) msg = '🌟 做得很好！继续保持！';
      else if (pct >= 60) msg = '👍 不错！再练练就能更好！';
      $('result-msg').textContent = msg;

      // Question list
      const list = $('result-questions');
      list.innerHTML = questions.map((q, i) => {
        const correct = q.userCorrect;
        const statusIcon = correct ? '✅' : '❌';
        const userAns = q.userAnswerStr || '(未作答)';
        let correctAns;
        if (q.type === 'commonDen') {
          correctAns = q._answerDisplay || (q.answer[0].toString() + ' 和 ' + q.answer[1].toString());
        } else if (q.type === 'mixedToImproper') {
          correctAns = q.answer.toStringImproper();
        } else {
          correctAns = q.answer.toString();
        }
        return `
          <div class="result-question-item">
            <span class="result-q-status">${statusIcon}</span>
            <div class="result-q-text">
              <div class="q">${app.formatFracInline(q.question)}</div>
              <div class="a">你的答案：${app.formatFrac(userAns)}</div>
              ${!correct ? `<div class="ca">正确答案：${app.formatFrac(correctAns)}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');

      // Save history record
      this.addHistoryRecord({
        type: 'quiz',
        score: `${correct}/${total}`,
        percent: pct,
        total,
        correct,
        questions: questions.map((q, i) => ({
          q: q.question,
          userAnswer: q.userAnswerStr || '(未作答)',
          correctAnswer: q.answer.toString(),
          correct: q.userCorrect,
          type: q.type
        }))
      });

      // AI Analysis
      const analysisBox = $('ai-analysis');
      analysisBox.classList.add('hidden');
      if (AIService.isConfigured()) {
        try {
          this.showLoading('AI分析中...');
          const analysis = await AIService.analyzeResults(questions, state.quizAnswers);
          $('ai-analysis-content').textContent = analysis;
          analysisBox.classList.remove('hidden');
        } catch (e) {
          // Silently hide analysis
        } finally {
          this.hideLoading();
        }
      }

      this.navigate('results');
    },

    retryQuiz() {
      this.navigate('quiz-setup');
    },

    // =====================================================
    // FEEDBACK
    // =====================================================
    showFeedback(prefix, result, question) {
      const fb = $(prefix);
      const header = $(`${prefix}-header`);
      const detail = $(`${prefix}-detail`);

      fb.classList.remove('hidden');

      if (result.correct) {
        header.className = 'feedback-header correct';
        header.textContent = '✅ 正确！回答得很好！';
        detail.innerHTML = `<p>答案 ${result.parsed ? app.formatFrac(result.parsed.toString()) : ''} 正确！</p>`;
      } else {
        header.className = 'feedback-header wrong';
        header.textContent = '❌ 再想想';
        if (result.parsed) {
          detail.innerHTML = `<p>你的答案：${app.formatFrac(result.parsed.toString())}，正确答案：${app.formatFrac(result.displayAnswer)}</p>`;
        } else {
          detail.innerHTML = `<p>无法识别你的答案。<br>正确答案：${app.formatFrac(result.displayAnswer)}</p>`;
        }
      }

      // Steps (always show for wrong answers)
      if (!result.correct && question.steps) {
        const stepsEl = $(`${prefix}-steps`);
        if (stepsEl) {
          stepsEl.innerHTML = '<div style="font-weight:600;margin-bottom:6px;">📝 详细解题过程：</div>' +
            question.steps.map(line => `<div class="step">${app.formatFracInline(line)}</div>`).join('');
        }
      }
    },

    // =====================================================
    // CAMERA / PHOTO UPLOAD
    // =====================================================
    async openCamera(mode) {
      // Check if current model supports vision
      if (!AIService.supportsVision()) {
        this.showToast('📷 当前模型不支持拍照识别（DeepSeek 无视觉能力），请改用 Claude 或 GPT-4o', 'error');
        return;
      }
      if (!AIService.isConfigured()) {
        this.showToast('请先在设置中配置 AI 接口', 'error');
        return;
      }

      state.cameraMode = mode;
      state.cameraCapturedImage = null;
      state.cameraRecognized = null;

      const modal = $('camera-modal');
      modal.classList.remove('hidden');

      // Reset UI
      $('camera-canvas').classList.add('hidden');
      $('btn-retake').classList.add('hidden');
      $('btn-upload-photo').classList.add('hidden');
      $('camera-result').classList.add('hidden');
      $('btn-capture').classList.remove('hidden');
      $('camera-feed').classList.remove('hidden');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 800 }, height: { ideal: 600 } }
        });
        $('camera-feed').srcObject = stream;
        state.cameraStream = stream;
      } catch (e) {
        this.showToast('无法打开摄像头，请使用图片上传', 'error');
        state.cameraStream = null;
      }
    },

    closeCamera() {
      if (state.cameraStream) {
        state.cameraStream.getTracks().forEach(t => t.stop());
        state.cameraStream = null;
      }
      $('camera-modal').classList.add('hidden');
    },

    capturePhoto() {
      const video = $('camera-feed');
      const canvas = $('camera-canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      state.cameraCapturedImage = canvas.toDataURL('image/jpeg', 0.8);

      video.classList.add('hidden');
      canvas.classList.remove('hidden');
      $('btn-capture').classList.add('hidden');
      $('btn-retake').classList.remove('hidden');
      $('btn-upload-photo').classList.remove('hidden');
    },

    retakePhoto() {
      state.cameraCapturedImage = null;
      state.cameraRecognized = null;
      $('camera-canvas').classList.add('hidden');
      $('btn-retake').classList.add('hidden');
      $('btn-upload-photo').classList.add('hidden');
      $('camera-result').classList.add('hidden');
      $('btn-capture').classList.remove('hidden');
      $('camera-feed').classList.remove('hidden');
      $('camera-result').classList.add('hidden');
    },

    async handleFileUpload(event) {
      const file = event.target.files[0];
      if (!file) return;
      this.showLoading('处理图片中...');
      try {
        const dataUrl = await this.fileToDataUrl(file);
        state.cameraCapturedImage = dataUrl;

        // Show preview
        const canvas = $('camera-canvas');
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = dataUrl;
        });
        canvas.width = img.width;
        canvas.height = img.height;
        canvas.getContext('2d').drawImage(img, 0, 0);
        canvas.classList.remove('hidden');
        $('camera-feed').classList.add('hidden');
        $('btn-capture').classList.add('hidden');
        $('btn-retake').classList.remove('hidden');
        $('btn-upload-photo').classList.remove('hidden');
      } catch (e) {
        this.showToast('图片处理失败', 'error');
      } finally {
        this.hideLoading();
      }
      event.target.value = '';
    },

    fileToDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    },

    async uploadPhoto() {
      if (!state.cameraCapturedImage) {
        this.showToast('请先拍照或选择图片', 'error');
        return;
      }

      // Determine current question
      let questionText = '';
      if (state.cameraMode === 'practice' && state.practiceQuestions[state.practiceIndex]) {
        questionText = state.practiceQuestions[state.practiceIndex].question;
      } else if (state.cameraMode === 'quiz' && state.quizQuestions[state.quizIndex]) {
        questionText = state.quizQuestions[state.quizIndex].question;
      }

      if (!questionText) {
        this.showToast('未找到当前题目', 'error');
        return;
      }

      this.showLoading('AI识别答案中...');
      try {
        const recognized = await AIService.recognizeAnswer(state.cameraCapturedImage, questionText);
        state.cameraRecognized = recognized;
        $('camera-recognized-text').textContent = recognized;
        $('camera-result').classList.remove('hidden');
        $('btn-upload-photo').classList.add('hidden');
      } catch (e) {
        this.showToast(`识别失败：${e.message}`, 'error');
      } finally {
        this.hideLoading();
      }
    },

    confirmCameraAnswer() {
      if (state.cameraRecognized) {
        const inputField = state.cameraMode === 'practice' ? $('p-answer-input') : $('q-answer-input');
        inputField.value = state.cameraRecognized;
      }
      this.closeCamera();
    },

    rejectCameraAnswer() {
      state.cameraRecognized = null;
      $('camera-result').classList.add('hidden');
      $('btn-upload-photo').classList.remove('hidden');
    },

    // =====================================================
    // HISTORY
    // =====================================================
    loadHistory() {
      try {
        const data = localStorage.getItem('fraction-history');
        state.historyRecords = data ? JSON.parse(data) : [];
      } catch (e) {
        state.historyRecords = [];
      }
    },

    saveHistory() {
      try {
        // Keep last 50 records
        if (state.historyRecords.length > 50) {
          state.historyRecords = state.historyRecords.slice(-50);
        }
        localStorage.setItem('fraction-history', JSON.stringify(state.historyRecords));
      } catch (e) { /* ignore */ }
    },

    addHistoryRecord(record) {
      record.timestamp = new Date().toISOString();
      state.historyRecords.push(record);
      this.saveHistory();
    },

    renderHistory() {
      this.loadHistory();
      const list = $('history-list');
      const filtered = state.historyFilter === 'all'
        ? state.historyRecords
        : state.historyRecords.filter(r => r.type === state.historyFilter);

      if (filtered.length === 0) {
        list.innerHTML = '<p class="empty-state">暂无记录</p>';
        return;
      }

      list.innerHTML = filtered.reverse().map((r, i) => {
        const date = new Date(r.timestamp);
        const dateStr = `${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
        const typeLabel = r.type === 'quiz' ? '📝 测验' : '🎯 单项';
        return `
          <div class="history-item">
            <div class="h-top">
              <span>${typeLabel}</span>
              <span>${dateStr}</span>
            </div>
            <div class="h-score">${r.score}</div>
            <div class="h-detail">${r.percent}% · ${r.total}题中答对${r.correct}题</div>
          </div>
        `;
      }).join('');
    },

    filterHistory(filter) {
      state.historyFilter = filter;
      $$('.btn-filter').forEach(b => b.classList.toggle('active', b.dataset.filter === filter));
      this.renderHistory();
    },

    clearHistory() {
      if (state.historyRecords.length === 0) return;
      if (!confirm('确定要清空所有练习记录吗？')) return;
      state.historyRecords = [];
      this.saveHistory();
      this.renderHistory();
      this.showToast('记录已清空');
    },

    // =====================================================
    // PROGRESS (cumulative stats)
    // =====================================================
    loadProgress() {
      try {
        const data = localStorage.getItem('fraction-progress');
        if (data) {
          const p = JSON.parse(data);
          state.totalQuestions = p.totalQuestions || 0;
          state.totalCorrect = p.totalCorrect || 0;
        }
      } catch (e) { /* ignore */ }
    },

    saveProgress() {
      try {
        localStorage.setItem('fraction-progress', JSON.stringify({
          totalQuestions: state.totalQuestions,
          totalCorrect: state.totalCorrect
        }));
      } catch (e) { /* ignore */ }
    },

    // =====================================================
    // SETTINGS
    // =====================================================
    loadSettingsUI() {
      const settings = AIService.getSettings();
      $('setting-api-url').value = settings.apiUrl;
      $('setting-api-key').value = settings.apiKey;
      $('setting-model').value = settings.model;
      $('setting-provider').value = settings.provider;
      $('setting-terse').checked = settings.terseMode;
      $('setting-local-gen').checked = settings.useLocalGen;

      // Stats
      this.loadProgress();
      $('stat-total-questions').textContent = state.totalQuestions;
      const acc = state.totalQuestions > 0
        ? Math.round((state.totalCorrect / state.totalQuestions) * 100) + '%'
        : '0%';
      $('stat-accuracy').textContent = acc;

      // Update vision support status
      this.updateVisionBadge();
    },

    updateVisionBadge() {
      const hasVision = AIService.supportsVision();
      const model = $('setting-model').value;
      const badge = $('model-vision-badge');
      const status = $('vision-support-status');

      if (model.includes('deepseek')) {
        badge.innerHTML = '📷 DeepSeek <strong>不支持</strong>视觉识别，无法使用拍照答题功能';
        badge.style.background = '#FFF0F0';
        badge.style.border = '1px solid #FFCDD2';
        badge.style.color = '#C62828';
        status.textContent = 'DeepSeek 不支持';
      } else if (hasVision) {
        badge.innerHTML = '📷 当前模型 <strong>支持</strong>视觉识别，可以拍照答题';
        badge.style.background = '#E8F5E9';
        badge.style.border = '1px solid #A5D6A7';
        badge.style.color = '#2E7D32';
        status.textContent = '当前模型支持';
      } else {
        badge.innerHTML = '📷 当前模型可能不支持视觉识别，拍照答题可能无法使用';
        badge.style.background = '#FFF8E1';
        badge.style.border = '1px solid #FFE082';
        badge.style.color = '#F57F17';
        status.textContent = '需确认模型能力';
      }
    },

    saveSettings() {
      AIService.saveSettings({
        apiUrl: $('setting-api-url').value.trim(),
        apiKey: $('setting-api-key').value.trim(),
        model: $('setting-model').value,
        provider: $('setting-provider').value,
        terseMode: $('setting-terse').checked,
        useLocalGen: $('setting-local-gen').checked
      });
      // Clear API key from DOM after save for security
      $('setting-api-key').value = '';
      this.showToast('设置已保存 ✅', 'success');
    },

    // =====================================================
    // KEYBOARD SHORTCUTS
    // =====================================================
    setupKeyboard() {
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const page = state.currentPage;
          if (page === 'practice' && !state.practiceAnswered) {
            const input = $('p-answer-input');
            if (document.activeElement === input) {
              this.submitPracticeAnswer();
            }
          } else if (page === 'quiz' && !state.quizAnswered) {
            const input = $('q-answer-input');
            if (document.activeElement === input) {
              this.submitQuizAnswer();
            }
          } else if (page === 'home' && !$('settings-password-modal').classList.contains('hidden')) {
            this.checkSettingsPassword();
          }
        }
      });
    },

    // =====================================================
    // SETTINGS PASSWORD PROTECTION
    // =====================================================
    SETTINGS_PASSWORD: '20262026',

    openSettingsPassword() {
      $('settings-password-modal').classList.remove('hidden');
      $('settings-password-input').value = '';
      $('settings-password-error').classList.add('hidden');
      setTimeout(() => $('settings-password-input').focus(), 100);
    },

    closeSettingsPassword() {
      $('settings-password-modal').classList.add('hidden');
      $('settings-password-input').value = '';
      $('settings-password-error').classList.add('hidden');
    },

    checkSettingsPassword() {
      const input = $('settings-password-input').value.trim();
      if (!input) {
        this.showToast('请输入管理密码', 'error');
        return;
      }
      if (input === this.SETTINGS_PASSWORD) {
        state.settingsUnlocked = true;
        this.closeSettingsPassword();
        this.navigate('settings');
      } else {
        $('settings-password-error').classList.remove('hidden');
        $('settings-password-input').value = '';
        $('settings-password-input').focus();
      }
    },

    // =====================================================
    // API KEY COPY PREVENTION
    // =====================================================
    setupApiKeyProtection() {
      const keyField = $('setting-api-key');
      if (!keyField) return;
      // Prevent copy/cut/context menu
      keyField.addEventListener('copy', e => e.preventDefault());
      keyField.addEventListener('cut', e => e.preventDefault());
      keyField.addEventListener('contextmenu', e => e.preventDefault());
      // Prevent selection via keyboard shortcuts
      keyField.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'a'].includes(e.key.toLowerCase())) {
          e.preventDefault();
        }
      });
    }
  };

  // ──── Init ────
  function init() {
    // Load saved data
    app.loadHistory();
    app.loadProgress();

    // Initialize option cards (link practice-type groups sharing name="p-type")
    app.initOptionCards('practice-types', false, 'practice-transform-types');
    app.initOptionCards('practice-transform-types', false, 'practice-types');
    app.initOptionCards('practice-difficulty');
    app.initOptionCards('practice-count');
    app.initOptionCards('quiz-types', true);
    app.initOptionCards('quiz-count');
    app.initOptionCards('quiz-difficulty');

    // Keyboard shortcuts
    app.setupKeyboard();

    // API key protection
    app.setupApiKeyProtection();

    // Model/Provider change updates vision badge
    const modelSelect = $('setting-model');
    const providerSelect = $('setting-provider');
    if (modelSelect) {
      modelSelect.addEventListener('change', () => app.updateVisionBadge());
    }
    if (providerSelect) {
      providerSelect.addEventListener('change', () => app.updateVisionBadge());
    }

    // Show home page
    app.navigate('home');

    // Check AI config on startup
    if (!AIService.isConfigured()) {
      setTimeout(() => {
        app.showToast('💡 请先在设置中配置 AI 接口以获得引导和拍照识别功能', '');
      }, 1000);
    }
  }

  // Expose globally
  window.app = app;

  // Run init when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
