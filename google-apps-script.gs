/**
 * ============================================================
 * VÍ BÁO ĐỘNG — Google Sheets Database Sync (Apps Script)
 * ============================================================
 * CÁCH CÀI ĐẶT (chỉ làm 1 lần, mất ~1 phút):
 * 1. Mở file Google Sheet "VÍ BÁO ĐỘNG — CSDL Chi Tiêu".
 * 2. Chọn menu: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa toàn bộ code mẫu mặc định, dán toàn bộ file này vào.
 * 4. Đổi SECRET_PIN bên dưới thành mã PIN bí mật của riêng bạn.
 * 5. Bấm "Triển khai" (Deploy) -> "Triển khai mới" (New deployment):
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 6. Bấm Triển khai -> Cấp quyền -> Copy đường link Web App URL
 *    và dán vào mục "☁️ Đồng bộ Google Sheets" trong app VÍ BÁO ĐỘNG!
 */

const SECRET_PIN = "123456"; // <-- Đổi thành mã PIN bí mật của bạn!

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function readAllState() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const shExp = getOrCreateSheet(ss, "ChiTieu", ["id", "date", "title", "amount", "category", "need"]);
  const shCons = getOrCreateSheet(ss, "DoDung", ["id", "name", "price", "volume", "unit", "perUse", "freqPerWeek", "startDate", "historyDays"]);
  const shLim = getOrCreateSheet(ss, "HanMuc", ["category", "limit"]);
  const shSet = getOrCreateSheet(ss, "ThietLap", ["key", "value"]);

  // 1. Read Settings
  const settings = {};
  let impulseSavedTotal = 0;
  let impulseSavedCount = 0;
  let impulseUnclaimed = 0;
  let quickPresets = null;
  let fixedItems = null;
  let updatedAt = "";

  const setRows = shSet.getDataRange().getValues();
  for (let i = 1; i < setRows.length; i++) {
    const k = String(setRows[i][0] || "").trim();
    const rawVal = setRows[i][1];
    if (!k) continue;
    if (k === "impulseSavedTotal") impulseSavedTotal = Number(rawVal) || 0;
    else if (k === "impulseSavedCount") impulseSavedCount = Number(rawVal) || 0;
    else if (k === "impulseUnclaimed") impulseUnclaimed = Number(rawVal) || 0;
    else if (k === "quickPresets") {
      try { quickPresets = JSON.parse(String(rawVal || "[]")); } catch (err) { quickPresets = null; }
    }
    else if (k === "fixedItems") {
      try { fixedItems = JSON.parse(String(rawVal || "[]")); } catch (err) { fixedItems = null; }
    }
    else if (k === "updatedAt") updatedAt = String(rawVal || "");
    else if (k === "soundEnabled" || k === "rolloverEnabled") settings[k] = String(rawVal) !== "false";
    else if (k === "manualRollover") settings[k] = rawVal === "" || rawVal === null || rawVal === undefined ? null : Number(rawVal);
    else settings[k] = Number(rawVal) || 0;
  }

  // If sheet is completely empty (first time), tell client so it can push initial state
  if (setRows.length <= 1 && shExp.getLastRow() <= 1) {
    return { empty: true };
  }

  // 2. Read Category Limits
  const categoryLimits = {};
  const limRows = shLim.getDataRange().getValues();
  for (let i = 1; i < limRows.length; i++) {
    const cat = String(limRows[i][0] || "").trim();
    const lim = Number(limRows[i][1]) || 0;
    if (cat && lim > 0) categoryLimits[cat] = lim;
  }

  // 3. Read Expenses
  const expenses = [];
  const expRows = shExp.getDataRange().getValues();
  for (let i = 1; i < expRows.length; i++) {
    const row = expRows[i];
    if (!row[0]) continue;
    let dateStr = row[1];
    if (dateStr instanceof Date) {
      dateStr = Utilities.formatDate(dateStr, Session.getScriptTimeZone(), "yyyy-MM-dd");
    } else {
      dateStr = String(dateStr || "").trim();
    }
    expenses.push({
      id: String(row[0]),
      date: dateStr,
      title: String(row[2] || ""),
      amount: Number(row[3]) || 0,
      category: String(row[4] || "other"),
      need: String(row[5] || "need"),
    });
  }

  // 4. Read Consumables
  const consumables = [];
  const consRows = shCons.getDataRange().getValues();
  for (let i = 1; i < consRows.length; i++) {
    const row = consRows[i];
    if (!row[0]) continue;
    let startStr = row[7];
    if (startStr instanceof Date) {
      startStr = Utilities.formatDate(startStr, Session.getScriptTimeZone(), "yyyy-MM-dd");
    } else {
      startStr = String(startStr || "").trim();
    }
    let hist = [];
    try {
      hist = row[8] ? JSON.parse(String(row[8])) : [];
    } catch (err) {
      hist = [];
    }
    consumables.push({
      id: String(row[0]),
      name: String(row[1] || ""),
      price: Number(row[2]) || 0,
      volume: Number(row[3]) || 0,
      unit: String(row[4] || "ml"),
      perUse: Number(row[5]) || 1,
      freqPerWeek: Number(row[6]) || 1,
      startDate: startStr,
      historyDays: Array.isArray(hist) ? hist : [],
    });
  }

  return {
    empty: false,
    updatedAt: updatedAt,
    state: {
      settings: settings,
      categoryLimits: categoryLimits,
      expenses: expenses,
      consumables: consumables,
      quickPresets: Array.isArray(quickPresets) ? quickPresets : undefined,
      fixedItems: Array.isArray(fixedItems) ? fixedItems : undefined,
      impulseSavedTotal: impulseSavedTotal,
      impulseSavedCount: impulseSavedCount,
      impulseUnclaimed: impulseUnclaimed,
    },
  };
}

function writeAllState(state) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const shExp = getOrCreateSheet(ss, "ChiTieu", ["id", "date", "title", "amount", "category", "need"]);
    const shCons = getOrCreateSheet(ss, "DoDung", ["id", "name", "price", "volume", "unit", "perUse", "freqPerWeek", "startDate", "historyDays"]);
    const shLim = getOrCreateSheet(ss, "HanMuc", ["category", "limit"]);
    const shSet = getOrCreateSheet(ss, "ThietLap", ["key", "value"]);

    // 1. Write Expenses
    shExp.clearContents();
    const expData = [["id", "date", "title", "amount", "category", "need"]];
    (state.expenses || []).forEach(function (e) {
      expData.push([e.id, "'" + e.date, e.title, Number(e.amount) || 0, e.category, e.need]);
    });
    shExp.getRange(1, 1, expData.length, 6).setValues(expData);

    // 2. Write Consumables
    shCons.clearContents();
    const consData = [["id", "name", "price", "volume", "unit", "perUse", "freqPerWeek", "startDate", "historyDays"]];
    (state.consumables || []).forEach(function (c) {
      consData.push([
        c.id,
        c.name,
        Number(c.price) || 0,
        Number(c.volume) || 0,
        c.unit || "ml",
        Number(c.perUse) || 1,
        Number(c.freqPerWeek) || 1,
        "'" + c.startDate,
        JSON.stringify(c.historyDays || []),
      ]);
    });
    shCons.getRange(1, 1, consData.length, 9).setValues(consData);

    // 3. Write Category Limits
    shLim.clearContents();
    const limData = [["category", "limit"]];
    const limits = state.categoryLimits || {};
    Object.keys(limits).forEach(function (cat) {
      if (Number(limits[cat]) > 0) {
        limData.push([cat, Number(limits[cat])]);
      }
    });
    shLim.getRange(1, 1, limData.length, 2).setValues(limData);

    // 4. Write Settings
    shSet.clearContents();
    const nowIso = new Date().toISOString();
    const s = state.settings || {};
    const setData = [
      ["key", "value"],
      ["income", Number(s.income) || 0],
      ["fixedCosts", Number(s.fixedCosts) || 0],
      ["lockedSavings", Number(s.lockedSavings) || 0],
      ["lockedInvest", Number(s.lockedInvest) || 0],
      ["payday", Number(s.payday) || 1],
      ["hourlyWage", Number(s.hourlyWage) || 65000],
      ["mealPrice", Number(s.mealPrice) || 35000],
      ["soundEnabled", String(s.soundEnabled !== false)],
      ["rolloverEnabled", String(s.rolloverEnabled !== false)],
      ["manualRollover", s.manualRollover === null || s.manualRollover === undefined ? "" : Number(s.manualRollover)],
      ["syncedConsumableCost", Number(s.syncedConsumableCost) || 0],
      ["impulseSavedTotal", Number(state.impulseSavedTotal) || 0],
      ["impulseSavedCount", Number(state.impulseSavedCount) || 0],
      ["impulseUnclaimed", Number(state.impulseUnclaimed) || 0],
      ["quickPresets", JSON.stringify(state.quickPresets || [])],
      ["fixedItems", JSON.stringify(state.fixedItems || [])],
      ["updatedAt", nowIso],
    ];
    shSet.getRange(1, 1, setData.length, 2).setValues(setData);

    return { ok: true, updatedAt: nowIso };
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const pin = (e && e.parameter && e.parameter.pin) ? String(e.parameter.pin) : "";
  if (SECRET_PIN && pin !== SECRET_PIN) {
    return jsonResponse({ ok: false, error: "Sai mã PIN bảo mật!" });
  }
  const result = readAllState();
  return jsonResponse(Object.assign({ ok: true }, result));
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    if (SECRET_PIN && String(payload.pin || "") !== SECRET_PIN) {
      return jsonResponse({ ok: false, error: "Sai mã PIN bảo mật!" });
    }
    if (!payload.state) {
      return jsonResponse({ ok: false, error: "Thiếu dữ liệu state" });
    }
    const res = writeAllState(payload.state);
    return jsonResponse(res);
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
