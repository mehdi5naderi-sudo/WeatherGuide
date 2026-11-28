const $ = id => document.getElementById(id);
const DATA_URL = "./data/irimo-visibility.json";
let snapshot = null;

const fa = value => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(value);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const number = (v, unit="") => v == null || v === "" || !Number.isFinite(Number(v)) ? "—" : fa(v) + unit;
const fetchedClock = value => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? esc(value) : new Intl.DateTimeFormat("fa-IR", {timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",day:"numeric",month:"short"}).format(d);
};
const visibilityText = station => {
  const c = station.weather?.current || {};
  const m = c.visibility_m ?? station.visibility_m;
  const over = c.visibility_over ?? station.visibility_over;
  if (m == null) return "گزارش نشده";
  const km = m / 1000;
  return (over ? "بیش از " : "") + (km >= 10 ? fa(km.toFixed(0)) : fa(km.toFixed(1))) + " کیلومتر";
};
const hasVisibility = s => {
  const c=s.weather?.current||{};
  return c.visibility_m != null || s.visibility_m != null || c.visibility_over === true || s.visibility_over === true;
};
const field = (label,value) => value == null || value === "" ? "" : `<div class="detail"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;

function renderStation(s) {
  const weather=s.weather||{};
  const c=weather.current||{};
  const vis=visibilityText(s);
  const has=hasVisibility(s);
  const error=s.error;
  const forecast=Array.isArray(weather.forecast)?weather.forecast:[];
  const details=[
    field("دما",number(c.temp_c," °C")),
    field("وضعیت هوا",c.condition),
    field("رطوبت نسبی",number(c.humidity_pct,"%")),
    field("سرعت باد",number(c.wind_kmh," km/h")),
    field("سرعت باد (متر بر ثانیه)",number(c.wind_ms," m/s")),
    field("جهت باد",c.wind_from),
    field("بارندگی ۲۴ ساعت",number(c.rain_24h_mm," mm")),
    field("بیشینه دمای ۲۴ ساعت",number(c.max_24h_c," °C")),
    field("کمینه دمای ۲۴ ساعت",number(c.min_24h_c," °C"))
  ].join("");
  const forecasts=forecast.length?`<div class="forecast"><b>پیش‌بینی سه‌بازه‌ای خود منبع</b><div class="forecast-grid">${forecast.map(d=>`<div><span>بازه ${fa(d.day)}</span><strong>${number(d.min_c,"°")} تا ${number(d.max_c,"°")}</strong><small>${esc(d.condition||"—")}</small></div>`).join("")}</div><small>زمان به‌روزرسانی پیش‌بینی: ${esc(weather.forecast_updated||"—")}</small></div>`:"";
  const raw=weather?JSON.stringify(weather,null,2):JSON.stringify(s.province_observation||{},null,2);
  return `
  <article class="station-card">
    <div class="station-top">
      <div><div class="station-name">${esc(s.name||"ایستگاه بدون نام")}</div><div class="station-id">شناسه ایستگاه: ${esc(s.id??"—")}</div></div>
      <span class="status ${error?"bad":has?"ok":"unknown"}">${error?"خطا":has?"دارای گزارش دید":"دید ناموجود"}</span>
    </div>
    <div class="visibility-block">
      <span>دید افقی ثبت‌شده</span>
      <strong class="${has?"":"no-value"}">${esc(vis)}</strong>
    </div>
    <div class="time-row"><span>زمان مشاهده: <b>${esc(c.observed_at||"—")}</b></span><span>آخرین به‌روزرسانی منبع: <b>${esc(c.updated||"—")}</b></span></div>
    ${error?`<div class="station-error">${esc(error)}</div>`:""}
    <div class="details-grid">${details||'<div class="no-extra">جزئیات تکمیلی در این گزارش موجود نیست.</div>'}</div>
    ${forecasts}
    <details class="raw-details"><summary>تمام داده‌های برگشتی این ایستگاه (JSON)</summary><pre>${esc(raw)}</pre></details>
  </article>`;
}

function render() {
  if (!snapshot) return;
  const stations=Array.isArray(snapshot.stations)?snapshot.stations:[];
  const visCount=stations.filter(hasVisibility).length;
  $("visibilityCount").textContent=fa(visCount);
  $("stationCount").textContent=fa(snapshot.station_count??stations.length);
  $("latestFetch").textContent=fetchedClock(snapshot.fetched_at);
  $("snapshotStatus").textContent=snapshot.fetched_at ? "آخرین دریافت: "+fetchedClock(snapshot.fetched_at_tehran||snapshot.fetched_at) : "هنوز اولین دریافت زنده انجام نشده";
  $("dataSummary").textContent=`${fa(stations.length)} ایستگاه · ${fa(visCount)} دارای مقدار دید`;
  $("footerUpdated").textContent="آخرین دریافت: "+(snapshot.fetched_at_tehran||fetchedClock(snapshot.fetched_at));
  const q=$("stationSearch").value.trim().toLocaleLowerCase();
  const filter=$("stationFilter").value;
  const visible=stations.filter(s=>{
    const name=String(s.name||"").toLocaleLowerCase(), id=String(s.id??"");
    if(q&&!name.includes(q)&&!id.includes(q)) return false;
    if(filter==="visibility"&&!hasVisibility(s)) return false;
    if(filter==="missing"&&hasVisibility(s)) return false;
    if(filter==="error"&&!s.error) return false;
    return true;
  });
  $("stations").innerHTML=visible.length?visible.map(renderStation).join(""):'<div class="empty-state">ایستگاهی با این فیلتر پیدا نشد.</div>';
  if(snapshot.fetched_at){
    $("connection").textContent="● داده ذخیره‌شده موجود است";
    $("connection").className="connection connected";
  } else {
    $("connection").textContent="● دریافت زنده هنوز راه‌اندازی نشده";
    $("connection").className="connection waiting";
  }
}

async function load() {
  const button=$("refresh");
  button.disabled=true;
  $("connection").textContent="در حال خواندن آخرین نسخه…";
  try {
    const response=await fetch(DATA_URL+"?v="+Date.now(),{cache:"no-store"});
    if(!response.ok) throw new Error("HTTP "+response.status);
    snapshot=await response.json();
    render();
  } catch(error) {
    $("connection").textContent="خطا در خواندن فایل داده";
    $("stations").innerHTML='<div class="empty-state">فایل داده هنوز در دسترس نیست. پس از اجرای موفق گردش‌کار GitHub Actions، اطلاعات اینجا نمایش داده می‌شود.</div>';
    console.error(error);
  } finally { button.disabled=false; }
}

$("refresh").addEventListener("click",load);
$("stationSearch").addEventListener("input",render);
$("stationFilter").addEventListener("change",render);
load();
