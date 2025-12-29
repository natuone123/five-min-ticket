// 5分チケット — static web app (LocalStorage only)
const STORAGE_KEY = "five_min_ticket_v1";

function pad2(n){ return String(n).padStart(2, "0"); }
function todayKey(resetHour){
  // If resetHour is 0, it's standard "date". If e.g. 4, then 03:59 belongs to "yesterday".
  const now = new Date();
  const shifted = new Date(now.getTime() - resetHour * 60 * 60 * 1000);
  return `${shifted.getFullYear()}-${pad2(shifted.getMonth()+1)}-${pad2(shifted.getDate())}`;
}
function defaultSettings(){
  return { numTickets: 10, minutesPerTicket: 5, resetHour: 0, confirmOnUse: "on", guardianPassword: "" };
}
function loadAll(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return { settings: defaultSettings(), days: {} };
    const data = JSON.parse(raw);
    return {
      settings: { ...defaultSettings(), ...(data.settings || {}) },
      days: data.days || {}
    };
  }catch(e){
    return { settings: defaultSettings(), days: {} };
  }
}
function saveAll(all){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

function ensureDay(all, dayKey){
  if(!all.days[dayKey]){
    all.days[dayKey] = { used: [], timerEnd: null, updatedAt: Date.now() };
  }
  const num = all.settings.numTickets;
  const used = all.days[dayKey].used || [];
  if(used.length !== num){
    const next = Array.from({length: num}, (_, i) => Boolean(used[i]));
    all.days[dayKey].used = next;
  }
}

function formatMMSS(ms){
  const s = Math.max(0, Math.floor(ms/1000));
  const mm = Math.floor(s/60);
  const ss = s % 60;
  return `${pad2(mm)}:${pad2(ss)}`;
}

function lastNDaysKeys(resetHour, n=7){
  const keys = [];
  const now = new Date();
  for(let i=0;i<n;i++){
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    // apply resetHour logic: represent key by shifting time to avoid edge confusion
    const shifted = new Date(d.getTime() - resetHour*60*60*1000);
    const k = `${shifted.getFullYear()}-${pad2(shifted.getMonth()+1)}-${pad2(shifted.getDate())}`;
    keys.push(k);
  }
  return keys;
}

const els = {
  remaining: document.getElementById("remaining"),
  remainingMin: document.getElementById("remainingMin"),
  ticketGrid: document.getElementById("ticketGrid"),
  resetToday: document.getElementById("resetToday"),
  openSettings: document.getElementById("openSettings"),
  settings: document.getElementById("settings"),
  closeSettings: document.getElementById("closeSettings"),
  saveSettings: document.getElementById("saveSettings"),
  numTickets: document.getElementById("numTickets"),
  minutesPerTicket: document.getElementById("minutesPerTicket"),
  resetHour: document.getElementById("resetHour"),
  confirmOnUse: document.getElementById("confirmOnUse"),
  guardianPassword: document.getElementById("guardianPassword"),
  timerValue: document.getElementById("timerValue"),
  stopTimer: document.getElementById("stopTimer"),
  historyTable: document.getElementById("historyTable"),
};

let all = loadAll();
let dayKey = todayKey(all.settings.resetHour);
ensureDay(all, dayKey);
saveAll(all);

let timerInterval = null;

function ticketLabel(i){
  // ①..⑩.. (up to 50 if needed; beyond that, use plain number)
  const circled = ["①","②","③","④","⑤","⑥","⑦","⑧","⑨","⑩","⑪","⑫","⑬","⑭","⑮","⑯","⑰","⑱","⑲","⑳"];
  if(i < circled.length) return circled[i];
  return String(i+1);
}

function updateHeader(){
  const usedCount = all.days[dayKey].used.filter(Boolean).length;
  const remaining = Math.max(0, all.settings.numTickets - usedCount);
  els.remaining.textContent = remaining;
  els.remainingMin.textContent = remaining * all.settings.minutesPerTicket;
}

function renderTickets(){
  const used = all.days[dayKey].used;
  els.ticketGrid.innerHTML = "";
  for(let i=0;i<used.length;i++){
    const isUsed = used[i];

    const wrap = document.createElement("div");
    wrap.className = "ticket" + (isUsed ? " used" : "");
    wrap.setAttribute("role","listitem");

    const badge = document.createElement("div");
    badge.className = "badge";
    badge.textContent = ticketLabel(i);

    const main = document.createElement("div");
    main.className = "ticketMain";

    const title = document.createElement("p");
    title.className = "ticketTitle";
    title.textContent = "5分チケット";

    const meta = document.createElement("p");
    meta.className = "ticketMeta";
    meta.textContent = isUsed ? "使用済み（クリックで戻せます）" : "未使用（クリックで使用）";

    const btnRow = document.createElement("div");
    btnRow.className = "ticketBtnRow";

    const btnUse = document.createElement("button");
    btnUse.className = "ticketBtn use";
    btnUse.type = "button";
    btnUse.textContent = isUsed ? "戻す" : "使う（タイマー開始）";
    btnUse.addEventListener("click", () => toggleUse(i));

    const btnOnly = document.createElement("button");
    btnOnly.className = "ticketBtn";
    btnOnly.type = "button";
    btnOnly.textContent = isUsed ? "—" : "使う（記録のみ）";
    btnOnly.disabled = isUsed;
    btnOnly.addEventListener("click", () => useWithoutTimer(i));

    btnRow.appendChild(btnUse);
    btnRow.appendChild(btnOnly);

    main.appendChild(title);
    main.appendChild(meta);
    main.appendChild(btnRow);

    wrap.appendChild(badge);
    wrap.appendChild(main);

    els.ticketGrid.appendChild(wrap);
  }
}

function confirmIfNeeded(message){
  if(all.settings.confirmOnUse === "off") return true;
  return window.confirm(message);
}

function startTimer(){
  const end = Date.now() + all.settings.minutesPerTicket * 60 * 1000;
  all.days[dayKey].timerEnd = end;
  all.days[dayKey].updatedAt = Date.now();
  saveAll(all);
  tickTimer();
  if(timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(tickTimer, 250);
}

function stopTimer(){
  all.days[dayKey].timerEnd = null;
  all.days[dayKey].updatedAt = Date.now();
  saveAll(all);
  tickTimer();
}

function tickTimer(){
  const end = all.days[dayKey].timerEnd;
  if(!end){
    els.timerValue.textContent = "停止中";
    els.stopTimer.disabled = true;
    return;
  }
  const left = end - Date.now();
  if(left <= 0){
    els.timerValue.textContent = "終了（おつかれさま）";
    els.stopTimer.disabled = false;
    return;
  }
  els.timerValue.textContent = `${formatMMSS(left)} 残り`;
  els.stopTimer.disabled = false;
}

function toggleUse(i){
  const isUsed = all.days[dayKey].used[i];
  if(isUsed){
    if(!confirmIfNeeded("このチケットを「未使用」に戻しますか？")) return;
    all.days[dayKey].used[i] = false;
    all.days[dayKey].updatedAt = Date.now();
    saveAll(all);
    updateHeader();
    renderTickets();
    renderHistory();
    return;
  }

  if(!confirmIfNeeded("このチケットを使用します。よろしいですか？（タイマーも開始します）")) return;
  all.days[dayKey].used[i] = true;
  all.days[dayKey].updatedAt = Date.now();
  saveAll(all);
  startTimer();
  updateHeader();
  renderTickets();
  renderHistory();
}

function useWithoutTimer(i){
  if(!confirmIfNeeded("このチケットを使用として記録します（タイマーは開始しません）。よろしいですか？")) return;
  all.days[dayKey].used[i] = true;
  all.days[dayKey].updatedAt = Date.now();
  saveAll(all);
  updateHeader();
  renderTickets();
  renderHistory();
}

function resetToday(){
  if(!confirmIfNeeded("今日の使用状況をリセットします。よろしいですか？")) return;
  if(!verifyGuardianPasswordIfNeeded()) return;
  all.days[dayKey] = { used: Array.from({length: all.settings.numTickets}, () => false), timerEnd: null, updatedAt: Date.now() };
  saveAll(all);
  tickTimer();
  updateHeader();
  renderTickets();
  renderHistory();
}

function openSettings(){
  const isHidden = els.settings.hasAttribute("hidden");
  if(isHidden){
    els.settings.removeAttribute("hidden");
    els.openSettings.setAttribute("aria-expanded","true");
  }else{
    els.settings.setAttribute("hidden","");
    els.openSettings.setAttribute("aria-expanded","false");
  }
}

function closeSettings(){
  els.settings.setAttribute("hidden","");
  els.openSettings.setAttribute("aria-expanded","false");
}

function loadSettingsToUI(){
  els.numTickets.value = all.settings.numTickets;
  els.minutesPerTicket.value = all.settings.minutesPerTicket;
  els.resetHour.value = all.settings.resetHour;
  els.confirmOnUse.value = all.settings.confirmOnUse;
  els.guardianPassword.value = all.settings.guardianPassword;
}

function saveSettingsFromUI(){
  const numTickets = Math.max(1, Math.min(50, parseInt(els.numTickets.value, 10) || 10));
  const minutesPerTicket = Math.max(1, Math.min(60, parseInt(els.minutesPerTicket.value, 10) || 5));
  const resetHour = Math.max(0, Math.min(23, parseInt(els.resetHour.value, 10) || 0));
  const confirmOnUse = (els.confirmOnUse.value === "off") ? "off" : "on";
  const guardianPassword = (els.guardianPassword.value || "").trim();

  all.settings = { numTickets, minutesPerTicket, resetHour, confirmOnUse, guardianPassword };

  // Re-compute dayKey under new resetHour
  dayKey = todayKey(all.settings.resetHour);
  ensureDay(all, dayKey);

  saveAll(all);
  loadSettingsToUI();
  updateHeader();
  renderTickets();
  renderHistory();
  tickTimer();
}

function renderHistory(){
  const keys = lastNDaysKeys(all.settings.resetHour, 7);
  const header = `
    <div class="histRow header" role="row">
      <span role="columnheader">日付</span>
      <span role="columnheader">使用枚数</span>
      <span role="columnheader">使用分</span>
    </div>
  `;
  let rows = "";
  for(const k of keys){
    const day = all.days[k];
    const usedCount = day ? (day.used || []).filter(Boolean).length : 0;
    const usedMin = usedCount * all.settings.minutesPerTicket;
    rows += `
      <div class="histRow" role="row">
        <span role="cell">${k}</span>
        <span role="cell">${usedCount} 枚</span>
        <span role="cell">${usedMin} 分</span>
      </div>
    `;
  }
  els.historyTable.innerHTML = header + rows;
}

function verifyGuardianPasswordIfNeeded(){
  const password = (all.settings.guardianPassword || "").trim();
  if(!password) return true;

  const input = window.prompt("リセットするには保護者のパスワードを入力してください。");
  if(input === null) return false; // cancelled
  if(input === password) return true;

  window.alert("パスワードが正しくありません。");
  return false;
}

// Wiring
els.resetToday.addEventListener("click", resetToday);
els.openSettings.addEventListener("click", openSettings);
els.closeSettings.addEventListener("click", closeSettings);
els.saveSettings.addEventListener("click", () => {
  saveSettingsFromUI();
  closeSettings();
});
els.stopTimer.addEventListener("click", () => {
  if(confirmIfNeeded("タイマーを停止しますか？")) stopTimer();
});

// Init
loadSettingsToUI();
updateHeader();
renderTickets();
renderHistory();
tickTimer();

// Date rollover check (e.g., at midnight / resetHour boundary)
setInterval(() => {
  const newKey = todayKey(all.settings.resetHour);
  if(newKey !== dayKey){
    all = loadAll();
    dayKey = newKey;
    ensureDay(all, dayKey);
    saveAll(all);
    updateHeader();
    renderTickets();
    renderHistory();
    tickTimer();
  }
}, 10_000);
