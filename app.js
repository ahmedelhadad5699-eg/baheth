/* باحث — واجهة البحث */
(function () {
  "use strict";

  var API = "https://goymhobiztqmzudzmcsh.supabase.co/functions/v1/search-api";

  var SUGGESTIONS = [
    "سعر الدولار اليوم في مصر",
    "أخبار مصر اليوم",
    "الطقس في الإسكندرية بكرة",
    "ما هو الذكاء الاصطناعي",
    "أفضل تخصصات التمريض",
    "كيف أتعلم البرمجة من الصفر"
  ];

  var $ = function (id) { return document.getElementById(id); };
  var form = $("search-form");
  var input = $("q");
  var clearBtn = $("clear");
  var goBtn = $("go");
  var chips = $("chips");
  var status = $("status");
  var summary = $("summary");
  var summaryText = $("summary-text");
  var wiki = $("wiki");
  var wikiText = $("wiki-text");
  var wikiLink = $("wiki-link");
  var resultsHead = $("results-head");
  var resultsEl = $("results");
  var countEl = $("count");
  var tookEl = $("took");
  var top = document.querySelector(".top");

  var currentQuery = "";
  var controller = null;

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function colorFor(text) {
    var h = 0;
    for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
    return "hsl(" + h + " 42% 42%)";
  }

  function initial(domain) {
    var d = (domain || "?").replace(/^www\./, "");
    return d.charAt(0).toUpperCase();
  }

  function recents() {
    try { return JSON.parse(localStorage.getItem("baheth:recent") || "[]"); }
    catch (e) { return []; }
  }

  function remember(q) {
    var list = recents().filter(function (x) { return x !== q; });
    list.unshift(q);
    try { localStorage.setItem("baheth:recent", JSON.stringify(list.slice(0, 6))); } catch (e) {}
  }

  function renderChips() {
    var recent = recents();
    var html = "";
    if (recent.length) {
      html += '<span class="chips-label">آخر بحث</span>';
      recent.slice(0, 4).forEach(function (q) {
        html += '<button type="button" class="chip recent" data-q="' + esc(q) + '">' + esc(q) + "</button>";
      });
    }
    var fresh = SUGGESTIONS.filter(function (q) { return recent.indexOf(q) === -1; }).slice(0, 5);
    if (fresh.length) {
      html += '<span class="chips-label">جرّب</span>';
      fresh.forEach(function (q) {
        html += '<button type="button" class="chip" data-q="' + esc(q) + '">' + esc(q) + "</button>";
      });
    }
    chips.innerHTML = html;
    chips.hidden = false;
  }

  function showStatus(title, detail, retry) {
    status.hidden = false;
    status.innerHTML =
      (title ? "<strong>" + esc(title) + "</strong>" : "") +
      (detail ? esc(detail) : "") +
      (retry ? '<br><button type="button" class="retry">جرّب تاني</button>' : "");
    if (retry) {
      status.querySelector(".retry").addEventListener("click", function () {
        run(currentQuery);
      });
    }
  }

  function clearStatus() {
    status.hidden = true;
    status.innerHTML = "";
  }

  function skeletons() {
    var out = "";
    for (var i = 0; i < 4; i++) {
      out += '<div class="skel"><i></i><i></i><i></i><i></i></div>';
    }
    resultsEl.innerHTML = out;
  }

  function resetOutput() {
    summary.hidden = true;
    wiki.hidden = true;
    resultsHead.hidden = true;
    resultsEl.innerHTML = "";
  }

  /* ---------- search ---------- */
  function run(q) {
    q = (q || "").trim();
    if (!q) { input.focus(); return; }

    currentQuery = q;
    if (input.value !== q) input.value = q;
    clearBtn.hidden = false;
    chips.hidden = true;
    resetOutput();
    clearStatus();
    skeletons();
    goBtn.disabled = true;

    if (location.hash.slice(1) !== encodeURIComponent(q)) {
      history.replaceState(null, "", "#" + encodeURIComponent(q));
    }

    if (controller) controller.abort();
    controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 25000);

    fetch(API + "?q=" + encodeURIComponent(q), { signal: controller.signal })
      .then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.json();
      })
      .then(function (data) {
        clearTimeout(timer);
        goBtn.disabled = false;
        if (!data || !data.results) throw new Error("bad");
        render(q, data);
      })
      .catch(function (err) {
        clearTimeout(timer);
        goBtn.disabled = false;
        resultsEl.innerHTML = "";
        if (err && err.name === "AbortError") {
          showStatus("البحث خد وقت طويل", "النت مقطوع أو بطيء. جرّب تاني.", true);
        } else {
          showStatus("مش عارف أوصل للنتائج", "حصلت مشكلة في الاتصال. اتأكد من النت وجرّب تاني.", true);
        }
      });
  }

  function render(q, data) {
    var rows = (data.results || []).filter(function (r) { return r && r.url && r.title; });
    remember(q);

    if (data.summary) {
      summaryText.textContent = data.summary;
      summary.hidden = false;
    }

    if (data.answer && data.answer.text) {
      var wt = String(data.answer.text || "");
      wikiText.textContent = wt.length > 420 ? wt.slice(0, 420).replace(/\s+\S*$/, "") + "…" : wt;
      wikiLink.href = data.answer.url;
      wikiLink.textContent = "اقرأ عن " + (data.answer.title || "الموضوع") + " في ويكيبيديا ←";
      wiki.hidden = false;
    }

    if (!rows.length) {
      resultsEl.innerHTML = "";
      resultsHead.hidden = true;
      showStatus("مفيش نتائج للبحث دا", "جرّب كلمات أقل أو أوضح، أو اكتب السؤال بطريقة تانية.", false);
      chips.hidden = false;
      renderChips();
      return;
    }

    var html = "";
    rows.forEach(function (r) {
      var domain = r.domain || "";
      var tag = r.kind === "news" ? '<span class="tag">خبر</span>' : "";
      html +=
        '<a class="result" href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">' +
          '<div class="row">' +
            '<span class="dot" style="background:' + colorFor(domain) + '">' + esc(initial(domain)) + "</span>" +
            '<span class="site">' + esc(domain) + "</span>" +
            tag +
          "</div>" +
          "<h3>" + esc(r.title) + "</h3>" +
          (r.snippet ? '<p class="snippet">' + esc(r.snippet) + "</p>" : "") +
        "</a>";
    });
    resultsEl.innerHTML = html;

    countEl.textContent = "(" + rows.length + ")";
    tookEl.textContent = data.took_ms ? (data.took_ms / 1000).toFixed(1) + " ثانية" : "";
    resultsHead.hidden = false;
  }

  /* ---------- events ---------- */
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    input.blur();
    run(input.value);
  });

  input.addEventListener("input", function () {
    clearBtn.hidden = !input.value;
  });

  clearBtn.addEventListener("click", function () {
    input.value = "";
    clearBtn.hidden = true;
    input.focus();
  });

  chips.addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    run(b.getAttribute("data-q"));
  });

  window.addEventListener("scroll", function () {
    top.classList.toggle("stuck", window.scrollY > 4);
  }, { passive: true });

  /* ---------- boot ---------- */
  var fromHash = decodeURIComponent((location.hash || "").slice(1));
  if (fromHash) {
    input.value = fromHash;
    clearBtn.hidden = false;
    run(fromHash);
  } else {
    renderChips();
  }
})();
