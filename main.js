document.addEventListener("DOMContentLoaded", function () {
  var fileInput = document.getElementById("fileInput");
  var uploadBtn = document.getElementById("uploadBtn");
  var uploadAnotherBtn = document.getElementById("uploadAnotherBtn");
  var deleteFileBtn = document.getElementById("deleteFileBtn");
  var dropZone = document.getElementById("dropZone");
  var dashboard = document.getElementById("dashboard");
  var canvas = document.getElementById("timelineCanvas");
  var tooltip = document.getElementById("chartTooltip");

  var chart = null;
  if (typeof TimelineChart !== "undefined" && canvas && tooltip) {
    chart = new TimelineChart(canvas, tooltip);
  }

  var moduleSections = [
    "secTimeline",
    "secOverview",
    "secPatterns",
    "secWords",
    "secParticipants",
    "secRhythm"
  ];

  function activateModule(targetId) {
    document.querySelectorAll("#modulesNav .nav-tab").forEach(function (t) {
      t.classList.toggle("active", t.dataset.target === targetId);
    });

    moduleSections.forEach(function (secId) {
      var sec = document.getElementById(secId);
      if (!sec) return;
      if (secId === targetId) {
        sec.hidden = false;
        sec.classList.remove("module-section");
        void sec.offsetWidth;
        sec.classList.add("module-section");
      } else {
        sec.hidden = true;
      }
    });

    if (targetId === "secTimeline" && chart) {
      chart.render();
    }
  }

  function openPicker() {
    if (fileInput) {
      fileInput.click();
    } else {
      alert("Не найден элемент fileInput в index.html");
    }
  }

  if (uploadBtn) uploadBtn.addEventListener("click", openPicker);
  if (uploadAnotherBtn) uploadAnotherBtn.addEventListener("click", openPicker);
  if (dropZone) dropZone.addEventListener("click", openPicker);

  window.addEventListener("dragover", function (e) {
    e.preventDefault();
  });

  window.addEventListener("drop", function (e) {
    e.preventDefault();
    if (dropZone) dropZone.classList.remove("dragover");
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) processFile(file);
  });

  if (dropZone) {
    dropZone.addEventListener("dragover", function (e) {
      e.preventDefault();
      dropZone.classList.add("dragover");
    });

    dropZone.addEventListener("dragleave", function () {
      dropZone.classList.remove("dragover");
    });

    dropZone.addEventListener("drop", function (e) {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove("dragover");
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) processFile(file);
    });
  }

  if (fileInput) {
    fileInput.addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) processFile(file);
      fileInput.value = "";
    });
  }

  if (deleteFileBtn) {
    deleteFileBtn.addEventListener("click", function () {
      if (dashboard) dashboard.hidden = true;
      if (dropZone) dropZone.hidden = false;
      if (uploadBtn) uploadBtn.hidden = false;
      if (uploadAnotherBtn) uploadAnotherBtn.hidden = true;
    });
  }

  document.querySelectorAll("#modeToggle button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll("#modeToggle button").forEach(function (b) {
        b.classList.remove("active");
      });
      btn.classList.add("active");
      if (chart) chart.setMode(btn.dataset.mode);
    });
  });

  document.querySelectorAll("#seriesToggle .series-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!chart) return;
      var active = chart.toggleSeries(btn.dataset.series);
      btn.classList.toggle("active", active);
    });
  });

  document.querySelectorAll("#modulesNav .nav-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      activateModule(tab.dataset.target);
    });
  });

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function setHtml(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function setWidth(id, widthStr) {
    var el = document.getElementById(id);
    if (el) el.style.width = widthStr;
  }

  function formatNumber(num) {
    return Number(num || 0).toLocaleString("en-US");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderWordList(containerId, items) {
    if (!items || items.length === 0) {
      setHtml(containerId, '<div class="word-row"><span class="muted">—</span><span class="word-count">0</span></div>');
      return;
    }
    var html = items
      .map(function (item) {
        return '<div class="word-row"><span>' + escapeHtml(item.word) + '</span><span class="word-count">' + formatNumber(item.count) + '</span></div>';
      })
      .join("");
    setHtml(containerId, html);
  }

  function renderDashboard(data, file) {
    setText("fileName", file.name);
    setText("fileSize", Math.max(1, Math.round(file.size / 1024)) + " KB");
    setText("chatName", data.chatName);
    setText("summaryMsgs", formatNumber(data.totalMessages));
    setText("summaryDays", formatNumber(data.calendarDays));
    setText("legendUserA", data.userA.name);
    setText("legendUserB", data.userB.name);
    setText("dateRange", data.dateRange);
    setText("totalMessages", formatNumber(data.totalMessages));
    setText("calendarDays", formatNumber(data.calendarDays));
    setText("calendarSub", "Active: " + formatNumber(data.activeDays) + " · Zero messages: " + formatNumber(data.zeroDays));
    setText("dailyAverage", formatNumber(data.dailyAverage));
    setText("peakActivity", formatNumber(data.peakActivity));
    setText("peakDate", data.peakDate);
    setText("periodNameA", data.userA.name);
    setText("periodNameB", data.userB.name);

    var periodsHtml = data.periods
      .map(function (p) {
        var pctA = p.total > 0 ? (p.a / p.total) * 100 : 50;
        var pctB = p.total > 0 ? (p.b / p.total) * 100 : 50;
        return (
          '<div class="period-row">' +
          '<span class="muted mono">' + p.label + '</span>' +
          '<div class="period-track">' +
          '<div class="fill-a" style="width:' + pctA + '%"></div>' +
          '<div class="fill-b" style="width:' + pctB + '%"></div>' +
          '</div>' +
          '<span class="word-count">' + formatNumber(p.total) + '</span>' +
          '</div>'
        );
      })
      .join("");
    setHtml("periodBars", periodsHtml);

    var maxHour = Math.max.apply(null, [1].concat(data.hourly));
    var hourlyHtml = data.hourly
      .map(function (val, hour) {
        var heightPct = Math.max(4, Math.round((val / maxHour) * 100));
        var hourStr = String(hour).padStart(2, "0");
        var label = hourStr + ":00 — " + formatNumber(val) + " msgs";
        return '<div class="hour-bar" style="height:' + heightPct + '%" title="' + label + '"></div>';
      })
      .join("");
    setHtml("hourlyGrid", hourlyHtml);

    var matrixHtml = data.patterns
      .map(function (pt) {
        return (
          '<div class="matrix-item">' +
          '<div class="matrix-val">' + formatNumber(pt.value) + '</div>' +
          '<div class="matrix-lbl">' + escapeHtml(pt.label) + '</div>' +
          '</div>'
        );
      })
      .join("");
    setHtml("patternMatrix", matrixHtml);

    setText("uniqueTokens", formatNumber(data.uniqueTokens) + " unique tokens");
    setText("wordsTitleA", data.userA.name + " Top 10");
    setText("wordsTitleB", data.userB.name + " Top 10");
    renderWordList("wordsCombined", data.topWordsCombined);
    renderWordList("wordsUserA", data.topWordsA);
    renderWordList("wordsUserB", data.topWordsB);

    setText("partNameA", data.userA.name);
    setText("partPctA", data.userA.pct + "%");
    setWidth("partBarA", data.userA.pct + "%");
    setText("partSentA", formatNumber(data.userA.sent));
    setText("partAvgA", formatNumber(data.userA.dailyAvg));
    setText("partMaxA", formatNumber(data.userA.maxDay));
    setText("partDaysA", formatNumber(data.userA.activeDays) + " of " + formatNumber(data.calendarDays));
    setText("partLenA", data.userA.avgWords);

    setText("partNameB", data.userB.name);
    setText("partPctB", data.userB.pct + "%");
    setWidth("partBarB", data.userB.pct + "%");
    setText("partSentB", formatNumber(data.userB.sent));
    setText("partAvgB", formatNumber(data.userB.dailyAvg));
    setText("partMaxB", formatNumber(data.userB.maxDay));
    setText("partDaysB", formatNumber(data.userB.activeDays) + " of " + formatNumber(data.calendarDays));
    setText("partLenB", data.userB.avgWords);

    setText("initScoreA", formatNumber(data.rhythm.initA));
    setText("initScoreB", formatNumber(data.rhythm.initB));
    setWidth("initBarA", data.rhythm.initPctA + "%");
    setWidth("initBarB", data.rhythm.initPctB + "%");
    setText("initPctA", data.userA.name + ": " + data.rhythm.initPctA + "%");
    setText("initPctB", data.userB.name + ": " + data.rhythm.initPctB + "%");

    var firstTotal = data.rhythm.firstMsgA + data.rhythm.firstMsgB;
    var firstPctA = firstTotal > 0 ? Math.round((data.rhythm.firstMsgA / firstTotal) * 100) : 50;
    var firstPctB = firstTotal > 0 ? 100 - firstPctA : 50;
    setText("firstScoreA", formatNumber(data.rhythm.firstMsgA));
    setText("firstScoreB", formatNumber(data.rhythm.firstMsgB));
    setWidth("firstBarA", firstPctA + "%");
    setWidth("firstBarB", firstPctB + "%");
    setText("firstNames", data.userA.name + " vs " + data.userB.name);
    setText("longestStreak", formatNumber(data.rhythm.longestStreak) + " days");

    if (dropZone) dropZone.hidden = true;
    if (dashboard) dashboard.hidden = false;
if (uploadBtn) uploadBtn.hidden = true;
if (uploadAnotherBtn) uploadAnotherBtn.hidden = false;
if (chart) {
chart.setData(data.timeline, { a: data.userA.name, b: data.userB.name });
}
activateModule("secTimeline");
}
function processFile(file) {
if (typeof parseTelegramExport !== "function") {
alert("Ошибка: parser.js не загружен. Проверь порядок скриптов в index.html.");
return;
}
var reader = new FileReader();
reader.onload = function (e) {
try {
var json = JSON.parse(e.target.result);
var stats = parseTelegramExport(json);
renderDashboard(stats, file);
} catch (err) {
alert("Ошибка обработки файла: " + err.message);
}
};
reader.readAsText(file);
}
});