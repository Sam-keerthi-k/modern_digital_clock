"use strict";

const $ = (id) => document.getElementById(id);
const pad = (n, len = 2) => String(n).padStart(len, "0");

/* ---------- Shared alarm sound (Web Audio API, no audio file needed) ---------- */
let audioCtx = null;
let beepTimer = null;

function unlockAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function beep() {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "square";
  osc.frequency.value = 880;
  gain.gain.value = 0.15;
  osc.connect(gain).connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.25);
}

function startSound() {
  unlockAudio();
  stopSound();
  beep();
  beepTimer = setInterval(beep, 600);
}

function stopSound() {
  clearInterval(beepTimer);
  beepTimer = null;
}

/* ---------- Theme ---------- */
const root = document.documentElement;
function applyTheme(theme) {
  root.setAttribute("data-bs-theme", theme);
  $("themeToggle").textContent = theme === "dark" ? "Light mode" : "Dark mode";
  try { localStorage.setItem("chronos-theme", theme); } catch (e) {}
}
$("themeToggle").addEventListener("click", () =>
  applyTheme(root.getAttribute("data-bs-theme") === "dark" ? "light" : "dark"));
try { applyTheme(localStorage.getItem("chronos-theme") || "dark"); } catch (e) { applyTheme("dark"); }

/* ---------- Clock + date ---------- */
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
$("localZone").textContent = "Local time zone: " + localZone;

function formatParts(date, zone, use24) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  let h = parseInt(get("hour"), 10) % 24;
  const m = get("minute"), s = get("second");
  const ampm = h >= 12 ? "PM" : "AM";
  if (!use24) h = h % 12 || 12;
  return { h: pad(h), m, s, ampm };
}

function formatDate(date, zone) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).format(date);
}

function updateClock() {
  const now = new Date();
  const use24 = $("format24").checked;
  const t = formatParts(now, localZone, use24);
  $("hours").textContent = t.h;
  $("minutes").textContent = t.m;
  $("seconds").textContent = t.s;
  $("ampm").textContent = use24 ? "" : t.ampm;
  $("weekday").textContent = new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(now);
  $("fullDate").textContent = new Intl.DateTimeFormat("en-GB",
    { day: "numeric", month: "long", year: "numeric" }).format(now);

  // World time card
  const zone = $("zoneSelect").value;
  const z = formatParts(now, zone, use24);
  $("zoneTime").textContent = `${z.h}:${z.m}:${z.s}` + (use24 ? "" : " " + z.ampm);
  $("zoneDate").textContent = formatDate(now, zone);

  checkAlarm(now, t);
}

/* ---------- Time zones ---------- */
const ZONES = [
  ["India (Chennai)", "Asia/Kolkata"], ["United States (New York)", "America/New_York"],
  ["United States (Los Angeles)", "America/Los_Angeles"], ["Canada (Toronto)", "America/Toronto"],
  ["Brazil (São Paulo)", "America/Sao_Paulo"], ["United Kingdom (London)", "Europe/London"],
  ["France (Paris)", "Europe/Paris"], ["Germany (Berlin)", "Europe/Berlin"],
  ["UAE (Dubai)", "Asia/Dubai"], ["Pakistan (Karachi)", "Asia/Karachi"],
  ["Bangladesh (Dhaka)", "Asia/Dhaka"], ["Singapore", "Asia/Singapore"],
  ["China (Shanghai)", "Asia/Shanghai"], ["Japan (Tokyo)", "Asia/Tokyo"],
  ["South Korea (Seoul)", "Asia/Seoul"], ["Australia (Sydney)", "Australia/Sydney"],
  ["New Zealand (Auckland)", "Pacific/Auckland"], ["South Africa (Johannesburg)", "Africa/Johannesburg"]
];
ZONES.unshift(["Local (" + localZone + ")", localZone]);
$("zoneSelect").innerHTML = ZONES.map(([name, tz]) => `<option value="${tz}">${name}</option>`).join("");
$("zoneSelect").addEventListener("change", updateClock);
$("format24").addEventListener("change", updateClock);

/* ---------- Alarm ---------- */
let alarm = null;       // { h, m }
let alarmFiredKey = ""; // prevents re-firing in the same minute

$("alarmHour").innerHTML = Array.from({ length: 24 }, (_, i) => `<option value="${i}">${pad(i)}</option>`).join("");
$("alarmMinute").innerHTML = Array.from({ length: 60 }, (_, i) => `<option value="${i}">${pad(i)}</option>`).join("");

function setAlarmStatus(text, ringing = false) {
  $("alarmStatus").textContent = text;
  $("alarmStatus").classList.toggle("text-danger", ringing);
  $("alarmStatus").classList.toggle("fw-bold", ringing);
}

$("alarmSet").addEventListener("click", () => {
  unlockAudio(); // browsers require a user gesture before sound can play
  alarm = { h: +$("alarmHour").value, m: +$("alarmMinute").value };
  alarmFiredKey = "";
  setAlarmStatus(`Alarm set for ${pad(alarm.h)}:${pad(alarm.m)} (24-hour).`);
});

$("alarmClear").addEventListener("click", () => {
  alarm = null;
  stopAlarmSound();
  setAlarmStatus("No alarm set.");
});

function stopAlarmSound() {
  stopSound();
  $("alarmStop").classList.add("d-none");
}

$("alarmStop").addEventListener("click", () => {
  stopAlarmSound();
  alarm = null;
  setAlarmStatus("Alarm stopped. Set a new alarm when you need one.");
});

function checkAlarm(now) {
  if (!alarm) return;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: localZone, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
  const h = parseInt(parts.find((p) => p.type === "hour").value, 10) % 24;
  const m = parseInt(parts.find((p) => p.type === "minute").value, 10);
  const key = `${now.toDateString()} ${h}:${m}`;
  if (h === alarm.h && m === alarm.m && key !== alarmFiredKey) {
    alarmFiredKey = key;
    startSound();
    $("alarmStop").classList.remove("d-none");
    setAlarmStatus("Alarm ringing. Press Stop alarm.", true);
  }
}

/* ---------- Stopwatch ---------- */
let swElapsed = 0, swStartedAt = 0, swRaf = null;

function swRender() {
  const total = swElapsed + (swRaf ? performance.now() - swStartedAt : 0);
  const ms = Math.floor(total % 1000);
  const s = Math.floor(total / 1000) % 60;
  const m = Math.floor(total / 60000) % 60;
  const h = Math.floor(total / 3600000);
  $("swDisplay").textContent = `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
}

function swTick() {
  swRender();
  swRaf = requestAnimationFrame(swTick);
}

$("swStart").addEventListener("click", () => {
  if (swRaf) return;
  swStartedAt = performance.now();
  swRaf = requestAnimationFrame(swTick);
  $("swStart").disabled = true;
  $("swPause").disabled = false;
});

$("swPause").addEventListener("click", () => {
  if (!swRaf) return;
  cancelAnimationFrame(swRaf);
  swElapsed += performance.now() - swStartedAt;
  swRaf = null;
  swRender();
  $("swStart").textContent = "Resume";
  $("swStart").disabled = false;
  $("swPause").disabled = true;
});

$("swReset").addEventListener("click", () => {
  cancelAnimationFrame(swRaf);
  swRaf = null;
  swElapsed = 0;
  swRender();
  $("swStart").textContent = "Start";
  $("swStart").disabled = false;
  $("swPause").disabled = true;
});

/* ---------- Countdown timer ---------- */
let tRemaining = 0;   // ms left
let tEndAt = 0;
let tInterval = null;
let tStopTimeout = null;

function readTimerInputs() {
  const clamp = (v, max) => Math.min(Math.max(parseInt(v, 10) || 0, 0), max);
  const h = clamp($("tHours").value, 99), m = clamp($("tMinutes").value, 59), s = clamp($("tSeconds").value, 59);
  return (h * 3600 + m * 60 + s) * 1000;
}

function timerRender(ms) {
  const total = Math.ceil(ms / 1000);
  $("timerDisplay").textContent = `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

function setTimerInputsDisabled(disabled) {
  ["tHours", "tMinutes", "tSeconds"].forEach((id) => ($(id).disabled = disabled));
}

function timerFinish() {
  clearInterval(tInterval);
  tInterval = null;
  tRemaining = 0;
  timerRender(0);
  $("timerDisplay").textContent = "Time's up";
  startSound();
  $("timerStop").classList.remove("d-none");
  $("timerStart").disabled = true;
  $("timerPause").disabled = true;
  tStopTimeout = setTimeout(stopTimerSound, 10000);
}

function stopTimerSound() {
  stopSound();
  clearTimeout(tStopTimeout);
  $("timerStop").classList.add("d-none");
}

$("timerStart").addEventListener("click", () => {
  unlockAudio();
  if (tInterval) return;
  if (tRemaining <= 0) tRemaining = readTimerInputs();
  if (tRemaining <= 0) return;
  tEndAt = Date.now() + tRemaining;
  setTimerInputsDisabled(true);
  $("timerStart").disabled = true;
  $("timerPause").disabled = false;
  timerRender(tRemaining);
  tInterval = setInterval(() => {
    tRemaining = tEndAt - Date.now();
    if (tRemaining <= 0) timerFinish();
    else timerRender(tRemaining);
  }, 100);
});

$("timerPause").addEventListener("click", () => {
  if (!tInterval) return;
  clearInterval(tInterval);
  tInterval = null;
  tRemaining = tEndAt - Date.now();
  timerRender(tRemaining);
  $("timerStart").textContent = "Resume";
  $("timerStart").disabled = false;
  $("timerPause").disabled = true;
});

$("timerReset").addEventListener("click", () => {
  clearInterval(tInterval);
  tInterval = null;
  stopTimerSound();
  tRemaining = 0;
  setTimerInputsDisabled(false);
  timerRender(readTimerInputs());
  $("timerStart").textContent = "Start";
  $("timerStart").disabled = false;
  $("timerPause").disabled = true;
});

$("timerStop").addEventListener("click", () => {
  stopTimerSound();
  $("timerReset").click();
});

["tHours", "tMinutes", "tSeconds"].forEach((id) =>
  $(id).addEventListener("input", () => { if (!tInterval && tRemaining <= 0) timerRender(readTimerInputs()); }));

/* ---------- Init ---------- */
swRender();
timerRender(readTimerInputs());
updateClock();
setInterval(updateClock, 1000);
