(() => {
  const STORAGE_KEY = "guandan_scoreboard_v1";

  // 掼蛋牌级：2 到 A
  // 掼蛋牌级：2 到 K，然后是 A1、A2、A3（A 右下角带小号数字）
  const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A1", "A2", "A3"];

  // 把 "A1" 这类级数渲染成 A 加右下角小号数字
  function formatLabel(label) {
    const match = /^A(\d)$/.exec(label);
    if (match) {
      return `<span class="rank-label">A<sub>${match[1]}</sub></span>`;
    }
    return label;
  }
  // 局数比分：0 到 99
  const MATCH_SCORES = Array.from({ length: 100 }, (_, i) => String(i));

  const DEFAULT_STATE = {
    roundLeft: 0,   // 默认 2
    roundRight: 0,  // 默认 2
    matchLeft: 0,   // 默认 0
    matchRight: 0,  // 默认 0
    winner: "left", // "left" | "right" | null
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_STATE };
      const parsed = JSON.parse(raw);
      return {
        roundLeft: clampIndex(parsed.roundLeft, RANKS.length),
        roundRight: clampIndex(parsed.roundRight, RANKS.length),
        matchLeft: clampIndex(parsed.matchLeft, MATCH_SCORES.length),
        matchRight: clampIndex(parsed.matchRight, MATCH_SCORES.length),
        winner: parsed.winner === "left" || parsed.winner === "right" ? parsed.winner : null,
      };
    } catch {
      return { ...DEFAULT_STATE };
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // 忽略隐私模式等存储限制
    }
  }

  function clampIndex(val, len) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.min(len - 1, Math.round(num)));
  }

  function createWheel(el, items, initialIndex, onChange) {
    el.innerHTML = "";
    const frag = document.createDocumentFragment();
    items.forEach((label, idx) => {
      const div = document.createElement("div");
      div.className = "wheel-item";
      div.role = "option";
      div.dataset.index = String(idx);
      div.innerHTML = formatLabel(label);
      frag.appendChild(div);
    });
    el.appendChild(frag);

    let currentIndex = clampIndex(initialIndex, items.length);
    let scrollTimer = null;

    function getItemHeight() {
      const first = el.firstElementChild;
      return first ? first.getBoundingClientRect().height : el.clientHeight;
    }

    function scrollToIndex(idx, smooth = false) {
      const target = clampIndex(idx, items.length);
      currentIndex = target;
      const h = getItemHeight();
      el.scrollTo({
        top: target * h,
        behavior: smooth ? "smooth" : "instant",
      });
    }

    function syncFromScroll() {
      const h = getItemHeight();
      if (!h) return;
      const idx = clampIndex(Math.round(el.scrollTop / h), items.length);
      if (idx !== currentIndex) {
        currentIndex = idx;
        onChange(idx);
      }
    }

    el.addEventListener(
      "scroll",
      () => {
        if (scrollTimer) clearTimeout(scrollTimer);
        scrollTimer = setTimeout(syncFromScroll, 80);
      },
      { passive: true }
    );

    // 桌面端鼠标拖动支持
    let isDragging = false;
    let startY = 0;
    let startScrollTop = 0;

    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      isDragging = true;
      startY = e.clientY;
      startScrollTop = el.scrollTop;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener("pointermove", (e) => {
      if (!isDragging) return;
      el.scrollTop = startScrollTop - (e.clientY - startY);
    });

    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      syncFromScroll();
    };
    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);

    // 初始定位（等布局完成后对齐）
    requestAnimationFrame(() => scrollToIndex(currentIndex, false));

    // 旋转屏幕 / 窗口大小变化时重新对齐
    window.addEventListener("resize", () => {
      requestAnimationFrame(() => scrollToIndex(currentIndex, false));
    });

    return {
      setIndex(idx, smooth = true) {
        scrollToIndex(idx, smooth);
        onChange(clampIndex(idx, items.length));
      },
    };
  }

  const state = loadState();

  const roundLeftWheel = createWheel(
    document.getElementById("round-left"),
    RANKS,
    state.roundLeft,
    (idx) => {
      state.roundLeft = idx;
      saveState(state);
    }
  );

  const roundRightWheel = createWheel(
    document.getElementById("round-right"),
    RANKS,
    state.roundRight,
    (idx) => {
      state.roundRight = idx;
      saveState(state);
    }
  );

  const matchLeftWheel = createWheel(
    document.getElementById("match-left"),
    MATCH_SCORES,
    state.matchLeft,
    (idx) => {
      state.matchLeft = idx;
      saveState(state);
    }
  );

  const matchRightWheel = createWheel(
    document.getElementById("match-right"),
    MATCH_SCORES,
    state.matchRight,
    (idx) => {
      state.matchRight = idx;
      saveState(state);
    }
  );

  // 实心点切换（当前谁在赢）
  const dotLeft = document.getElementById("dot-left");
  const dotRight = document.getElementById("dot-right");

  function renderWinnerDots() {
    dotLeft.setAttribute("aria-pressed", state.winner === "left" ? "true" : "false");
    dotRight.setAttribute("aria-pressed", state.winner === "right" ? "true" : "false");
  }

  function handleDotClick(side) {
    state.winner = state.winner === side ? null : side;
    renderWinnerDots();
    saveState(state);
  }

  dotLeft.addEventListener("click", () => handleDotClick("left"));
  dotRight.addEventListener("click", () => handleDotClick("right"));
  renderWinnerDots();

  // 极简二次确认重置按钮
  const resetBtn = document.getElementById("reset-btn");
  let resetTimer = null;

  resetBtn.addEventListener("click", () => {
    if (!resetBtn.classList.contains("confirming")) {
      resetBtn.classList.add("confirming");
      resetBtn.textContent = "确认重置？";
      resetTimer = setTimeout(() => {
        resetBtn.classList.remove("confirming");
        resetBtn.textContent = "重置";
      }, 2500);
      return;
    }

    if (resetTimer) clearTimeout(resetTimer);
    resetBtn.classList.remove("confirming");
    resetBtn.textContent = "重置";

    roundLeftWheel.setIndex(0, true);
    roundRightWheel.setIndex(0, true);
    matchLeftWheel.setIndex(0, true);
    matchRightWheel.setIndex(0, true);
    state.winner = "left";
    renderWinnerDots();
    saveState(state);
  });
})();
