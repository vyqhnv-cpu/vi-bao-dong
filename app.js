/* =========================================================
   VÍ BÁO ĐỘNG — Core Engine, Category Caps, Savings & Consumables
   ========================================================= */

(() => {
  const STORAGE_KEY = "vi_bao_dong_state_v1";
  const CLOUD_CONFIG_KEY = "vi_bao_dong_cloud_v1";
  const LOCK_CONFIG_KEY = "vi_bao_dong_lock_v1";

  function hashPin(pin) {
    let h = 2166136261;
    const str = `vbd_salt_${pin}_2026`;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function loadLockConfig() {
    try {
      const raw = localStorage.getItem(LOCK_CONFIG_KEY);
      return raw ? JSON.parse(raw) : { enabled: true, pinHash: "" };
    } catch {
      return { enabled: true, pinHash: "" };
    }
  }

  function saveLockConfig(cfg) {
    localStorage.setItem(LOCK_CONFIG_KEY, JSON.stringify(cfg));
  }

  let lockConfig = loadLockConfig();
  let lockMode = "unlock"; // "setup1" | "setup2" | "unlock"
  let lockBuffer = "";
  let setupFirstPin = "";
  let hiddenAtTs = 0;

  function updatePinDots(isError = false) {
    const dots = document.querySelectorAll("#pin-dots .pin-dot");
    dots.forEach((dot, idx) => {
      dot.classList.toggle("filled", idx < lockBuffer.length);
      dot.classList.toggle("error", isError);
    });
  }

  function showLockScreen(mode = "unlock") {
    const screen = $("lock-screen");
    if (!screen) return;
    lockMode = mode;
    lockBuffer = "";
    setupFirstPin = "";
    $("lock-error").textContent = "";
    updatePinDots(false);

    if (mode === "setup1") {
      $("lock-title").textContent = "TẠO MÃ PIN KHÓA VÍ";
      $("lock-subtitle").textContent = "Nhập 4 số bất kỳ để đặt mã PIN bảo vệ app";
      $("btn-forgot-pin").classList.add("hidden");
    } else if (mode === "setup2") {
      $("lock-title").textContent = "XÁC NHẬN MÃ PIN";
      $("lock-subtitle").textContent = "Nhập lại 4 số vừa chọn để xác nhận";
      $("btn-forgot-pin").classList.add("hidden");
    } else {
      $("lock-title").textContent = "VÍ BÁO ĐỘNG ĐÃ KHÓA";
      $("lock-subtitle").textContent = "Nhập mã PIN 4 số để mở khóa";
      $("btn-forgot-pin").classList.remove("hidden");
    }
    screen.classList.remove("hidden");
  }

  function unlockScreen() {
    lockBuffer = "";
    $("lock-screen")?.classList.add("hidden");
  }

  function handlePinDigit(digit) {
    if ($("lock-screen")?.classList.contains("hidden")) return;
    if (lockBuffer.length >= 4) return;
    lockBuffer += String(digit);
    $("lock-error").textContent = "";
    updatePinDots(false);

    if (lockBuffer.length === 4) {
      setTimeout(() => {
        if (lockMode === "setup1") {
          setupFirstPin = lockBuffer;
          lockMode = "setup2";
          lockBuffer = "";
          $("lock-title").textContent = "XÁC NHẬN MÃ PIN";
          $("lock-subtitle").textContent = "Nhập lại 4 số vừa chọn để xác nhận";
          updatePinDots(false);
        } else if (lockMode === "setup2") {
          if (lockBuffer === setupFirstPin) {
            lockConfig = { enabled: true, pinHash: hashPin(lockBuffer) };
            saveLockConfig(lockConfig);
            playSound("saved");
            unlockScreen();
            showToast("🔐 Đã thiết lập mã PIN khóa màn hình thành công!");
          } else {
            playSound("warning");
            updatePinDots(true);
            $("lock-error").textContent = "Mã PIN xác nhận không khớp! Hãy đặt lại.";
            setTimeout(() => showLockScreen("setup1"), 650);
          }
        } else {
          if (hashPin(lockBuffer) === lockConfig.pinHash) {
            playSound("saved");
            unlockScreen();
          } else {
            playSound("warning");
            updatePinDots(true);
            const card = document.querySelector(".lock-card");
            if (card) { card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake"); }
            $("lock-error").textContent = "Sai mã PIN! Vui lòng thử lại.";
            setTimeout(() => {
              lockBuffer = "";
              updatePinDots(false);
            }, 480);
          }
        }
      }, 120);
    }
  }

  function initLockScreen() {
    if (!lockConfig.enabled) {
      unlockScreen();
    } else if (!lockConfig.pinHash) {
      showLockScreen("setup1");
    } else {
      showLockScreen("unlock");
    }

    $("pin-keypad")?.addEventListener("click", (e) => {
      const key = e.target.closest("[data-digit]");
      if (key) {
        handlePinDigit(key.dataset.digit);
        return;
      }
      if (e.target.closest("#btn-pin-back")) {
        lockBuffer = lockBuffer.slice(0, -1);
        updatePinDots(false);
      } else if (e.target.closest("#btn-pin-clear")) {
        lockBuffer = "";
        $("lock-error").textContent = "";
        updatePinDots(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if ($("lock-screen")?.classList.contains("hidden")) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handlePinDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        lockBuffer = lockBuffer.slice(0, -1);
        updatePinDots(false);
      } else if (e.key === "Escape") {
        lockBuffer = "";
        updatePinDots(false);
      }
    });

    $("btn-forgot-pin")?.addEventListener("click", () => {
      if (!confirm("Bạn muốn đặt lại mã PIN mới? (Dữ liệu chi tiêu của bạn vẫn được giữ nguyên)")) return;
      showLockScreen("setup1");
    });

    $("btn-lock-now")?.addEventListener("click", () => {
      if (!lockConfig.pinHash) {
        showLockScreen("setup1");
      } else {
        lockConfig.enabled = true;
        saveLockConfig(lockConfig);
        showLockScreen("unlock");
      }
    });

    $("btn-change-pin")?.addEventListener("click", () => {
      $("settings-modal").classList.add("hidden");
      showLockScreen("setup1");
    });

    // Auto-lock if app is backgrounded/hidden for > 3 minutes
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        hiddenAtTs = Date.now();
      } else if (lockConfig.enabled && lockConfig.pinHash && hiddenAtTs > 0 && Date.now() - hiddenAtTs > 180000) {
        showLockScreen("unlock");
      }
    });
  }

  function loadCloudConfig() {
    try {
      const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
      return raw ? JSON.parse(raw) : { url: "", pin: "" };
    } catch {
      return { url: "", pin: "" };
    }
  }

  function saveCloudConfig(cfg) {
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cfg));
  }

  let cloudConfig = loadCloudConfig();
  let cloudSyncTimer = null;

  function setCloudStatus(mode, text) {
    const dot = $("cloud-dot");
    const label = $("cloud-label");
    const statusText = $("cloud-status-text");
    if (dot) {
      dot.className = `cloud-dot ${mode}`;
    }
    if (label) {
      label.textContent = mode === "synced" ? "Đã đồng bộ" : mode === "syncing" ? "Đang đồng bộ..." : mode === "error" ? "Lỗi Sheet" : "Google Sheets";
    }
    if (statusText) {
      statusText.textContent = text;
    }
  }

  async function pushToGoogleSheets(silent = true) {
    if (!cloudConfig.url) return false;
    setCloudStatus("syncing", "Đang đẩy dữ liệu lên Google Sheets...");
    try {
      const res = await fetch(cloudConfig.url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ pin: cloudConfig.pin || "", state }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Đồng bộ thất bại");
      setCloudStatus("synced", `Đã lưu lên Sheet (${new Date().toLocaleTimeString("vi-VN")})`);
      if (!silent) showToast("☁️ Đã đẩy dữ liệu lên Google Sheets thành công!");
      return true;
    } catch (err) {
      setCloudStatus("error", `Lỗi: ${err.message}`);
      if (!silent) showToast(`❌ Lỗi đẩy lên Sheet: ${err.message}`);
      return false;
    }
  }

  async function pullFromGoogleSheets(silent = true) {
    if (!cloudConfig.url) return false;
    setCloudStatus("syncing", "Đang tải dữ liệu từ Google Sheets...");
    try {
      const sep = cloudConfig.url.includes("?") ? "&" : "?";
      const url = `${cloudConfig.url}${sep}pin=${encodeURIComponent(cloudConfig.pin || "")}&t=${Date.now()}`;
      const res = await fetch(url);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Không thể đọc Sheet");

      if (data.empty) {
        // First time: sheet is empty, push local state up!
        await pushToGoogleSheets(silent);
        return true;
      }

      if (data.state) {
        state = normalizeState(data.state);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        renderAll(false);
      }
      setCloudStatus("synced", `Đã đồng bộ (${new Date().toLocaleTimeString("vi-VN")})`);
      if (!silent) showToast("☁️ Đã tải dữ liệu mới nhất từ Google Sheets!");
      return true;
    } catch (err) {
      setCloudStatus("error", `Lỗi: ${err.message}`);
      if (!silent) showToast(`❌ Lỗi tải từ Sheet: ${err.message}`);
      return false;
    }
  }

  function scheduleCloudPush() {
    if (!cloudConfig.url) return;
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => {
      pushToGoogleSheets(true);
    }, 900);
  }

  const CATEGORIES = {
    food:          { label: "Ăn uống cơ bản",         icon: "🍚", defaultNeed: "need" },
    coffee:        { label: "Trà sữa / Cà phê / Vặt", icon: "🧋", defaultNeed: "want" },
    transport:     { label: "Di chuyển / Xăng xe",    icon: "🛵", defaultNeed: "need" },
    shopping:      { label: "Mua sắm / Săn sale",     icon: "🛍️", defaultNeed: "want" },
    entertainment: { label: "Giải trí / Nhậu / Chơi", icon: "🎮", defaultNeed: "want" },
    housing:       { label: "Tiền nhà / Phòng trọ",   icon: "🏠", defaultNeed: "need" },
    bills:         { label: "Hóa đơn / Điện nước",    icon: "⚡", defaultNeed: "need" },
    health:        { label: "Y tế / Sức khỏe",        icon: "💊", defaultNeed: "need" },
    faith:         { label: "Tín ngưỡng",             icon: "🙏", defaultNeed: "need" },
    gifts:         { label: "Hiếu Hỉ",                icon: "🧧", defaultNeed: "need" },
    other:         { label: "Khác",                   icon: "📦", defaultNeed: "need" },
  };

  const CONSUMABLE_PRESETS = {
    pads_day:   { name: "BVS Ban ngày (20 miếng)", price: 45000,  volume: 20,   unit: "miếng", mode: "counter" },
    pads_night: { name: "BVS Ban đêm (8 miếng)",   price: 35000,  volume: 8,    unit: "miếng", mode: "counter" },
    shampoo:    { name: "Dầu gội 180ml",           price: 145000, volume: 180,  unit: "ml",    perUse: 6,   freqPerWeek: 3,  mode: "auto" },
    bodywash:   { name: "Sữa tắm 500ml",           price: 135000, volume: 500,  unit: "ml",    perUse: 8,   freqPerWeek: 7,  mode: "auto" },
    cleanser:   { name: "Sữa rửa mặt 100ml",       price: 160000, volume: 100,  unit: "ml",    perUse: 1.5, freqPerWeek: 14, mode: "auto" },
    toothpaste: { name: "Kem đánh răng 150g",      price: 45000,  volume: 150,  unit: "g",     perUse: 1.5, freqPerWeek: 14, mode: "auto" },
    detergent:  { name: "Nước giặt 2000ml",        price: 165000, volume: 2000, unit: "ml",    perUse: 50,  freqPerWeek: 3,  mode: "auto" },
  };

  const ALERT_CONFIG = {
    safe: {
      badge: "CẤP 1 • AN TOÀN",
      bpm: 66,
      ecgCode: "SYS: NOMINAL",
      icon: "🛡️",
      title: "Tài chính đang trong vùng an toàn",
      desc: "Nhịp chi tiêu đang ổn. Đừng chủ quan — hãy giữ đúng hạn mức mỗi ngày để cuối tháng vẫn rủng rỉnh!",
      banner: null,
      color: "#10b981",
    },
    caution: {
      badge: "CẤP 2 • CẢNH GIÁC",
      bpm: 88,
      ecgCode: "SYS: WATCH",
      icon: "⚠️",
      title: "Bắt đầu thấy mùi hao hụt rồi đấy!",
      desc: "Ngân sách đã vơi gần một nửa hoặc tốc độ tiêu đang hơi nhanh. Hãy cân nhắc kỹ trước khi đặt đồ uống hay săn sale.",
      banner: null,
      color: "#f59e0b",
    },
    warning: {
      badge: "CẤP 3 • BÁO ĐỘNG CAM",
      bpm: 112,
      ecgCode: "WARN: HIGH BURN",
      icon: "🔥",
      title: "BẮT ĐẦU THẮT LƯNG BUỘC BỤNG NGAY!",
      desc: "Tiền tiêu vặt không còn nhiều. Cắt ngay trà sữa, ăn ngoài và mọi khoản 'Muốn' nếu không muốn ăn mì tôm cuối tháng.",
      banner: "⚠️ BÁO ĐỘNG CAM: Ngân sách còn dưới 35% hoặc tốc độ đốt tiền đang vượt quá ngày lĩnh lương!",
      color: "#f97316",
    },
    critical: {
      badge: "CẤP 4 • NGUY KỊCH (BÁO ĐỘNG ĐỎ)",
      bpm: 144,
      ecgCode: "ALERT: CRITICAL",
      icon: "🚨",
      title: "TÌNH TRẠNG KHẨN CẤP! VÍ ĐANG THOI THÓP!",
      desc: "CHẾ ĐỘ SINH TỒN KÍCH HOẠT: Chỉ chi cho thức ăn cơ bản, xăng xe và y tế. MỌI khoản hưởng thụ đều bị khóa kiểm duyệt!",
      banner: "🚨 BÁO ĐỘNG ĐỎ: TÀI CHÍNH NGUY KỊCH! NGỪNG NGAY MỌI KHOẢN CHI KHÔNG THIẾT YẾU!",
      color: "#ef4444",
    },
    dead: {
      badge: "CẤP 5 • CHÁY TÚI (HẾT MÁU)",
      bpm: 0,
      ecgCode: "ERR: FLATLINE",
      icon: "💀",
      title: "GAME OVER — BẠN ĐÃ ĐỐT SẠCH NGÂN SÁCH!",
      desc: "Mọi đồng bạn tiêu lúc này đều là đang ăn lẹm vào tiền nhà, tiền tiết kiệm hoặc nợ tương lai. Dừng lại ngay lập tức!",
      banner: "💀 CHÁY TÚI! BẠN ĐÃ VƯỢT 100% NGÂN SÁCH KHẢ DỤNG — MỌI CHI TIÊU ĐỀU ĐANG GÂY ÂM TIỀN!",
      color: "#ff2a4b",
    },
  };

  // =========================================================
  // HELPERS
  // =========================================================
  const $ = (id) => document.getElementById(id);

  function escapeHTML(str) {
    return String(str || "").replace(/[<>&"']/g, (c) => ({
      "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function daysAgoISO(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function addDaysISO(isoDate, days) {
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + Math.round(days));
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  function diffDaysISO(fromISO, toISO) {
    const [y1, m1, d1] = fromISO.split("-").map(Number);
    const [y2, m2, d2] = toISO.split("-").map(Number);
    const t1 = new Date(y1, m1 - 1, d1).getTime();
    const t2 = new Date(y2, m2 - 1, d2).getTime();
    return Math.round((t2 - t1) / 86400000);
  }

  function formatDateVN(iso) {
    if (!iso || !iso.includes("-")) return "--/--/----";
    return iso.split("-").reverse().join("/");
  }

  function formatVND(num) {
    const sign = num < 0 ? "-" : "";
    const abs = Math.round(Math.abs(num));
    return `${sign}${abs.toLocaleString("vi-VN")} ₫`;
  }

  function formatShortVND(num) {
    const abs = Math.abs(num);
    if (abs >= 1000000) return `${(num / 1000000).toFixed(1)}tr`;
    if (abs >= 1000) return `${Math.round(num / 1000)}k`;
    return `${Math.round(num)}₫`;
  }

  function formatPlainNumber(num) {
    return Math.round(Math.max(0, num)).toLocaleString("vi-VN");
  }

  function parseVND(str) {
    if (typeof str === "number") return Math.max(0, Math.round(str));
    const cleaned = String(str || "").replace(/[^\d]/g, "");
    return cleaned ? parseInt(cleaned, 10) : 0;
  }

  function attachMoneyFormatter(inputEl, onChange) {
    if (!inputEl) return;
    inputEl.addEventListener("input", () => {
      const val = parseVND(inputEl.value);
      inputEl.value = val > 0 ? val.toLocaleString("vi-VN") : "";
      if (onChange) onChange(val);
    });
  }

  function getPayCycleInfo(payday) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const p = Math.min(28, Math.max(1, Number(payday) || 1));

    let cycleStart;
    let nextPayday;
    let prevCycleStart;

    if (today.getDate() >= p) {
      cycleStart = new Date(today.getFullYear(), today.getMonth(), p);
      nextPayday = new Date(today.getFullYear(), today.getMonth() + 1, p);
      prevCycleStart = new Date(today.getFullYear(), today.getMonth() - 1, p);
    } else {
      cycleStart = new Date(today.getFullYear(), today.getMonth() - 1, p);
      nextPayday = new Date(today.getFullYear(), today.getMonth(), p);
      prevCycleStart = new Date(today.getFullYear(), today.getMonth() - 2, p);
    }

    const msPerDay = 86400000;
    const daysUntilPayday = Math.max(1, Math.ceil((nextPayday - today) / msPerDay));
    const daysElapsed = Math.max(1, Math.floor((today - cycleStart) / msPerDay) + 1);
    const totalCycleDays = Math.max(1, Math.round((nextPayday - cycleStart) / msPerDay));

    const startISO = `${cycleStart.getFullYear()}-${String(cycleStart.getMonth() + 1).padStart(2, "0")}-${String(cycleStart.getDate()).padStart(2, "0")}`;
    const prevStartISO = `${prevCycleStart.getFullYear()}-${String(prevCycleStart.getMonth() + 1).padStart(2, "0")}-${String(prevCycleStart.getDate()).padStart(2, "0")}`;
    const prevMonthLabel = `${String(prevCycleStart.getMonth() + 1).padStart(2, "0")}/${prevCycleStart.getFullYear()}`;
    const currentMonthLabel = `${String(cycleStart.getMonth() + 1).padStart(2, "0")}/${cycleStart.getFullYear()}`;

    return { startISO, prevStartISO, prevMonthLabel, currentMonthLabel, daysUntilPayday, daysElapsed, totalCycleDays };
  }

  // =========================================================
  // WEB AUDIO API SOUND SYNTHESIZER
  // =========================================================
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSound(type) {
    if (!state.settings.soundEnabled) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (type === "spend") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === "warning") {
      [0, 0.16].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(520, now + offset);
        gain.gain.setValueAtTime(0.08, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.13);
      });
    } else if (type === "alarm") {
      [0, 0.18, 0.36].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(i % 2 === 0 ? 780 : 620, now + offset);
        gain.gain.setValueAtTime(0.08, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.15);
      });
    } else if (type === "flatline") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.72);
    } else if (type === "saved") {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.11, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.2);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.22);
      });
    }
  }

  // =========================================================
  // STATE MANAGEMENT
  // =========================================================
  function createDefaultState() {
    return {
      settings: {
        income: 12000000,
        fixedCosts: 4300000,
        lockedSavings: 2000000,
        lockedInvest: 1000000,
        payday: 1,
        hourlyWage: 68000,
        mealPrice: 35000,
        soundEnabled: true,
        syncedConsumableCost: 0,
        rolloverEnabled: true,
        manualRollover: null,
      },
      fixedItems: [
        { id: "fx_1", name: "Tiền nhà / Phòng trọ", amount: 3500000, category: "housing" },
        { id: "fx_2", name: "Điện, nước, Wifi", amount: 800000, category: "bills" },
      ],
      categoryLimits: {
        coffee: 400000,
        shopping: 800000,
        entertainment: 900000,
      },
      expenses: [
        { id: "e1", title: "Cơm trưa văn phòng", amount: 45000, category: "food", need: "need", date: todayISO() },
        { id: "e2", title: "Trà sữa kem cheese size L", amount: 68000, category: "coffee", need: "want", date: todayISO() },
        { id: "e3", title: "Đổ đầy bình xăng", amount: 85000, category: "transport", need: "need", date: daysAgoISO(1) },
        { id: "e4", title: "Săn sale Shopee áo thun", amount: 320000, category: "shopping", need: "want", date: daysAgoISO(1) },
        { id: "e5", title: "Đi ăn nướng với bạn bè", amount: 450000, category: "entertainment", need: "want", date: daysAgoISO(2) },
        { id: "e6", title: "Đi siêu thị mua đồ ăn tuần", amount: 380000, category: "food", need: "need", date: daysAgoISO(3) },
        { id: "e7", title: "Cà phê Highlands sáng", amount: 55000, category: "coffee", need: "want", date: daysAgoISO(4) },
      ],
      savings: {
        vaults: [
          { id: "v_emergency", name: "Quỹ Khẩn Cấp (Sinh tồn)", icon: "🛡️", balance: 6000000, target: 30000000, locked: true },
          { id: "v_goal", name: "Quỹ Mục Tiêu Cá Nhân", icon: "🎯", balance: 1500000, target: 10000000, locked: false },
        ],
        transactions: [
          { id: "stx_1", vaultId: "v_emergency", vaultName: "Quỹ Khẩn Cấp (Sinh tồn)", type: "deposit", amount: 2000000, note: "Trích cố định kỳ lương trước", date: daysAgoISO(12) },
          { id: "stx_2", vaultId: "v_goal", vaultName: "Quỹ Mục Tiêu Cá Nhân", type: "deposit", amount: 500000, note: "Tiền thưởng thêm", date: daysAgoISO(5) },
        ],
      },
      consumables: [
        {
          id: "cons_1",
          name: "Dầu gội 180ml",
          price: 145000,
          volume: 180,
          unit: "ml",
          perUse: 6,
          freqPerWeek: 3,
          startDate: daysAgoISO(25),
          historyDays: [],
        },
        {
          id: "cons_2",
          name: "Kem đánh răng 150g",
          price: 45000,
          volume: 150,
          unit: "g",
          perUse: 1.5,
          freqPerWeek: 14,
          startDate: daysAgoISO(45),
          historyDays: [],
        },
      ],
      quickPresets: [
        { id: "qp_1", icon: "☕", title: "Cafe sữa bác 8", amount: 25000, category: "coffee", need: "want" },
        { id: "qp_2", icon: "⛽", title: "Đổ xăng", amount: 80000, category: "transport", need: "need" },
        { id: "qp_3", icon: "🅿️", title: "Gửi xe", amount: 5000, category: "transport", need: "need" },
        { id: "qp_4", icon: "🍚", title: "Cơm trưa", amount: 40000, category: "food", need: "need" },
      ],
      impulseSavedTotal: 145000,
      impulseSavedCount: 2,
      impulseUnclaimed: 145000,
    };
  }

  function normalizeState(parsed) {
    const def = createDefaultState();
    const mergedSettings = { ...def.settings, ...(parsed.settings || {}) };
    let fixedItems;
    if (Array.isArray(parsed.fixedItems)) {
      fixedItems = parsed.fixedItems;
    } else if (parsed.settings && typeof parsed.settings.fixedCosts === "number") {
      fixedItems = parsed.settings.fixedCosts > 0
        ? [{ id: "fx_migrated", name: "Chi cố định tháng", amount: parsed.settings.fixedCosts, category: "bills" }]
        : [];
    } else {
      fixedItems = def.fixedItems;
    }
    mergedSettings.fixedCosts = fixedItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    return {
      settings: mergedSettings,
      fixedItems,
      categoryLimits: parsed.categoryLimits && typeof parsed.categoryLimits === "object" ? parsed.categoryLimits : def.categoryLimits,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : def.expenses,
      consumables: Array.isArray(parsed.consumables) ? parsed.consumables : def.consumables,
      quickPresets: Array.isArray(parsed.quickPresets) ? parsed.quickPresets : def.quickPresets,
      impulseSavedTotal: Number(parsed.impulseSavedTotal) || 0,
      impulseSavedCount: Number(parsed.impulseSavedCount) || 0,
      impulseUnclaimed: parsed.impulseUnclaimed !== undefined ? Number(parsed.impulseUnclaimed) : (Number(parsed.impulseSavedTotal) || 0),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return createDefaultState();
      return normalizeState(parsed);
    } catch {
      return createDefaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    scheduleCloudPush();
  }

  let state = loadState();
  let lastAlertLevel = "safe";
  let pendingExpense = null;
  let frictionTimer = null;
  let activeRestockId = null;
  let editingExpenseId = null;
  let draftFixedItems = [];

  function getFixedTotal(items = state.fixedItems) {
    return (items || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }

  // =========================================================
  // FINANCIAL VITAL SIGNS ENGINE
  // =========================================================
  function computeMetrics(extraExpenseAmount = 0) {
    const s = state.settings;
    const cycle = getPayCycleInfo(s.payday);
    const fixedTotal = getFixedTotal();
    s.fixedCosts = fixedTotal;
    // Wallet starts from real disposable pool (Income - Locked Savings - Locked Invest)
    // Plus any unspent surplus carried over from the previous pay cycle!
    const baseMonthlyBudget = Math.max(0, s.income - s.lockedSavings - (s.lockedInvest || 0));

    // Calculate previous pay cycle spending & surplus (Rollover)
    const prevCycleExpenses = state.expenses.filter((e) => e.date >= cycle.prevStartISO && e.date < cycle.startISO);
    const prevSpent = prevCycleExpenses.reduce((sum, e) => sum + e.amount, 0);
    const hasPrevCycleData = prevCycleExpenses.length > 0;
    const autoRollover = hasPrevCycleData ? Math.max(0, baseMonthlyBudget - prevSpent) : 0;
    const rolloverEnabled = s.rolloverEnabled !== false;
    const hasManualRollover = s.manualRollover !== null && s.manualRollover !== undefined && s.manualRollover !== "";
    const rolloverAmount = rolloverEnabled
      ? (hasManualRollover ? Math.max(0, Number(s.manualRollover) || 0) : autoRollover)
      : 0;
    const rolloverSource = !rolloverEnabled ? "off" : (hasManualRollover ? "manual" : (hasPrevCycleData ? "auto" : "none"));

    const spendableBudget = baseMonthlyBudget + rolloverAmount;

    const cycleExpenses = state.expenses.filter((e) => e.date >= cycle.startISO);
    const totalSpent = cycleExpenses.reduce((sum, e) => sum + e.amount, 0) + extraExpenseAmount;
    const remaining = spendableBudget - totalSpent;

    // Track which planned fixed items have been paid in the current pay cycle
    const fixedPlanStatus = (state.fixedItems || []).map((fx) => {
      const paidId = `fxpaid_${fx.id}_${cycle.startISO}`;
      const paidExp = cycleExpenses.find((e) => e.id === paidId || e.fixedItemId === fx.id);
      return {
        fx,
        isPaid: Boolean(paidExp),
        paidExp: paidExp || null,
        plannedAmount: Number(fx.amount) || 0,
      };
    });
    const unpaidFixedTotal = fixedPlanStatus
      .filter((item) => !item.isPaid)
      .reduce((sum, item) => sum + item.plannedAmount, 0);
    const paidFixedCount = fixedPlanStatus.filter((item) => item.isPaid).length;
    const freeAfterFixed = remaining - unpaidFixedTotal;

    const hpPercent = spendableBudget > 0 ? Math.max(0, Math.min(100, (remaining / spendableBudget) * 100)) : 0;

    const today = todayISO();
    const todaySpent = cycleExpenses
      .filter((e) => e.date === today)
      .reduce((sum, e) => sum + e.amount, 0) + extraExpenseAmount;

    // Daily allowance reserves unpaid fixed costs so user doesn't eat into rent/bills
    const remainingStartOfToday = freeAfterFixed + todaySpent;
    const dailyAllowanceTotal = Math.max(0, remainingStartOfToday / cycle.daysUntilPayday);
    const dailyRemainingToday = dailyAllowanceTotal - todaySpent;

    const avgDailyBurn = totalSpent / Math.max(1, cycle.daysElapsed);
    const runwayDays = remaining <= 0 ? 0 : (avgDailyBurn > 0 ? remaining / avgDailyBurn : 999);

    let level = "safe";
    if (remaining <= 0) {
      level = "dead";
    } else if (freeAfterFixed < 0 || hpPercent <= 15 || (avgDailyBurn > 0 && runwayDays < cycle.daysUntilPayday * 0.45 && hpPercent < 40)) {
      level = "critical";
    } else if (hpPercent <= 35 || (avgDailyBurn > 0 && runwayDays < cycle.daysUntilPayday * 0.75 && hpPercent < 60)) {
      level = "warning";
    } else if (hpPercent <= 60 || todaySpent > dailyAllowanceTotal) {
      level = "caution";
    } else {
      level = "safe";
    }

    const needTotal = cycleExpenses.filter((e) => e.need === "need").reduce((a, b) => a + b.amount, 0);
    const wantTotal = cycleExpenses.filter((e) => e.need === "want").reduce((a, b) => a + b.amount, 0);

    // Category spending map: ONLY actual expenses (including fixed items marked Paid) — never double-counts unpaid plans!
    const categorySpent = {};
    const categoryFixedSpent = {};
    cycleExpenses.forEach((e) => {
      categorySpent[e.category] = (categorySpent[e.category] || 0) + e.amount;
    });
    fixedPlanStatus.forEach(({ fx, isPaid, plannedAmount }) => {
      if (isPaid) return;
      const cat = fx.category || "bills";
      categoryFixedSpent[cat] = (categoryFixedSpent[cat] || 0) + plannedAmount;
    });

    // Count categories over their budget cap
    let overLimitCount = 0;
    Object.entries(state.categoryLimits || {}).forEach(([catKey, limit]) => {
      if (limit > 0 && (categorySpent[catKey] || 0) > limit) {
        overLimitCount++;
      }
    });

    return {
      cycle,
      baseMonthlyBudget,
      prevSpent,
      hasPrevCycleData,
      autoRollover,
      rolloverEnabled,
      rolloverAmount,
      rolloverSource,
      spendableBudget,
      cycleExpenses,
      totalSpent,
      remaining,
      fixedPlanStatus,
      unpaidFixedTotal,
      paidFixedCount,
      freeAfterFixed,
      hpPercent,
      todaySpent,
      dailyAllowanceTotal,
      dailyRemainingToday,
      avgDailyBurn,
      runwayDays,
      level,
      needTotal,
      wantTotal,
      categorySpent,
      categoryFixedSpent,
      overLimitCount,
    };
  }

  // =========================================================
  // CONSUMABLES CALCULATION ENGINE
  // =========================================================
  function isCounterConsumable(item) {
    return Number(item.freqPerWeek) === -1;
  }

  function getCounterRemaining(item) {
    const raw = Number(item.perUse);
    if (raw < 0) return Math.max(0, Math.round(-raw - 1));
    return Math.max(0, Math.round(Number(item.volume) || 0));
  }

  function encodeCounterRemaining(rem) {
    return -(Math.max(0, Math.round(rem)) + 1);
  }

  function calcConsumableStats(item) {
    const hasLearned = Array.isArray(item.historyDays) && item.historyDays.length > 0;
    const learnedAvg = hasLearned
      ? Math.max(1, Math.round(item.historyDays.reduce((a, b) => a + b, 0) / item.historyDays.length))
      : null;
    const elapsedDays = Math.max(0, diffDaysISO(item.startDate, todayISO()));

    if (isCounterConsumable(item)) {
      const volume = Math.max(1, Number(item.volume) || 1);
      const remainingStock = Math.min(volume, getCounterRemaining(item));
      const usedStock = Math.max(0, volume - remainingStock);
      const pctRemaining = Math.max(0, Math.min(100, Math.round((remainingStock / volume) * 100)));
      const lowThreshold = Math.max(3, Math.ceil(volume * 0.2));
      const isEmpty = remainingStock <= 0;
      const isLow = !isEmpty && remainingStock <= lowThreshold;

      let expectedDays = learnedAvg || null;
      let remainingDays = isEmpty ? 0 : 999;
      let monthlyCost = 0;

      if (hasLearned) {
        monthlyCost = Math.round((item.price / learnedAvg) * 30);
        if (usedStock > 0 && elapsedDays >= 1) {
          const rate = usedStock / elapsedDays;
          remainingDays = Math.max(0, Math.round(remainingStock / rate));
        } else {
          remainingDays = Math.max(0, learnedAvg - elapsedDays);
        }
      } else if (usedStock > 0 && elapsedDays >= 1) {
        const rate = usedStock / elapsedDays;
        expectedDays = Math.max(1, Math.round(volume / rate));
        remainingDays = Math.max(0, Math.round(remainingStock / rate));
        monthlyCost = Math.round((item.price / expectedDays) * 30);
      }

      return {
        isCounter: true,
        remainingStock,
        usedStock,
        lowThreshold,
        usesTotal: volume,
        formulaDays: expectedDays || 30,
        learnedAvg,
        hasLearned,
        expectedDays: expectedDays || 0,
        elapsedDays,
        remainingDays,
        pctRemaining,
        endDateISO: expectedDays ? addDaysISO(todayISO(), remainingDays) : "",
        monthlyCost,
        isLow,
        isEmpty,
      };
    }

    const usesTotal = item.perUse > 0 ? item.volume / item.perUse : 1;
    const formulaDays = item.freqPerWeek > 0 ? Math.max(1, Math.round((usesTotal / item.freqPerWeek) * 7)) : 30;
    const expectedDays = learnedAvg || formulaDays;
    const remainingDays = expectedDays - elapsedDays;
    const pctRemaining = Math.max(0, Math.min(100, Math.round((remainingDays / expectedDays) * 100)));
    const endDateISO = addDaysISO(item.startDate, expectedDays);
    const monthlyCost = Math.round((item.price / expectedDays) * 30);

    return {
      isCounter: false,
      usesTotal: Math.round(usesTotal),
      formulaDays,
      learnedAvg,
      hasLearned,
      expectedDays,
      elapsedDays,
      remainingDays,
      pctRemaining,
      endDateISO,
      monthlyCost,
      isLow: remainingDays <= 7 && remainingDays > 0,
      isEmpty: remainingDays <= 0,
    };
  }

  // =========================================================
  // UI HELPERS & RENDER ALL
  // =========================================================
  function triggerShake() {
    const shell = document.querySelector(".app-shell");
    shell.classList.remove("shake");
    void shell.offsetWidth;
    shell.classList.add("shake");
  }

  function showToast(msg) {
    const toast = $("toast");
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.add("hidden"), 3600);
  }

  function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
    });
    if (tabName === "expenses") {
      renderBurnChart(computeMetrics(0));
    }
  }

  function renderAll(animateTransition = false) {
    const m = computeMetrics(0);
    const cfg = ALERT_CONFIG[m.level];

    document.documentElement.dataset.alertLevel = m.level;

    const rank = { safe: 0, caution: 1, warning: 2, critical: 3, dead: 4 };
    if (animateTransition && rank[m.level] > rank[lastAlertLevel]) {
      triggerShake();
      if (m.level === "dead") playSound("flatline");
      else if (m.level === "critical") playSound("alarm");
      else if (m.level === "warning") playSound("warning");
    }
    lastAlertLevel = m.level;

    // Emergency Banner
    const banner = $("emergency-banner");
    if (cfg.banner) {
      $("emergency-banner-text").textContent = cfg.banner;
      banner.classList.remove("hidden");
    } else if (m.overLimitCount > 0) {
      $("emergency-banner-text").textContent = `🚨 CẢNH BÁO: Có ${m.overLimitCount} danh mục đã VỠ TRẦN ngân sách tháng này!`;
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }

    // Header Sound Icon
    $("sound-icon").textContent = state.settings.soundEnabled ? "🔊" : "🔇";
    $("btn-sound").setAttribute("aria-pressed", String(state.settings.soundEnabled));

    // Vital Signs Hero
    $("status-level-text").textContent = cfg.badge;
    $("cycle-chip").textContent = `Còn ${m.cycle.daysUntilPayday} ngày đến kỳ lương (ngày ${state.settings.payday})`;
    $("bpm-value").textContent = cfg.bpm;
    $("ecg-status-code").textContent = cfg.ecgCode;

    const heartEl = document.querySelector(".bpm-heart");
    if (cfg.bpm === 0) {
      heartEl.style.animation = "none";
      heartEl.textContent = "🖤";
    } else {
      heartEl.textContent = "❤️";
      heartEl.style.animation = `heartbeat ${(60 / cfg.bpm).toFixed(2)}s infinite`;
    }

    $("remaining-balance").textContent = formatVND(m.remaining);
    $("spendable-total").textContent = formatVND(m.spendableBudget);
    const lockedSaveInv = state.settings.lockedSavings + (state.settings.lockedInvest || 0);
    $("locked-summary").textContent = lockedSaveInv > 0
      ? `(Đã tách riêng ${formatVND(lockedSaveInv)} tiết kiệm & đầu tư)`
      : `(Bao gồm cả tiền dự trù chi phí cố định)`;

    const rolloverBar = $("rollover-badge-bar");
    if (rolloverBar) {
      if (m.rolloverAmount > 0) {
        rolloverBar.classList.remove("hidden", "is-muted");
        const sourceDetail = m.rolloverSource === "manual"
          ? `Tháng ${m.cycle.currentMonthLabel}: <strong class="mono">${formatVND(m.baseMonthlyBudget)}</strong> + Dư nhập tay: <strong class="mono">${formatVND(m.rolloverAmount)}</strong>`
          : `Tháng ${m.cycle.currentMonthLabel}: <strong class="mono">${formatVND(m.baseMonthlyBudget)}</strong> + Dư tháng ${m.cycle.prevMonthLabel}: <strong class="mono">${formatVND(m.rolloverAmount)}</strong> <span>(kỳ trước đã tiêu ${formatVND(m.prevSpent)})</span>`;
        rolloverBar.innerHTML = `
          <div class="rollover-left">
            <div class="rollover-title">🎁 Tiền dư tháng ${m.cycle.prevMonthLabel} cộng sang: <strong class="mono">+${formatVND(m.rolloverAmount)}</strong></div>
            <div class="rollover-sub">${sourceDetail}</div>
          </div>
          <button type="button" class="rollover-edit-btn" data-open-rollover-settings>⚙️ Chỉnh</button>
        `;
      } else if (m.hasPrevCycleData && m.rolloverEnabled) {
        rolloverBar.classList.remove("hidden");
        rolloverBar.classList.add("is-muted");
        rolloverBar.innerHTML = `
          <div class="rollover-left">
            <div class="rollover-title">📅 Tháng ${m.cycle.prevMonthLabel} không còn dư cộng sang (đã tiêu <strong class="mono">${formatVND(m.prevSpent)}</strong>)</div>
          </div>
          <button type="button" class="rollover-edit-btn" data-open-rollover-settings>⚙️ Chỉnh</button>
        `;
      } else {
        rolloverBar.classList.add("hidden");
      }
    }

    const reserveBar = $("fixed-reserve-bar");
    if (reserveBar) {
      const totalItems = m.fixedPlanStatus.length;
      if (totalItems === 0) {
        reserveBar.classList.add("hidden");
      } else if (m.unpaidFixedTotal > 0) {
        const unpaidCount = totalItems - m.paidFixedCount;
        reserveBar.classList.remove("hidden", "is-done");
        reserveBar.classList.toggle("is-danger", m.freeAfterFixed < 0);
        if (m.freeAfterFixed < 0) {
          reserveBar.innerHTML = `🚨 <strong>Đang tiêu lẹm vào tiền cố định!</strong> Còn ${unpaidCount} khoản cố định chưa đóng (<strong class="mono">${formatVND(m.unpaidFixedTotal)}</strong>) → Thiếu <strong class="mono">${formatVND(Math.abs(m.freeAfterFixed))}</strong>!`;
        } else {
          reserveBar.innerHTML = `📌 Plan cố định chưa đóng: <strong class="mono">${formatVND(m.unpaidFixedTotal)}</strong> (${unpaidCount} khoản) → Rảnh tay tiêu vặt: <strong class="mono">${formatVND(m.freeAfterFixed)}</strong>`;
        }
      } else {
        reserveBar.classList.remove("hidden", "is-danger");
        reserveBar.classList.add("is-done");
        reserveBar.innerHTML = `✅ Đã đóng đủ toàn bộ <strong>${totalItems} khoản chi phí cố định</strong> tháng này!`;
      }
    }

    $("hp-percent").textContent = `${Math.round(m.hpPercent)}%`;
    $("hp-fill").style.width = `${m.hpPercent.toFixed(1)}%`;

    $("wakeup-icon").textContent = cfg.icon;
    $("wakeup-title").textContent = cfg.title;
    let dynamicDesc = cfg.desc;
    if (m.remaining <= 0) {
      dynamicDesc = `Bạn đang âm ${formatVND(Math.abs(m.remaining))} và còn tận ${m.cycle.daysUntilPayday} ngày nữa mới có lương. Hãy khóa ví ngay!`;
    } else if (m.freeAfterFixed < 0) {
      dynamicDesc = `Cảnh báo: Ví bạn còn ${formatVND(m.remaining)} nhưng vẫn còn ${formatVND(m.unpaidFixedTotal)} tiền cố định chưa đóng. Bạn đang tiêu lẹm ${formatVND(Math.abs(m.freeAfterFixed))} vào tiền cố định!`;
    } else if (m.avgDailyBurn > 0 && m.runwayDays < m.cycle.daysUntilPayday) {
      dynamicDesc = `Bạn còn ${m.cycle.daysUntilPayday} ngày mới có lương, nhưng với tốc độ đốt ${formatVND(m.avgDailyBurn)}/ngày hiện tại, ví bạn chỉ trụ nổi ${Math.floor(m.runwayDays)} ngày nữa thôi!`;
    }
    $("wakeup-desc").textContent = dynamicDesc;

    // 4 Reality Tiles
    const tileDaily = $("tile-daily");
    $("daily-safe-limit").textContent = formatVND(Math.max(0, m.dailyRemainingToday));
    if (m.dailyRemainingToday < 0) {
      $("today-spent-sub").textContent = `Vượt hạn mức hôm nay ${formatVND(Math.abs(m.dailyRemainingToday))}!`;
      tileDaily.classList.add("tile-alert");
    } else {
      $("today-spent-sub").textContent = `Đã tiêu hôm nay: ${formatVND(m.todaySpent)} / ${formatVND(m.dailyAllowanceTotal)}`;
      tileDaily.classList.remove("tile-alert");
    }
    const todayPct = m.dailyAllowanceTotal > 0 ? Math.min(100, (m.todaySpent / m.dailyAllowanceTotal) * 100) : (m.todaySpent > 0 ? 100 : 0);
    $("today-progress-fill").style.width = `${todayPct}%`;

    const tileRunway = $("tile-runway");
    if (m.remaining <= 0) {
      $("runway-days").textContent = "0 ngày 💀";
      $("runway-compare").textContent = `Thiếu ${m.cycle.daysUntilPayday} ngày tới kỳ lương!`;
      tileRunway.classList.add("tile-alert");
    } else if (m.avgDailyBurn <= 0) {
      $("runway-days").textContent = `${m.cycle.daysUntilPayday}+ ngày`;
      $("runway-compare").textContent = "Chưa phát sinh chi tiêu";
      tileRunway.classList.remove("tile-alert");
    } else {
      const rDays = Math.floor(m.runwayDays);
      $("runway-days").textContent = rDays > 99 ? "99+ ngày" : `${rDays} ngày`;
      $("runway-compare").textContent = `Đốt TB: ${formatVND(m.avgDailyBurn)}/ngày`;
      tileRunway.classList.toggle("tile-alert", rDays < m.cycle.daysUntilPayday);
    }

    const mealPrice = Math.max(1000, state.settings.mealPrice || 35000);
    const mealsLeft = m.remaining > 0 ? Math.floor(m.remaining / mealPrice) : 0;
    const noodlesLeft = m.remaining > 0 ? Math.floor(m.remaining / 5000) : 0;
    $("survival-meals").textContent = `${mealsLeft.toLocaleString("vi-VN")} bữa cơm`;
    $("survival-noodles").textContent = `Hoặc ${noodlesLeft.toLocaleString("vi-VN")} gói mì tôm`;

    $("impulse-saved").textContent = formatVND(state.impulseSavedTotal);
    $("impulse-saved-count").textContent = `${state.impulseSavedCount} lần kìm lòng thành công`;

    // Tab 1 Badge (Over-limit categories)
    const overBadge = $("badge-over-limits");
    if (m.overLimitCount > 0) {
      overBadge.textContent = `${m.overLimitCount} vỡ trần`;
      overBadge.classList.remove("hidden");
    } else {
      overBadge.classList.add("hidden");
    }

    // Render 2 tabs
    renderQuickPresets();
    renderFixedChecklist(m);
    renderNeedWant(m);
    renderCategoryBreakdown(m);
    renderExpenseList();
    renderBurnChart(m);
    renderConsumablesTab();
    updatePainPreview();
  }

  // =========================================================
  // QUICK RECURRING PRESETS (1-TAP) & VIETNAMESE VOICE INPUT
  // =========================================================
  function renderQuickPresets() {
    const bar = $("quick-presets-bar");
    const manageList = $("qp-manage-list");
    const presets = state.quickPresets || [];

    if (bar) {
      if (presets.length === 0) {
        bar.innerHTML = `<span class="panel-hint">Chưa có nút chọn nhanh. Bấm "+ Tùy chỉnh" để thêm Cafe, Xăng, Gửi xe...</span>`;
      } else {
        bar.innerHTML = presets
          .map((p) => `
            <button type="button" class="preset-pill" data-quick-preset="${p.id}" title="Bấm 1 chạm để ghi ngay ${escapeHTML(p.title)} (${formatVND(p.amount)})">
              <span>${p.icon || "⚡"}</span>
              <span>${escapeHTML(p.title)}</span>
              <span class="preset-pill-price">${formatShortVND(p.amount)}</span>
            </button>
          `)
          .join("");
      }
    }

    if (manageList) {
      if (presets.length === 0) {
        manageList.innerHTML = `<div class="empty-state" style="padding:18px">Chưa có nút chọn nhanh nào.</div>`;
      } else {
        manageList.innerHTML = presets
          .map((p) => `
            <div class="expense-item">
              <div class="expense-left">
                <div class="expense-cat-icon">${p.icon || "⚡"}</div>
                <div class="expense-info">
                  <div class="expense-title">${escapeHTML(p.title)}</div>
                  <div class="expense-meta">
                    <span>${(CATEGORIES[p.category] || CATEGORIES.other).label}</span>
                    <span>•</span>
                    <span>${p.need === "want" ? "🔥 Muốn" : "🛡️ Cần"}</span>
                  </div>
                </div>
              </div>
              <div class="expense-right">
                <strong class="mono">${formatVND(p.amount)}</strong>
                <button type="button" class="delete-btn" data-del-qp="${p.id}" title="Xóa nút nhanh này">✕</button>
              </div>
            </div>
          `)
          .join("");
      }
    }
  }

  function parseVietnameseVoiceExpense(rawText) {
    let text = String(rawText || "").trim();
    const lower = text.toLowerCase();
    let amount = 0;
    let matchedMoneyStr = "";

    // 1. Patterns like "1 triệu 2", "1,5 triệu", "2 triệu", "1 củ 5"
    const mTrieu = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:triệu|củ)(?:\s*(\d+))?/);
    if (mTrieu) {
      matchedMoneyStr = mTrieu[0];
      const base = parseFloat(mTrieu[1].replace(",", "."));
      const sub = mTrieu[2] ? parseInt(mTrieu[2], 10) : 0;
      const subMul = mTrieu[2] ? (mTrieu[2].length === 1 ? 100000 : mTrieu[2].length === 2 ? 10000 : 1000) : 0;
      amount = Math.round(base * 1000000 + sub * subMul);
    }

    // 2. Patterns like "2 trăm rưỡi", "3 trăm", "5 trăm nghìn"
    if (!amount) {
      const mTram = lower.match(/(\d+)\s*trăm(?:\s*(rưỡi|\d+))?(?:\s*(?:nghìn|ngàn|k|đồng))?/);
      if (mTram) {
        matchedMoneyStr = mTram[0];
        const base = parseInt(mTram[1], 10) * 100000;
        const extra = mTram[2] === "rưỡi" ? 50000 : (mTram[2] ? parseInt(mTram[2], 10) * (mTram[2].length === 1 ? 10000 : 1000) : 0);
        amount = base + extra;
      }
    }

    // 3. Patterns like "25 nghìn", "80k", "45 ngàn", "50 cành", "25.000 đồng"
    if (!amount) {
      const mNghin = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:nghìn|ngàn|k|cành|lít|xị)\b/);
      if (mNghin) {
        matchedMoneyStr = mNghin[0];
        const unit = mNghin[0].includes("lít") || mNghin[0].includes("xị") ? 100000 : 1000;
        amount = Math.round(parseFloat(mNghin[1].replace(",", ".")) * unit);
      }
    }

    // 4. Plain large number like "25.000", "5000", "150000"
    if (!amount) {
      const mPlain = lower.match(/\b(\d{1,3}(?:[.,]\d{3})+|\d{4,8})\b(?:\s*(?:đồng|đ|vnd))?/);
      if (mPlain) {
        matchedMoneyStr = mPlain[0];
        amount = parseInt(mPlain[1].replace(/[.,]/g, ""), 10);
      }
    }

    // 5. Simple Vietnamese spoken words for small numbers ("năm nghìn", "mười nghìn", "hai mươi nghìn")
    if (!amount) {
      const wordNums = { "năm": 5, "mười": 10, "mười lăm": 15, "hai mươi": 20, "hai lăm": 25, "ba mươi": 30, "ba lăm": 35, "bốn mươi": 40, "năm mươi": 50, "sáu mươi": 60, "bảy mươi": 70, "tám mươi": 80, "chín mươi": 90 };
      for (const [w, val] of Object.entries(wordNums)) {
        const re = new RegExp(`\\b${w}\\s*(?:nghìn|ngàn|k)\\b`);
        const mW = lower.match(re);
        if (mW) {
          matchedMoneyStr = mW[0];
          amount = val * 1000;
          break;
        }
      }
    }

    // Clean title by removing the matched money phrase & trailing filler words
    let title = text;
    if (matchedMoneyStr) {
      const idx = lower.indexOf(matchedMoneyStr);
      if (idx !== -1) {
        title = (text.slice(0, idx) + " " + text.slice(idx + matchedMoneyStr.length)).trim();
      }
    }
    title = title.replace(/^(?:chi|mua|trả|hết|tốn|tiền)\s+/i, "").replace(/\s+(?:hết|giá|là|tốn|đồng)$/i, "").replace(/\s{2,}/g, " ").trim();
    if (title) title = title.charAt(0).toUpperCase() + title.slice(1);

    // Auto-detect category & need
    let category = "other";
    let need = "need";
    if (/cafe|cà phê|trà sữa|bạc xỉu|matcha|ăn vặt|bánh|sinh tố|nước ép|trà đào/.test(lower)) {
      category = "coffee";
      need = "want";
    } else if (/xăng|gửi xe|giữ xe|grab|be\b|xanh sm|taxi|sửa xe|rửa xe|thay nhớt|vé xe/.test(lower)) {
      category = "transport";
      need = "need";
    } else if (/cơm|phở|bún|hủ tiếu|bánh mì|ăn sáng|ăn trưa|ăn tối|siêu thị|đi chợ|rau|thịt|trứng|gạo/.test(lower)) {
      category = "food";
      need = "need";
    } else if (/shopee|lazada|tiktok|áo|quần|giày|dép|túi|mỹ phẩm|son|sale|mua sắm/.test(lower)) {
      category = "shopping";
      need = "want";
    } else if (/nhậu|bia|rượu|phim|rạp|game|karaoke|bida|đi chơi|du lịch|nướng|lẩu/.test(lower)) {
      category = "entertainment";
      need = "want";
    } else if (/tiền nhà|phòng trọ|thuê nhà|tiền trọ|chung cư|phí quản lý/.test(lower)) {
      category = "housing";
      need = "need";
    } else if (/điện|nước|wifi|internet|mạng|4g|điện thoại/.test(lower)) {
      category = "bills";
      need = "need";
    } else if (/thuốc|khám|bệnh viện|nha khoa|vitamin|bác sĩ/.test(lower)) {
      category = "health";
      need = "need";
    } else if (/tín ngưỡng|cúng|chùa|nhà thờ|đi lễ|nhang|hương|công đức|từ thiện|hương khói/.test(lower)) {
      category = "faith";
      need = "need";
    } else if (/hiếu hỉ|đám cưới|đám ma|thôi nôi|đầy tháng|mừng cưới|phúng điếu|quà biếu|lì xì|sinh nhật/.test(lower)) {
      category = "gifts";
      need = "need";
    }

    return { title: title || rawText, amount, category, need };
  }

  let activeRecognition = null;

  function toggleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("❌ Trình duyệt này chưa hỗ trợ nhập giọng nói. Hãy thử Chrome hoặc Safari mới nhất!");
      return;
    }

    const btn = $("btn-voice-input");
    const btnText = $("voice-btn-text");
    const statusBar = $("voice-status-bar");
    const statusText = $("voice-status-text");

    if (activeRecognition) {
      activeRecognition.stop();
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "vi-VN";
    rec.interimResults = true;
    rec.continuous = false;
    activeRecognition = rec;

    btn.classList.add("listening");
    btnText.textContent = "Đang nghe...";
    statusBar.classList.remove("hidden");
    statusText.textContent = 'Đang lắng nghe... Hãy nói VD: "Cafe sữa bác 8 25 nghìn" hoặc "Đổ xăng 80k"';

    let finalTranscript = "";

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript;
        else interim += event.results[i][0].transcript;
      }
      statusText.textContent = `🎙️ "${(finalTranscript || interim).trim()}"`;
    };

    rec.onerror = (e) => {
      showToast(e.error === "not-allowed" ? "⚠️ Bạn cần cấp quyền Micro cho trình duyệt để nói!" : `⚠️ Không nghe rõ (${e.error}), thử nói lại nhé!`);
    };

    rec.onend = () => {
      activeRecognition = null;
      btn.classList.remove("listening");
      btnText.textContent = "Nói để ghi";

      if (finalTranscript.trim()) {
        const parsed = parseVietnameseVoiceExpense(finalTranscript.trim());
        $("exp-title").value = parsed.title;
        if (parsed.amount > 0) {
          $("exp-amount").value = parsed.amount.toLocaleString("vi-VN");
        }
        $("exp-category").value = parsed.category;
        const radio = document.querySelector(`input[name="exp-need"][value="${parsed.need}"]`);
        if (radio) radio.checked = true;
        updatePainPreview();

        statusText.textContent = parsed.amount > 0
          ? `✅ Đã điền: "${parsed.title}" — ${formatVND(parsed.amount)}. Kiểm tra rồi bấm "Ghi nhận chi tiêu"!`
          : `🎙️ Đã nghe "${parsed.title}" — hãy nhập thêm số tiền nhé!`;
        setTimeout(() => statusBar.classList.add("hidden"), 5500);
      } else {
        statusBar.classList.add("hidden");
      }
    };

    try {
      rec.start();
    } catch {
      activeRecognition = null;
      btn.classList.remove("listening");
      btnText.textContent = "Nói để ghi";
      statusBar.classList.add("hidden");
    }
  }

  // =========================================================
  // TAB 1: CATEGORY LIMITS & ANALYTICS
  // =========================================================
  function renderNeedWant(m) {
    const total = m.needTotal + m.wantTotal;
    if (total === 0) {
      $("nw-need-pct").textContent = "0%";
      $("nw-want-pct").textContent = "0%";
      $("nw-need-fill").style.width = "50%";
      $("nw-want-fill").style.width = "50%";
      $("nw-verdict").textContent = "Chưa có dữ liệu chi tiêu trong chu kỳ này.";
      return;
    }

    const needPct = Math.round((m.needTotal / total) * 100);
    const wantPct = 100 - needPct;
    $("nw-need-pct").textContent = `${needPct}%`;
    $("nw-want-pct").textContent = `${wantPct}%`;
    $("nw-need-fill").style.width = `${needPct}%`;
    $("nw-want-fill").style.width = `${wantPct}%`;

    if (wantPct >= 50) {
      $("nw-verdict").textContent = `🚨 Hơn nửa tiền (${formatVND(m.wantTotal)}) đang bay vào các khoản "Muốn / Bốc đồng"! Đây là thủ phạm khiến ví bạn cạn máu.`;
    } else if (wantPct >= 30) {
      $("nw-verdict").textContent = `⚠️ Khoản hưởng thụ chiếm ${wantPct}% (${formatVND(m.wantTotal)}). Hãy giữ nó dưới 25% để an toàn.`;
    } else {
      $("nw-verdict").textContent = `💚 Kỷ luật tốt! Bạn chi phần lớn cho nhu cầu sinh tồn thiết yếu (${formatVND(m.needTotal)}).`;
    }
  }

  function renderFixedChecklist(m) {
    const container = $("fixed-checklist");
    const summaryEl = $("fixed-checklist-summary");
    if (!container) return;

    const items = m.fixedPlanStatus || [];
    if (items.length === 0) {
      if (summaryEl) summaryEl.textContent = "Chưa có khoản nào";
      container.innerHTML = `<div class="panel-hint" style="text-align:center; padding:10px 4px;">Chưa có kế hoạch chi phí cố định. Bấm <strong>⚙️ Sửa plan</strong> để thêm tiền nhà, điện nước...</div>`;
      return;
    }

    if (summaryEl) {
      summaryEl.textContent = `Đã đóng ${m.paidFixedCount}/${items.length} • Còn dự trù ${formatVND(m.unpaidFixedTotal)}`;
    }

    container.innerHTML = items
      .map(({ fx, isPaid, paidExp, plannedAmount }) => {
        const cat = CATEGORIES[fx.category] || CATEGORIES.bills;
        if (isPaid) {
          return `
            <div class="fx-check-row is-paid">
              <div class="fx-check-left">
                <span class="fx-check-icon">${cat.icon}</span>
                <div class="fx-check-info">
                  <div class="fx-check-name">${escapeHTML(fx.name)}</div>
                  <div class="fx-check-meta">✓ Đã đóng • ${formatVND(paidExp.amount)}</div>
                </div>
              </div>
              <button type="button" class="fx-undo-btn" data-unpay-fx="${paidExp.id}" title="Hoàn tác về chưa đóng">Hoàn tác</button>
            </div>
          `;
        }
        return `
          <div class="fx-check-row">
            <div class="fx-check-left">
              <span class="fx-check-icon">${cat.icon}</span>
              <div class="fx-check-info">
                <div class="fx-check-name">${escapeHTML(fx.name)}</div>
                <div class="fx-check-meta">${cat.label} • <strong class="mono">${formatVND(plannedAmount)}</strong></div>
              </div>
            </div>
            <button type="button" class="fx-pay-btn" data-pay-fx="${fx.id}" title="Đánh dấu đã đóng và trừ tiền thật khỏi ví">✅ Đã đóng</button>
          </div>
        `;
      })
      .join("");
  }

  function renderCategoryBreakdown(m) {
    const container = $("category-breakdown");
    const keys = new Set([
      ...Object.keys(m.categorySpent),
      ...Object.entries(state.categoryLimits || {}).filter(([, v]) => v > 0).map(([k]) => k),
    ]);

    if (keys.size === 0) {
      container.innerHTML = `<div class="empty-state">Chưa có khoản chi hay hạn mức nào. Bấm "⚙️ Đặt hạn mức" để khóa trần từng mục!</div>`;
      return;
    }

    const rows = Array.from(keys).map((catKey) => {
      const spent = m.categorySpent[catKey] || 0;
      const limit = Number(state.categoryLimits?.[catKey]) || 0;
      const ratio = limit > 0 ? spent / limit : 0;
      return { catKey, spent, limit, ratio };
    });

    // Sort: over-limit first, then by highest ratio/spent
    rows.sort((a, b) => (b.ratio - a.ratio) || (b.spent - a.spent));
    const maxSpent = Math.max(1, ...rows.map((r) => r.spent));

    container.innerHTML = rows
      .map(({ catKey, spent, limit, ratio }) => {
        const info = CATEGORIES[catKey] || CATEGORIES.other;
        let barClass = "";
        let tagHtml = "";
        let barW = 0;
        let rightText = "";

        if (limit > 0) {
          const pct = Math.round(ratio * 100);
          barW = Math.min(100, Math.max(spent > 0 ? 5 : 0, pct));
          if (spent > limit) {
            barClass = "over";
            tagHtml = `<span class="cat-limit-tag over">🚨 VỠ TRẦN +${formatShortVND(spent - limit)}</span>`;
          } else if (pct >= 75) {
            barClass = "warn";
            tagHtml = `<span class="cat-limit-tag warn">⚠️ ${pct}%</span>`;
          }
          rightText = `<strong>${formatVND(spent)}</strong> <small style="color:var(--text-dim)">/ ${formatShortVND(limit)}</small>`;
        } else {
          barW = Math.max(6, (spent / maxSpent) * 100);
          const pctOfTotal = m.totalSpent > 0 ? Math.round((spent / m.totalSpent) * 100) : 0;
          rightText = `<strong>${formatVND(spent)}</strong> <small style="color:var(--text-dim)">(${pctOfTotal}%)</small>`;
        }

        const fixedAmt = m.categoryFixedSpent?.[catKey] || 0;
        const fixedNoteHtml = fixedAmt > 0
          ? `<span class="cat-fixed-note">(plan chưa đóng: ${formatShortVND(fixedAmt)})</span>`
          : "";

        return `
          <div class="cat-row">
            <div class="cat-row-top">
              <span>${info.icon} ${info.label}${fixedNoteHtml}${tagHtml}</span>
              <span class="mono">${rightText}</span>
            </div>
            <div class="cat-bar-bg">
              <div class="cat-bar-fill ${barClass}" style="width:${barW}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderExpenseList() {
    const listEl = $("expense-list");
    const typeFilter = $("filter-type").value;
    const dateFilter = $("filter-date")?.value || "";
    const query = $("filter-search").value.trim().toLowerCase();

    const clearDateBtn = $("btn-clear-filter-date");
    if (clearDateBtn) clearDateBtn.classList.toggle("hidden", !dateFilter);

    const filtered = state.expenses
      .filter((e) => (!dateFilter ? true : e.date === dateFilter))
      .filter((e) => (typeFilter === "all" ? true : e.need === typeFilter))
      .filter((e) => (!query ? true : e.title.toLowerCase().includes(query) || (CATEGORIES[e.category]?.label || "").toLowerCase().includes(query)))
      .sort((a, b) => (b.date.localeCompare(a.date) || b.id.localeCompare(a.id)));

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state">${dateFilter ? `Không có khoản chi nào trong ngày ${formatDateVN(dateFilter)}.` : "Không tìm thấy khoản chi tiêu nào."}</div>`;
      return;
    }

    const hourly = Math.max(1000, state.settings.hourlyWage || 65000);

    listEl.innerHTML = filtered
      .map((e) => {
        const cat = CATEGORIES[e.category] || CATEGORIES.other;
        const hrs = (e.amount / hourly).toFixed(1);
        const tagHtml = e.need === "want" ? `<span class="tag-want">🔥 Muốn</span>` : `<span class="tag-need">🛡️ Cần</span>`;

        return `
          <div class="expense-item" data-id="${e.id}">
            <div class="expense-left">
              <div class="expense-cat-icon">${cat.icon}</div>
              <div class="expense-info">
                <div class="expense-title">${escapeHTML(e.title)}</div>
                <div class="expense-meta">
                  <span>${formatDateVN(e.date)}</span>
                  <span>•</span>
                  <span>${cat.label}</span>
                  ${tagHtml}
                </div>
              </div>
            </div>
            <div class="expense-right">
              <div class="expense-amount-wrap">
                <div class="expense-amount mono">-${formatVND(e.amount)}</div>
                <div class="expense-hours mono">≈ ${hrs}h làm việc</div>
              </div>
              <button type="button" class="dup-btn" data-duplicate="${e.id}" title="Nhân bản khoản chi này cho hôm nay">📋</button>
              <button type="button" class="edit-btn" data-edit="${e.id}" title="Chỉnh sửa khoản chi này">✏️</button>
              <button type="button" class="delete-btn" data-delete="${e.id}" title="Xóa khoản chi này">✕</button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  // =========================================================
  // TAB 2: CONSUMABLES LIFECYCLE TRACKER (CHU KỲ ĐỒ DÙNG)
  // =========================================================
  function renderConsumablesTab() {
    const items = state.consumables || [];
    const enriched = items.map((item) => ({ item, stats: calcConsumableStats(item) }));

    const totalMonthly = enriched.reduce((sum, x) => sum + x.stats.monthlyCost, 0);
    const lowOrEmptyCount = enriched.filter((x) => x.stats.isLow || x.stats.isEmpty).length;

    $("cons-monthly-total").textContent = `${formatVND(totalMonthly)}/tháng`;
    $("cons-active-count").textContent = `Đang theo dõi ${items.length} món đồ tiêu hao`;
    $("cons-low-count").textContent = lowOrEmptyCount > 0 ? `${lowOrEmptyCount} món sắp/đã hết!` : "Đều còn dư dả";
    $("cons-alert-card").classList.toggle("alert-highlight", lowOrEmptyCount > 0);

    const lowBadge = $("badge-low-consumables");
    if (lowOrEmptyCount > 0) {
      lowBadge.textContent = `${lowOrEmptyCount} sắp hết`;
      lowBadge.classList.remove("hidden");
    } else {
      lowBadge.classList.add("hidden");
    }

    const synced = Number(state.settings.syncedConsumableCost) || 0;
    if (synced > 0 && synced === totalMonthly) {
      $("cons-sync-status").textContent = `✅ Đã cộng ${formatVND(synced)}/tháng vào Chi Cố Định`;
    } else if (synced > 0) {
      $("cons-sync-status").textContent = `Đang cộng ${formatVND(synced)}/tháng (bấm để cập nhật thành ${formatVND(totalMonthly)})`;
    } else {
      $("cons-sync-status").textContent = `Bấm để tự cộng ${formatVND(totalMonthly)}/tháng vào Chi Cố Định`;
    }

    const listEl = $("consumables-list");
    if (enriched.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Chưa có món đồ nào. Hãy thêm chai dầu gội, nước giặt... để app tính ngày hết & chi phí cố định!</div>`;
      return;
    }

    // Sort: empty/low first, then soonest to run out
    enriched.sort((a, b) => {
      const rankA = a.stats.isEmpty ? 0 : (a.stats.isLow ? 1 : 2);
      const rankB = b.stats.isEmpty ? 0 : (b.stats.isLow ? 1 : 2);
      if (rankA !== rankB) return rankA - rankB;
      return a.stats.remainingDays - b.stats.remainingDays;
    });

    listEl.innerHTML = enriched
      .map(({ item, stats }) => {
        const cardClass = stats.isEmpty ? "consumable-empty" : (stats.isLow ? "consumable-low" : "");
        const barColor = stats.isEmpty ? "#ef4444" : (stats.isLow ? "#f59e0b" : "var(--accent)");

        if (stats.isCounter) {
          let stockText = "";
          if (stats.isEmpty) {
            stockText = `🚨 Đã hết sạch (0 / ${item.volume} ${item.unit}) — Mua gói mới nhé!`;
          } else if (stats.isLow) {
            stockText = `🔔 Sắp hết! Chỉ còn ${stats.remainingStock} / ${item.volume} ${item.unit}`;
          } else {
            stockText = `Còn ${stats.remainingStock} / ${item.volume} ${item.unit} (đã dùng ${stats.usedStock})`;
          }

          const monthlyPill = stats.monthlyCost > 0
            ? `${formatShortVND(stats.monthlyCost)}/tháng`
            : `Đang đo...`;

          let footerNote = "";
          if (stats.hasLearned) {
            footerNote = `<span class="cons-learned">🧠 Đã học thực tế: TB ${stats.learnedAvg} ngày/gói (${item.historyDays.length} lần)</span>`;
          } else if (stats.usedStock > 0 && stats.elapsedDays >= 1) {
            footerNote = `<span class="cons-meta">Đang đo: dùng ${stats.usedStock} ${item.unit} trong ${stats.elapsedDays} ngày → ước tính ~${stats.expectedDays} ngày/gói</span>`;
          } else {
            footerNote = `<span class="cons-meta">Mở dùng từ ${formatDateVN(item.startDate)} • Bấm −1 mỗi lần xài</span>`;
          }

          return `
            <div class="consumable-card ${cardClass}">
              <div class="cons-header">
                <div>
                  <div class="cons-name">${escapeHTML(item.name)}</div>
                  <div class="cons-meta">${formatVND(item.price)} • ${item.volume} ${item.unit} • 🔢 Đếm tồn thực tế</div>
                </div>
                <span class="cons-monthly-pill mono">${monthlyPill}</span>
              </div>

              <div>
                <div class="cons-bar-meta">
                  <span>${stockText}</span>
                  <strong class="mono">${stats.pctRemaining}%</strong>
                </div>
                <div class="mini-progress" style="height:8px">
                  <div class="mini-progress-fill" style="width:${stats.pctRemaining}%; background:${barColor}"></div>
                </div>
              </div>

              <div class="cons-counter-bar">
                <button type="button" class="cons-dec-btn" data-cons-dec="${item.id}" ${stats.remainingStock <= 0 ? "disabled" : ""}>− 1 ${escapeHTML(item.unit)}</button>
                <button type="button" class="cons-adj-btn" data-cons-inc="${item.id}" title="Hoàn tác +1" ${stats.remainingStock >= item.volume ? "disabled" : ""}>+1</button>
                <button type="button" class="cons-adj-btn" data-cons-set="${item.id}" title="Nhập nhanh số còn lại">✏️ Sửa còn lại</button>
              </div>

              <div class="cons-footer">
                ${footerNote}
                <div style="display:flex; gap:6px; align-items:center;">
                  <button type="button" class="ghost-btn" data-restock-id="${item.id}">✅ Đã hết / Mua lại</button>
                  <button type="button" class="delete-btn" data-del-cons="${item.id}" title="Xóa món này">✕</button>
                </div>
              </div>
            </div>
          `;
        }

        let countdownText = "";
        if (stats.isEmpty) {
          countdownText = `🚨 Quá hạn ${Math.abs(stats.remainingDays)} ngày — Cần mua ngay!`;
        } else if (stats.isLow) {
          countdownText = `🔔 Còn ~${stats.remainingDays} ngày nữa hết (${formatDateVN(stats.endDateISO)})`;
        } else {
          countdownText = `Còn ~${stats.remainingDays} ngày (hết dự kiến ${formatDateVN(stats.endDateISO)})`;
        }

        const learnedHtml = stats.hasLearned
          ? `<span class="cons-learned">🧠 Đã học thực tế: TB ${stats.learnedAvg} ngày/chai (${item.historyDays.length} lần)</span>`
          : `<span class="cons-meta">Ước tính: ${stats.expectedDays} ngày (${stats.usesTotal} lần dùng)</span>`;

        return `
          <div class="consumable-card ${cardClass}">
            <div class="cons-header">
              <div>
                <div class="cons-name">${escapeHTML(item.name)}</div>
                <div class="cons-meta">${formatVND(item.price)} • ${item.volume}${item.unit} (${item.perUse}${item.unit}/lần • ${item.freqPerWeek} lần/tuần)</div>
              </div>
              <span class="cons-monthly-pill mono">${formatShortVND(stats.monthlyCost)}/tháng</span>
            </div>

            <div>
              <div class="cons-bar-meta">
                <span>${countdownText}</span>
                <strong class="mono">${stats.pctRemaining}%</strong>
              </div>
              <div class="mini-progress" style="height:8px">
                <div class="mini-progress-fill" style="width:${stats.pctRemaining}%; background:${barColor}"></div>
              </div>
            </div>

            <div class="cons-footer">
              ${learnedHtml}
              <div style="display:flex; gap:6px; align-items:center;">
                <button type="button" class="ghost-btn" data-restock-id="${item.id}">✅ Đã hết / Mua lại</button>
                <button type="button" class="delete-btn" data-del-cons="${item.id}" title="Xóa món này">✕</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function getSelectedConsMode() {
    const checked = document.querySelector('input[name="cons-mode"]:checked');
    return checked ? checked.value : "auto";
  }

  function updateConsModeUI() {
    const isCounter = getSelectedConsMode() === "counter";
    document.querySelectorAll(".cons-auto-only").forEach((el) => {
      el.classList.toggle("hidden", isCounter);
    });
    if ($("cons-counter-tip")) {
      $("cons-counter-tip").classList.toggle("hidden", !isCounter);
    }
    if (isCounter && $("cons-preview")) {
      $("cons-preview").classList.add("hidden");
    } else {
      updateConsumablePreview();
    }
  }

  function updateConsumablePreview() {
    const box = $("cons-preview");
    if (getSelectedConsMode() === "counter") {
      box.classList.add("hidden");
      return;
    }
    const price = parseVND($("cons-price").value);
    const volume = parseFloat($("cons-volume").value) || 0;
    const perUse = parseFloat($("cons-per-use").value) || 0;
    const freq = parseFloat($("cons-freq-week").value) || 0;
    const startDate = $("cons-start-date").value || todayISO();

    if (volume <= 0 || perUse <= 0 || freq <= 0) {
      box.classList.add("hidden");
      return;
    }

    const uses = volume / perUse;
    const days = Math.max(1, Math.round((uses / freq) * 7));
    const months = (days / 30).toFixed(1);
    const endDate = addDaysISO(startDate, days);
    const monthlyCost = price > 0 ? Math.round((price / days) * 30) : 0;

    $("cons-preview-days").textContent = `~${days} ngày (${months} tháng)`;
    $("cons-p-uses").textContent = `${Math.round(uses)} lần`;
    $("cons-p-duration").textContent = `${days} ngày`;
    $("cons-p-enddate").textContent = formatDateVN(endDate);
    $("cons-p-monthly").textContent = `${formatVND(monthlyCost)}/tháng`;
    box.classList.remove("hidden");
  }

  // =========================================================
  // 7-DAY BURN RATE CANVAS CHART
  // =========================================================
  function renderBurnChart(m) {
    const canvas = $("burn-chart");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, rect.width || 400);
    const height = 200;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const days = [];
    for (let i = 6; i >= 0; i--) {
      const iso = daysAgoISO(i);
      const total = state.expenses
        .filter((e) => e.date === iso)
        .reduce((sum, e) => sum + e.amount, 0);
      const parts = iso.split("-");
      days.push({ iso, label: i === 0 ? "Hôm nay" : `${parts[2]}/${parts[1]}`, total });
    }

    const safeLine = Math.max(10000, m.dailyAllowanceTotal);
    const maxVal = Math.max(safeLine * 1.25, ...days.map((d) => d.total), 50000);

    const padTop = 22;
    const padBottom = 30;
    const padLeft = 10;
    const padRight = 10;
    const chartH = height - padTop - padBottom;
    const chartW = width - padLeft - padRight;

    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, padTop + chartH);
    ctx.lineTo(width - padRight, padTop + chartH);
    ctx.stroke();

    const slotW = chartW / days.length;
    const barW = Math.min(34, slotW * 0.56);
    const accentColor = ALERT_CONFIG[m.level].color;

    days.forEach((d, idx) => {
      const x = padLeft + idx * slotW + (slotW - barW) / 2;
      const barH = (d.total / maxVal) * chartH;
      const isOver = d.total > safeLine;

      ctx.fillStyle = isOver ? "#ef4444" : accentColor;
      ctx.globalAlpha = d.total > 0 ? 0.88 : 0.18;

      const r = 5;
      const h = Math.max(3, barH);
      const topY = padTop + chartH - h;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, topY, barW, h, [r, r, 0, 0]) : ctx.rect(x, topY, barW, h);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (d.total > 0) {
        ctx.fillStyle = isOver ? "#fca5a5" : "#d1d5db";
        ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(formatShortVND(d.total), x + barW / 2, Math.max(12, topY - 5));
      }

      ctx.fillStyle = idx === 6 ? "#f3f4f6" : "#9ca3af";
      ctx.font = idx === 6 ? "700 10px 'Be Vietnam Pro', sans-serif" : "500 10px 'Be Vietnam Pro', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(d.label, x + barW / 2, height - 10);
    });

    const safeY = padTop + chartH - (safeLine / maxVal) * chartH;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padLeft, safeY);
    ctx.lineTo(width - padRight, safeY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#34d399";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText(`Mức an toàn: ${formatShortVND(safeLine)}/ngày`, width - padRight, Math.max(12, safeY - 5));
  }

  // =========================================================
  // LIVE ECG HEARTBEAT MONITOR ANIMATION
  // =========================================================
  const ecgCanvas = $("ecg-canvas");
  const ecgCtx = ecgCanvas.getContext("2d");
  let ecgPoints = [];
  let ecgPhase = 0;

  function sampleECG(phase, isFlatline) {
    if (isFlatline) return 0;
    const t = phase % 1;
    if (t > 0.12 && t < 0.2) return Math.sin(((t - 0.12) / 0.08) * Math.PI) * 0.16;
    if (t >= 0.25 && t < 0.28) return -0.18;
    if (t >= 0.28 && t < 0.32) return 0.92;
    if (t >= 0.32 && t < 0.36) return -0.34;
    if (t >= 0.44 && t < 0.56) return Math.sin(((t - 0.44) / 0.12) * Math.PI) * 0.26;
    return 0;
  }

  function animateECG() {
    const level = document.documentElement.dataset.alertLevel || "safe";
    const cfg = ALERT_CONFIG[level];
    const w = ecgCanvas.width;
    const h = ecgCanvas.height;
    const midY = h * 0.55;

    const speed = cfg.bpm === 0 ? 0.005 : (cfg.bpm / 60) * 0.017;
    ecgPhase += speed;

    const val = sampleECG(ecgPhase, cfg.bpm === 0);
    ecgPoints.push(val);
    if (ecgPoints.length > w / 2) ecgPoints.shift();

    ecgCtx.fillStyle = "rgba(4, 8, 14, 1)";
    ecgCtx.fillRect(0, 0, w, h);

    ecgCtx.strokeStyle = "rgba(255, 255, 255, 0.045)";
    ecgCtx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 24) {
      ecgCtx.beginPath();
      ecgCtx.moveTo(gx, 0);
      ecgCtx.lineTo(gx, h);
      ecgCtx.stroke();
    }
    for (let gy = 0; gy < h; gy += 24) {
      ecgCtx.beginPath();
      ecgCtx.moveTo(0, gy);
      ecgCtx.lineTo(w, gy);
      ecgCtx.stroke();
    }

    ecgCtx.strokeStyle = cfg.color;
    ecgCtx.lineWidth = 2.2;
    ecgCtx.shadowBlur = 10;
    ecgCtx.shadowColor = cfg.color;
    ecgCtx.beginPath();
    ecgPoints.forEach((p, idx) => {
      const x = idx * 2;
      const y = midY - p * (h * 0.42);
      if (idx === 0) ecgCtx.moveTo(x, y);
      else ecgCtx.lineTo(x, y);
    });
    ecgCtx.stroke();
    ecgCtx.shadowBlur = 0;

    if (ecgPoints.length > 0) {
      const lastX = (ecgPoints.length - 1) * 2;
      const lastY = midY - ecgPoints[ecgPoints.length - 1] * (h * 0.42);
      ecgCtx.fillStyle = "#ffffff";
      ecgCtx.beginPath();
      ecgCtx.arc(lastX, lastY, 3, 0, Math.PI * 2);
      ecgCtx.fill();
    }

    requestAnimationFrame(animateECG);
  }

  // =========================================================
  // LIVE PAIN-OF-PAYING PREVIEW (WITH CATEGORY LIMIT CHECK)
  // =========================================================
  function getCategoryBreachInfo(category, amount) {
    const limit = Number(state.categoryLimits?.[category]) || 0;
    if (limit <= 0) return null;
    const m = computeMetrics(0);
    const current = m.categorySpent[category] || 0;
    const after = current + amount;
    if (after > limit) {
      return {
        categoryLabel: (CATEGORIES[category] || CATEGORIES.other).label,
        limit,
        after,
        overBy: after - limit,
      };
    }
    return null;
  }

  function updatePainPreview() {
    const amount = parseVND($("exp-amount").value);
    const preview = $("pain-preview");
    const cancelImpulseBtn = $("btn-cancel-impulse");

    if (amount <= 0) {
      preview.classList.add("hidden");
      cancelImpulseBtn.classList.add("hidden");
      return;
    }

    const category = $("exp-category").value;
    const before = computeMetrics(0);
    const after = computeMetrics(amount);
    const catBreach = getCategoryBreachInfo(category, amount);

    const hourly = Math.max(1000, state.settings.hourlyWage || 65000);
    const mealPrice = Math.max(1000, state.settings.mealPrice || 35000);

    $("pain-hours").textContent = `${(amount / hourly).toFixed(1)} giờ làm`;
    $("pain-meals").textContent = `${(amount / mealPrice).toFixed(1)} bữa cơm`;
    $("pain-new-daily").textContent = formatVND(Math.max(0, after.remaining / after.cycle.daysUntilPayday));
    $("pain-new-hp").textContent = `${Math.round(after.hpPercent)}%`;

    const needVal = document.querySelector('input[name="exp-need"]:checked')?.value || "need";
    const rank = { safe: 0, caution: 1, warning: 2, critical: 3, dead: 4 };
    const dropsLevel = rank[after.level] > rank[before.level];
    const isHighPain = Boolean(catBreach) || dropsLevel || after.level === "critical" || after.level === "dead" || amount > before.dailyRemainingToday;

    preview.classList.toggle("pain-high", isHighPain);

    const tag = $("pain-severity-tag");
    const note = $("pain-warning-note");

    if (after.remaining <= 0) {
      tag.textContent = "💀 GÂY CHÁY TÚI!";
      note.textContent = `CẢNH BÁO ĐỎ: Chi khoản này bạn sẽ chính thức ÂM ${formatVND(Math.abs(after.remaining))}!`;
      note.classList.remove("hidden");
    } else if (catBreach) {
      tag.textContent = "🚨 VỠ TRẦN DANH MỤC!";
      note.textContent = `Mục "${catBreach.categoryLabel}" bị giới hạn ${formatVND(catBreach.limit)}/tháng. Chi khoản này sẽ VƯỢT TRẦN ${formatVND(catBreach.overBy)}!`;
      note.classList.remove("hidden");
    } else if (dropsLevel) {
      tag.textContent = "🚨 TỤT CẤP BÁO ĐỘNG!";
      note.textContent = `Khoản chi này sẽ kéo ví bạn từ ${ALERT_CONFIG[before.level].badge} xuống thẳng ${ALERT_CONFIG[after.level].badge}!`;
      note.classList.remove("hidden");
    } else if (amount > before.dailyRemainingToday && before.dailyRemainingToday > 0) {
      tag.textContent = "⚠️ VƯỢT HẠN MỨC NGÀY";
      note.textContent = `Hôm nay bạn chỉ còn được tiêu ${formatVND(before.dailyRemainingToday)}. Chi khoản này sẽ ăn lẹm tiền của những ngày sau!`;
      note.classList.remove("hidden");
    } else if (needVal === "want" && (before.level === "warning" || before.level === "critical")) {
      tag.textContent = "🔥 KHOẢN HƯỞNG THỤ RỦI RO";
      note.textContent = `Ví đang báo động, bạn có chắc mình thực sự cần khoản "Muốn" này không?`;
      note.classList.remove("hidden");
    } else {
      tag.textContent = "Trong tầm kiểm soát";
      note.classList.add("hidden");
    }

    preview.classList.remove("hidden");
    cancelImpulseBtn.classList.remove("hidden");
  }

  // =========================================================
  // IMPULSE FRICTION CHECK (3-SECOND COOLDOWN MODAL)
  // =========================================================
  function shouldTriggerFriction(expense) {
    const before = computeMetrics(0);
    const after = computeMetrics(expense.amount);
    const rank = { safe: 0, caution: 1, warning: 2, critical: 3, dead: 4 };
    const catBreach = getCategoryBreachInfo(expense.category, expense.amount);

    if (catBreach) return true;
    if (after.level === "dead" || after.level === "critical") return true;
    if (rank[after.level] > rank[before.level] && rank[after.level] >= 2) return true;
    if (expense.need === "want" && rank[before.level] >= 2) return true;
    if (expense.need === "want" && before.dailyAllowanceTotal > 0 && expense.amount > before.dailyAllowanceTotal * 0.6) return true;
    return false;
  }

  function openFrictionModal(expense) {
    pendingExpense = expense;
    const after = computeMetrics(expense.amount);
    const catBreach = getCategoryBreachInfo(expense.category, expense.amount);
    const hourly = Math.max(1000, state.settings.hourlyWage || 65000);
    const mealPrice = Math.max(1000, state.settings.mealPrice || 35000);

    playSound(after.remaining <= 0 ? "flatline" : "alarm");
    triggerShake();

    $("friction-icon").textContent = after.remaining <= 0 ? "💀" : "🚨";
    if (after.remaining <= 0) {
      $("friction-title").textContent = "DỪNG TAY! BẠN SẮP CHÁY TÚI!";
    } else if (catBreach) {
      $("friction-title").textContent = `VỠ TRẦN MỤC "${catBreach.categoryLabel.toUpperCase()}"!`;
    } else {
      $("friction-title").textContent = "KHOAN ĐÃ! HÍT THỞ SÂU 3 GIÂY!";
    }

    const breachExtra = catBreach
      ? `<br><span style="color:#fca5a5">Bạn sẽ vượt trần danh mục này <strong>${formatVND(catBreach.overBy)}</strong> (trần ${formatVND(catBreach.limit)}).</span>`
      : "";

    $("friction-message").innerHTML =
      `Bạn sắp đốt <strong class="mono" style="color:#fca5a5">${formatVND(expense.amount)}</strong> cho <strong>"${escapeHTML(expense.title)}"</strong>.${breachExtra}`;

    $("friction-stats").innerHTML = `
      <div class="friction-stat-box">
        <span>Công sức đổi lấy món này</span>
        <strong class="mono">${(expense.amount / hourly).toFixed(1)} giờ đi làm</strong>
      </div>
      <div class="friction-stat-box">
        <span>Tương đương số bữa ăn</span>
        <strong class="mono">${(expense.amount / mealPrice).toFixed(1)} bữa cơm</strong>
      </div>
      <div class="friction-stat-box">
        <span>Số dư sau khi tiêu</span>
        <strong class="mono" style="color:#fca5a5">${formatVND(after.remaining)}</strong>
      </div>
      <div class="friction-stat-box">
        <span>Trạng thái ví sau khi tiêu</span>
        <strong>${ALERT_CONFIG[after.level].badge}</strong>
      </div>
    `;

    $("friction-save-amount").textContent = formatVND(expense.amount);

    const proceedBtn = $("btn-friction-proceed");
    let secondsLeft = 3;
    proceedBtn.disabled = true;
    proceedBtn.textContent = `Vẫn quyết định tiêu (Chờ ${secondsLeft}s...)`;

    clearInterval(frictionTimer);
    frictionTimer = setInterval(() => {
      secondsLeft--;
      if (secondsLeft <= 0) {
        clearInterval(frictionTimer);
        proceedBtn.disabled = false;
        proceedBtn.textContent = "Tôi chấp nhận hậu quả, vẫn ghi chi tiêu";
      } else {
        proceedBtn.textContent = `Vẫn quyết định tiêu (Chờ ${secondsLeft}s...)`;
      }
    }, 1000);

    $("friction-modal").classList.remove("hidden");
  }

  function closeFrictionModal() {
    clearInterval(frictionTimer);
    pendingExpense = null;
    $("friction-modal").classList.add("hidden");
  }

  function commitExpense(expense) {
    state.expenses.push(expense);
    saveState();
    playSound("spend");
    resetExpenseForm();
    renderAll(true);
    showToast(`Đã ghi chi tiêu -${formatVND(expense.amount)}`);
  }

  function rescueImpulseMoney(amount, title) {
    if (amount <= 0) return;
    state.impulseSavedTotal += amount;
    state.impulseSavedCount += 1;
    state.impulseUnclaimed += amount;
    saveState();
    playSound("saved");
    resetExpenseForm();
    renderAll(false);
    showToast(`🎉 Tuyệt vời! Bạn vừa cứu được ${formatVND(amount)}${title ? ` (${title})` : ""} — Có thể nạp vào Két Tiết Kiệm!`);
  }

  function resetExpenseForm() {
    $("exp-amount").value = "";
    $("exp-title").value = "";
    $("exp-date").value = todayISO();
    $("pain-preview").classList.add("hidden");
    $("btn-cancel-impulse").classList.add("hidden");
  }

  // =========================================================
  // MODALS: SETTINGS, CATEGORY LIMITS, SAVINGS, RESTOCK
  // =========================================================
  let editingFixedId = null;

  function resetFixedEditor() {
    editingFixedId = null;
    $("fx-new-name").value = "";
    $("fx-new-amount").value = "";
    $("btn-add-fixed-item").textContent = "+ Thêm";
    if ($("btn-cancel-edit-fixed")) $("btn-cancel-edit-fixed").classList.add("hidden");
  }

  function renderDraftFixedItems() {
    const list = $("fixed-items-list");
    const total = getFixedTotal(draftFixedItems);
    $("set-fixed-total-label").textContent = formatVND(total);

    if (draftFixedItems.length === 0) {
      list.innerHTML = `<div class="panel-hint" style="text-align:center; padding:8px;">Chưa có khoản chi cố định nào. Hãy thêm tiền nhà, điện nước... ở trên!</div>`;
    } else {
      list.innerHTML = draftFixedItems
        .map((fx) => {
          const cat = CATEGORIES[fx.category] || CATEGORIES.bills;
          const isEditing = fx.id === editingFixedId;
          return `
            <div class="fixed-item-row${isEditing ? " is-editing" : ""}">
              <div class="fixed-item-left">
                <span>${cat.icon}</span>
                <div>
                  <div class="fixed-item-name">${escapeHTML(fx.name)}</div>
                  <div class="fixed-item-cat">${cat.label}</div>
                </div>
              </div>
              <div class="fixed-item-right">
                <strong class="mono">${formatVND(fx.amount)}</strong>
                <button type="button" class="edit-btn" data-edit-fx="${fx.id}" title="Điều chỉnh khoản cố định này">✏️</button>
                <button type="button" class="delete-btn" data-del-fx="${fx.id}" title="Xóa khoản cố định này">✕</button>
              </div>
            </div>
          `;
        })
        .join("");
    }
    updateSettingsPreview();
  }

  function updateSettingsPreview() {
    const inc = parseVND($("set-income").value);
    const fix = getFixedTotal(draftFixedItems);
    const sav = parseVND($("set-savings").value);
    const inv = parseVND($("set-invest").value);
    const baseWallet = Math.max(0, inc - sav - inv);

    const cycle = getPayCycleInfo(parseInt($("set-payday")?.value, 10) || state.settings.payday);
    const prevExps = state.expenses.filter((e) => e.date >= cycle.prevStartISO && e.date < cycle.startISO);
    const prevSpent = prevExps.reduce((sum, e) => sum + e.amount, 0);
    const autoRoll = prevExps.length > 0 ? Math.max(0, baseWallet - prevSpent) : 0;
    const rollOn = $("set-rollover-enabled") ? $("set-rollover-enabled").checked : true;
    const rawManual = $("set-manual-rollover") ? $("set-manual-rollover").value.trim() : "";
    const rollVal = rollOn ? (rawManual !== "" ? parseVND(rawManual) : autoRoll) : 0;

    if ($("set-rollover-auto-hint")) {
      $("set-rollover-auto-hint").textContent = prevExps.length > 0
        ? `Tự tính từ tháng ${cycle.prevMonthLabel}: +${formatVND(autoRoll)} (đã tiêu ${formatVND(prevSpent)})`
        : `Chưa có dữ liệu chi tiêu tháng ${cycle.prevMonthLabel} (tự tính: 0 ₫)`;
    }

    const walletPool = baseWallet + rollVal;
    const freePool = walletPool - fix;
    $("set-spendable-preview").textContent = formatVND(walletPool);
    if ($("set-free-after-fixed-note")) {
      const rollText = rollVal > 0 ? `Gồm +${formatVND(rollVal)} dư tháng trước • ` : "";
      $("set-free-after-fixed-note").textContent = fix > 0
        ? `(${rollText}Dự trù cố định ${formatVND(fix)} → Rảnh tay tiêu vặt: ${formatVND(Math.max(0, freePool))})`
        : (rollVal > 0 ? `(Gồm +${formatVND(rollVal)} dư tháng trước cộng sang)` : `(Chưa có khoản chi phí cố định dự trù)`);
    }
  }

  function openSettings() {
    const s = state.settings;
    draftFixedItems = (state.fixedItems || []).map((x) => ({ ...x }));
    $("set-income").value = formatPlainNumber(s.income);
    $("set-savings").value = formatPlainNumber(s.lockedSavings);
    $("set-invest").value = formatPlainNumber(s.lockedInvest || 0);
    $("set-payday").value = s.payday;
    $("set-hourly").value = formatPlainNumber(s.hourlyWage);
    $("set-meal-price").value = formatPlainNumber(s.mealPrice);
    if ($("set-rollover-enabled")) $("set-rollover-enabled").checked = s.rolloverEnabled !== false;
    if ($("set-manual-rollover")) {
      const hasManual = s.manualRollover !== null && s.manualRollover !== undefined && s.manualRollover !== "";
      $("set-manual-rollover").value = hasManual ? formatPlainNumber(s.manualRollover) : "";
    }
    resetFixedEditor();
    if ($("set-lock-enabled")) $("set-lock-enabled").checked = Boolean(lockConfig.enabled);
    renderDraftFixedItems();
    $("settings-modal").classList.remove("hidden");
  }

  function openCatLimitsModal() {
    const container = $("cat-limits-inputs");
    container.innerHTML = Object.entries(CATEGORIES)
      .map(([key, info]) => {
        const val = Number(state.categoryLimits?.[key]) || 0;
        return `
          <div class="form-group">
            <label for="cat-lim-${key}">${info.icon} ${info.label}</label>
            <input type="text" id="cat-lim-${key}" data-cat-key="${key}" inputmode="numeric" placeholder="Không giới hạn" value="${val > 0 ? formatPlainNumber(val) : ""}" />
          </div>
        `;
      })
      .join("");

    container.querySelectorAll("input").forEach((inp) => attachMoneyFormatter(inp));
    $("cat-limits-modal").classList.remove("hidden");
  }

  function openRestockModal(consId) {
    const item = state.consumables.find((c) => c.id === consId);
    if (!item) return;

    activeRestockId = consId;
    const actualDays = Math.max(1, diffDaysISO(item.startDate, todayISO()));
    const stats = calcConsumableStats(item);

    $("restock-title").textContent = `✅ Đã xài hết: ${item.name}`;
    $("restock-summary").innerHTML = `
      <div>Bạn mở dùng từ <strong>${formatDateVN(item.startDate)}</strong> → Thực tế xài được <strong class="mono">${actualDays} ngày</strong> (ước tính trước đó: ${stats.expectedDays} ngày).</div>
      <div style="font-size:0.8rem; color:var(--text-muted)">App sẽ ghi nhớ chu kỳ thực tế này để dự đoán lần sau chuẩn hơn!</div>
    `;
    $("restock-price").value = formatPlainNumber(item.price);
    $("restock-date").value = todayISO();
    $("restock-log-expense").checked = true;
    $("restock-modal").classList.remove("hidden");
  }

  // =========================================================
  // DEMO PRESETS
  // =========================================================
  function loadDemoPreset(mode) {
    const keepSavings = state.savings;
    const keepConsumables = state.consumables;
    const keepLimits = state.categoryLimits;

    if (mode === "warning") {
      state = {
        ...state,
        settings: {
          ...state.settings,
          income: 12000000,
          fixedCosts: 4500000,
          lockedSavings: 2000000,
          payday: 1,
          hourlyWage: 68000,
          mealPrice: 35000,
        },
        categoryLimits: keepLimits,
        fixedItems: [
          { id: "fx_w1", name: "Tiền nhà / Phòng trọ", amount: 3700000, category: "bills" },
          { id: "fx_w2", name: "Điện, nước, Wifi", amount: 800000, category: "bills" },
        ],
        consumables: keepConsumables,
        expenses: [
          { id: "w1", title: "Mua tai nghe Bluetooth săn sale", amount: 1450000, category: "shopping", need: "want", date: daysAgoISO(4) },
          { id: "w2", title: "Tiệc sinh nhật & karaoke", amount: 980000, category: "entertainment", need: "want", date: daysAgoISO(3) },
          { id: "w3", title: "Siêu thị đồ ăn & nhu yếu phẩm", amount: 850000, category: "food", need: "need", date: daysAgoISO(2) },
          { id: "w4", title: "Đặt ShopeeFood + Trà sữa cả tuần", amount: 520000, category: "coffee", need: "want", date: daysAgoISO(1) },
          { id: "w5", title: "Xăng xe + thay nhớt", amount: 260000, category: "transport", need: "need", date: todayISO() },
        ],
      };
      saveState();
      renderAll(true);
      showToast("⚠️ Đã nạp mẫu: Báo Động Cam (vỡ trần 3 mục!)");
    } else if (mode === "critical") {
      state = {
        ...state,
        settings: {
          ...state.settings,
          income: 10000000,
          fixedCosts: 4200000,
          lockedSavings: 1800000,
          payday: 1,
          hourlyWage: 56000,
          mealPrice: 35000,
        },
        categoryLimits: keepLimits,
        fixedItems: [
          { id: "fx_w1", name: "Tiền nhà / Phòng trọ", amount: 3700000, category: "bills" },
          { id: "fx_w2", name: "Điện, nước, Wifi", amount: 800000, category: "bills" },
        ],
        consumables: keepConsumables,
        expenses: [
          { id: "c1", title: "Săn sale quần áo cuối tháng", amount: 1350000, category: "shopping", need: "want", date: daysAgoISO(5) },
          { id: "c2", title: "Nhậu cuối tuần với hội bạn", amount: 890000, category: "entertainment", need: "want", date: daysAgoISO(3) },
          { id: "c3", title: "Ăn uống & đi chợ", amount: 920000, category: "food", need: "need", date: daysAgoISO(2) },
          { id: "c4", title: "Cà phê + trà sữa + bánh ngọt", amount: 340000, category: "coffee", need: "want", date: daysAgoISO(1) },
          { id: "c5", title: "Grab đi làm trễ + cơm trưa", amount: 165000, category: "transport", need: "need", date: todayISO() },
        ],
      };
      saveState();
      renderAll(true);
      showToast("🚨 Đã nạp mẫu: BÁO ĐỘNG ĐỎ (còn dưới 10% máu ví!)");
    }
  }

  // =========================================================
  // EVENT LISTENERS
  // =========================================================
  function initEvents() {
    $("exp-date").value = todayISO();
    $("cons-start-date").value = todayISO();

    // Tab navigation
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Money formatters
    attachMoneyFormatter($("exp-amount"), updatePainPreview);
    ["set-income", "set-savings", "set-invest", "set-hourly", "set-meal-price", "set-manual-rollover"].forEach((id) => {
      attachMoneyFormatter($(id), updateSettingsPreview);
    });
    if ($("set-rollover-enabled")) {
      $("set-rollover-enabled").addEventListener("change", updateSettingsPreview);
    }
    if ($("set-payday")) {
      $("set-payday").addEventListener("input", updateSettingsPreview);
    }
    if ($("rollover-badge-bar")) {
      $("rollover-badge-bar").addEventListener("click", (e) => {
        if (e.target.closest("[data-open-rollover-settings]")) openSettings();
      });
    }
    attachMoneyFormatter($("fx-new-amount"));
    attachMoneyFormatter($("cons-price"), updateConsumablePreview);
    attachMoneyFormatter($("restock-price"));
    attachMoneyFormatter($("qp-amount"));
    attachMoneyFormatter($("edit-exp-amount"));

    // Fixed items add/edit/delete inside Settings Modal
    $("btn-add-fixed-item").addEventListener("click", () => {
      const name = $("fx-new-name").value.trim();
      const amount = parseVND($("fx-new-amount").value);
      const category = $("fx-new-category").value;
      if (!name || amount <= 0) {
        showToast("Vui lòng nhập tên khoản cố định và số tiền lớn hơn 0!");
        return;
      }
      if (editingFixedId) {
        const idx = draftFixedItems.findIndex((item) => item.id === editingFixedId);
        if (idx >= 0) {
          draftFixedItems[idx] = { ...draftFixedItems[idx], name, amount, category };
        }
        resetFixedEditor();
        showToast("✏️ Đã cập nhật khoản chi cố định!");
      } else {
        draftFixedItems.push({ id: `fx_${Date.now()}`, name, amount, category });
        $("fx-new-name").value = "";
        $("fx-new-amount").value = "";
      }
      renderDraftFixedItems();
    });

    if ($("btn-cancel-edit-fixed")) {
      $("btn-cancel-edit-fixed").addEventListener("click", () => {
        resetFixedEditor();
        renderDraftFixedItems();
      });
    }

    $("fixed-items-list").addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-edit-fx]");
      if (editBtn) {
        const fx = draftFixedItems.find((item) => item.id === editBtn.dataset.editFx);
        if (!fx) return;
        editingFixedId = fx.id;
        $("fx-new-name").value = fx.name;
        $("fx-new-amount").value = formatPlainNumber(fx.amount);
        $("fx-new-category").value = CATEGORIES[fx.category] ? fx.category : "bills";
        $("btn-add-fixed-item").textContent = "💾 Lưu";
        if ($("btn-cancel-edit-fixed")) $("btn-cancel-edit-fixed").classList.remove("hidden");
        renderDraftFixedItems();
        $("fx-new-name").focus();
        return;
      }
      const del = e.target.closest("[data-del-fx]");
      if (!del) return;
      if (editingFixedId === del.dataset.delFx) resetFixedEditor();
      draftFixedItems = draftFixedItems.filter((item) => item.id !== del.dataset.delFx);
      renderDraftFixedItems();
    });

    // Fixed items checklist on main dashboard (Mark Paid / Undo)
    if ($("btn-edit-fixed-plan")) {
      $("btn-edit-fixed-plan").addEventListener("click", openSettings);
    }
    if ($("fixed-checklist")) {
      $("fixed-checklist").addEventListener("click", (e) => {
        const payBtn = e.target.closest("[data-pay-fx]");
        if (payBtn) {
          const fx = (state.fixedItems || []).find((item) => item.id === payBtn.dataset.payFx);
          if (!fx) return;
          const cycle = getPayCycleInfo(state.settings.payday);
          const paidId = `fxpaid_${fx.id}_${cycle.startISO}`;
          if (state.expenses.some((exp) => exp.id === paidId)) return;
          state.expenses.unshift({
            id: paidId,
            title: `${fx.name} (Cố định)`,
            amount: Number(fx.amount) || 0,
            category: fx.category || "bills",
            need: "need",
            date: todayISO(),
          });
          saveState();
          playSound("saved");
          renderAll(true);
          showToast(`✅ Đã đóng "${fx.name}" (${formatVND(fx.amount)}) và trừ vào ví!`);
          return;
        }
        const unpayBtn = e.target.closest("[data-unpay-fx]");
        if (unpayBtn) {
          const expId = unpayBtn.dataset.unpayFx;
          state.expenses = state.expenses.filter((exp) => exp.id !== expId);
          saveState();
          renderAll(false);
          showToast("↩️ Đã hoàn tác khoản cố định về trạng thái Chưa đóng.");
        }
      });
    }

    // Voice input button
    $("btn-voice-input").addEventListener("click", toggleVoiceInput);

    // Quick 1-tap presets bar
    $("quick-presets-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quick-preset]");
      if (!btn) return;
      const preset = (state.quickPresets || []).find((p) => p.id === btn.dataset.quickPreset);
      if (!preset) return;

      const newExpense = {
        id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: preset.title,
        amount: preset.amount,
        category: preset.category,
        need: preset.need,
        date: todayISO(),
      };

      if (shouldTriggerFriction(newExpense)) openFrictionModal(newExpense);
      else commitExpense(newExpense);
    });

    // Manage Quick Presets modal
    $("btn-manage-presets").addEventListener("click", () => {
      renderQuickPresets();
      $("quick-presets-modal").classList.remove("hidden");
    });
    $("btn-close-qp").addEventListener("click", () => $("quick-presets-modal").classList.add("hidden"));
    $("quick-presets-modal").addEventListener("click", (e) => {
      if (e.target === $("quick-presets-modal")) $("quick-presets-modal").classList.add("hidden");
    });

    $("qp-category").addEventListener("change", (e) => {
      const cat = CATEGORIES[e.target.value];
      if (cat) $("qp-need").value = cat.defaultNeed;
    });

    $("qp-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const title = $("qp-title").value.trim();
      const amount = parseVND($("qp-amount").value);
      const icon = $("qp-icon").value;
      const category = $("qp-category").value;
      const need = $("qp-need").value;
      if (!title || amount <= 0) {
        showToast("Vui lòng nhập tên và số tiền hợp lệ!");
        return;
      }
      if (!Array.isArray(state.quickPresets)) state.quickPresets = [];
      state.quickPresets.push({ id: `qp_${Date.now()}`, icon, title, amount, category, need });
      saveState();
      $("qp-form").reset();
      renderQuickPresets();
      showToast(`⚡ Đã thêm nút chọn nhanh "${title}" (${formatShortVND(amount)})!`);
    });

    $("qp-manage-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-del-qp]");
      if (!del) return;
      state.quickPresets = (state.quickPresets || []).filter((p) => p.id !== del.dataset.delQp);
      saveState();
      renderQuickPresets();
      showToast("Đã xóa nút chọn nhanh.");
    });

    // Quick amount chips
    document.querySelectorAll(".chip-btn[data-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const added = parseVND($("exp-amount").value) + parseInt(btn.dataset.add, 10);
        $("exp-amount").value = added.toLocaleString("vi-VN");
        updatePainPreview();
      });
    });

    $("exp-category").addEventListener("change", (e) => {
      const cat = CATEGORIES[e.target.value];
      if (cat) {
        const radio = document.querySelector(`input[name="exp-need"][value="${cat.defaultNeed}"]`);
        if (radio) radio.checked = true;
      }
      updatePainPreview();
    });

    document.querySelectorAll('input[name="exp-need"]').forEach((r) => {
      r.addEventListener("change", updatePainPreview);
    });

    $("btn-cancel-impulse").addEventListener("click", () => {
      rescueImpulseMoney(parseVND($("exp-amount").value), $("exp-title").value.trim());
    });

    // Expense Form submit
    $("expense-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const amount = parseVND($("exp-amount").value);
      const title = $("exp-title").value.trim();
      const category = $("exp-category").value;
      const need = document.querySelector('input[name="exp-need"]:checked')?.value || "need";
      const date = $("exp-date").value || todayISO();

      if (amount <= 0) {
        showToast("Vui lòng nhập số tiền lớn hơn 0!");
        $("exp-amount").focus();
        return;
      }
      if (!title) {
        showToast("Vui lòng ghi chú bạn đã chi tiền cho việc gì!");
        $("exp-title").focus();
        return;
      }

      const newExpense = {
        id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        amount,
        category,
        need,
        date,
      };

      if (shouldTriggerFriction(newExpense)) openFrictionModal(newExpense);
      else commitExpense(newExpense);
    });

    // Friction modal
    $("btn-friction-save").addEventListener("click", () => {
      if (pendingExpense) {
        const { amount, title } = pendingExpense;
        closeFrictionModal();
        rescueImpulseMoney(amount, title);
      }
    });

    $("btn-friction-proceed").addEventListener("click", () => {
      if (pendingExpense) {
        const exp = pendingExpense;
        closeFrictionModal();
        commitExpense(exp);
      }
    });

    // Duplicate, Edit & Delete expense
    $("expense-list").addEventListener("click", (e) => {
      const dupBtn = e.target.closest("[data-duplicate]");
      if (dupBtn) {
        const exp = state.expenses.find((item) => item.id === dupBtn.dataset.duplicate);
        if (!exp) return;
        const copy = {
          id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: exp.title,
          amount: exp.amount,
          category: exp.category,
          need: exp.need,
          date: todayISO(),
        };
        if (shouldTriggerFriction(copy)) openFrictionModal(copy);
        else commitExpense(copy);
        return;
      }
      const editBtn = e.target.closest("[data-edit]");
      if (editBtn) {
        const exp = state.expenses.find((item) => item.id === editBtn.dataset.edit);
        if (!exp) return;
        editingExpenseId = exp.id;
        $("edit-exp-amount").value = formatPlainNumber(exp.amount);
        $("edit-exp-title").value = exp.title;
        $("edit-exp-category").value = exp.category;
        $("edit-exp-need").value = exp.need;
        $("edit-exp-date").value = exp.date;
        $("edit-expense-modal").classList.remove("hidden");
        setTimeout(() => $("edit-exp-amount").focus(), 80);
        return;
      }
      const btn = e.target.closest("[data-delete]");
      if (!btn) return;
      state.expenses = state.expenses.filter((item) => item.id !== btn.dataset.delete);
      saveState();
      renderAll(false);
      showToast("Đã xóa khoản chi tiêu.");
    });

    $("btn-close-edit-exp").addEventListener("click", () => { editingExpenseId = null; $("edit-expense-modal").classList.add("hidden"); });
    $("btn-cancel-edit-exp").addEventListener("click", () => { editingExpenseId = null; $("edit-expense-modal").classList.add("hidden"); });
    $("edit-expense-modal").addEventListener("click", (e) => {
      if (e.target === $("edit-expense-modal")) { editingExpenseId = null; $("edit-expense-modal").classList.add("hidden"); }
    });

    $("edit-expense-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!editingExpenseId) return;
      const exp = state.expenses.find((item) => item.id === editingExpenseId);
      if (!exp) return;

      const amount = parseVND($("edit-exp-amount").value);
      const title = $("edit-exp-title").value.trim();
      const category = $("edit-exp-category").value;
      const need = $("edit-exp-need").value;
      const date = $("edit-exp-date").value || todayISO();

      if (amount <= 0 || !title) {
        showToast("Vui lòng nhập số tiền và tên khoản chi hợp lệ!");
        return;
      }

      exp.amount = amount;
      exp.title = title;
      exp.category = category;
      exp.need = need;
      exp.date = date;

      saveState();
      editingExpenseId = null;
      $("edit-expense-modal").classList.add("hidden");
      renderAll(true);
      showToast(`✏️ Đã cập nhật "${title}" (${formatVND(amount)})!`);
    });

    $("filter-date").addEventListener("change", renderExpenseList);
    $("btn-clear-filter-date").addEventListener("click", () => {
      $("filter-date").value = "";
      renderExpenseList();
    });
    $("filter-type").addEventListener("change", renderExpenseList);
    $("filter-search").addEventListener("input", renderExpenseList);

    // Header actions
    $("btn-cloud-sync").addEventListener("click", () => {
      $("cloud-url").value = cloudConfig.url || "";
      $("cloud-pin").value = cloudConfig.pin || "";
      if (!cloudConfig.url) setCloudStatus("", "Chưa kết nối");
      $("cloud-modal").classList.remove("hidden");
    });
    $("btn-close-cloud").addEventListener("click", () => $("cloud-modal").classList.add("hidden"));
    $("btn-cancel-cloud").addEventListener("click", () => $("cloud-modal").classList.add("hidden"));
    $("cloud-modal").addEventListener("click", (e) => {
      if (e.target === $("cloud-modal")) $("cloud-modal").classList.add("hidden");
    });

    $("cloud-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const url = $("cloud-url").value.trim();
      const pin = $("cloud-pin").value.trim();
      if (!url.startsWith("https://script.google.com/")) {
        showToast("⚠️ URL phải bắt đầu bằng https://script.google.com/...");
        return;
      }
      cloudConfig = { url, pin };
      saveCloudConfig(cloudConfig);
      const ok = await pullFromGoogleSheets(false);
      if (ok) $("cloud-modal").classList.add("hidden");
    });

    $("btn-cloud-pull").addEventListener("click", async () => {
      const url = $("cloud-url").value.trim();
      const pin = $("cloud-pin").value.trim();
      if (!url) {
        showToast("Vui lòng dán Web App URL trước!");
        return;
      }
      cloudConfig = { url, pin };
      saveCloudConfig(cloudConfig);
      await pullFromGoogleSheets(false);
    });

    $("btn-cloud-push").addEventListener("click", async () => {
      const url = $("cloud-url").value.trim();
      const pin = $("cloud-pin").value.trim();
      if (!url) {
        showToast("Vui lòng dán Web App URL trước!");
        return;
      }
      cloudConfig = { url, pin };
      saveCloudConfig(cloudConfig);
      await pushToGoogleSheets(false);
    });

    $("btn-cloud-disconnect").addEventListener("click", () => {
      cloudConfig = { url: "", pin: "" };
      saveCloudConfig(cloudConfig);
      $("cloud-url").value = "";
      $("cloud-pin").value = "";
      setCloudStatus("", "Chưa kết nối");
      showToast("Đã ngắt kết nối Google Sheets (dữ liệu trên máy vẫn được giữ nguyên).");
    });

    $("btn-sound").addEventListener("click", () => {
      state.settings.soundEnabled = !state.settings.soundEnabled;
      saveState();
      renderAll(false);
      if (state.settings.soundEnabled) playSound("saved");
    });

    $("btn-add-expense-top").addEventListener("click", () => {
      switchTab("expenses");
      $("quick-add-panel").scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => $("exp-amount").focus(), 250);
    });

    // Settings modal
    $("btn-open-settings").addEventListener("click", openSettings);
    $("btn-close-settings").addEventListener("click", () => $("settings-modal").classList.add("hidden"));
    $("btn-cancel-settings").addEventListener("click", () => $("settings-modal").classList.add("hidden"));
    $("settings-modal").addEventListener("click", (e) => {
      if (e.target === $("settings-modal")) $("settings-modal").classList.add("hidden");
    });

    $("settings-form").addEventListener("submit", (e) => {
      e.preventDefault();
      state.fixedItems = draftFixedItems.map((x) => ({ ...x }));
      state.settings.income = parseVND($("set-income").value);
      state.settings.fixedCosts = getFixedTotal(state.fixedItems);
      state.settings.lockedSavings = parseVND($("set-savings").value);
      state.settings.lockedInvest = parseVND($("set-invest").value);
      state.settings.payday = Math.min(31, Math.max(1, parseInt($("set-payday").value, 10) || 1));
      state.settings.hourlyWage = Math.max(1000, parseVND($("set-hourly").value));
      state.settings.mealPrice = Math.max(1000, parseVND($("set-meal-price").value));
      if ($("set-rollover-enabled")) {
        state.settings.rolloverEnabled = $("set-rollover-enabled").checked;
      }
      if ($("set-manual-rollover")) {
        const rawManual = $("set-manual-rollover").value.trim();
        state.settings.manualRollover = rawManual !== "" ? parseVND(rawManual) : null;
      }
      if ($("set-lock-enabled")) {
        lockConfig.enabled = $("set-lock-enabled").checked;
        saveLockConfig(lockConfig);
      }
      saveState();
      $("settings-modal").classList.add("hidden");
      renderAll(true);
      showToast("✅ Đã cập nhật thiết lập & chi phí cố định!");
    });

    $("btn-reset-all").addEventListener("click", () => {
      if (!confirm("Bạn có chắc muốn xóa sạch lịch sử chi tiêu để bắt đầu chu kỳ mới không?")) return;
      state.expenses = [];
      state.impulseSavedTotal = 0;
      state.impulseSavedCount = 0;
      state.impulseUnclaimed = 0;
      saveState();
      $("settings-modal").classList.add("hidden");
      renderAll(false);
      showToast("Đã làm mới dữ liệu chi tiêu!");
    });

    // Category Limits modal
    $("btn-open-cat-limits").addEventListener("click", openCatLimitsModal);
    $("btn-close-cat-limits").addEventListener("click", () => $("cat-limits-modal").classList.add("hidden"));
    $("btn-cancel-cat-limits").addEventListener("click", () => $("cat-limits-modal").classList.add("hidden"));
    $("cat-limits-modal").addEventListener("click", (e) => {
      if (e.target === $("cat-limits-modal")) $("cat-limits-modal").classList.add("hidden");
    });

    $("btn-clear-cat-limits").addEventListener("click", () => {
      $("cat-limits-inputs").querySelectorAll("input").forEach((inp) => { inp.value = ""; });
    });

    $("cat-limits-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const nextLimits = {};
      $("cat-limits-inputs").querySelectorAll("input").forEach((inp) => {
        const val = parseVND(inp.value);
        if (val > 0) nextLimits[inp.dataset.catKey] = val;
      });
      state.categoryLimits = nextLimits;
      saveState();
      $("cat-limits-modal").classList.add("hidden");
      renderAll(true);
      showToast("🎯 Đã lưu hạn mức ngân sách từng mục!");
    });

    // Consumables Tab Events
    document.querySelectorAll('input[name="cons-mode"]').forEach((r) => {
      r.addEventListener("change", updateConsModeUI);
    });

    $("consumable-presets").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-preset]");
      if (!btn) return;
      const p = CONSUMABLE_PRESETS[btn.dataset.preset];
      if (!p) return;
      const targetMode = p.mode === "counter" ? "counter" : "auto";
      const modeRadio = document.querySelector(`input[name="cons-mode"][value="${targetMode}"]`);
      if (modeRadio) modeRadio.checked = true;
      updateConsModeUI();
      $("cons-name").value = p.name;
      $("cons-price").value = formatPlainNumber(p.price);
      $("cons-volume").value = p.volume;
      $("cons-unit").value = p.unit;
      if (targetMode === "auto") {
        $("cons-per-use").value = p.perUse;
        $("cons-freq-week").value = p.freqPerWeek;
      }
      $("cons-start-date").value = todayISO();
      updateConsumablePreview();
    });

    ["cons-volume", "cons-per-use", "cons-freq-week", "cons-start-date"].forEach((id) => {
      $(id).addEventListener("input", updateConsumablePreview);
    });

    $("consumable-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const mode = getSelectedConsMode();
      const name = $("cons-name").value.trim();
      const price = parseVND($("cons-price").value);
      const volume = parseFloat($("cons-volume").value) || 0;
      const unit = $("cons-unit").value;
      const startDate = $("cons-start-date").value || todayISO();
      const alsoExpense = $("cons-also-expense").checked;

      let perUse = 0;
      let freqPerWeek = 0;
      if (mode === "counter") {
        if (!name || price <= 0 || volume <= 0) {
          showToast("Vui lòng nhập đầy đủ tên món, giá mua và tổng số lượng!");
          return;
        }
        freqPerWeek = -1;
        perUse = encodeCounterRemaining(volume);
      } else {
        perUse = parseFloat($("cons-per-use").value) || 0;
        freqPerWeek = parseFloat($("cons-freq-week").value) || 0;
        if (!name || price <= 0 || volume <= 0 || perUse <= 0 || freqPerWeek <= 0) {
          showToast("Vui lòng nhập đầy đủ tên, giá, dung tích và tần suất dùng!");
          return;
        }
      }

      const newItem = {
        id: `cons_${Date.now()}`,
        name,
        price,
        volume,
        unit,
        perUse,
        freqPerWeek,
        startDate,
        historyDays: [],
      };
      state.consumables.push(newItem);

      if (alsoExpense) {
        state.expenses.push({
          id: `exp_${Date.now()}`,
          title: `Mua ${name}`,
          amount: price,
          category: "other",
          need: "need",
          date: startDate,
        });
      }

      saveState();
      $("consumable-form").reset();
      $("cons-start-date").value = todayISO();
      updateConsModeUI();
      $("cons-preview").classList.add("hidden");
      playSound("saved");
      renderAll(false);
      if (mode === "counter") {
        showToast(`🔢 Đã thêm "${name}" (${volume} ${unit}) — Bấm −1 mỗi lần dùng nhé!`);
      } else {
        const st = calcConsumableStats(newItem);
        showToast(`🧴 Đã thêm "${name}" — Dự kiến xài ${st.expectedDays} ngày (~${formatVND(st.monthlyCost)}/tháng)!`);
      }
    });

    $("consumables-list").addEventListener("click", (e) => {
      const decBtn = e.target.closest("[data-cons-dec]");
      if (decBtn) {
        const item = state.consumables.find((c) => c.id === decBtn.dataset.consDec);
        if (!item) return;
        const cur = getCounterRemaining(item);
        const next = Math.max(0, cur - 1);
        item.perUse = encodeCounterRemaining(next);
        saveState();
        playSound(next === 0 ? "warning" : "spend");
        renderAll(false);
        showToast(next === 0
          ? `🚨 "${item.name}" đã hết sạch! Bấm "Đã hết / Mua lại" để app học chu kỳ thực tế.`
          : `−1 ${item.unit} "${item.name}" → Còn ${next}/${item.volume} ${item.unit}`);
        return;
      }
      const incBtn = e.target.closest("[data-cons-inc]");
      if (incBtn) {
        const item = state.consumables.find((c) => c.id === incBtn.dataset.consInc);
        if (!item) return;
        const cur = getCounterRemaining(item);
        const next = Math.min(Math.round(item.volume), cur + 1);
        item.perUse = encodeCounterRemaining(next);
        saveState();
        renderAll(false);
        showToast(`↩️ Hoàn tác +1 → "${item.name}" còn ${next}/${item.volume} ${item.unit}`);
        return;
      }
      const setBtn = e.target.closest("[data-cons-set]");
      if (setBtn) {
        const item = state.consumables.find((c) => c.id === setBtn.dataset.consSet);
        if (!item) return;
        const cur = getCounterRemaining(item);
        const raw = window.prompt(`Nhập số ${item.unit} thực tế còn lại của "${item.name}" (tối đa ${item.volume}):`, String(cur));
        if (raw === null) return;
        const parsed = parseInt(raw, 10);
        if (Number.isNaN(parsed) || parsed < 0) {
          showToast("Số lượng không hợp lệ!");
          return;
        }
        const next = Math.min(Math.round(item.volume), parsed);
        item.perUse = encodeCounterRemaining(next);
        saveState();
        renderAll(false);
        showToast(`✏️ Đã cập nhật "${item.name}" còn ${next}/${item.volume} ${item.unit}!`);
        return;
      }
      const restockBtn = e.target.closest("[data-restock-id]");
      if (restockBtn) {
        openRestockModal(restockBtn.dataset.restockId);
        return;
      }
      const delBtn = e.target.closest("[data-del-cons]");
      if (delBtn) {
        state.consumables = state.consumables.filter((c) => c.id !== delBtn.dataset.delCons);
        saveState();
        renderAll(false);
        showToast("Đã xóa món đồ khỏi danh sách theo dõi.");
      }
    });

    $("btn-close-restock").addEventListener("click", () => $("restock-modal").classList.add("hidden"));
    $("btn-cancel-restock").addEventListener("click", () => $("restock-modal").classList.add("hidden"));

    $("restock-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const item = state.consumables.find((c) => c.id === activeRestockId);
      if (!item) return;

      const actualDays = Math.max(1, diffDaysISO(item.startDate, todayISO()));
      const newPrice = parseVND($("restock-price").value) || item.price;
      const newStartDate = $("restock-date").value || todayISO();
      const logExp = $("restock-log-expense").checked;

      if (!Array.isArray(item.historyDays)) item.historyDays = [];
      item.historyDays.push(actualDays);
      item.price = newPrice;
      item.startDate = newStartDate;
      if (isCounterConsumable(item)) {
        item.perUse = encodeCounterRemaining(item.volume);
      }

      if (logExp) {
        state.expenses.push({
          id: `exp_${Date.now()}`,
          title: `Mua lại ${item.name}`,
          amount: newPrice,
          category: "other",
          need: "need",
          date: newStartDate,
        });
      }

      saveState();
      $("restock-modal").classList.add("hidden");
      activeRestockId = null;
      playSound("saved");
      renderAll(true);
      showToast(`🧠 Đã học chu kỳ thực tế (${actualDays} ngày) và bắt đầu theo dõi chai mới!`);
    });

    $("btn-sync-consumables").addEventListener("click", () => {
      const totalMonthly = (state.consumables || []).reduce((sum, item) => sum + calcConsumableStats(item).monthlyCost, 0);
      if (!Array.isArray(state.fixedItems)) state.fixedItems = [];
      const idx = state.fixedItems.findIndex((fx) => fx.id === "fx_consumables");
      if (totalMonthly > 0) {
        const entry = { id: "fx_consumables", name: "Đồ tiêu hao định kỳ", amount: totalMonthly, category: "other" };
        if (idx >= 0) state.fixedItems[idx] = entry;
        else state.fixedItems.push(entry);
      } else if (idx >= 0) {
        state.fixedItems.splice(idx, 1);
      }
      state.settings.fixedCosts = getFixedTotal(state.fixedItems);
      state.settings.syncedConsumableCost = totalMonthly;
      saveState();
      playSound("saved");
      renderAll(true);
      showToast(`🔄 Đã đồng bộ ${formatVND(totalMonthly)}/tháng đồ tiêu hao vào Chi Cố Định!`);
    });

    // Demo & Export / Import
    if ($("btn-demo-warning")) $("btn-demo-warning").addEventListener("click", () => loadDemoPreset("warning"));
    if ($("btn-demo-critical")) $("btn-demo-critical").addEventListener("click", () => loadDemoPreset("critical"));

    $("btn-export-json").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vi-bao-dong-backup-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("⬇️ Đã tải file sao lưu JSON!");
    });

    $("input-import-json").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || typeof parsed !== "object") throw new Error("Invalid");
          state = normalizeState(parsed);
          saveState();
          renderAll(true);
          showToast("⬆️ Đã khôi phục toàn bộ dữ liệu thành công!");
        } catch {
          showToast("❌ File JSON không hợp lệ!");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    window.addEventListener("resize", () => renderBurnChart(computeMetrics(0)));
  }

  // Boot
  initEvents();
  initLockScreen();
  renderAll(false);
  requestAnimationFrame(animateECG);

  // Auto-sync from Google Sheets on launch if configured
  if (cloudConfig.url) {
    pullFromGoogleSheets(true);
  }

  // Register PWA Service Worker
  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
})();
