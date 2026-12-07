class TimelineChart {
  constructor(canvas, tooltip) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.tooltip = tooltip;
    this.data = [];
    this.names = { a: "User A", b: "User B" };
    this.mode = "smooth";
    this.series = { total: true, userA: true, userB: true };

    // Состояния для плавных анимаций
    this.morphProgress = 1; // 1 = smooth, 0 = linear
    this.targetMorph = 1;
    this.seriesAlpha = { total: 1, userA: 1, userB: 1 };
    this.targetAlpha = { total: 1, userA: 1, userB: 1 };
    this.currentMaxVal = 10;
    this.targetMaxVal = 10;
    this.animFrame = null;
    this.lastTime = 0;

    this.points = [];
    this.hoverIndex = -1;
    this.pad = { top: 24, right: 22, bottom: 30, left: 48 };
    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener("resize", () => this.render());
    this.canvas.addEventListener("mousemove", (e) => {
      if (!this.points.length) return;
      const rect = this.canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      let closest = -1;
      let minDist = Infinity;
      for (let i = 0; i < this.points.length; i++) {
        const dist = Math.abs(this.points[i].x - mouseX);
        if (dist < minDist) {
          minDist = dist;
          closest = i;
        }
      }
      if (closest !== -1 && minDist < 40) {
        this.hoverIndex = closest;
        this.render();
        this.showTooltip(this.points[closest], e.clientX - rect.left, e.clientY - rect.top);
      } else if (this.hoverIndex !== -1) {
        this.hoverIndex = -1;
        this.tooltip.hidden = true;
        this.render();
      }
    });
    this.canvas.addEventListener("mouseleave", () => {
      this.hoverIndex = -1;
      this.tooltip.hidden = true;
      this.render();
    });
  }

  startAnimation() {
    if (this.animFrame) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const speed = 5.5; // Плавная, неторопливая скорость перехода
      const factor = 1 - Math.exp(-speed * dt);

      let needsMore = false;

      // Анимация волна <-> линия
      if (Math.abs(this.targetMorph - this.morphProgress) > 0.002) {
        this.morphProgress += (this.targetMorph - this.morphProgress) * factor;
        needsMore = true;
      } else {
        this.morphProgress = this.targetMorph;
      }

      // Анимация прозрачности при включении/выключении серий
      ["total", "userA", "userB"].forEach((key) => {
        const diff = this.targetAlpha[key] - this.seriesAlpha[key];
        if (Math.abs(diff) > 0.002) {
          this.seriesAlpha[key] += diff * factor;
          needsMore = true;
        } else {
          this.seriesAlpha[key] = this.targetAlpha[key];
        }
      });

      // Плавное масштабирование оси Y
      if (Math.abs(this.targetMaxVal - this.currentMaxVal) > 0.05) {
        this.currentMaxVal += (this.targetMaxVal - this.currentMaxVal) * factor;
        needsMore = true;
      } else {
        this.currentMaxVal = this.targetMaxVal;
      }

      this.render();

      if (needsMore) {
        this.animFrame = requestAnimationFrame(tick);
      } else {
        this.animFrame = null;
      }
    };
    this.animFrame = requestAnimationFrame(tick);
  }

  setData(timeline, names) {
    this.data = timeline || [];
    this.names = names || { a: "User A", b: "User B" };
    this.hoverIndex = -1;
    this.tooltip.hidden = true;
    this.targetMaxVal = this.getMaxVal();
    this.currentMaxVal = this.targetMaxVal;
    this.render();
  }

  setMode(mode) {
    this.mode = mode;
    this.targetMorph = mode === "smooth" ? 1 : 0;
    this.startAnimation();
  }

  toggleSeries(key) {
    this.series[key] = !this.series[key];
    this.targetAlpha[key] = this.series[key] ? 1 : 0;
    this.targetMaxVal = this.getMaxVal();
    this.startAnimation();
    return this.series[key];
  }

  getMaxVal() {
    let max = 0;
    for (let i = 0; i < this.data.length; i++) {
      const d = this.data[i];
      if (this.series.total && d.total > max) max = d.total;
      if (this.series.userA && d.a > max) max = d.a;
      if (this.series.userB && d.b > max) max = d.b;
    }
    if (max === 0) return 10;
    const mag = Math.pow(10, Math.floor(Math.log10(max)));
    return Math.ceil(max / mag) * mag;
  }

  drawPath(pts, color, glowColor, lineWidth, alpha) {
    if (pts.length === 0 || alpha <= 0.01) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 12 * alpha;

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);

    if (pts.length === 1 || this.morphProgress <= 0.001) {
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
    } else {
      const m = this.morphProgress;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i > 0 ? i - 1 : i];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];

        // Линейные контрольные точки (1/3 и 2/3 отрезка)
        const lin1x = p1.x + (p2.x - p1.x) / 3;
        const lin1y = p1.y + (p2.y - p1.y) / 3;
        const lin2x = p2.x - (p2.x - p1.x) / 3;
        const lin2y = p2.y - (p2.y - p1.y) / 3;

        // Волновые контрольные точки Безье
        const wav1x = p1.x + (p2.x - p0.x) / 6;
        const wav1y = p1.y + (p2.y - p0.y) / 6;
        const wav2x = p2.x - (p3.x - p1.x) / 6;
        const wav2y = p2.y - (p3.y - p1.y) / 6;

        // Плавная интерполяция между линией и волной
        const cp1x = lin1x + (wav1x - lin1x) * m;
        const cp1y = lin1y + (wav1y - lin1y) * m;
        const cp2x = lin2x + (wav2x - lin2x) * m;
        const cp2y = lin2y + (wav2y - lin2y) * m;

        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  showTooltip(pt, x, y) {
    const d = pt.item;
    let html = `<div style="font-weight:600;margin-bottom:6px;color:#f5f5f7">${d.fullDate}</div>`;
    if (this.series.total) {
      html += `<div style="display:flex;justify-content:space-between;gap:14px;color:#ffffff"><span>Total:</span><strong>${d.total}</strong></div>`;
    }
    if (this.series.userA) {
      html += `<div style="display:flex;justify-content:space-between;gap:14px;color:#f43f5e"><span>${this.names.a}:</span><strong>${d.a}</strong></div>`;
    }
    if (this.series.userB) {
      html += `<div style="display:flex;justify-content:space-between;gap:14px;color:#38bdf8"><span>${this.names.b}:</span><strong>${d.b}</strong></div>`;
    }
    this.tooltip.innerHTML = html;
    this.tooltip.hidden = false;
    const rect = this.canvas.getBoundingClientRect();
    const tipW = this.tooltip.offsetWidth || 160;
    const tipH = this.tooltip.offsetHeight || 80;
    let left = x + 14;
    let top = y - tipH / 2;
    if (left + tipW > rect.width) left = x - tipW - 14;
    if (top < 6) top = 6;
    if (top + tipH > rect.height) top = rect.height - tipH - 6;
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
  }

  render() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(300, rect.width);
    const h = Math.max(200, rect.height);
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.data.length) return;

    const plotW = w - this.pad.left - this.pad.right;
    const plotH = h - this.pad.top - this.pad.bottom;
    const maxVal = Math.max(1, this.currentMaxVal);
    const gridSteps = 5;

    ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= gridSteps; i++) {
      const ratio = i / gridSteps;
      const y = this.pad.top + plotH - ratio * plotH;
      const val = Math.round(ratio * maxVal);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(this.pad.left, y);
      ctx.lineTo(this.pad.left + plotW, y);
      ctx.stroke();
      ctx.fillStyle = "#484852";
      ctx.fillText(val >= 1000 ? `${(val / 1000).toFixed(1)}k` : String(val), this.pad.left - 10, y);
    }

    const count = this.data.length;
    const stepX = count > 1 ? plotW / (count - 1) : 0;
    const labelEvery = Math.max(1, Math.ceil(count / 12));
    this.points = [];
    const ptsTotal = [], ptsA = [], ptsB = [];

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i < count; i++) {
      const d = this.data[i];
      const x = count > 1 ? this.pad.left + i * stepX : this.pad.left + plotW / 2;
      const yTotal = this.pad.top + plotH - (d.total / maxVal) * plotH;
      const yA = this.pad.top + plotH - (d.a / maxVal) * plotH;
      const yB = this.pad.top + plotH - (d.b / maxVal) * plotH;
      this.points.push({ x, yTotal, yA, yB, item: d });
      ptsTotal.push({ x, y: yTotal });
      ptsA.push({ x, y: yA });
      ptsB.push({ x, y: yB });
      if (i % labelEvery === 0 || i === count - 1) {
        ctx.fillStyle = "#484852";
        ctx.fillText(d.label, x, this.pad.top + plotH + 10);
      }
    }

    if (this.hoverIndex !== -1 && this.points[this.hoverIndex]) {
      const hx = this.points[this.hoverIndex].x;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, this.pad.top);
      ctx.lineTo(hx, this.pad.top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    this.drawPath(ptsTotal, "#ffffff", "rgba(255, 255, 255, 0.45)", 2, this.seriesAlpha.total);
this.drawPath(ptsA, "#f43f5e", "rgba(244, 63, 94, 0.55)", 2, this.seriesAlpha.userA);
this.drawPath(ptsB, "#38bdf8", "rgba(56, 189, 248, 0.55)", 2, this.seriesAlpha.userB);
if (this.hoverIndex !== -1 && this.points[this.hoverIndex]) {
const hp = this.points[this.hoverIndex];
const drawDot = (y, color, glow, alpha) => {
if (alpha <= 0.05) return;
ctx.save();
ctx.globalAlpha = alpha;
ctx.shadowColor = glow;
ctx.shadowBlur = 10;
ctx.beginPath();
ctx.arc(hp.x, y, 4.5, 0, Math.PI * 2);
ctx.fillStyle = color;
ctx.fill();
ctx.strokeStyle = "#010102";
ctx.lineWidth = 1.5;
ctx.stroke();
ctx.restore();
};
drawDot(hp.yTotal, "#ffffff", "rgba(255,255,255,0.8)", this.seriesAlpha.total);
drawDot(hp.yA, "#f43f5e", "rgba(244,63,94,0.8)", this.seriesAlpha.userA);
drawDot(hp.yB, "#38bdf8", "rgba(56,189,248,0.8)", this.seriesAlpha.userB);
}
}
}