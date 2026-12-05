/* Three-way comparison slider (GOFish layout): one packed video holding three
   renders side by side, drawn into a canvas with the first top-left, the second
   bottom-left and the third on the right. The
   vertical divider follows the pointer across; the horizontal one splits the left side. */
(() => {
  "use strict";
  const AV1 = document.createElement("video").canPlayType('video/mp4; codecs="av01.0.05M.08"') === "probably";
  const pick = url => (AV1 && url.endsWith(".mp4")) ? url.slice(0, -4) + ".av1.mp4" : url;
  const hover = window.matchMedia("(hover: hover) and (pointer: fine)");
  // As on the GOFish teaser: phones get a lighter encode and poster.
  const small = window.matchMedia("(max-width: 768px)");
  document.querySelectorAll(".tri-stage").forEach(stage => {
    const video = stage.querySelector("video");
    const canvas = stage.querySelector("canvas");
    const context = canvas.getContext("2d");
    const poster = new Image();
    let x = 50, y = 50, loaded = false, visible = false, pausedByUser = false, frame = 0, drag = null, downAt = null;
    const panel = () => stage.closest("[aria-hidden]");
    const shown = () => visible && !document.hidden && !(panel() && panel().hidden);
    function size() {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }
    function draw() {
      const src = video.readyState >= 2 ? video : (poster.complete && poster.naturalWidth ? poster : null);
      if (!src) return;
      const pw = (src.videoWidth || src.naturalWidth) / 3, ph = src.videoHeight || src.naturalHeight;
      const cw = canvas.width, ch = canvas.height, px = cw * x / 100, py = ch * y / 100;
      [[0, 0, 0, px, py], [1, 0, py, px, ch - py], [2, px, 0, cw - px, ch]].forEach(([k, dx, dy, dw, dh]) => {
        if (dw <= 0 || dh <= 0) return;
        context.drawImage(src, k * pw + pw * dx / cw, ph * dy / ch, pw * dw / cw, ph * dh / ch, dx, dy, dw, dh);
      });      drawCrossHandle(px, py, cw, ch);
    }
    // The GOFish teaser's handle (teaser-comparison.js drawCrossHandle): a hollow ring
    // with four filled arrows; the dividers stop at the ring, the horizontal one only
    // spans the left side. Sizes are CSS pixels, scaled to the canvas.
    function drawCrossHandle(splitX, splitY, width, height) {
      const k = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
      const r = 21 * k, arrow = 5 * k, offset = 5 * k;
      context.save();
      context.shadowColor = "rgba(12, 12, 12, 0.8)";
      context.shadowBlur = 10 * k;
      context.strokeStyle = "#ffffff";
      context.fillStyle = "#ffffff";
      context.lineWidth = 2 * k;
      context.beginPath();
      context.moveTo(splitX, 0);
      context.lineTo(splitX, Math.max(0, splitY - r));
      context.moveTo(splitX, Math.min(height, splitY + r));
      context.lineTo(splitX, height);
      context.moveTo(0, splitY);
      context.lineTo(Math.max(0, splitX - r), splitY);
      context.stroke();
      context.beginPath();
      context.arc(splitX, splitY, r, 0, Math.PI * 2);
      context.stroke();
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dx, dy]) => {
        context.beginPath();
        if (dx) {
          context.moveTo(splitX + dx * (offset + arrow), splitY);
          context.lineTo(splitX + dx * offset, splitY - arrow);
          context.lineTo(splitX + dx * offset, splitY + arrow);
        } else {
          context.moveTo(splitX, splitY + dy * (offset + arrow));
          context.lineTo(splitX - arrow, splitY + dy * offset);
          context.lineTo(splitX + arrow, splitY + dy * offset);
        }
        context.closePath();
        context.fill();
      });
      context.restore();
    }
    function loop() {
      draw();
      if (!video.paused && !video.ended) {
        if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop); else requestAnimationFrame(loop);
      }
    }
    function position(nx, ny) {
      x = Math.max(0, Math.min(100, nx)); y = Math.max(0, Math.min(100, ny));
      stage.style.setProperty("--split-x", x + "%");
      stage.style.setProperty("--split-y", y + "%");
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
    }
    function fromEvent(event) {
      const r = stage.getBoundingClientRect();
      position((event.clientX - r.left) / r.width * 100, (event.clientY - r.top) / r.height * 100);
    }
    function sync() {
      if (shown() && !pausedByUser) {
        if (!loaded) { loaded = true; video.src = pick(small.matches && stage.dataset.srcMobile ? stage.dataset.srcMobile : stage.dataset.src); video.load(); }
        video.play().catch(() => {});
      } else video.pause();
    }
    video.muted = true; video.loop = true; video.playsInline = true;
    video.addEventListener("play", loop);
    video.addEventListener("loadeddata", draw);
    video.addEventListener("seeked", draw);
    poster.addEventListener("load", draw);
    poster.src = small.matches && stage.dataset.posterMobile ? stage.dataset.posterMobile : stage.dataset.poster;
    new ResizeObserver(() => { size(); draw(); }).observe(canvas);
    stage.addEventListener("pointermove", event => {
      if (event.pointerId === drag || (event.pointerType === "mouse" && hover.matches)) fromEvent(event);
    });
    stage.addEventListener("pointerleave", event => { if (event.pointerType === "mouse" && drag === null) position(50, 50); });
    stage.addEventListener("pointerdown", event => {
      downAt = {x: event.clientX, y: event.clientY};
      if (event.target.closest(".tri-handle")) { drag = event.pointerId; stage.setPointerCapture(drag); event.preventDefault(); }
    });
    const release = event => { if (event.pointerId === drag) drag = null; };
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);
    stage.addEventListener("click", event => {
      if (event.target.closest(".tri-handle") || !downAt) return;
      if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) < 6) { pausedByUser = !pausedByUser; sync(); }
      downAt = null;
    });
    const handle = stage.querySelector(".tri-handle");
    handle.addEventListener("keydown", event => {
      const d = event.shiftKey ? 10 : 3, o = {ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d]}[event.key];
      if (o) { event.preventDefault(); position(x + o[0], y + o[1]); }
      else if (event.key === " ") { event.preventDefault(); pausedByUser = !pausedByUser; sync(); }
    });
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); }, {threshold: .05}).observe(stage);
    document.addEventListener("visibilitychange", sync);
    position(50, 50);
  });
})();
