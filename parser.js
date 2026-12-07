function extractText(rawText) {
  if (typeof rawText === "string") return rawText;
  if (Array.isArray(rawText)) {
    let result = "";
    for (let i = 0; i < rawText.length; i++) {
      const part = rawText[i];
      if (typeof part === "string") {
        result += part;
      } else if (part && typeof part.text === "string") {
        result += part.text;
      }
    }
    return result;
  }
  return "";
}

function tokenizeWords(text) {
  const matches = text.toLowerCase().match(/[a-zа-яё0-9]+/gi);
  if (!matches) return [];
  const filtered = [];
  for (let i = 0; i < matches.length; i++) {
    if (matches[i].length >= 4) {
      filtered.push(matches[i]);
    }
  }
  return filtered;
}

function countAllWords(text) {
  const matches = text.match(/[a-zа-яё0-9]+/gi);
  return matches ? matches.length : 0;
}

function toLocalDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortDate(dateKey) {
  const parts = dateKey.split("-");
  return `${parts[2]}.${parts[1]}`;
}

function formatFullDate(dateKey) {
  const parts = dateKey.split("-");
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function parseTelegramExport(jsonData) {
  if (!jsonData || !Array.isArray(jsonData.messages)) {
    throw new Error("Invalid Telegram export format");
  }
  const rawMessages = jsonData.messages;
  const senderCounts = new Map();
  const validMessages = [];

  for (let i = 0; i < rawMessages.length; i++) {
    const msg = rawMessages[i];
    if (msg.type !== "message" || !msg.from) continue;
    const text = extractText(msg.text);
    const hasMedia = Boolean(
      msg.photo ||
      msg.file ||
      msg.media_type ||
      msg.sticker_emoji ||
      msg.poll ||
      msg.location_information ||
      (Array.isArray(msg.text) && msg.text.some(p => p && p.type === "link"))
    );
    if (!text.trim() && !hasMedia) continue;

    const ts = msg.date_unixtime
      ? Number(msg.date_unixtime) * 1000
      : new Date(msg.date).getTime();
    if (Number.isNaN(ts)) continue;

    senderCounts.set(msg.from, (senderCounts.get(msg.from) || 0) + 1);
    validMessages.push({
      from: msg.from,
      ts,
      text,
      hasMedia
    });
  }

  if (validMessages.length === 0) {
    throw new Error("No valid messages found in export");
  }

  validMessages.sort((a, b) => a.ts - b.ts);
  const sortedSenders = Array.from(senderCounts.entries()).sort((a, b) => b[1] - a[1]);
  const userAName = sortedSenders[0][0];
  const userBName = sortedSenders[1] ? sortedSenders[1][0] : "Other";

  const hourly = new Array(24).fill(0);
  const dailyMap = new Map();
  const wordsTotal = new Map();
  const wordsA = new Map();
  const wordsB = new Map();

  let countA = 0;
  let countB = 0;
  let wordsCountA = 0;
  let wordsCountB = 0;
  let quickReplies = 0;
  let longForms = 0;
  let nightWindow = 0;
  let mediaOrLinks = 0;
  let totalSessions = 0;
  let bursts = 0;
  let initA = 0;
  let initB = 0;
  let firstMsgA = 0;
  let firstMsgB = 0;

  const PAUSE_MS = 6 * 3600 * 1000;
  const QUICK_MS = 60 * 1000;
  let prevMsg = null;
  let prevDayKey = null;

  for (let i = 0; i < validMessages.length; i++) {
    const m = validMessages[i];
    const dateObj = new Date(m.ts);
    const dayKey = toLocalDateKey(dateObj);
    const hour = dateObj.getHours();
    const isA = m.from === userAName;

    hourly[hour]++;
    if (!dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, { dateKey: dayKey, total: 0, a: 0, b: 0 });
    }
    const dayEntry = dailyMap.get(dayKey);
    dayEntry.total++;
    if (isA) {
      dayEntry.a++;
      countA++;
    } else {
      dayEntry.b++;
      countB++;
    }

    if (dayKey !== prevDayKey) {
      if (isA) firstMsgA++;
      else firstMsgB++;
      prevDayKey = dayKey;
    }

    if (!prevMsg || m.ts - prevMsg.ts >= PAUSE_MS) {
      totalSessions++;
      if (isA) initA++;
      else initB++;
    } else {
      const diff = m.ts - prevMsg.ts;
      if (m.from !== prevMsg.from && diff <= QUICK_MS) {
        quickReplies++;
      }
      if (m.from === prevMsg.from && diff <= 15000) {
        bursts++;
      }
    }

    if (hour >= 0 && hour < 6) {
      nightWindow++;
    }
    if (m.hasMedia || /https?:\/\//i.test(m.text)) {
      mediaOrLinks++;
    }

    const totalMsgWords = countAllWords(m.text);
    if (totalMsgWords >= 25) {
      longForms++;
    }
    if (isA) wordsCountA += totalMsgWords;
    else wordsCountB += totalMsgWords;

    const tokens = tokenizeWords(m.text);
    for (let j = 0; j < tokens.length; j++) {
      const w = tokens[j];
      wordsTotal.set(w, (wordsTotal.get(w) || 0) + 1);
      if (isA) {
        wordsA.set(w, (wordsA.get(w) || 0) + 1);
      } else {
        wordsB.set(w, (wordsB.get(w) || 0) + 1);
      }
    }
    prevMsg = m;
  }

  const firstTs = validMessages[0].ts;
  const lastTs = validMessages[validMessages.length - 1].ts;
  const startDay = new Date(firstTs);
  startDay.setHours(0, 0, 0, 0);
  const endDay = new Date(lastTs);
  endDay.setHours(0, 0, 0, 0);

  const timeline = [];
  let activeDays = 0;
  let zeroDays = 0;
  let peakTotal = 0;
  let peakDateKey = "";
  let maxDayA = 0;
  let maxDayB = 0;
  let activeDaysA = 0;
  let activeDaysB = 0;
  let currentStreak = 0;
  let longestStreak = 0;

  for (let d = new Date(startDay); d <= endDay; d.setDate(d.getDate() + 1)) {
    const key = toLocalDateKey(d);
    const rec = dailyMap.get(key) || { dateKey: key, total: 0, a: 0, b: 0 };
    timeline.push({
      dateKey: key,
      label: formatShortDate(key),
      fullDate: formatFullDate(key),
      total: rec.total,
      a: rec.a,
      b: rec.b
    });

    if (rec.total > 0) {
      activeDays++;
      currentStreak++;
      if (currentStreak > longestStreak) longestStreak = currentStreak;
    } else {
      zeroDays++;
      currentStreak = 0;
    }

    if (rec.total > peakTotal) {
      peakTotal = rec.total;
      peakDateKey = key;
    }
    if (rec.a > 0) activeDaysA++;
    if (rec.b > 0) activeDaysB++;
    if (rec.a > maxDayA) maxDayA = rec.a;
    if (rec.b > maxDayB) maxDayB = rec.b;
  }

  const periodCount = Math.min(5, Math.max(1, timeline.length));
  const chunkSize = Math.ceil(timeline.length / periodCount);
  const periods = [];
  for (let p = 0; p < periodCount; p++) {
    const slice = timeline.slice(p * chunkSize, (p + 1) * chunkSize);
    if (slice.length === 0) continue;
    let sumA = 0;
    let sumB = 0;
    for (let k = 0; k < slice.length; k++) {
      sumA += slice[k].a;
      sumB += slice[k].b;
    }
    periods.push({
      label: `W${p + 1}`,
      a: sumA,
      b: sumB,
      total: sumA + sumB
    });
  }

  const getTopWords = (mapObj, limit = 10) =>
    Array.from(mapObj.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([word, count]) => ({ word, count }));

  const totalMessages = validMessages.length;
  const calendarDays = timeline.length;

  return {
    chatName: jsonData.name || `${userAName} & ${userBName}`,
    dateRange: `${formatFullDate(timeline[0].dateKey)} — ${formatFullDate(timeline[timeline.length - 1].dateKey)}`,
    totalMessages,
    calendarDays,
    activeDays,
    zeroDays,
    dailyAverage: Math.round(totalMessages / Math.max(1, calendarDays)),
    peakActivity: peakTotal,
    peakDate: peakDateKey ? formatFullDate(peakDateKey) : "—",
    timeline,
    hourly,
    periods,
    patterns: [
      { label: "Quick Reply", value: quickReplies },
      { label: "Long Form", value: longForms },
      { label: "Night Window", value: nightWindow },
      { label: "Media / Link", value: mediaOrLinks },
      { label: "Sessions (6h+)", value: totalSessions },
      { label: "Rapid Bursts", value: bursts }
    ],
    uniqueTokens: wordsTotal.size,
    topWordsCombined: getTopWords(wordsTotal, 10),
    topWordsA: getTopWords(wordsA, 10),
    topWordsB: getTopWords(wordsB, 10),
    userA: {
      name: userAName,
      sent: countA,
      pct: Number(((countA / totalMessages) * 100).toFixed(1)),
      dailyAvg: Math.round(countA / Math.max(1, calendarDays)),
      maxDay: maxDayA,
      activeDays: activeDaysA,
      avgWords: countA > 0 ? Number((wordsCountA / countA).toFixed(1)) : 0
    },
    userB: {
      name: userBName,
      sent: countB,
      pct: Number(((countB / totalMessages) * 100).toFixed(1)),
      dailyAvg: Math.round(countB / Math.max(1, calendarDays)),
      maxDay: maxDayB,
      activeDays: activeDaysB,
      avgWords: countB > 0 ? Number((wordsCountB / countB).toFixed(1)) : 0
    },
    rhythm: {
      initA,
      initB,
      initTotal: initA + initB,
      initPctA: initA + initB > 0 ? Math.round((initA / (initA + initB)) * 100) : 0,
      initPctB: initA + initB > 0 ? Math.round((initB / (initA + initB)) * 100) : 0,
      firstMsgA,
      firstMsgB,
      longestStreak
    }
  };
}
