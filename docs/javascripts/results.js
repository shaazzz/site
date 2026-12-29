(function () {
  "use strict";

  var NATIONAL_FIRST_YEAR = 1369;
  var MATCHING_THRESHOLD = 0.6;
  var MATCHING_COUNT = 5;
  var BOT_USERNAME = "shaazzz_bot";
  var MEDAL_TEXTS = ["🥇 طلا", "🥈 نقره", "🥉 برنز", "🎖 دیپلم افتخار", "عضو تیم"];
  var MAX_ITEMS = 10;
  var EXTRA_FIELDS = {
    highschool: "دبیرستان",
    university: "رشته و دانشگاه",
    note: "یادداشت",
    codeforces: "Codeforces",
    atcoder: "AtCoder",
    quera: "Quera",
    leetcode: "LeetCode",
    codechef: "CodeChef",
    linkedin: "لینکدین",
    github: "گیت‌هاب",
    website: "وب‌سایت",
    telegram: "کانال تلگرام",
    blog: "بلاگ"
  };
  /* list fields: an account name appended to the address, or a full address when it is "" */
  var LIST_FIELDS = {
    codeforces: "https://codeforces.com/profile/",
    atcoder: "https://atcoder.jp/users/",
    quera: "https://quera.org/profile/",
    leetcode: "https://leetcode.com/u/",
    codechef: "https://www.codechef.com/users/",
    github: "https://github.com/",
    website: "",
    telegram: "https://t.me/",
    blog: ""
  };
  var INFO_FIELDS = ["highschool", "university", "note"];
  var GROUPS = {
    judges: { title: "حساب‌های جاج", add: "افزودن حساب", fields: ["codeforces", "atcoder", "quera", "leetcode", "codechef"] },
    links: { title: "لینک‌ها", add: "افزودن لینک", fields: ["linkedin", "github", "website", "telegram", "blog"] }
  };
  var COMPETITIONS = ["APIO", "ICPC World Finals", "ICPC Tehran Regional", "IMO", "IPhO", "IChO", "IOAA", "IBO", "RMI", "CEOI"];
  var LETTERS = { "ئ": "ی", "ي": "ی", "ى": "ی", "ك": "ک", "أ": "ا", "إ": "ا", "آ": "ا", "ؤ": "و", "ة": "ه" };
  var DROPPED = /[\u0621\u064b-\u0652\u0670\u200c-\u200f ]/g;

  /* ---------- text helpers ---------- */

  function englishDigits(text) {
    return String(text).replace(/[۰-۹٠-٩]/g, function (d) {
      var code = d.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    });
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

  function validUrl(url) {
    return /^https?:\/\/[^\s,،<>"']+$/i.test(url) && url.length <= 200;
  }

  /* a typed account: a full profile address is reduced to the account name */
  function accountName(field, text) {
    var item = normalize(text), strip = /^https?:\/\/(www\.)?/i;
    var address = item.replace(strip, ""), prefix = LIST_FIELDS[field].replace(strip, "");
    if (address.toLowerCase().indexOf(prefix.toLowerCase()) === 0) item = address.slice(prefix.length).replace(/\/+$/, "");
    return item.replace(/^@/, "");
  }

  function nationalYear(number) {
    number = normalize(number);
    if (/^[0-9]+$/.test(number) && parseInt(number, 10) < 1000) {
      return String(NATIONAL_FIRST_YEAR + parseInt(number, 10));
    }
    return number;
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

  /* ---------- page ---------- */

  var app = document.getElementById("results-app");
  if (!app) return;
  var script = document.currentScript;
  var WORKER_URL = script.getAttribute("data-worker");
  var ROOT = new URL(script.getAttribute("data-root"), location.href).pathname;
  var search = null;
  var editing = null;

  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function notice(kind, text) {
    return '<div class="admonition ' + kind + '"><p>' + text + "</p></div>";
  }

  function personUrl(name) {
    return ROOT + "person/" + encodeURIComponent(name.replace(/\s+/g, "-")) + "/";
  }

  /* ---------- old addresses ---------- */

  var params = new URLSearchParams(location.search);
  var old = params.get("person") !== null ? personUrl(normalize(params.get("person")))
    : params.get("national") ? ROOT + "national/" + encodeURIComponent(nationalYear(params.get("national"))) + "/"
    : params.get("ioi") ? ROOT + "ioi/" + encodeURIComponent(normalize(params.get("ioi"))) + "/"
    : null;
  if (old) { location.replace(old); return; }

  document.querySelectorAll(".md-tabs__link").forEach(function (tab) {
    if (tab.pathname === ROOT) tab.parentNode.classList.add("md-tabs__item--active");
  });

  /* ---------- search ---------- */

  function matchesHtml(query, count) {
    query = normalize(query);
    if (!query || !search) return "";
    count = count || MATCHING_COUNT;
    var matches = search.getMatching(query, count + 1);
    var more = matches.length > count
      ? '<p><button class="md-button" type="button" data-results-more="' + (count + MATCHING_COUNT) + '" data-results-query="' + esc(query) + '">نتایج بیشتر</button></p>'
      : "";
    matches = matches.slice(0, count);
    if (!matches.length) return notice("warning", "برای «" + esc(query) + "» رکوردی پیدا نشد.");
    return "<p>منظورتان از «" + esc(query) + "» کدام فرد است؟</p>" + '<ul class="results-list">'
      + matches.map(function (name) { return '<li><a href="' + esc(personUrl(name)) + '">' + esc(name) + "</a></li>"; }).join("") + "</ul>" + more;
  }

  var form = app.querySelector("[data-results-form=search]");
  if (form) {
    var matches = app.querySelector(".results-matches");
    var show = function () { matches.innerHTML = matchesHtml(form.elements.q.value); };
    form.elements.q.value = params.get("search") || "";
    fetch(ROOT + "names.json").then(function (response) { return response.json(); }).then(function (names) {
      search = new PersonSearch(names);
      show();
    }).catch(function () {
      matches.innerHTML = notice("warning", "فهرست نام‌ها بارگذاری نشد. صفحه را دوباره باز کنید.");
    });
    form.addEventListener("input", show);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = normalize(form.elements.q.value);
      if (search && search.hasPerson(value)) location.href = personUrl(search.getExact(value)[0]);
      else show();
    });
  }

  /* ---------- edit ---------- */

  function itemRow(group, field, value) {
    var row = document.createElement("div");
    row.className = "results-row results-item";
    row.innerHTML = '<select class="results-input results-kind" name="item_kind" aria-label="نوع">'
      + GROUPS[group].fields.map(function (key) {
        return '<option value="' + key + '"' + (key === field ? " selected" : "") + ">" + EXTRA_FIELDS[key] + "</option>";
      }).join("")
      + '</select><input class="results-input" type="text" name="item_value" dir="ltr" maxlength="200" value="' + esc(value || "") + '">'
      + '<button class="md-button" type="button" data-results-remove aria-label="حذف">حذف</button>';
    itemHint(row);
    return row;
  }

  function itemHint(row) {
    var field = row.querySelector("[name=item_kind]").value;
    row.querySelector("[name=item_value]").placeholder = LIST_FIELDS[field] ? "username"
      : field === "linkedin" ? "https://linkedin.com/in/username" : "https://example.com";
  }

  // a result the person already has: it can only be removed
  function existingMedalRow(medal) {
    var row = document.createElement("div");
    row.className = "results-row results-existing";
    row.setAttribute("data-medal", JSON.stringify(medal));
    var text = "سال " + medal[0] + " | " + medal[2] + " | " + MEDAL_TEXTS[medal[1]] + (medal[3] ? " | رتبه " + medal[3] : "");
    row.innerHTML = '<input class="results-input" type="text" readonly aria-label="نتیجهٔ ثبت‌شده" value="' + esc(text) + '">'
      + '<button class="md-button" type="button" data-results-remove aria-label="حذف">حذف</button>';
    return row;
  }

  function medalRow() {
    var row = document.createElement("div");
    row.className = "results-row results-medal";
    row.innerHTML = '<input class="results-input results-short" type="text" name="medal_year" inputmode="numeric" maxlength="4" placeholder="سال" aria-label="سال">'
      + '<input class="results-input" type="text" name="medal_title" maxlength="100" list="results-competitions" placeholder="مسابقه، مثلاً APIO" aria-label="مسابقه">'
      + '<select class="results-input results-kind" name="medal_index" aria-label="مدال">'
      + MEDAL_TEXTS.map(function (text, index) { return '<option value="' + index + '">' + text + "</option>"; }).join("")
      + '</select><input class="results-input results-short" type="text" name="medal_rank" inputmode="numeric" maxlength="4" placeholder="رتبه (اختیاری)" aria-label="رتبه">'
      + '<button class="md-button" type="button" data-results-remove aria-label="حذف">حذف</button>';
    return row;
  }

  function sectionHtml(key, title, hint, add) {
    return '<fieldset class="results-section"><legend>' + title + "</legend>"
      + (hint ? '<p class="results-hint">' + hint + "</p>" : "")
      + '<div class="results-rows" data-results-rows="' + key + '"></div>'
      + '<p><button class="md-button" type="button" data-results-add="' + key + '">' + add + "</button></p></fieldset>";
  }

  function editHtml(name) {
    var html = "<h1>ویرایش اطلاعات «" + esc(name) + "»</h1>"
      + '<p><a href="' + esc(personUrl(name)) + '">بازگشت به پروفایل</a></p>'
      + '<form class="results-edit" data-results-form="edit" data-name="' + esc(name) + '" novalidate>'
      + '<fieldset class="results-section"><legend>اطلاعات</legend>';
    INFO_FIELDS.forEach(function (field) {
      html += '<label class="results-field"><span>' + EXTRA_FIELDS[field] + "</span>"
        + '<input class="results-input" type="text" name="' + field + '" maxlength="300" value="' + esc(editing.extra[field]) + '"></label>';
    });
    html += "</fieldset>"
      + sectionHtml("judges", GROUPS.judges.title, "نام کاربری یا نشانی صفحهٔ حساب را وارد کنید.", GROUPS.judges.add)
      + sectionHtml("links", GROUPS.links.title, "برای گیت‌هاب و کانال تلگرام نام کاربری کافی است؛ برای بقیه نشانی کامل را وارد کنید.", GROUPS.links.add)
      + sectionHtml("medals", "نتایج مسابقات دیگر", "مثل APIO، ICPC یا المپیادهای دیگر. رتبه اختیاری است. نتایج INOI و IOI قابل ویرایش نیستند.", "افزودن نتیجه")
      + '<datalist id="results-competitions">' + COMPETITIONS.map(function (item) { return '<option value="' + item + '">'; }).join("") + "</datalist>"
      + '<fieldset class="results-section"><legend>ارسال</legend>'
      + '<label class="results-field"><span>آیدی تلگرام (اختیاری)</span>'
      + '<input class="results-input" type="text" name="telegram" dir="ltr" maxlength="64" placeholder="@username"></label>'
      + notice("warning", "<strong>معمولاً برای تأیید ویرایش‌ها به آیدی تلگرام شما نیاز داریم.</strong> "
        + 'همچنین می‌توانید ویرایش را از طریق ربات تلگرام <a href="https://t.me/' + BOT_USERNAME + '" target="_blank" rel="noopener" dir="ltr">@'
        + BOT_USERNAME + "</a> انجام دهید.")
      + '<div class="results-message"></div>'
      + '<p class="results-actions"><button class="md-button md-button--primary" type="submit">ثبت</button> '
      + '<a class="md-button" href="' + esc(personUrl(name)) + '">لغو</a></p>'
      + '<p class="results-hint">تغییرات بعد از «ثبت» و تأیید مدیران اعمال می‌شوند.</p></fieldset></form>';
    return html;
  }

  function fillRows(slot) {
    var medals = slot.querySelector('[data-results-rows="medals"]');
    editing.medals.forEach(function (medal) { medals.appendChild(existingMedalRow(medal)); });
    Object.keys(GROUPS).forEach(function (group) {
      var rows = slot.querySelector('[data-results-rows="' + group + '"]');
      GROUPS[group].fields.forEach(function (field) {
        [].concat(editing.extra[field] || []).forEach(function (value) { rows.appendChild(itemRow(group, field, value)); });
      });
    });
  }

  function same(first, second) {
    return [].concat(first).join(" ") === [].concat(second).join(" ");
  }

  function readEdit(form) {
    var name = form.getAttribute("data-name");
    var current = editing.extra, changes = {}, medals = [], error = null, lists = {};
    INFO_FIELDS.forEach(function (field) {
      var value = singleLine(form.elements[field].value);
      if (value !== current[field]) changes[field] = value;
    });
    Object.keys(GROUPS).forEach(function (group) {
      GROUPS[group].fields.forEach(function (field) { lists[field] = []; });
    });
    form.querySelectorAll(".results-item").forEach(function (row) {
      var field = row.querySelector("[name=item_kind]").value;
      var raw = normalize(row.querySelector("[name=item_value]").value);
      if (!raw) return;
      var value = LIST_FIELDS[field] ? accountName(field, raw) : raw;
      if (LIST_FIELDS[field] ? !validHandle(value) : !validUrl(value)) {
        error = "«" + raw + "» برای " + EXTRA_FIELDS[field] + " معتبر نیست. "
          + (LIST_FIELDS[field] ? "فقط حروف انگلیسی، عدد و _ . - مجاز است." : "نشانی کامل را با https:// وارد کنید.");
      }
      if (lists[field].indexOf(value) === -1) lists[field].push(value);
    });
    Object.keys(lists).forEach(function (field) {
      if (lists[field].length > MAX_ITEMS) error = "برای " + EXTRA_FIELDS[field] + " حداکثر " + MAX_ITEMS + " مورد می‌توان ثبت کرد.";
      if (field === "linkedin") {
        if (lists.linkedin.length > 1) error = "فقط یک نشانی لینکدین می‌توان ثبت کرد.";
        if (!same(lists.linkedin, current.linkedin)) changes.linkedin = lists.linkedin[0] || "";
      } else if (!same(lists[field], current[field])) {
        changes[field] = lists[field];
      }
    });
    form.querySelectorAll(".results-medal").forEach(function (row) {
      var year = singleLine(row.querySelector("[name=medal_year]").value);
      var title = singleLine(row.querySelector("[name=medal_title]").value);
      var index = parseInt(row.querySelector("[name=medal_index]").value, 10);
      var rank = singleLine(row.querySelector("[name=medal_rank]").value);
      if (!year && !title && !rank) return;
      if (!/^[0-9]{4}$/.test(year) || !title) error = "برای هر نتیجه، سال (چهار رقم، مثل 2024 یا 1403) و نام مسابقه را وارد کنید.";
      else if (rank && !/^[1-9][0-9]{0,3}$/.test(rank)) error = "رتبه باید عدد باشد.";
      medals.push(rank ? [year, index, title, rank] : [year, index, title]);
    });
    var kept = [].map.call(form.querySelectorAll(".results-existing"), function (row) { return row.getAttribute("data-medal"); });
    var removals = editing.medals.filter(function (medal) {
      var index = kept.indexOf(JSON.stringify(medal));
      if (index === -1) return true;
      kept.splice(index, 1);
      return false;
    });
    if (!error && !Object.keys(changes).length && !medals.length && !removals.length) error = "هنوز تغییری نداده‌اید.";
    return { name: name, changes: changes, medals: medals, removals: removals, error: error };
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
      body: JSON.stringify({ name: edit.name, changes: edit.changes, medals: edit.medals, removals: edit.removals, telegram: singleLine(form.elements.telegram.value) })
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

  var editPage = app.querySelector("[data-results-edit-page]");
  if (editPage) {
    var editName = normalize(params.get("name") || "");
    fetch(personUrl(editName)).then(function (response) {
      if (!editName || !response.ok) throw new Error();
      return response.text();
    }).then(function (text) {
      var profile = new DOMParser().parseFromString(text, "text/html").querySelector("[data-results-profile]");
      editing = { extra: JSON.parse(profile.getAttribute("data-extra")), medals: JSON.parse(profile.getAttribute("data-medals") || "[]") };
      editPage.innerHTML = editHtml(editName);
      fillRows(editPage);
      document.title = "ویرایش اطلاعات «" + editName + "» - " + document.title.split(" - ").pop();
    }).catch(function () {
      editPage.innerHTML = notice("warning", "این فرد پیدا نشد.") + '<p><a href="' + esc(ROOT) + '">جستجوی فرد</a></p>';
    });
  }

  app.addEventListener("click", function (event) {
    var target = event.target;
    var more = target.closest("[data-results-more]");
    if (more) {
      more.closest(".results-matches").innerHTML = matchesHtml(more.getAttribute("data-results-query"), parseInt(more.getAttribute("data-results-more"), 10));
    } else if (target.closest("[data-results-add]")) {
      var group = target.closest("[data-results-add]").getAttribute("data-results-add");
      var rows = app.querySelector('[data-results-rows="' + group + '"]');
      var row = rows.appendChild(group === "medals" ? medalRow() : itemRow(group, GROUPS[group].fields[0], ""));
      row.querySelector("input").focus();
    } else if (target.closest("[data-results-remove]")) {
      target.closest(".results-row").remove();
    }
  });

  app.addEventListener("change", function (event) {
    if (event.target.name === "item_kind") itemHint(event.target.closest(".results-row"));
  });

  app.addEventListener("submit", function (event) {
    if (event.target.getAttribute("data-results-form") !== "edit") return;
    event.preventDefault();
    submitEdit(event.target);
  });
})();
