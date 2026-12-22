(function () {
  "use strict";

  var NATIONAL_FIRST_YEAR = 1369;
  var FIRST_SORTED_YEAR = 1386;
  var MATCHING_THRESHOLD = 0.6;
  var MATCHING_COUNT = 5;
  var CODEFORCES_URL = "https://codeforces.com/profile/";
  var BOT_USERNAME = "shaazzz_bot";
  var MEDALS = ["🥇", "🥈", "🥉", "🎖"];
  var MEDAL_TEXTS = ["🥇 طلا", "🥈 نقره", "🥉 برنز", "🎖 دیپلم افتخار", "عضو تیم"];
  var CATEGORIES = ["gold", "silver", "bronze", "honorable_mention"];
  var EXTRA_FIELDS = {
    highschool: "دبیرستان",
    university: "دانشگاه",
    codeforces: "هندل کدفورسز",
    linkedin: "لینکدین",
    note: "یادداشت"
  };
  var COUNTRY_CODES = {
    "Argentina": "AR", "Australia": "AU", "Azerbaijan": "AZ", "Bolivia": "BO",
    "Bulgaria": "BG", "Canada": "CA", "China": "CN", "Croatia": "HR",
    "Egypt": "EG", "Finland": "FI", "Germany": "DE", "Greece": "GR",
    "Hungary": "HU", "Indonesia": "ID", "Iran": "IR", "Italy": "IT",
    "Japan": "JP", "Kazakhstan": "KZ", "Mexico": "MX", "Netherlands": "NL",
    "Poland": "PL", "Portugal": "PT", "Russia": "RU", "Singapore": "SG",
    "South Africa": "ZA", "South Korea": "KR", "Sweden": "SE", "Taiwan": "TW",
    "Thailand": "TH", "Turkey": "TR", "United States": "US", "Uzbekistan": "UZ"
  };
  var LETTERS = { "ئ": "ی", "ي": "ی", "ى": "ی", "ك": "ک", "أ": "ا", "إ": "ا", "آ": "ا", "ؤ": "و", "ة": "ه" };
  var DROPPED = /[\u0621\u064b-\u0652\u0670\u200c-\u200f ]/g;

  /* ---------- text helpers ---------- */

  function englishDigits(text) {
    return String(text).replace(/[۰-۹٠-٩]/g, function (d) {
      var code = d.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    });
  }

  function persianDigits(text) {
    return String(text).replace(/[0-9]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[d]; });
  }

  function normalize(text) {
    return englishDigits(text).replace(/^ +| +$/g, "");
  }

  function singleLine(text) {
    return englishDigits(text).split(/\s+/).filter(Boolean).join(" ");
  }

  function searchKey(text) {
    return normalize(text).toLowerCase()
      .replace(/[ئيىكأإآؤة]/g, function (c) { return LETTERS[c]; })
      .replace(DROPPED, "");
  }

  function splitHandles(text) {
    var seen = {};
    return normalize(text).split(/[\s,،]+/).filter(function (handle) {
      if (!handle || seen[handle]) return false;
      seen[handle] = true;
      return true;
    });
  }

  function validHandle(handle) {
    return /^[A-Za-z0-9_.\-]+$/.test(handle);
  }

  function nationalYear(number) {
    number = normalize(number);
    if (/^[0-9]+$/.test(number) && parseInt(number, 10) < 1000) {
      return String(NATIONAL_FIRST_YEAR + parseInt(number, 10));
    }
    return number;
  }

  function flag(country) {
    var code = COUNTRY_CODES[normalize(country)];
    if (!code) return "🌍";
    return String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
  }

  function parseCsv(text) {
    var rows = [], row = [], cell = "", quoted = false;
    text = text.replace(/^\ufeff/, "");
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        rows.push(row); row = [];
      } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    var head = rows.shift() || [];
    return rows.filter(function (r) { return r.length > 1 || r[0]; }).map(function (r) {
      var record = {};
      head.forEach(function (name, index) { record[name] = r[index] || ""; });
      return record;
    });
  }

  /* ---------- search ---------- */

  function isSubsequence(short, long) {
    var j = 0;
    for (var i = 0; i < short.length; i++) {
      while (j < long.length && long[j] !== short[i]) j++;
      if (j === long.length) return false;
      j++;
    }
    return true;
  }

  function matchedLength(a, alo, ahi, b, blo, bhi) {
    var best = 0, bestI = alo, bestJ = blo, previous = {};
    for (var i = alo; i < ahi; i++) {
      var current = {};
      for (var j = blo; j < bhi; j++) {
        if (a[i] !== b[j]) continue;
        var k = (previous[j - 1] || 0) + 1;
        current[j] = k;
        if (k > best) { best = k; bestI = i - k + 1; bestJ = j - k + 1; }
      }
      previous = current;
    }
    if (!best) return 0;
    return best + matchedLength(a, alo, bestI, b, blo, bestJ) + matchedLength(a, bestI + best, ahi, b, bestJ + best, bhi);
  }

  function ratio(a, b) {
    if (!a.length && !b.length) return 1;
    return 2 * matchedLength(a, 0, a.length, b, 0, b.length) / (a.length + b.length);
  }

  function stringScore(query, target) {
    if (query === target) return 1;
    if (target.indexOf(query) === 0) return 0.95;
    if (target.indexOf(query) !== -1) return 0.85;
    var q = Array.from(query), t = Array.from(target);
    if (q.length >= 3 && isSubsequence(q, t)) return 0.6 + 0.2 * q.length / t.length;
    var r = ratio(q, t);
    return r >= MATCHING_THRESHOLD ? r : 0;
  }

  function PersonSearch(names) {
    this.names = names.slice();
    this.index = {};
    this.keys = {};
    this.tokens = {};
    this.names.forEach(function (person) {
      var key = searchKey(person);
      (this.index[key] = this.index[key] || []).push(person);
      this.keys[person] = key;
      this.tokens[person] = normalize(person).split(/\s+/).filter(Boolean).map(searchKey);
    }, this);
  }

  PersonSearch.prototype.getExact = function (name) {
    name = normalize(name);
    var same = this.index[searchKey(name)] || [];
    return same.indexOf(name) !== -1 ? [name] : same;
  };

  PersonSearch.prototype.hasPerson = function (name) {
    return this.getExact(name).length === 1;
  };

  PersonSearch.prototype.score = function (queryKey, queryTokens, person) {
    var tokens = this.tokens[person];
    var full = stringScore(queryKey, this.keys[person]);
    var sum = 0, all = true;
    queryTokens.forEach(function (query) {
      var best = 0;
      tokens.forEach(function (token) { best = Math.max(best, stringScore(query, token)); });
      if (!best) all = false;
      sum += best;
    });
    var best = Math.max(full, all ? sum / queryTokens.length : 0);
    if (best < MATCHING_THRESHOLD) return 0;
    return best - 0.001 * Array.from(this.keys[person]).length;
  };

  PersonSearch.prototype.getMatching = function (name, count) {
    var queryKey = searchKey(name);
    var queryTokens = normalize(name).split(/\s+/).filter(Boolean).map(searchKey);
    if (!queryKey || !queryTokens.length) return [];
    var ranked = [];
    this.names.forEach(function (person) {
      var score = this.score(queryKey, queryTokens, person);
      if (score > 0) ranked.push([score, person]);
    }, this);
    ranked.sort(function (x, y) { return y[0] - x[0] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0); });
    return ranked.slice(0, count || MATCHING_COUNT).map(function (item) { return item[1]; });
  };

  /* ---------- records ---------- */

  function Records(files) {
    var people = this.people = {};
    var national = this.national = {};
    var ioi = this.ioi = {};

    function person(name) {
      name = normalize(name);
      return people[name] = people[name] || { national: [], ioi: [], extra_medals: [] };
    }
    function number(value) { return Math.trunc(parseFloat(value)) || 0; }
    function member(text) {
      var chars = Array.from(normalize(text));
      var medal = MEDALS.indexOf(chars[0]);
      if (medal !== -1) chars.shift();
      return [normalize(chars.join("")), medal === -1 ? MEDALS.length : medal];
    }

    files.national.forEach(function (row) {
      var year = normalize(row.year), medal = CATEGORIES.indexOf(row.category);
      var data = national[year] = national[year] || { people: [], counts: [0, 0, 0, 0] };
      data.people.push([normalize(row.name), medal]);
      if (medal !== -1) data.counts[medal]++;
      person(row.name).national.push([year, medal, data.people.length]);
    });
    files.ioi.forEach(function (row) {
      var year = normalize(row.year);
      var data = ioi[year] = ioi[year] || { people: [] };
      for (var i = 1; i <= 4; i++) {
        if (!normalize(row["team_member_" + i])) continue;
        var parsed = member(row["team_member_" + i]);
        data.people.push(parsed);
        person(parsed[0]).ioi.push([year, parsed[1]]);
      }
    });
    files.history.forEach(function (row) {
      var year = normalize(row.Year);
      var data = ioi[year] = ioi[year] || { people: [] };
      var ranked = !!row.Gold;
      data.host = row.Host;
      data.count = number(row.Countries);
      data.counts = ranked ? [number(row.Gold), number(row.Silver), number(row.Bronze)] : [0, 0, 0];
      data.medalRank = ranked ? number(row["Medal Rank"]) : 0;
      data.scoreRank = ranked ? number(row["Score Rank"]) : 0;
      data.note = normalize(row.Notes);
    });
    files.medals.forEach(function (row) {
      person(row.name).extra_medals.push([normalize(row.year), parseInt(row.medal_index, 10), row.title]);
    });
    files.extra.forEach(function (row) {
      var data = person(row.name);
      data.highschool = normalize(row.highschool);
      data.university = normalize(row.university);
      data.codeforces = splitHandles(row.codeforces);
      data.linkedin = normalize(row.linkedin);
      data.note = normalize(row.note);
    });
    this.search = new PersonSearch(Object.keys(people));
  }

  Records.prototype.years = function (competition) {
    return Object.keys(competition === "ioi" ? this.ioi : this.national).sort().reverse();
  };

  Records.prototype.nationalRank = function (medal) {
    if (parseInt(medal[0], 10) < FIRST_SORTED_YEAR) return null;
    var rank = medal[2], counts = this.national[medal[0]].counts;
    for (var i = 0; i < medal[1]; i++) rank -= counts[i];
    return rank;
  };

  Records.prototype.extra = function (name) {
    var data = this.people[normalize(name)] || {}, result = {};
    Object.keys(EXTRA_FIELDS).forEach(function (field) {
      result[field] = data[field] || (field === "codeforces" ? [] : "");
    });
    return result;
  };

  var core = {
    normalize: normalize, singleLine: singleLine, searchKey: searchKey, splitHandles: splitHandles,
    validHandle: validHandle, nationalYear: nationalYear, parseCsv: parseCsv, stringScore: stringScore,
    PersonSearch: PersonSearch, Records: Records
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }

  /* ---------- page ---------- */

  var app = document.getElementById("results-app");
  if (!app) return;
  var script = document.currentScript;
  var WORKER_URL = script.getAttribute("data-worker");
  var panes = app.querySelectorAll(".tabbed-block");
  var tabs = app.querySelectorAll(".tabbed-set > input");
  var VIEWS = ["search", "national", "ioi"];
  var records = null;
  var rendering = false;
  var fa = persianDigits;

  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function url(state) {
    var query = [];
    Object.keys(state).forEach(function (key) {
      if (state[key] !== undefined && state[key] !== null) {
        query.push(key + (state[key] === "" ? "" : "=" + encodeURIComponent(state[key])));
      }
    });
    return location.pathname + (query.length ? "?" + query.join("&") : "");
  }

  function link(state, text) {
    return '<a href="' + esc(url(state)) + '" data-results-link>' + text + "</a>";
  }

  function personLink(name) {
    return link({ person: name }, esc(name));
  }

  function table(head, rows) {
    return '<div class="md-typeset__scrollwrap"><div class="md-typeset__table"><table><thead><tr>'
      + head.map(function (cell) { return "<th>" + cell + "</th>"; }).join("")
      + "</tr></thead><tbody>"
      + rows.map(function (row) {
        return "<tr>" + row.map(function (cell) { return "<td>" + cell + "</td>"; }).join("") + "</tr>";
      }).join("")
      + "</tbody></table></div></div>";
  }

  function notice(kind, text) {
    return '<div class="admonition ' + kind + '"><p>' + text + "</p></div>";
  }

  function handleLinks(handles) {
    return handles.map(function (handle) {
      return '<a href="' + CODEFORCES_URL + encodeURIComponent(handle) + '" target="_blank" rel="noopener" dir="ltr">' + esc(handle) + "</a>";
    }).join("، ");
  }

  function fieldValue(field, value) {
    if (field === "codeforces") return handleLinks(value);
    if (field === "linkedin" && /^https?:\/\/\S+$/i.test(value)) {
      return '<a href="' + esc(value) + '" target="_blank" rel="noopener" dir="ltr">' + esc(value) + "</a>";
    }
    return esc(fa(value));
  }

  function fact(label, value) {
    return "<dt>" + label + "</dt><dd>" + value + "</dd>";
  }

  function facts(items) {
    return items ? '<dl class="results-facts">' + items + "</dl>" : "";
  }

  /* ---------- search tab ---------- */

  function searchForm(value) {
    return '<form class="results-form" data-results-form="search">'
      + '<input class="results-input" type="search" name="q" value="' + esc(value || "") + '" '
      + 'placeholder="نام فرد (بخشی از نام هم کافی است)" aria-label="جستجوی نام" autocomplete="off">'
      + '<button class="md-button md-button--primary" type="submit">جستجو</button>'
      + '</form><div class="results-matches"></div><div class="results-view"></div>';
  }

  function matchesHtml(query, count) {
    query = normalize(query);
    if (!query) return "";
    count = count || MATCHING_COUNT;
    var matches = records.search.getMatching(query, count + 1);
    var more = matches.length > count
      ? '<p><button class="md-button" type="button" data-results-more="' + (count + MATCHING_COUNT) + '" data-results-query="' + esc(query) + '">نتایج بیشتر</button></p>'
      : "";
    matches = matches.slice(0, count);
    if (!matches.length) return notice("warning", "برای «" + esc(query) + "» رکوردی پیدا نشد.");
    return "<p>منظورتان از «" + esc(query) + "» کدام فرد است؟</p>" + '<ul class="results-list">'
      + matches.map(function (name) { return "<li>" + personLink(name) + "</li>"; }).join("") + "</ul>" + more;
  }

  function profileHtml(name) {
    var data = records.people[name];
    var rows = [];
    data.national.forEach(function (medal) {
      var rank = records.nationalRank(medal);
      rows.push([link({ national: medal[0] }, fa(medal[0])) + " (دورهٔ " + fa(parseInt(medal[0], 10) - NATIONAL_FIRST_YEAR) + ")", "INOI", MEDAL_TEXTS[medal[1]], rank === null ? "" : fa(rank)]);
    });
    data.ioi.forEach(function (medal) {
      rows.push([link({ ioi: medal[0] }, fa(medal[0])), "IOI", MEDAL_TEXTS[medal[1]], ""]);
    });
    data.extra_medals.forEach(function (medal) {
      rows.push([fa(medal[0]), esc(medal[2]), MEDAL_TEXTS[medal[1]], ""]);
    });
    var html = "<h2>" + esc(name) + "</h2>";
    var ranked = rows.some(function (row) { return row[3]; });
    if (!ranked) rows.forEach(function (row) { row.pop(); });
    if (rows.length) html += table(["سال", "مسابقه", "مدال"].concat(ranked ? ["رتبه"] : []), rows);
    var extra = records.extra(name), fields = "";
    Object.keys(EXTRA_FIELDS).forEach(function (field) {
      if (extra[field].length) fields += fact(EXTRA_FIELDS[field], fieldValue(field, extra[field]));
    });
    html += facts(fields);
    return html + '<p><a class="md-button" href="' + esc(url({ person: name, edit: "" })) + '" data-results-link>ویرایش اطلاعات</a></p>';
  }

  function editHtml(name) {
    var extra = records.extra(name);
    var html = "<h2>ویرایش اطلاعات «" + esc(name) + "»</h2>"
      + '<form class="results-edit" data-results-form="edit" data-name="' + esc(name) + '" novalidate>';
    Object.keys(EXTRA_FIELDS).forEach(function (field) {
      var value = field === "codeforces" ? extra[field].join(" ") : extra[field];
      html += '<label class="results-field"><span>' + EXTRA_FIELDS[field] + "</span>"
        + '<input class="results-input" type="text" name="' + field + '" value="' + esc(value) + '"'
        + (field === "codeforces" || field === "linkedin" ? ' dir="ltr"' : "")
        + (field === "codeforces" ? ' placeholder="tourist Benq"' : "") + "></label>";
    });
    html += '<p class="results-hint">هندل‌های کدفورسز را با فاصله یا کاما جدا کنید؛ این لیست جایگزین لیست قبلی می‌شود.</p>'
      + "<h3>مدال جدید</h3>"
      + '<div class="results-medals"></div>'
      + '<p><button class="md-button" type="button" data-results-add-medal>افزودن مدال</button></p>'
      + '<label class="results-field"><span>آیدی تلگرام (اختیاری)</span>'
      + '<input class="results-input" type="text" name="telegram" dir="ltr" placeholder="@username"></label>'
      + notice("warning", "<strong>معمولاً برای تأیید ویرایش‌ها به آیدی تلگرام شما نیاز داریم.</strong> "
        + 'همچنین می‌توانید ویرایش را از طریق ربات تلگرام <a href="https://t.me/' + BOT_USERNAME + '" target="_blank" rel="noopener" dir="ltr">@'
        + BOT_USERNAME + "</a> انجام دهید.")
      + '<div class="results-message"></div>'
      + '<p class="results-actions"><button class="md-button md-button--primary" type="submit">ثبت</button> '
      + '<a class="md-button" href="' + esc(url({ person: name })) + '" data-results-link>لغو</a></p>'
      + '<p class="results-hint">تغییرات بعد از «ثبت» و تأیید مدیران اعمال می‌شوند.</p></form>';
    return html;
  }

  function medalRow() {
    var row = document.createElement("div");
    row.className = "results-medal";
    row.innerHTML = '<input class="results-input" type="text" name="medal_year" inputmode="numeric" placeholder="سال" aria-label="سال">'
      + '<input class="results-input" type="text" name="medal_title" placeholder="عنوان، مثلاً APIO" aria-label="عنوان">'
      + '<select class="results-input" name="medal_index" aria-label="مدال">'
      + MEDAL_TEXTS.map(function (text, index) { return '<option value="' + index + '">' + text + "</option>"; }).join("")
      + '</select><button class="md-button" type="button" data-results-remove-medal aria-label="حذف مدال">حذف</button>';
    return row;
  }

  function readEdit(form) {
    var name = form.getAttribute("data-name");
    var current = records.extra(name), changes = {}, medals = [], error = null;
    Object.keys(EXTRA_FIELDS).forEach(function (field) {
      var raw = form.elements[field].value;
      if (field === "codeforces") {
        var handles = splitHandles(raw);
        if (handles.join(" ") === current.codeforces.join(" ")) return;
        if (handles.some(function (handle) { return !validHandle(handle); })) {
          error = "هندل نامعتبر است. فقط حروف انگلیسی، عدد و _ . - مجاز است.";
        }
        changes.codeforces = handles;
      } else {
        var value = singleLine(raw);
        if (value !== current[field]) changes[field] = value;
      }
    });
    form.querySelectorAll(".results-medal").forEach(function (row) {
      var year = singleLine(row.querySelector("[name=medal_year]").value);
      var title = singleLine(row.querySelector("[name=medal_title]").value);
      var index = parseInt(row.querySelector("[name=medal_index]").value, 10);
      if (!year && !title) return;
      if (!/^[0-9]+$/.test(year) || !title) error = "برای هر مدال، سال (عدد) و عنوان را وارد کنید.";
      medals.push([year, index, title]);
    });
    if (!error && !Object.keys(changes).length && !medals.length) error = "هنوز تغییری نداده‌اید.";
    return { name: name, changes: changes, medals: medals, error: error };
  }

  function submitEdit(form) {
    var edit = readEdit(form), message = form.querySelector(".results-message");
    if (edit.error) { message.innerHTML = notice("warning", edit.error); return; }
    var button = form.querySelector("[type=submit]");
    button.disabled = true;
    message.innerHTML = notice("info", "در حال ارسال…");
    fetch(WORKER_URL + "/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: edit.name, changes: edit.changes, medals: edit.medals, telegram: singleLine(form.elements.telegram.value) })
    }).then(function (response) {
      return response.json().catch(function () { return { ok: false }; });
    }).then(function (result) {
      if (result.ok) {
        message.innerHTML = notice("success", "درخواست شما ثبت شد و بعد از تأیید مدیران اعمال می‌شود.");
      } else {
        button.disabled = false;
        message.innerHTML = notice("warning", esc(result.error || "ارسال انجام نشد. دوباره تلاش کنید."));
      }
    }, function () {
      button.disabled = false;
      message.innerHTML = notice("warning", "ارسال انجام نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.");
    });
  }

  /* ---------- year tabs ---------- */

  function yearsHtml(competition) {
    return '<div class="results-years">'
      + records.years(competition).map(function (year) {
        var state = {};
        state[competition] = year;
        var round = competition === "national" ? ' <small>دورهٔ ' + fa(parseInt(year, 10) - NATIONAL_FIRST_YEAR) + "</small>" : "";
        return '<a class="md-button" href="' + esc(url(state)) + '" data-results-link>' + fa(year) + round + "</a>";
      }).join("") + "</div>";
  }

  function backLink(competition) {
    var state = {};
    state[competition] = "";
    return "<p>" + link(state, "بازگشت به سال‌ها") + "</p>";
  }

  function medalCounts(counts) {
    return '<span class="results-counts">' + counts.map(function (count, index) {
      return '<span class="results-count" title="' + MEDAL_TEXTS[index].split(" ").slice(1).join(" ") + '">' + MEDALS[index] + " <strong>" + fa(count) + "</strong></span>";
    }).join("") + "</span>";
  }

  function peopleTable(people) {
    return table(["مدال", "نام"], people.map(function (item) {
      return [MEDAL_TEXTS[item[1]] || "", personLink(item[0])];
    }));
  }

  function nationalHtml(year) {
    year = nationalYear(year);
    var data = records.national[year];
    if (!data) return notice("warning", "این سال در دیتابیس موجود نیست.") + backLink("national");
    return "<h2>نتایج INOI ملی " + fa(year) + " (دورهٔ " + fa(parseInt(year, 10) - NATIONAL_FIRST_YEAR) + ")</h2>"
      + '<p class="results-summary"><strong>مدال‌ها:</strong> ' + medalCounts(data.counts) + "</p>"
      + peopleTable(data.people) + backLink("national");
  }

  function ioiHtml(year) {
    year = normalize(year);
    var data = records.ioi[year];
    if (!data) return notice("warning", "این سال در دیتابیس موجود نیست.") + backLink("ioi");
    var html = "<h2>نتایج IOI بین‌المللی " + fa(year) + "</h2>" + peopleTable(data.people), items = "";
    if (data.host) items += fact("میزبان", flag(data.host) + ' <span dir="ltr">' + esc(data.host) + "</span>");
    if (data.count) items += fact("کشورها", fa(data.count));
    if (data.medalRank > 0) {
      items += fact("مدال‌ها", medalCounts(data.counts))
        + fact("رتبهٔ مدال", fa(data.medalRank))
        + fact("رتبهٔ امتیاز", fa(data.scoreRank));
    }
    if (data.note) items += fact("یادداشت", esc(fa(data.note)));
    return html + facts(items) + backLink("ioi");
  }

  /* ---------- routing ---------- */

  function readState() {
    var params = new URLSearchParams(location.search);
    return {
      q: params.get("search"), person: params.get("person"), edit: params.has("edit"),
      national: params.get("national"), ioi: params.get("ioi")
    };
  }

  function render() {
    var state = readState();
    var view = state.ioi !== null ? 2 : state.national !== null ? 1 : 0;
    if (!tabs[view].checked) {
      tabs[view].checked = true;
      rendering = true;
      tabs[view].dispatchEvent(new Event("change", { bubbles: true }));
      rendering = false;
    }

    panes[0].innerHTML = searchForm(state.q || "");
    var matches = panes[0].querySelector(".results-matches"), profile = panes[0].querySelector(".results-view");
    if (state.person !== null) {
      var exact = records.search.getExact(state.person);
      if (exact.length === 1) {
        profile.innerHTML = state.edit ? editHtml(exact[0]) : profileHtml(exact[0]);
      } else {
        matches.innerHTML = matchesHtml(state.person);
      }
    } else if (state.q) {
      matches.innerHTML = matchesHtml(state.q);
    }
    panes[1].innerHTML = state.national ? nationalHtml(state.national) : yearsHtml("national");
    panes[2].innerHTML = state.ioi ? ioiHtml(state.ioi) : yearsHtml("ioi");
  }

  function go(target, replace) {
    history[replace ? "replaceState" : "pushState"](null, "", target);
    render();
  }

  app.addEventListener("click", function (event) {
    var anchor = event.target.closest("a[data-results-link]");
    if (anchor && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      go(anchor.getAttribute("href"));
      return;
    }
    var more = event.target.closest("[data-results-more]");
    if (more) {
      more.closest(".results-matches").innerHTML = matchesHtml(more.getAttribute("data-results-query"), parseInt(more.getAttribute("data-results-more"), 10));
    } else if (event.target.closest("[data-results-add-medal]")) {
      app.querySelector(".results-medals").appendChild(medalRow());
    } else if (event.target.closest("[data-results-remove-medal]")) {
      event.target.closest(".results-medal").remove();
    }
  });

  app.addEventListener("submit", function (event) {
    var form = event.target, kind = form.getAttribute("data-results-form");
    if (!kind) return;
    event.preventDefault();
    if (kind === "edit") { submitEdit(form); return; }
    var value = normalize(form.elements.q.value);
    if (value) go(url(records.search.hasPerson(value) ? { person: records.search.getExact(value)[0] } : { search: value }));
  });

  app.addEventListener("input", function (event) {
    if (event.target.form && event.target.form.getAttribute("data-results-form") === "search") {
      panes[0].querySelector(".results-view").innerHTML = "";
      panes[0].querySelector(".results-matches").innerHTML = matchesHtml(event.target.value);
    }
  });

  tabs.forEach(function (tab, index) {
    tab.addEventListener("change", function () {
      if (rendering) return;
      var state = {};
      if (index) state[VIEWS[index]] = "";
      history.replaceState(null, "", url(state));
    });
  });

  window.addEventListener("popstate", function () { if (records) render(); });

  fetch(WORKER_URL + "/data").then(function (response) {
    if (!response.ok) throw new Error("data");
    return response.json();
  }).then(function (data) {
    var files = {};
    ["national", "ioi", "history", "medals", "extra"].forEach(function (key) { files[key] = parseCsv(data[key]); });
    records = new Records(files);
    render();
  }).catch(function () {
    panes.forEach(function (pane) { pane.innerHTML = notice("failure", "بارگذاری داده‌ها ناموفق بود. صفحه را دوباره باز کنید."); });
  });
})();
