(() => {
  "use strict";

  const LS_RECORDS_KEY = "voltPulse_records_v1";
  const LS_SETTINGS_KEY = "voltPulse_settings_v1";
  const LS_AUTH_TOKEN_KEY = "voltPulse_auth_token_v1";
  const LS_AUTH_USER_KEY = "voltPulse_auth_user_v1";
  const OFFLINE_CREDENTIAL_DIGEST =
    "8134fa34d95a077167aeadf05f982141dad73bd5d46cc61c51048adf873fb191";

  const DEFAULT_SETTINGS = {
    tariff_rate: 7.5,
    fixed_charge: 120.0,
    duty_percent: 5.0,
    monthly_target_kwh: 420.0,
    currency_symbol: "₹",
  };

  const CATEGORIES = [
    "HVAC & Cooling",
    "Kitchen & Appliances",
    "Lighting & Fans",
    "Water Heating",
    "Electronics & Work",
  ];

  const state = {
    mode: "local", // "api" | "local"
    apiBase: "",
    token: "",
    username: "",
    filter: "monthly",
    startDate: "",
    endDate: "",
    searchQuery: "",
    payload: null,
    charts: {
      daily: null,
      monthly: null,
      distribution: null,
      weekly: null,
      monthlyBill: null,
    },
    costManuallyEdited: false,
  };

  function sha256Hex(ascii) {
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const maxWord = 2 ** 32;
    const bytes = new TextEncoder().encode(ascii);
    const bitLen = bytes.length * 8;
    const totalWords = (((bytes.length + 8) >> 6) + 1) << 4;
    const words = new Array(totalWords).fill(0);
    const hash = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const k = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

    for (let i = 0; i < bytes.length; i++) {
      words[i >> 2] |= bytes[i] << ((3 - (i % 4)) * 8);
    }
    words[bytes.length >> 2] |= 0x80 << ((3 - (bytes.length % 4)) * 8);
    words[(((bytes.length + 8) >> 6) << 4) + 15] = bitLen;

    for (let j = 0; j < words.length; j += 16) {
      const w = words.slice(j, j + 16);
      let [a, b, c, d, e, f, g, h] = hash;
      for (let i = 0; i < 64; i++) {
        if (i >= 16) {
          const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
          const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + k[i] + (w[i] | 0)) | 0;
        const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      const next = [a, b, c, d, e, f, g, h];
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + next[i]) | 0;
    }

    return hash
      .map((val) => ((val < 0 ? val + maxWord : val).toString(16).padStart(8, "0")))
      .join("");
  }

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function showToast(message, isError = false) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3000);
  }

  function formatMoney(amount, symbol = "₹") {
    return `${symbol}${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function formatKwh(units) {
    return `${Number(units || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} kWh`;
  }

  function todayIso() {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
  }

  function parseIsoDate(str) {
    const [y, m, d] = str.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function toIsoDate(dt) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatMonthLabel(monthKey) {
    const [y, m] = monthKey.split("-").map(Number);
    const dt = new Date(y, m - 1, 1);
    return dt.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
  }

  // ---------- LocalStorage Fallback Engine (Mirrors Python Backend) ----------
  function generateLocalSampleRecords(tariffRate = DEFAULT_SETTINGS.tariff_rate, days = 120) {
    const anchor = new Date();
    anchor.setHours(0, 0, 0, 0);
    const start = new Date(anchor);
    start.setDate(anchor.getDate() - (days - 1));

    const monthFactors = {
      1: 1.05, 2: 0.96, 3: 1.08, 4: 1.22, 5: 1.32, 6: 1.26,
      7: 1.15, 8: 1.18, 9: 1.14, 10: 0.98, 11: 0.90, 12: 1.02,
    };

    const rows = [];
    for (let offset = 0; offset < days; offset++) {
      const cur = new Date(start);
      cur.setDate(start.getDate() + offset);
      const month = cur.getMonth() + 1;
      const jsDay = cur.getDay(); // 0=Sun, 6=Sat
      const isWeekend = jsDay === 0 || jsDay === 6;

      const baseKwh = 11.8;
      const seasonal = monthFactors[month] || 1.0;
      const weekendBoost = isWeekend ? 2.1 : 0.0;
      const wave = 1.6 * Math.sin(offset * 0.45) + 0.9 * Math.cos(offset * 0.19);
      const spike = offset % 19 === 7 ? 4.2 : offset % 13 === 3 ? -1.4 : 0.0;

      const units = Number(Math.max(4.5, baseKwh * seasonal + weekendBoost + wave + spike).toFixed(2));
      const cost = Number((units * tariffRate).toFixed(2));
      const pyWeekday = (jsDay + 6) % 7;
      const category = CATEGORIES[(offset + pyWeekday) % CATEGORIES.length];
      const notes =
        isWeekend && spike > 0
          ? "Peak weekend usage"
          : spike > 0
          ? "High appliance load"
          : "Normal daily meter reading";

      rows.push({
        id: offset + 1,
        record_date: toIsoDate(cur),
        units,
        cost,
        category,
        notes,
      });
    }
    return rows.sort((a, b) => (a.record_date < b.record_date ? 1 : -1) || b.id - a.id);
  }

  function loadLocalSettings() {
    try {
      const raw = localStorage.getItem(LS_SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch (_) {
      // ignore parse errors
    }
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
    return { ...DEFAULT_SETTINGS };
  }

  function saveLocalSettings(updates) {
    const next = { ...loadLocalSettings(), ...updates };
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(next));
    return next;
  }

  function loadLocalRecords() {
    try {
      const raw = localStorage.getItem(LS_RECORDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {
      // ignore parse errors
    }
    const settings = loadLocalSettings();
    const seeded = generateLocalSampleRecords(settings.tariff_rate);
    localStorage.setItem(LS_RECORDS_KEY, JSON.stringify(seeded));
    return seeded;
  }

  function saveLocalRecords(records) {
    const sorted = [...records].sort(
      (a, b) => (a.record_date < b.record_date ? 1 : a.record_date > b.record_date ? -1 : b.id - a.id)
    );
    localStorage.setItem(LS_RECORDS_KEY, JSON.stringify(sorted));
    return sorted;
  }

  function localFilterRecords(records, mode, startStr, endStr) {
    if (!records.length) {
      return {
        filtered: [],
        info: { mode, start_date: startStr, end_date: endStr, label: "No data available" },
      };
    }

    const dates = records.map((r) => r.record_date).sort();
    const minStr = dates[0];
    const maxStr = dates[dates.length - 1];
    const anchor = parseIsoDate(maxStr);

    let effStart = null;
    let effEnd = null;
    let label = "All Records";

    if (mode === "daily") {
      effEnd = new Date(anchor);
      effStart = new Date(anchor);
      effStart.setDate(anchor.getDate() - 13);
      label = `Daily (Last 14 Days: ${toIsoDate(effStart)} to ${toIsoDate(effEnd)})`;
    } else if (mode === "weekly") {
      effEnd = new Date(anchor);
      effStart = new Date(anchor);
      effStart.setDate(anchor.getDate() - 55);
      label = `Weekly (Last 8 Weeks: ${toIsoDate(effStart)} to ${toIsoDate(effEnd)})`;
    } else if (mode === "monthly") {
      effEnd = new Date(anchor);
      effStart = new Date(anchor);
      effStart.setDate(anchor.getDate() - 182);
      label = `Monthly (Last 6 Months: ${toIsoDate(effStart)} to ${toIsoDate(effEnd)})`;
    } else if (mode === "custom") {
      effStart = startStr ? parseIsoDate(startStr) : parseIsoDate(minStr);
      effEnd = endStr ? parseIsoDate(endStr) : new Date(anchor);
      if (effStart > effEnd) {
        throw new Error("Start date cannot be after end date.");
      }
      label = `Custom (${toIsoDate(effStart)} to ${toIsoDate(effEnd)})`;
    }

    const startIso = effStart ? toIsoDate(effStart) : minStr;
    const endIso = effEnd ? toIsoDate(effEnd) : maxStr;

    const filtered = records.filter((r) => {
      if (mode === "all") return true;
      return r.record_date >= startIso && r.record_date <= endIso;
    });

    return {
      filtered,
      info: { mode, start_date: startIso, end_date: endIso, label },
    };
  }

  function localCalculateBill({ units, tariff_rate, fixed_charge, duty_percent }, settings) {
    const rate = tariff_rate ?? settings.tariff_rate;
    const fixed = fixed_charge ?? settings.fixed_charge;
    const dutyPct = duty_percent ?? settings.duty_percent;

    const energyCharge = Number((units * rate).toFixed(2));
    const dutyCharge = Number((energyCharge * (dutyPct / 100)).toFixed(2));
    const total = Number((energyCharge + fixed + dutyCharge).toFixed(2));
    const effective = units > 0 ? Number((total / units).toFixed(2)) : 0;

    return {
      units: Number(units.toFixed(2)),
      tariff_rate: Number(rate.toFixed(2)),
      fixed_charge: Number(fixed.toFixed(2)),
      duty_percent: Number(dutyPct.toFixed(2)),
      energy_charge: energyCharge,
      duty_charge: dutyCharge,
      total_estimated_bill: total,
      effective_rate_per_kwh: effective,
      daily_average_cost_30d: Number((total / 30).toFixed(2)),
      currency_symbol: settings.currency_symbol || "₹",
      is_estimate: true,
    };
  }

  function localBuildRecommendations({
    avgDailyKwh,
    highestDay,
    latestMomChange,
    topCategory,
    weekendAvg,
    weekdayAvg,
    monthlyTargetKwh,
    latestMonthUnits,
  }) {
    const tips = [];
    if (latestMomChange && latestMomChange.change_percent > 5) {
      tips.push({
        title: "Curb Month-on-Month Growth",
        priority: "High",
        detail: `Usage rose by ${latestMomChange.change_percent.toFixed(1)}% (${latestMomChange.delta_kwh >= 0 ? "+" : ""}${latestMomChange.delta_kwh.toFixed(1)} kWh) compared to ${latestMomChange.previous_label}. Audit continuous or newly added loads.`,
      });
    }
    if (monthlyTargetKwh > 0 && latestMonthUnits > monthlyTargetKwh) {
      const over = (latestMonthUnits - monthlyTargetKwh).toFixed(1);
      tips.push({
        title: "Monthly Target Exceeded",
        priority: "High",
        detail: `Latest month usage (${latestMonthUnits.toFixed(1)} kWh) is ${over} kWh above your ${monthlyTargetKwh.toFixed(0)} kWh target. Shift heavy appliances to off-peak hours.`,
      });
    }
    if (topCategory && topCategory.share_percent >= 22) {
      const cat = topCategory.category;
      let advice = `Optimize ${cat} schedules and unplug idle power strips.`;
      if (cat.includes("HVAC") || cat.includes("Cooling")) {
        advice = "Set AC thermostats to 24–26°C, clean filters monthly, and pair with ceiling fans.";
      } else if (cat.includes("Water")) {
        advice = "Use geyser timers (15–20 min pre-heat) and cap thermostat temperature at 55°C.";
      } else if (cat.includes("Kitchen")) {
        advice = "Keep fridge coils dust-free and run dishwashers/appliances on eco full loads.";
      }
      tips.push({
        title: `Optimize Top Load: ${cat}`,
        priority: "Medium",
        detail: `${cat} accounts for ${topCategory.share_percent.toFixed(1)}% of filtered usage. ${advice}`,
      });
    }
    if (highestDay && avgDailyKwh > 0 && highestDay.units > avgDailyKwh * 1.35) {
      const pctAbove = (((highestDay.units / avgDailyKwh) - 1) * 100).toFixed(0);
      tips.push({
        title: "Smooth Peak-Day Spikes",
        priority: "Medium",
        detail: `Peak day (${highestDay.date}) reached ${highestDay.units.toFixed(1)} kWh — ${pctAbove}% above daily average. Stagger washing, ironing, and water heating across days.`,
      });
    }
    if (weekdayAvg > 0 && weekendAvg > weekdayAvg * 1.12) {
      const diffPct = (((weekendAvg / weekdayAvg) - 1) * 100).toFixed(0);
      tips.push({
        title: "Reduce Weekend Energy Surge",
        priority: "Low",
        detail: `Weekend usage averages ${weekendAvg.toFixed(1)} kWh/day (${diffPct}% higher than weekdays). Use natural daylight and batch laundry cycles.`,
      });
    }
    tips.push({
      title: "Eliminate Vampire Standby Loads",
      priority: "Low",
      detail: "Smart power strips for TVs, routers, and workstations can cut standby electricity waste by 5–10% monthly.",
    });
    if (avgDailyKwh > 12) {
      tips.push({
        title: "Upgrade to 5-Star BEE / LED Fixtures",
        priority: "Medium",
        detail: `At ${avgDailyKwh.toFixed(1)} kWh/day average, switching remaining bulbs to LEDs and using BLDC fans can save 15–25% on lighting and fan loads.`,
      });
    }
    return tips.slice(0, 5);
  }

  function localComputeDashboard(mode, startStr, endStr) {
    const settings = loadLocalSettings();
    const records = loadLocalRecords();
    const { filtered, info } = localFilterRecords(records, mode, startStr, endStr);

    const dailyMap = new Map();
    const monthlyMap = new Map();
    const weeklyMap = new Map();
    const categoryMap = new Map();
    const weekdayTotals = [];
    const weekendTotals = [];

    for (const rec of filtered) {
      const dStr = rec.record_date;
      const units = Number(rec.units);
      const cost = Number(rec.cost);
      const cat = rec.category || "General";

      if (!dailyMap.has(dStr)) dailyMap.set(dStr, { units: 0, cost: 0 });
      dailyMap.get(dStr).units += units;
      dailyMap.get(dStr).cost += cost;

      const mKey = dStr.slice(0, 7);
      if (!monthlyMap.has(mKey)) monthlyMap.set(mKey, { units: 0, cost: 0 });
      monthlyMap.get(mKey).units += units;
      monthlyMap.get(mKey).cost += cost;

      const dt = parseIsoDate(dStr);
      const pyWeekday = (dt.getDay() + 6) % 7;
      const weekStart = new Date(dt);
      weekStart.setDate(dt.getDate() - pyWeekday);
      const weekKey = toIsoDate(weekStart);
      if (!weeklyMap.has(weekKey)) {
        weeklyMap.set(weekKey, {
          units: 0,
          cost: 0,
          label: `Wk ${weekStart.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}`,
        });
      }
      weeklyMap.get(weekKey).units += units;
      weeklyMap.get(weekKey).cost += cost;

      categoryMap.set(cat, (categoryMap.get(cat) || 0) + units);
    }

    for (const [dStr, val] of dailyMap.entries()) {
      const dt = parseIsoDate(dStr);
      if (dt.getDay() === 0 || dt.getDay() === 6) weekendTotals.push(val.units);
      else weekdayTotals.push(val.units);
    }

    const sortedDays = [...dailyMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const totalKwh = Number(sortedDays.reduce((s, [, v]) => s + v.units, 0).toFixed(2));
    const totalCost = Number(sortedDays.reduce((s, [, v]) => s + v.cost, 0).toFixed(2));
    const dayCount = sortedDays.length;
    const avgDailyKwh = dayCount ? Number((totalKwh / dayCount).toFixed(2)) : 0;

    let highestDay = null;
    let lowestDay = null;
    if (sortedDays.length) {
      const maxEntry = sortedDays.reduce((a, b) => (b[1].units > a[1].units ? b : a));
      const minEntry = sortedDays.reduce((a, b) => (b[1].units < a[1].units ? b : a));
      highestDay = {
        date: maxEntry[0],
        units: Number(maxEntry[1].units.toFixed(2)),
        cost: Number(maxEntry[1].cost.toFixed(2)),
      };
      lowestDay = {
        date: minEntry[0],
        units: Number(minEntry[1].units.toFixed(2)),
        cost: Number(minEntry[1].cost.toFixed(2)),
      };
    }

    const sortedMonths = [...monthlyMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const monthComparisons = [];
    let prevUnits = null;
    for (const [mKey, val] of sortedMonths) {
      const u = Number(val.units.toFixed(2));
      const c = Number(val.cost.toFixed(2));
      let delta = 0;
      let pct = 0;
      let trend = "baseline";
      if (prevUnits !== null && prevUnits > 0) {
        delta = Number((u - prevUnits).toFixed(2));
        pct = Number(((delta / prevUnits) * 100).toFixed(2));
        trend = delta > 0 ? "increase" : delta < 0 ? "decrease" : "flat";
      }
      monthComparisons.push({
        month_key: mKey,
        label: formatMonthLabel(mKey),
        units: u,
        cost: c,
        prev_units: prevUnits,
        delta_kwh: delta,
        change_percent: pct,
        trend,
      });
      prevUnits = u;
    }

    const highestMonth = monthComparisons.length
      ? monthComparisons.reduce((a, b) => (b.units > a.units ? b : a))
      : null;
    const lowestMonth = monthComparisons.length
      ? monthComparisons.reduce((a, b) => (b.units < a.units ? b : a))
      : null;
    const avgMonthlyKwh = monthComparisons.length
      ? Number((monthComparisons.reduce((s, m) => s + m.units, 0) / monthComparisons.length).toFixed(2))
      : 0;

    let latestMomChange = null;
    if (monthComparisons.length >= 2) {
      const curr = monthComparisons[monthComparisons.length - 1];
      const prev = monthComparisons[monthComparisons.length - 2];
      latestMomChange = {
        current_label: curr.label,
        previous_label: prev.label,
        current_units: curr.units,
        previous_units: prev.units,
        delta_kwh: curr.delta_kwh,
        change_percent: curr.change_percent,
        direction: curr.trend,
      };
    }

    const sortedWeeks = [...weeklyMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const distItems = [...categoryMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([category, u]) => ({
        category,
        units: Number(u.toFixed(2)),
        share_percent: totalKwh > 0 ? Number(((u / totalKwh) * 100).toFixed(1)) : 0,
      }));

    const weekdayAvg = weekdayTotals.length
      ? Number((weekdayTotals.reduce((a, b) => a + b, 0) / weekdayTotals.length).toFixed(2))
      : 0;
    const weekendAvg = weekendTotals.length
      ? Number((weekendTotals.reduce((a, b) => a + b, 0) / weekendTotals.length).toFixed(2))
      : 0;
    const latestMonthUnits = monthComparisons.length ? monthComparisons[monthComparisons.length - 1].units : 0;

    return {
      filter: info,
      settings,
      summary: {
        total_kwh: totalKwh,
        avg_daily_kwh: avgDailyKwh,
        estimated_bill: totalCost,
        highest_day: highestDay,
        lowest_day: lowestDay,
        record_count: filtered.length,
        day_count: dayCount,
      },
      charts: {
        daily: {
          labels: sortedDays.map(([d]) => d),
          units: sortedDays.map(([, v]) => Number(v.units.toFixed(2))),
          costs: sortedDays.map(([, v]) => Number(v.cost.toFixed(2))),
        },
        monthly: {
          labels: monthComparisons.map((m) => m.label),
          month_keys: monthComparisons.map((m) => m.month_key),
          units: monthComparisons.map((m) => m.units),
          costs: monthComparisons.map((m) => m.cost),
        },
        distribution: {
          labels: distItems.map((i) => i.category),
          units: distItems.map((i) => i.units),
          percentages: distItems.map((i) => i.share_percent),
        },
        weekly: {
          labels: sortedWeeks.map(([, w]) => w.label),
          week_keys: sortedWeeks.map(([k]) => k),
          units: sortedWeeks.map(([, w]) => Number(w.units.toFixed(2))),
          costs: sortedWeeks.map(([, w]) => Number(w.cost.toFixed(2))),
        },
        monthly_bill: {
          labels: monthComparisons.map((m) => m.label),
          costs: monthComparisons.map((m) => m.cost),
          units: monthComparisons.map((m) => m.units),
        },
      },
      insights: {
        highest_month: highestMonth,
        lowest_month: lowestMonth,
        avg_monthly_kwh: avgMonthlyKwh,
        avg_daily_kwh: avgDailyKwh,
        weekday_avg_kwh: weekdayAvg,
        weekend_avg_kwh: weekendAvg,
        latest_mom_change: latestMomChange,
        month_comparisons: monthComparisons,
        recommendations: localBuildRecommendations({
          avgDailyKwh,
          highestDay,
          latestMomChange,
          topCategory: distItems[0] || null,
          weekendAvg,
          weekdayAvg,
          monthlyTargetKwh: settings.monthly_target_kwh,
          latestMonthUnits,
        }),
      },
      records: filtered,
    };
  }

  // ---------- Unified Data Adapter (Python API + LocalStorage Fallback) ----------
  async function detectBackend() {
    const candidates = window.location.protocol.startsWith("http")
      ? [""]
      : ["http://127.0.0.1:8000"];

    for (const base of candidates) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 700);
      try {
        const res = await fetch(`${base}/api/health`, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          state.mode = "api";
          state.apiBase = base;
          updateStorageStatusUI();
          return;
        }
      } catch (_) {
        clearTimeout(timer);
      }
    }

    state.mode = "local";
    state.apiBase = "";
    updateStorageStatusUI();
  }

  async function apiRequest(path, options = {}) {
    const authHeader = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const res = await fetch(`${state.apiBase}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...authHeader,
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json();
    if (res.status === 401 && path !== "/api/login") {
      clearAuthSession();
      showLoginScreen("Session expired. Please sign in again.");
      throw new Error(data.error || "Authentication required");
    }
    if (!res.ok) {
      throw new Error(data.error || "Request failed");
    }
    return data;
  }

  function showLoginScreen(errorMsg = "") {
    $("appShell").classList.add("hidden");
    $("loginScreen").classList.remove("hidden");
    const errBox = $("loginError");
    if (errorMsg) {
      errBox.textContent = errorMsg;
      errBox.classList.remove("hidden");
    } else {
      errBox.textContent = "";
      errBox.classList.add("hidden");
    }
  }

  function showDashboardShell(username) {
    state.username = username;
    $("signedInUser").textContent = username;
    $("loginScreen").classList.add("hidden");
    $("appShell").classList.remove("hidden");
  }

  function saveAuthSession(username, token) {
    state.username = username;
    state.token = token;
    localStorage.setItem(LS_AUTH_USER_KEY, username);
    localStorage.setItem(LS_AUTH_TOKEN_KEY, token);
  }

  function clearAuthSession() {
    state.username = "";
    state.token = "";
    localStorage.removeItem(LS_AUTH_USER_KEY);
    localStorage.removeItem(LS_AUTH_TOKEN_KEY);
  }

  async function performLogin(username, password) {
    const cleanUser = username.trim();
    if (state.mode === "api") {
      const res = await apiRequest("/api/login", {
        method: "POST",
        body: JSON.stringify({ username: cleanUser, password }),
      });
      saveAuthSession(res.username, res.token);
      return res.username;
    }

    const digest = sha256Hex(`${cleanUser}:${password}`);
    if (digest !== OFFLINE_CREDENTIAL_DIGEST) {
      throw new Error("Invalid username or password.");
    }
    saveAuthSession(cleanUser, "local-session");
    return cleanUser;
  }

  async function restoreSession() {
    const savedToken = localStorage.getItem(LS_AUTH_TOKEN_KEY) || "";
    const savedUser = localStorage.getItem(LS_AUTH_USER_KEY) || "";
    if (!savedToken || !savedUser) return false;

    if (state.mode === "api") {
      state.token = savedToken;
      try {
        const res = await fetch(`${state.apiBase}/api/auth/status`, {
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated && data.username) {
            state.username = data.username;
            return true;
          }
        }
      } catch (_) {
        // ignore network errors
      }
      clearAuthSession();
      return false;
    }

    if (savedToken === "local-session" && savedUser === "VIKRAM8489") {
      state.token = savedToken;
      state.username = savedUser;
      return true;
    }
    clearAuthSession();
    return false;
  }

  const dataService = {
    async fetchDashboard(filter, startDate, endDate) {
      if (state.mode === "api") {
        const params = new URLSearchParams({ filter });
        if (filter === "custom") {
          if (startDate) params.set("start", startDate);
          if (endDate) params.set("end", endDate);
        }
        return apiRequest(`/api/dashboard?${params.toString()}`);
      }
      return localComputeDashboard(filter, startDate, endDate);
    },

    async createRecord(payload) {
      if (state.mode === "api") {
        return apiRequest("/api/records", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      const settings = loadLocalSettings();
      const records = loadLocalRecords();
      const nextId = records.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1;
      const units = Number(payload.units);
      const cost =
        payload.cost !== null && payload.cost !== "" && payload.cost !== undefined
          ? Number(payload.cost)
          : Number((units * settings.tariff_rate).toFixed(2));
      const newRec = {
        id: nextId,
        record_date: payload.record_date,
        units: Number(units.toFixed(2)),
        cost: Number(cost.toFixed(2)),
        category: payload.category || "General",
        notes: payload.notes || "",
      };
      records.push(newRec);
      saveLocalRecords(records);
      return { record: newRec };
    },

    async updateRecord(id, payload) {
      if (state.mode === "api") {
        return apiRequest(`/api/records/${id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }
      const settings = loadLocalSettings();
      const records = loadLocalRecords();
      const idx = records.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error("Record not found");
      const units = Number(payload.units);
      const cost =
        payload.cost !== null && payload.cost !== "" && payload.cost !== undefined
          ? Number(payload.cost)
          : Number((units * settings.tariff_rate).toFixed(2));
      records[idx] = {
        ...records[idx],
        record_date: payload.record_date,
        units: Number(units.toFixed(2)),
        cost: Number(cost.toFixed(2)),
        category: payload.category || "General",
        notes: payload.notes || "",
      };
      saveLocalRecords(records);
      return { record: records[idx] };
    },

    async deleteRecord(id) {
      if (state.mode === "api") {
        return apiRequest(`/api/records/${id}`, { method: "DELETE" });
      }
      const records = loadLocalRecords().filter((r) => r.id !== id);
      saveLocalRecords(records);
      return { deleted: true, id };
    },

    async resetSampleData() {
      if (state.mode === "api") {
        return apiRequest("/api/records/reset", { method: "POST", body: "{}" });
      }
      const settings = loadLocalSettings();
      const seeded = generateLocalSampleRecords(settings.tariff_rate);
      saveLocalRecords(seeded);
      return { record_count: seeded.length };
    },

    async updateSettings(payload) {
      if (state.mode === "api") {
        return apiRequest("/api/settings", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }
      const updated = saveLocalSettings({
        tariff_rate: Number(payload.tariff_rate),
        fixed_charge: Number(payload.fixed_charge),
        duty_percent: Number(payload.duty_percent),
        monthly_target_kwh: Number(payload.monthly_target_kwh),
      });
      if (payload.recalculate_existing) {
        const records = loadLocalRecords().map((r) => ({
          ...r,
          cost: Number((Number(r.units) * updated.tariff_rate).toFixed(2)),
        }));
        saveLocalRecords(records);
      }
      return { settings: updated };
    },

    async calculateBill(payload) {
      if (state.mode === "api") {
        return apiRequest("/api/calculate-bill", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      return localCalculateBill(payload, loadLocalSettings());
    },
  };

  // ---------- Rendering ----------
  function updateStorageStatusUI() {
    const badge = $("storageModeBadge");
    const text = $("storageModeText");
    const detail = $("settingsStorageDetail");

    if (state.mode === "api") {
      badge.classList.remove("local-mode");
      text.textContent = "Python + SQLite API";
      detail.textContent = "Python HTTP Backend + SQLite Database (Connected)";
      if ($("loginModeHint")) {
        $("loginModeHint").textContent = "Connected to Python + SQLite Server";
      }
    } else {
      badge.classList.add("local-mode");
      text.textContent = "Browser LocalStorage";
      detail.textContent = "Browser LocalStorage (Standalone Offline Mode)";
      if ($("loginModeHint")) {
        $("loginModeHint").textContent = "Standalone Browser Mode (LocalStorage)";
      }
    }
  }

  function renderSummaryAndMeta(payload) {
    const { summary, filter, settings } = payload;
    const sym = settings.currency_symbol || "₹";

    $("activeFilterLabel").textContent = filter.label;
    $("sidebarTariffRate").textContent = `${sym}${Number(settings.tariff_rate).toFixed(2)} / kWh`;

    $("kpiTotalKwh").textContent = formatKwh(summary.total_kwh);
    $("kpiTotalMeta").textContent = `${summary.record_count} readings across ${summary.day_count} days`;

    $("kpiAvgDaily").textContent = `${Number(summary.avg_daily_kwh).toFixed(2)} kWh/day`;
    $("kpiAvgMeta").textContent = `Target: ${(settings.monthly_target_kwh / 30).toFixed(1)} kWh/day`;

    $("kpiEstBill").textContent = formatMoney(summary.estimated_bill, sym);
    $("kpiBillMeta").textContent = `At ${sym}${Number(settings.tariff_rate).toFixed(2)}/kWh sample rate`;

    if (summary.highest_day) {
      $("kpiHighestDay").textContent = formatKwh(summary.highest_day.units);
      $("kpiHighestDate").textContent = `${summary.highest_day.date} (${formatMoney(summary.highest_day.cost, sym)})`;
    } else {
      $("kpiHighestDay").textContent = "0 kWh";
      $("kpiHighestDate").textContent = "No records";
    }

    if (summary.lowest_day) {
      $("kpiLowestDay").textContent = formatKwh(summary.lowest_day.units);
      $("kpiLowestDate").textContent = `${summary.lowest_day.date} (${formatMoney(summary.lowest_day.cost, sym)})`;
    } else {
      $("kpiLowestDay").textContent = "0 kWh";
      $("kpiLowestDate").textContent = "No records";
    }
  }

  function upsertChart(key, canvasId, config) {
    if (typeof Chart === "undefined") return;
    const canvas = $(canvasId);
    if (!canvas) return;
    if (state.charts[key]) {
      state.charts[key].destroy();
    }
    state.charts[key] = new Chart(canvas.getContext("2d"), config);
  }

  function renderCharts(payload) {
    const { charts, settings } = payload;
    const sym = settings.currency_symbol || "₹";

    const commonTooltip = {
      backgroundColor: "#091e3a",
      titleColor: "#ffffff",
      bodyColor: "#e2e8f0",
      padding: 10,
      cornerRadius: 8,
    };

    // 1. Daily Electricity Consumption – Line Chart
    upsertChart("daily", "dailyChart", {
      type: "line",
      data: {
        labels: charts.daily.labels,
        datasets: [
          {
            label: "Daily Consumption (kWh)",
            data: charts.daily.units,
            borderColor: "#1d4ed8",
            backgroundColor: "rgba(37, 99, 235, 0.14)",
            borderWidth: 2.5,
            pointRadius: charts.daily.labels.length > 35 ? 2 : 3.5,
            pointHoverRadius: 6,
            pointBackgroundColor: "#0f2c59",
            fill: true,
            tension: 0.32,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...commonTooltip,
            callbacks: {
              label: (ctx) => {
                const cost = charts.daily.costs[ctx.dataIndex] ?? 0;
                return ` ${ctx.parsed.y} kWh (${formatMoney(cost, sym)})`;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } },
          y: { beginAtZero: true, grid: { color: "#e8effa" } },
        },
      },
    });

    // 2. Usage Distribution – Doughnut Chart
    upsertChart("distribution", "distributionChart", {
      type: "doughnut",
      data: {
        labels: charts.distribution.labels,
        datasets: [
          {
            data: charts.distribution.units,
            backgroundColor: ["#0f2c59", "#1d4ed8", "#3b82f6", "#0284c7", "#38bdf8", "#93c5fd"],
            borderColor: "#ffffff",
            borderWidth: 3,
            hoverOffset: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12, padding: 14 } },
          tooltip: {
            ...commonTooltip,
            callbacks: {
              label: (ctx) => {
                const pct = charts.distribution.percentages[ctx.dataIndex] ?? 0;
                return ` ${ctx.label}: ${ctx.parsed} kWh (${pct}%)`;
              },
            },
          },
        },
      },
    });

    // 3. Monthly Electricity Consumption – Bar Chart
    upsertChart("monthly", "monthlyChart", {
      type: "bar",
      data: {
        labels: charts.monthly.labels,
        datasets: [
          {
            label: "Monthly Units (kWh)",
            data: charts.monthly.units,
            backgroundColor: "rgba(29, 78, 216, 0.85)",
            hoverBackgroundColor: "#0f2c59",
            borderRadius: 8,
            maxBarThickness: 48,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            ...commonTooltip,
            callbacks: {
              label: (ctx) => ` ${ctx.parsed.y} kWh`,
            },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, grid: { color: "#e8effa" } },
        },
      },
    });

    // 4. Weekly Consumption Comparison – Bar Chart
    upsertChart("weekly", "weeklyChart", {
      type: "bar",
      data: {
        labels: charts.weekly.labels,
        datasets: [
          {
            label: "Weekly Units (kWh)",
            data: charts.weekly.units,
            backgroundColor: "rgba(2, 132, 199, 0.82)",
            hoverBackgroundColor: "#0369a1",
            borderRadius: 7,
            maxBarThickness: 36,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            ...commonTooltip,
            callbacks: {
              label: (ctx) => {
                const cost = charts.weekly.costs[ctx.dataIndex] ?? 0;
                return ` ${ctx.parsed.y} kWh (${formatMoney(cost, sym)})`;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 9 } },
          y: { beginAtZero: true, grid: { color: "#e8effa" } },
        },
      },
    });

    // 5. Monthly Electricity Bill Analysis – Line Chart
    upsertChart("monthlyBill", "monthlyBillChart", {
      type: "line",
      data: {
        labels: charts.monthly_bill.labels,
        datasets: [
          {
            label: `Estimated Bill (${sym})`,
            data: charts.monthly_bill.costs,
            borderColor: "#0f2c59",
            backgroundColor: "rgba(15, 44, 89, 0.1)",
            borderWidth: 3,
            pointRadius: 5,
            pointBackgroundColor: "#2563eb",
            pointBorderColor: "#ffffff",
            pointBorderWidth: 2,
            fill: true,
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            ...commonTooltip,
            callbacks: {
              label: (ctx) => {
                const units = charts.monthly_bill.units[ctx.dataIndex] ?? 0;
                return ` ${formatMoney(ctx.parsed.y, sym)} (${units} kWh)`;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: {
            beginAtZero: true,
            grid: { color: "#e8effa" },
            ticks: { callback: (v) => `${sym}${v}` },
          },
        },
      },
    });
  }

  function renderRecentTable(payload) {
    const sym = payload.settings.currency_symbol || "₹";
    const tbody = $("recentRecordsBody");
    const recent = payload.records.slice(0, 8);
    if (!recent.length) {
      tbody.innerHTML = `<tr><td colspan="5">No consumption records found for this filter.</td></tr>`;
      return;
    }
    tbody.innerHTML = recent
      .map(
        (r) => `
      <tr>
        <td><strong>${escapeHtml(r.record_date)}</strong></td>
        <td>${Number(r.units).toFixed(2)} kWh</td>
        <td>${formatMoney(r.cost, sym)}</td>
        <td><span class="cat-pill">${escapeHtml(r.category)}</span></td>
        <td>${escapeHtml(r.notes || "—")}</td>
      </tr>`
      )
      .join("");
  }

  function renderAnalysisSection(payload) {
    const { insights, settings } = payload;
    const sym = settings.currency_symbol || "₹";

    if (insights.highest_month) {
      $("insightHighMonthLabel").textContent = insights.highest_month.label;
      $("insightHighMonthValue").textContent = formatKwh(insights.highest_month.units);
      $("insightHighMonthCost").textContent = `Est. ${formatMoney(insights.highest_month.cost, sym)}`;
    } else {
      $("insightHighMonthLabel").textContent = "—";
      $("insightHighMonthValue").textContent = "0 kWh";
      $("insightHighMonthCost").textContent = "No monthly data";
    }

    if (insights.lowest_month) {
      $("insightLowMonthLabel").textContent = insights.lowest_month.label;
      $("insightLowMonthValue").textContent = formatKwh(insights.lowest_month.units);
      $("insightLowMonthCost").textContent = `Est. ${formatMoney(insights.lowest_month.cost, sym)}`;
    } else {
      $("insightLowMonthLabel").textContent = "—";
      $("insightLowMonthValue").textContent = "0 kWh";
      $("insightLowMonthCost").textContent = "No monthly data";
    }

    $("insightAvgMonthlyValue").textContent = `${Number(insights.avg_monthly_kwh).toFixed(1)} kWh/mo`;
    $("insightAvgDailySub").textContent =
      `${Number(insights.avg_daily_kwh).toFixed(2)} kWh/day • Weekday ${insights.weekday_avg_kwh} vs Weekend ${insights.weekend_avg_kwh}`;

    const mom = insights.latest_mom_change;
    const momBadge = $("insightMomBadge");
    if (mom) {
      $("insightMomPeriod").textContent = `${mom.current_label} vs ${mom.previous_label}`;
      const sign = mom.change_percent > 0 ? "+" : "";
      $("insightMomPercent").textContent = `${sign}${mom.change_percent.toFixed(1)}%`;
      $("insightMomDelta").textContent =
        `${mom.delta_kwh >= 0 ? "+" : ""}${mom.delta_kwh.toFixed(1)} kWh (${mom.direction})`;
      momBadge.className = `insight-badge ${
        mom.direction === "increase" ? "badge-high" : mom.direction === "decrease" ? "badge-low" : "badge-neutral"
      }`;
      momBadge.textContent = mom.direction === "increase" ? "Usage Increase" : mom.direction === "decrease" ? "Usage Decrease" : "No Change";
    } else {
      $("insightMomPeriod").textContent = "Need 2+ months";
      $("insightMomPercent").textContent = "N/A";
      $("insightMomDelta").textContent = "Select Monthly or All Data to compare months";
      momBadge.className = "insight-badge badge-neutral";
      momBadge.textContent = "Month-over-Month";
    }

    const momBody = $("momComparisonBody");
    if (!insights.month_comparisons.length) {
      momBody.innerHTML = `<tr><td colspan="6">No monthly records in the selected period.</td></tr>`;
    } else {
      momBody.innerHTML = insights.month_comparisons
        .map((m) => {
          let pillClass = "trend-flat";
          let label = "Baseline";
          if (m.trend === "increase") {
            pillClass = "trend-up";
            label = `▲ +${m.change_percent.toFixed(1)}%`;
          } else if (m.trend === "decrease") {
            pillClass = "trend-down";
            label = `▼ ${m.change_percent.toFixed(1)}%`;
          } else if (m.trend === "flat") {
            label = "0.0%";
          }
          return `
            <tr>
              <td><strong>${escapeHtml(m.label)}</strong></td>
              <td>${m.units.toFixed(2)} kWh</td>
              <td>${formatMoney(m.cost, sym)}</td>
              <td>${m.prev_units !== null ? `${m.prev_units.toFixed(2)} kWh` : "—"}</td>
              <td>${m.prev_units !== null ? `${m.delta_kwh >= 0 ? "+" : ""}${m.delta_kwh.toFixed(2)}` : "—"}</td>
              <td><span class="trend-pill ${pillClass}">${label}</span></td>
            </tr>
          `;
        })
        .join("");
    }

    const recList = $("recommendationsList");
    recList.innerHTML = insights.recommendations
      .map(
        (tip) => `
      <div class="rec-item priority-${escapeHtml(tip.priority)}">
        <div class="rec-top">
          <strong>${escapeHtml(tip.title)}</strong>
          <span class="rec-priority">${escapeHtml(tip.priority)} Priority</span>
        </div>
        <p>${escapeHtml(tip.detail)}</p>
      </div>`
      )
      .join("");
  }

  function renderRecordsTable(payload) {
    const sym = payload.settings.currency_symbol || "₹";
    const q = state.searchQuery.trim().toLowerCase();
    const list = q
      ? payload.records.filter(
          (r) =>
            r.record_date.toLowerCase().includes(q) ||
            (r.category || "").toLowerCase().includes(q) ||
            (r.notes || "").toLowerCase().includes(q)
        )
      : payload.records;

    $("recordsTableCount").textContent = `${list.length} records shown (${payload.records.length} in active filter)`;
    const tbody = $("allRecordsBody");
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="6">No matching consumption records found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (r) => `
      <tr>
        <td><strong>${escapeHtml(r.record_date)}</strong></td>
        <td>${Number(r.units).toFixed(2)}</td>
        <td>${formatMoney(r.cost, sym)}</td>
        <td><span class="cat-pill">${escapeHtml(r.category)}</span></td>
        <td>${escapeHtml(r.notes || "—")}</td>
        <td>
          <div class="action-btns">
            <button class="icon-btn" type="button" data-action="edit" data-id="${r.id}">Edit</button>
            <button class="icon-btn delete" type="button" data-action="delete" data-id="${r.id}">Delete</button>
          </div>
        </td>
      </tr>`
      )
      .join("");
  }

  function renderReportsSection(payload) {
    const sym = payload.settings.currency_symbol || "₹";
    $("repPeriod").textContent = payload.filter.label;
    $("repUnits").textContent = formatKwh(payload.summary.total_kwh);
    $("repCost").textContent = formatMoney(payload.summary.estimated_bill, sym);
    $("repCount").textContent = String(payload.summary.record_count);

    const tbody = $("reportsTableBody");
    if (!payload.records.length) {
      tbody.innerHTML = `<tr><td colspan="6">No records available in this filter window.</td></tr>`;
      return;
    }
    tbody.innerHTML = payload.records
      .map(
        (r) => `
      <tr>
        <td>#${r.id}</td>
        <td>${escapeHtml(r.record_date)}</td>
        <td>${Number(r.units).toFixed(2)}</td>
        <td>${formatMoney(r.cost, sym)}</td>
        <td>${escapeHtml(r.category)}</td>
        <td>${escapeHtml(r.notes || "—")}</td>
      </tr>`
      )
      .join("");
  }

  function syncSettingsForms(settings) {
    $("setTariffInput").value = Number(settings.tariff_rate).toFixed(2);
    $("setFixedInput").value = Number(settings.fixed_charge).toFixed(2);
    $("setDutyInput").value = Number(settings.duty_percent).toFixed(1);
    $("setTargetInput").value = Number(settings.monthly_target_kwh).toFixed(0);
  }

  function syncCalculatorDefaults(settings) {
    $("calcRateInput").value = Number(settings.tariff_rate).toFixed(2);
    $("calcFixedInput").value = Number(settings.fixed_charge).toFixed(2);
    $("calcDutyInput").value = Number(settings.duty_percent).toFixed(1);
  }

  async function refreshDashboard({ syncCalc = false } = {}) {
    try {
      const payload = await dataService.fetchDashboard(
        state.filter,
        state.startDate,
        state.endDate
      );
      state.payload = payload;
      renderSummaryAndMeta(payload);
      renderCharts(payload);
      renderRecentTable(payload);
      renderAnalysisSection(payload);
      renderRecordsTable(payload);
      renderReportsSection(payload);
      syncSettingsForms(payload.settings);
      if (syncCalc) {
        syncCalculatorDefaults(payload.settings);
        await runBillCalculation();
      }
    } catch (err) {
      showToast(err.message || "Failed to load dashboard data", true);
    }
  }

  // ---------- Navigation & UI Events ----------
  function switchSection(sectionName) {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.section === sectionName);
    });
    document.querySelectorAll(".page-section").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `section-${sectionName}`);
    });
    $("sidebar").classList.remove("open");
    $("sidebarBackdrop").classList.remove("open");
  }

  function resetRecordForm() {
    $("editRecordId").value = "";
    $("recordFormTitle").textContent = "Add Electricity Consumption Record";
    $("saveRecordBtn").textContent = "Save Record";
    $("cancelEditBtn").classList.add("hidden");
    $("recordDateInput").value = todayIso();
    $("recordUnitsInput").value = "";
    $("recordCostInput").value = "";
    $("recordCategoryInput").value = "HVAC & Cooling";
    $("recordNotesInput").value = "";
    state.costManuallyEdited = false;
  }

  function startEditRecord(id) {
    if (!state.payload) return;
    const rec = state.payload.records.find((r) => r.id === id);
    if (!rec) return;

    $("editRecordId").value = String(rec.id);
    $("recordFormTitle").textContent = `Edit Consumption Record #${rec.id}`;
    $("saveRecordBtn").textContent = "Update Record";
    $("cancelEditBtn").classList.remove("hidden");

    $("recordDateInput").value = rec.record_date;
    $("recordUnitsInput").value = Number(rec.units);
    $("recordCostInput").value = Number(rec.cost).toFixed(2);
    $("recordCategoryInput").value = rec.category || "General";
    $("recordNotesInput").value = rec.notes || "";
    const rate = state.payload?.settings?.tariff_rate ?? DEFAULT_SETTINGS.tariff_rate;
    const expectedAutoCost = Number((Number(rec.units) * rate).toFixed(2));
    state.costManuallyEdited = Math.abs(Number(rec.cost) - expectedAutoCost) > 0.02;

    switchSection("records");
    $("recordUnitsInput").focus();
  }

  async function runBillCalculation() {
    const units = Number($("calcUnitsInput").value || 0);
    const tariff_rate = Number($("calcRateInput").value || 0);
    const fixed_charge = Number($("calcFixedInput").value || 0);
    const duty_percent = Number($("calcDutyInput").value || 0);

    if (units < 0 || tariff_rate < 0 || fixed_charge < 0 || duty_percent < 0) return;

    try {
      const res = await dataService.calculateBill({
        units,
        tariff_rate,
        fixed_charge,
        duty_percent,
      });
      const sym = res.currency_symbol || "₹";
      $("calcTotalBill").textContent = formatMoney(res.total_estimated_bill, sym);
      $("calcEffectiveRate").textContent = `Effective rate: ${formatMoney(res.effective_rate_per_kwh, sym)} / kWh`;
      $("bdUnits").textContent = formatKwh(res.units);
      $("bdRate").textContent = `${formatMoney(res.tariff_rate, sym)} / kWh`;
      $("bdEnergyCharge").textContent = formatMoney(res.energy_charge, sym);
      $("bdFixedCharge").textContent = formatMoney(res.fixed_charge, sym);
      $("bdDutyLabel").textContent = `Electricity Duty (${res.duty_percent}%)`;
      $("bdDutyCharge").textContent = formatMoney(res.duty_charge, sym);
      $("bdDailyCost").textContent = `${formatMoney(res.daily_average_cost_30d, sym)} / day`;
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function downloadCsv() {
    if (state.mode === "api") {
      const params = new URLSearchParams({ filter: state.filter });
      if (state.filter === "custom") {
        if (state.startDate) params.set("start", state.startDate);
        if (state.endDate) params.set("end", state.endDate);
      }
      if (state.token) {
        params.set("token", state.token);
      }
      window.location.href = `${state.apiBase}/api/export/csv?${params.toString()}`;
      showToast("Downloading CSV consumption report...");
      return;
    }

    const rows = state.payload ? state.payload.records : [];
    const header = ["ID", "Date", "Units (kWh)", "Estimated Cost (INR)", "Category", "Notes"];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.id,
          r.record_date,
          Number(r.units).toFixed(2),
          Number(r.cost).toFixed(2),
          `"${String(r.category || "General").replace(/"/g, '""')}"`,
          `"${String(r.notes || "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "electricity_consumption_report.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("CSV report downloaded!");
  }

  function bindEvents() {
    // Sidebar nav
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchSection(btn.dataset.section));
    });

    $("menuToggleBtn").addEventListener("click", () => {
      $("sidebar").classList.toggle("open");
      $("sidebarBackdrop").classList.toggle("open");
    });

    $("sidebarBackdrop").addEventListener("click", () => {
      $("sidebar").classList.remove("open");
      $("sidebarBackdrop").classList.remove("open");
    });

    $("quickAddBtn").addEventListener("click", () => {
      resetRecordForm();
      switchSection("records");
      $("recordUnitsInput").focus();
    });

    $("viewAllRecordsBtn").addEventListener("click", () => switchSection("records"));
    $("quickExportBtn").addEventListener("click", downloadCsv);
    $("downloadCsvBtn").addEventListener("click", downloadCsv);
    $("printReportBtn").addEventListener("click", () => window.print());

    // Filter buttons
    document.querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const mode = btn.dataset.filter;
        document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.filter = mode;

        const customBox = $("customDateControls");
        if (mode === "custom") {
          customBox.classList.remove("hidden");
          if (!$("filterStartDate").value && state.payload?.filter?.start_date) {
            $("filterStartDate").value = state.payload.filter.start_date;
          }
          if (!$("filterEndDate").value && state.payload?.filter?.end_date) {
            $("filterEndDate").value = state.payload.filter.end_date;
          }
          return;
        }
        customBox.classList.add("hidden");
        await refreshDashboard();
      });
    });

    $("applyCustomFilterBtn").addEventListener("click", async () => {
      state.startDate = $("filterStartDate").value;
      state.endDate = $("filterEndDate").value;
      if (!state.startDate || !state.endDate) {
        showToast("Please select both start and end dates.", true);
        return;
      }
      if (state.startDate > state.endDate) {
        showToast("Start date cannot be after end date.", true);
        return;
      }
      state.filter = "custom";
      await refreshDashboard();
    });

    // Auto-calculate cost in Add/Edit form unless manually overridden
    $("recordUnitsInput").addEventListener("input", () => {
      if (state.costManuallyEdited) return;
      const units = Number($("recordUnitsInput").value);
      const rate = state.payload?.settings?.tariff_rate ?? DEFAULT_SETTINGS.tariff_rate;
      $("recordCostInput").value = Number.isFinite(units) && units >= 0 ? (units * rate).toFixed(2) : "";
    });

    $("recordCostInput").addEventListener("input", () => {
      state.costManuallyEdited = $("recordCostInput").value.trim() !== "";
    });

    $("cancelEditBtn").addEventListener("click", resetRecordForm);

    $("recordForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const editId = $("editRecordId").value;
      const payload = {
        record_date: $("recordDateInput").value,
        units: Number($("recordUnitsInput").value),
        cost: $("recordCostInput").value === "" ? null : Number($("recordCostInput").value),
        category: $("recordCategoryInput").value,
        notes: $("recordNotesInput").value.trim(),
      };

      try {
        if (editId) {
          await dataService.updateRecord(Number(editId), payload);
          showToast("Consumption record updated!");
        } else {
          await dataService.createRecord(payload);
          showToast("New consumption record added!");
        }
        resetRecordForm();
        await refreshDashboard();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $("recordsSearchInput").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      if (state.payload) renderRecordsTable(state.payload);
    });

    $("allRecordsBody").addEventListener("click", async (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const id = Number(btn.dataset.id);
      const action = btn.dataset.action;

      if (action === "edit") {
        startEditRecord(id);
      } else if (action === "delete") {
        if (!window.confirm("Delete this electricity consumption record?")) return;
        try {
          await dataService.deleteRecord(id);
          if ($("editRecordId").value === String(id)) resetRecordForm();
          showToast("Record deleted.");
          await refreshDashboard();
        } catch (err) {
          showToast(err.message, true);
        }
      }
    });

    // Bill Calculator
    $("billCalcForm").addEventListener("submit", (e) => {
      e.preventDefault();
      runBillCalculation();
    });
    ["calcUnitsInput", "calcRateInput", "calcFixedInput", "calcDutyInput"].forEach((id) => {
      $(id).addEventListener("input", runBillCalculation);
    });
    $("syncSettingsRateBtn").addEventListener("click", async () => {
      if (state.payload?.settings) {
        syncCalculatorDefaults(state.payload.settings);
        await runBillCalculation();
        showToast("Synced with saved tariff settings.");
      }
    });

    // Settings
    $("settingsForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        tariff_rate: Number($("setTariffInput").value),
        fixed_charge: Number($("setFixedInput").value),
        duty_percent: Number($("setDutyInput").value),
        monthly_target_kwh: Number($("setTargetInput").value),
        recalculate_existing: $("recalculateExistingChk").checked,
      };
      try {
        await dataService.updateSettings(payload);
        $("recalculateExistingChk").checked = false;
        showToast("Tariff settings saved!");
        await refreshDashboard({ syncCalc: true });
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $("resetDataBtn").addEventListener("click", async () => {
      if (!window.confirm("Reset all records to the default 120-day realistic sample dataset?")) {
        return;
      }
      try {
        await dataService.resetSampleData();
        resetRecordForm();
        showToast("Sample data restored!");
        await refreshDashboard();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  function bindAuthEvents() {
    $("togglePasswordBtn").addEventListener("click", () => {
      const pwInput = $("loginPassword");
      const show = pwInput.type === "password";
      pwInput.type = show ? "text" : "password";
      $("togglePasswordBtn").textContent = show ? "Hide" : "Show";
    });

    $("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = $("loginError");
      errBox.classList.add("hidden");
      const username = $("loginUsername").value;
      const password = $("loginPassword").value;

      try {
        const signedUser = await performLogin(username, password);
        $("loginPassword").value = "";
        showDashboardShell(signedUser);
        await refreshDashboard({ syncCalc: true });
        showToast(`Welcome, ${signedUser}!`);
      } catch (err) {
        errBox.textContent = err.message || "Invalid username or password.";
        errBox.classList.remove("hidden");
      }
    });

    $("logoutBtn").addEventListener("click", async () => {
      if (state.mode === "api" && state.token) {
        try {
          await fetch(`${state.apiBase}/api/logout`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${state.token}`,
            },
            body: "{}",
          });
        } catch (_) {
          // ignore logout network errors
        }
      }
      clearAuthSession();
      showLoginScreen();
      showToast("Signed out.");
    });
  }

  async function init() {
    resetRecordForm();
    bindAuthEvents();
    bindEvents();
    await detectBackend();
    const isAuthenticated = await restoreSession();
    if (isAuthenticated) {
      showDashboardShell(state.username);
      await refreshDashboard({ syncCalc: true });
    } else {
      showLoginScreen();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
