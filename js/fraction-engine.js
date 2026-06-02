/**
 * Fraction Engine
 * Core logic for fraction generation, operations, and grading.
 * All local computation — zero token consumption.
 */

const FractionEngine = (() => {
  'use strict';

  // ──── GCD / LCM ────
  const gcd = (a, b) => {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) { [a, b] = [b, a % b]; }
    return a;
  };

  const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);

  // ──── Helper: list factors ────
  function listFactors(n) {
    const factors = [];
    for (let i = 1; i <= Math.abs(n); i++) {
      if (Math.abs(n) % i === 0) factors.push(i);
    }
    return factors.join('、');
  }

  // ──── Helper: list multiples up to target ────
  function listMultiples(base, upTo) {
    const multiples = [];
    for (let i = 1; i * base <= upTo; i++) {
      multiples.push(i * base);
    }
    return multiples.join('、');
  }

  // ──── Helper: short division for GCD (短除法) ────
  function getShortDivision(num1, num2) {
    let x = Math.abs(num1), y = Math.abs(num2);
    const divisors = [];
    let d = 2;
    while (d <= Math.min(x, y)) {
      if (x % d === 0 && y % d === 0) {
        divisors.push(d);
        x /= d;
        y /= d;
        d = 2;
      } else {
        d++;
      }
    }
    const gcd = divisors.reduce((p, v) => p * v, 1);
    return { divisors, gcd, finalX: x, finalY: y };
  }

  // ──── Fraction Object ────
  class Fraction {
    constructor(numerator, denominator = 1) {
      if (denominator === 0) throw new Error('Denominator cannot be zero');
      if (denominator < 0) { numerator = -numerator; denominator = -denominator; }
      this.n = numerator;
      this.d = denominator;
    }

    simplify() {
      if (this.n === 0) { this.d = 1; return this; }
      const g = gcd(Math.abs(this.n), Math.abs(this.d));
      this.n /= g;
      this.d /= g;
      if (this.d < 0) { this.n = -this.n; this.d = -this.d; }
      return this;
    }

    simplified() {
      return new Fraction(this.n, this.d).simplify();
    }

    isProper() {
      return Math.abs(this.n) < this.d;
    }

    isWhole() {
      return this.n % this.d === 0;
    }

    toMixed() {
      const abs = Math.abs(this.n);
      const whole = Math.floor(abs / this.d);
      const rem = abs % this.d;
      const sign = this.n < 0 ? -1 : 1;
      if (rem === 0) return { whole: sign * whole, numerator: 0, denominator: 1 };
      return { whole: sign * whole, numerator: rem, denominator: this.d };
    }

    toString() {
      if (this.d === 1) return `${this.n}`;
      const mixed = this.toMixed();
      if (mixed.whole !== 0 && mixed.numerator !== 0) {
        return `${mixed.whole} ${mixed.numerator}/${mixed.denominator}`;
      }
      return `${this.n}/${this.d}`;
    }

    toStringImproper() {
      if (this.d === 1) return `${this.n}`;
      return `${this.n}/${this.d}`;
    }

    toHTML() {
      if (this.d === 1) return `<span>${this.n}</span>`;
      const mixed = this.toMixed();
      if (mixed.whole !== 0 && mixed.numerator !== 0) {
        return `<span>${mixed.whole}</span> <span class="frac-display"><span class="num">${mixed.numerator}</span><span class="den">${mixed.denominator}</span></span>`;
      }
      return `<span class="frac-display"><span class="num">${this.n}</span><span class="den">${this.d}</span></span>`;
    }

    toHTMLImproper() {
      if (this.d === 1) return `<span>${this.n}</span>`;
      return `<span class="frac-display"><span class="num">${this.n}</span><span class="den">${this.d}</span></span>`;
    }

    equals(other) {
      const a = this.simplified();
      const b = (other instanceof Fraction ? other : new Fraction(other.n, other.d)).simplified();
      return a.n === b.n && a.d === b.d;
    }

    clone() {
      return new Fraction(this.n, this.d);
    }
  }

  // ──── Operations ────
  const op = {
    add(a, b) {
      const num = a.n * b.d + b.n * a.d;
      const den = a.d * b.d;
      return new Fraction(num, den).simplify();
    },
    sub(a, b) {
      const num = a.n * b.d - b.n * a.d;
      const den = a.d * b.d;
      return new Fraction(num, den).simplify();
    },
    mul(a, b) {
      return new Fraction(a.n * b.n, a.d * b.d).simplify();
    },
    div(a, b) {
      return new Fraction(a.n * b.d, a.d * b.n).simplify();
    }
  };

  // ──── Parse student input ────
  function parseInput(str) {
    if (str == null) return null;
    str = str.trim().replace(/\s+/g, ' ');
    if (!str) return null;
    const mixedMatch = str.match(/^(-?\d+)\s+(\d+)\/(\d+)$/);
    if (mixedMatch) {
      const whole = parseInt(mixedMatch[1], 10);
      const num = parseInt(mixedMatch[2], 10);
      const den = parseInt(mixedMatch[3], 10);
      if (den === 0) return null;
      const absWhole = Math.abs(whole);
      const sign = whole < 0 ? -1 : 1;
      return new Fraction(sign * (absWhole * den + num), den).simplify();
    }
    const fracMatch = str.match(/^(-?\d+)\/(\d+)$/);
    if (fracMatch) {
      const num = parseInt(fracMatch[1], 10);
      const den = parseInt(fracMatch[2], 10);
      if (den === 0) return null;
      return new Fraction(num, den).simplify();
    }
    const num = parseFloat(str);
    if (!isNaN(num) && isFinite(num)) {
      if (Number.isInteger(num)) return new Fraction(num, 1);
      const parts = str.split('.');
      const decimals = parts[1] ? parts[1].length : 0;
      const den = Math.pow(10, decimals);
      const n = Math.round(num * den);
      return new Fraction(n, den).simplify();
    }
    return null;
  }

  function parseTwoInputs(str) {
    if (str == null) return null;
    str = str.trim();
    if (!str) return null;
    let parts;
    if (str.includes(',')) {
      parts = str.split(',');
    } else if (str.includes('和')) {
      parts = str.split('和');
    } else {
      const tokens = str.split(/\s+/);
      if (tokens.length >= 2) { parts = tokens.slice(0, 2); }
      else { return null; }
    }
    if (!parts || parts.length < 2) return null;
    const f1 = parseInput(parts[0].trim());
    const f2 = parseInput(parts[1].trim());
    if (!f1 || !f2) return null;
    return [f1, f2];
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function randFraction(maxDen, maxNum, proper = true) {
    const den = randInt(2, maxDen);
    let num;
    if (proper) { num = randInt(1, Math.min(maxNum, den - 1)); }
    else { num = randInt(1, maxNum); }
    return new Fraction(num, den);
  }

  // ──── Question Generator ────
  const OPERATIONS = {
    add:              { symbol: '+', label: '加法' },
    sub:              { symbol: '−', label: '减法' },
    mul:              { symbol: '×', label: '乘法' },
    div:              { symbol: '÷', label: '除法' },
    simplify:         { symbol: '≈', label: '约分' },
    commonDen:        { symbol: '→', label: '通分' },
    improperToMixed:  { symbol: '→', label: '假→带' },
    mixedToImproper:  { symbol: '→', label: '带→假' }
  };

  const DIFFICULTY = {
    easy:   { maxDen: 6,  maxNum: 8,  label: '简单' },
    medium: { maxDen: 10, maxNum: 15, label: '中等' },
    hard:   { maxDen: 15, maxNum: 25, label: '困难' }
  };

  function generateQuestion(type, difficulty = 'medium') {
    const cfg = DIFFICULTY[difficulty] || DIFFICULTY.medium;
    const { maxDen, maxNum } = cfg;

    let a, b, answer, steps = [], answerImproper = false;
    const MAX_LOOP = 30;

    switch (type) {

      /* ======= 加法 ======= */
      case 'add': {
        if (difficulty === 'easy') {
          const den = randInt(3, maxDen);
          const maxN = Math.min(maxNum, den - 1);
          let aOk, bOk, tries = 0;
          do { aOk = randInt(1, maxN); bOk = randInt(1, maxN); tries++; }
          while (aOk + bOk >= den && tries < MAX_LOOP);
          if (aOk + bOk >= den) { aOk = 1; bOk = 1; }
          a = new Fraction(aOk, den);
          b = new Fraction(bOk, den);
          answer = op.add(a, b);
          const s = aOk + bOk;
          steps = [
            `① 看分母→ 两个分数分母相同，都是 ${den}，分母不变`,
            `② 分子相加→ ${aOk} + ${bOk} = ${s}`,
            `③ 写出结果→ ${s}/${den}`,
            answer.n === s && answer.d === den
              ? `④ ${s}和${den}没有公因数，已是最简→ ${answer.toString()}`
              : `④ 约分→ 最大公因数 ${gcd(s,den)}，（${s}÷${gcd(s,den)}）/（${den}÷${gcd(s,den)}）`,
            `✅ 答案：${answer.toString()}`
          ];
        } else {
          a = randFraction(maxDen, maxNum);
          b = randFraction(maxDen, maxNum);
          answer = op.add(a, b);
          const cd = lcm(a.d, b.d);
          if (cd === a.d && cd === b.d) {
            const s = a.n + b.n;
            steps = [
              `① 分母相同（${a.d}），分母不变`,
              `② 分子相加→ ${a.n} + ${b.n} = ${s}`,
              `③ 结果→ ${s}/${a.d}`,
              s === answer.n && a.d === answer.d
                ? `④ 已是最简→ ${answer.toString()}`
                : `④ 约分→ 最大公因数 ${gcd(s,a.d)}，（${s}÷${gcd(s,a.d)}）/（${a.d}÷${gcd(s,a.d)}），得${answer.toString()}`,
              `✅ 答案：${answer.toString()}`
            ];
          } else {
            const a2 = new Fraction(a.n * (cd / a.d), cd);
            const b2 = new Fraction(b.n * (cd / b.d), cd);
            const s = a2.n + b2.n;
            const g = gcd(s, cd);
            steps = [
              `① 找公分母→ ${a.d}和${b.d}的最小公倍数 = ${cd}`,
              `② 通分①→ ${a.n}/${a.d} = ${a.n}×${cd/a.d}/${a.d}×${cd/a.d} = ${a2.n}/${cd}`,
              `③ 通分②→ ${b.n}/${b.d} = ${b.n}×${cd/b.d}/${b.d}×${cd/b.d} = ${b2.n}/${cd}`,
              `④ 分子相加→ ${a2.n} + ${b2.n} = ${s}`,
              `⑤ 结果→ ${s}/${cd}`,
              g > 1
                ? `⑥ 约分→ 最大公因数 ${g}，（${s}÷${g}）/（${cd}÷${g}），得 ${s/g}/${cd/g}`
                : `⑥ 已是最简`,
              `✅ 答案：${answer.toString()}`
            ];
          }
        }
        break;
      }

      /* ======= 减法 ======= */
      case 'sub': {
        if (difficulty === 'easy') {
          const den = randInt(3, maxDen);
          const max = Math.min(maxNum, den - 1);
          const n1 = randInt(2, max);
          const n2 = randInt(1, Math.min(n1 - 1, max - 1));
          a = new Fraction(n1, den);
          b = new Fraction(n2, den);
          answer = op.sub(a, b);
          const d = n1 - n2;
          steps = [
            `① 分母相同（${den}），分母不变`,
            `② 分子相减→ ${n1} − ${n2} = ${d}`,
            `③ 结果→ ${d}/${den}`,
            d === answer.n && den === answer.d
              ? `④ 已是最简→ ${answer.toString()}`
              : `④ 约分→ 最大公因数 ${gcd(d,den)}，（${d}÷${gcd(d,den)}）/（${den}÷${gcd(d,den)}），得${answer.toString()}`,
            `✅ 答案：${answer.toString()}`
          ];
        } else {
          let tries = 0;
          do { a = randFraction(maxDen, maxNum, false); b = randFraction(maxDen, maxNum); answer = op.sub(a, b); tries++; }
          while (answer.n <= 0 && tries < 20);
          if (answer.n <= 0) { a = new Fraction(randInt(3, 8), randInt(2, 5)); b = new Fraction(randInt(1, 3), randInt(2, 5)); answer = op.sub(a, b); }
          const cd = lcm(a.d, b.d);
          const a2 = new Fraction(a.n * (cd / a.d), cd);
          const b2 = new Fraction(b.n * (cd / b.d), cd);
          const d = a2.n - b2.n;
          const g = gcd(Math.abs(d), cd);
          steps = [
            `① 找公分母→ ${a.d}和${b.d}的最小公倍数 = ${cd}`,
            `② 通分①→ ${a.n}/${a.d} = ${a2.n}/${cd}`,
            `③ 通分②→ ${b.n}/${b.d} = ${b2.n}/${cd}`,
            `④ 分子相减→ ${a2.n} − ${b2.n} = ${d}`,
            `⑤ 结果→ ${d}/${cd}`,
            g > 1 ? `⑥ 约分→ 最大公因数 ${g}，（${d}÷${g}）/（${cd}÷${g}），得 ${d/g}/${cd/g}` : `⑥ 已是最简`,
            `✅ 答案：${answer.toString()}`
          ];
        }
        break;
      }

      /* ======= 乘法 ======= */
      case 'mul': {
        if (difficulty === 'easy') { a = new Fraction(randInt(1, 3), randInt(2, 5)); b = new Fraction(randInt(1, 3), randInt(2, 5)); }
        else { a = randFraction(maxDen, maxNum); b = randFraction(maxDen, maxNum); }
        answer = op.mul(a, b);
        const np = a.n * b.n, dp = a.d * b.d, g = gcd(Math.abs(np), Math.abs(dp));
        steps = [
          `① 分子相乘→ ${a.n} × ${b.n} = ${np}`,
          `② 分母相乘→ ${a.d} × ${b.d} = ${dp}`,
          `③ 结果→ ${np}/${dp}`,
          g > 1 ? `④ 约分→ 最大公因数 ${g}，（${np}÷${g}）/（${dp}÷${g}），得 ${np/g}/${dp/g}` : `④ 已是最简`,
          `✅ 答案：${answer.toString()}`
        ];
        break;
      }

      /* ======= 除法 ======= */
      case 'div': {
        if (difficulty === 'easy') { a = new Fraction(randInt(1, 3), randInt(2, 5)); b = new Fraction(1, randInt(2, 5)); }
        else { a = randFraction(maxDen, maxNum); b = randFraction(maxDen, maxNum); if (b.n === 0) b = new Fraction(1, randInt(2, maxDen)); }
        answer = op.div(a, b);
        const np = a.n * b.d, dp = a.d * b.n, g = gcd(Math.abs(np), Math.abs(dp));
        steps = [
          `① 除法变乘法→ 除以分数 = 乘以倒数`,
          `② 取倒数→ ${a.n}/${a.d} ÷ ${b.n}/${b.d} = ${a.n}/${a.d} × ${b.d}/${b.n}`,
          `③ 分子相乘→ ${a.n} × ${b.d} = ${np}`,
          `④ 分母相乘→ ${a.d} × ${b.n} = ${dp}`,
          `⑤ 结果→ ${np}/${dp}`,
          g > 1 ? `⑥ 约分→ 最大公因数 ${g}，（${np}÷${g}）/（${dp}÷${g}），得 ${np/g}/${dp/g}` : `⑥ 已是最简`,
          `✅ 答案：${answer.toString()}`
        ];
        break;
      }

      /* ======= 约分 ======= */
      case 'simplify': {
        const baseNum = randInt(1, Math.min(maxNum, 8));
        const baseDen = randInt(Math.max(2, baseNum + 1), Math.min(maxDen, 12));
        const factor = randInt(2, Math.min(5, Math.floor(Math.min(maxDen, 15) / baseDen)));
        a = factor < 2 ? new Fraction(4, 8) : new Fraction(baseNum * factor, baseDen * factor);
        answer = a.simplified();
        const g = gcd(a.n, a.d);
        if (g > 1) {
          const sd = getShortDivision(a.n, a.d);
          // Build short division visual lines
          const divLines = [];
          let cx = a.n, cy = a.d;
          for (const div of sd.divisors) {
            divLines.push(`  ÷ ${div}  ${cx}  ${cy}`);
            cx /= div;
            cy /= div;
          }
          divLines.push(`        ${cx}  ${cy}`);
          steps = [
            `① 用短除法求 ${a.n} 和 ${a.d} 的最大公因数：`,
            ...divLines,
            `② 最大公因数 = ${sd.divisors.join(' × ')} = ${g}`,
            `③ 约分→ （${a.n}÷${g}）/（${a.d}÷${g}）= ${a.n/g}/${a.d/g}`,
            `✅ 答案：${answer.toString()}`
          ];
        } else {
          steps = [
            `① 短除法找公因数→ 没有公共质因数`,
            `② 最大公因数 = 1，分子分母互质，已是最简`,
            `✅ 答案：${answer.toString()}`
          ];
        }
        break;
      }

      /* ======= 通分 ======= */
      case 'commonDen': {
        const d1 = randInt(2, Math.min(maxDen, 8));
        let d2 = randInt(2, Math.min(maxDen, 8));
        while (d2 === d1) d2 = randInt(2, Math.min(maxDen, 8));
        const n1 = randInt(1, Math.min(maxNum, d1 - 1));
        const n2 = randInt(1, Math.min(maxNum, d2 - 1));
        const f1 = new Fraction(n1, d1);
        const f2 = new Fraction(n2, d2);
        const l = lcm(d1, d2);
        const r1 = new Fraction(n1 * (l / d1), l);
        const r2 = new Fraction(n2 * (l / d2), l);
        steps = [
          `① 求公分母→ ${d1}和${d2}的最小公倍数（LCM）`,
          `② ${d1}的倍数→ ${listMultiples(d1, l)}`,
          `③ ${d2}的倍数→ ${listMultiples(d2, l)}`,
          `④ 最小公倍数 = ${l}`,
          `⑤ 通分①→ ${n1}/${d1} = ${n1}×${l/d1}/${d1}×${l/d1} = ${r1.n}/${r1.d}`,
          `⑥ 通分②→ ${n2}/${d2} = ${n2}×${l/d2}/${d2}×${l/d2} = ${r2.n}/${r2.d}`,
          `✅ 结果：${r1.toString()} 和 ${r2.toString()}（分母${l}）`
        ];
        const displayHTML =
          `<span class="frac-display"><span class="num">${n1}</span><span class="den">${d1}</span></span>` +
          ` 和 ` +
          `<span class="frac-display"><span class="num">${n2}</span><span class="den">${d2}</span></span> 通分→ ?`;
        return {
          question: `通分：${f1.toString()} 和 ${f2.toString()}`,
          displayHTML, answer: [r1, r2],
          _answerDisplay: `${r1.toString()} 和 ${r2.toString()}`,
          operands: [f1, f2], steps, type: 'commonDen', answerType: 'pair'
        };
      }

      /* ======= 假→带 ======= */
      case 'improperToMixed': {
        let whole, num, den;
        let tries = 0;
        do {
          whole = randInt(2, 5); num = randInt(1, 6); den = randInt(2, 6);
          a = new Fraction(whole * den + num, den).simplify();
          tries++;
        } while (a.isWhole() && tries < 20);
        answer = a.clone();
        const m = a.toMixed();
        steps = [
          `① 分子÷分母→ ${a.n} ÷ ${a.d}`,
          `② ${a.n} ÷ ${a.d} = ${m.whole} … ${m.numerator}`,
          `③ 商 ${m.whole} → 整数部分`,
          `④ 余数 ${m.numerator} + 分母 ${m.denominator} → 分数部分`,
          `⑤ 写出→ ${m.whole} ${m.numerator}/${m.denominator}`,
          `✅ 答案：${answer.toString()}`
        ];
        break;
      }

      /* ======= 带→假 ======= */
      case 'mixedToImproper': {
        let whole, num, den;
        let tries = 0;
        do {
          whole = randInt(2, 5); num = randInt(1, 6); den = randInt(2, 6);
          answer = new Fraction(whole * den + num, den).simplify();
          tries++;
        } while (answer.isWhole() && tries < 20);
        a = answer.clone();
        answerImproper = true;
        const m = a.toMixed();
        steps = [
          `① 公式→ 整数×分母+分子 做分子，分母不变`,
          `② ${m.whole} ${m.numerator}/${m.denominator} = (${m.whole}×${m.denominator} + ${m.numerator}) / ${m.denominator}`,
          `③ 整数×分母→ ${m.whole} × ${m.denominator} = ${m.whole * m.denominator}`,
          `④ 加分子→ ${m.whole * m.denominator} + ${m.numerator} = ${answer.n}`,
          `⑤ 分母不变→ ${answer.n}/${answer.d}`,
          `✅ 答案：${answer.n}/${answer.d}`
        ];
        break;
      }

      default: {
        a = new Fraction(randInt(1, 3), randInt(2, 5));
        b = new Fraction(randInt(1, 3), randInt(2, 5));
        answer = op.add(a, b);
        steps = [`✅ ${answer.toString()}`];
        type = 'add';
      }
    }

    // ──── Build display HTML ────
    let displayHTML, questionText;

    switch (type) {
      case 'simplify':
        displayHTML = `约分：${a.toHTMLImproper()}`;
        questionText = `约分：${a.toString()} = ?`;
        break;
      case 'improperToMixed':
        displayHTML = `${a.toHTMLImproper()} = ?（化为带分数）`;
        questionText = `将 ${a.toStringImproper()} 化为带分数`;
        break;
      case 'mixedToImproper': {
        const mixed = answer.toMixed();
        displayHTML = `${mixed.whole} <span class="frac-display"><span class="num">${mixed.numerator}</span><span class="den">${mixed.denominator}</span></span> = ?（化为假分数）`;
        questionText = `将 ${answer.toString()} 化为假分数`;
        break;
      }
      default: {
        const symbol = OPERATIONS[type]?.symbol || '+';
        displayHTML = `${a.toHTML()} ${symbol} ${b.toHTML()} = ?`;
        questionText = `${a.toString()} ${symbol} ${b.toString()} = ?`;
      }
    }

    return { question: questionText, displayHTML, answer, answerImproper, operands: [a, b].filter(Boolean), steps, type };
  }

  function generateQuestions(count, types, difficulty = 'medium') {
    const typeList = Array.isArray(types) ? types : [types];
    const questions = [];
    for (let i = 0; i < count; i++) {
      const t = typeList[Math.floor(Math.random() * typeList.length)];
      questions.push(generateQuestion(t, difficulty));
    }
    return questions;
  }

  function gradeAnswer(studentInput, correctAnswer, improperDisplay = false) {
    const parsed = parseInput(studentInput);
    if (!parsed) {
      return { correct: false, parsed: null, displayAnswer: improperDisplay ? correctAnswer.toStringImproper() : correctAnswer.toString() };
    }
    const correct = parsed.equals(correctAnswer);
    return { correct, parsed, displayAnswer: improperDisplay ? correctAnswer.toStringImproper() : correctAnswer.toString() };
  }

  function gradeCommonDenAnswer(studentInput, correctAnswers) {
    const parsed = parseTwoInputs(studentInput);
    if (!parsed || parsed.length < 2) {
      return { correct: false, parsed: null, displayAnswer: correctAnswers[0].toString() + ' 和 ' + correctAnswers[1].toString() };
    }
    const c1 = parsed[0].equals(correctAnswers[0]), c2 = parsed[1].equals(correctAnswers[1]);
    const c1s = parsed[0].equals(correctAnswers[1]), c2s = parsed[1].equals(correctAnswers[0]);
    return { correct: (c1 && c2) || (c1s && c2s), parsed, displayAnswer: correctAnswers[0].toString() + ' 和 ' + correctAnswers[1].toString() };
  }

  function typeLabel(type) { return OPERATIONS[type]?.label || type; }
  function typeSymbol(type) { return OPERATIONS[type]?.symbol || '?'; }

  return { Fraction, parseInput, parseTwoInputs, generateQuestion, generateQuestions, gradeAnswer, gradeCommonDenAnswer, typeLabel, typeSymbol, OPERATIONS, DIFFICULTY, gcd, lcm, op, listFactors, listMultiples, getShortDivision };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = FractionEngine; }
