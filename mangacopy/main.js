var API_MIRRORS = [
  "https://api.2026copy.com",
  "https://api.mangacopy.com",
  "https://mapi.hotmangasd.com",
  "https://api.2025copy.com",
  "https://api.copymanga.site",
  "https://api.copymanga.tv"
];

var WEB_MIRRORS = [
  "https://www.mangacopy.com",
  "https://www.2026copy.com",
  "https://www.2025copy.com",
  "https://www.copymanga.site",
  "https://www.copymanga.tv"
];

var REFERER = "https://www.mangacopy.com/";
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var API_UA = "COPY/2.2.5";
var AES_KEY = "xxxmanga.woo.key";
var PAGE_LIMIT = 24;
var CHAPTER_PAGE_LIMIT = 500;
var SLUG_RE = /^[A-Za-z0-9_-]{1,120}$/;
var UUID_RE = /^[A-Za-z0-9_-]{8,80}$/;

var CATEGORIES = [
  { id: "tag:all", name: "全部漫畫", dim: "all", value: "" }
];

var CATEGORY_MAP = {};
for (var ci = 0; ci < CATEGORIES.length; ci++) {
  CATEGORY_MAP[CATEGORIES[ci].id] = CATEGORIES[ci];
}

var THEME_OPTIONS = [
  { id: "", name: "全部" },
  { id: "aiqing", name: "愛情" },
  { id: "huanlexiang", name: "歡樂向" },
  { id: "maoxian", name: "冒險" },
  { id: "qihuan", name: "奇幻" },
  { id: "baihe", name: "百合" },
  { id: "xiaoyuan", name: "校園" },
  { id: "kehuan", name: "科幻" },
  { id: "danmei", name: "耽美" },
  { id: "shenghuo", name: "生活" },
  { id: "gedou", name: "格鬥" },
  { id: "qingxiaoshuo", name: "輕小說" },
  { id: "xuanyi", name: "懸疑" },
  { id: "shengui", name: "神鬼" },
  { id: "rexue", name: "熱血" },
  { id: "hougong", name: "後宮" },
  { id: "yishijie", name: "異世界" },
  { id: "zhuansheng", name: "轉生" },
  { id: "zhiyu", name: "治癒" },
  { id: "jizhan", name: "機戰" }
];

var FILTER_GROUPS = [
  {
    id: "ordering",
    name: "排序",
    options: [
      { id: "-popular", name: "人氣最高" },
      { id: "-datetime_updated", name: "最新更新" },
      { id: "popular", name: "人氣由低" },
      { id: "datetime_updated", name: "最早更新" }
    ]
  },
  {
    id: "theme",
    name: "題材",
    options: THEME_OPTIONS
  }
];

var THEME_BY_NAME = {
  "愛情": "aiqing", "爱情": "aiqing",
  "歡樂向": "huanlexiang", "欢乐向": "huanlexiang",
  "冒險": "maoxian", "冒险": "maoxian",
  "奇幻": "qihuan",
  "百合": "baihe",
  "校園": "xiaoyuan", "校园": "xiaoyuan",
  "科幻": "kehuan",
  "東方": "dongfang", "东方": "dongfang",
  "耽美": "danmei",
  "生活": "shenghuo",
  "格鬥": "gedou", "格斗": "gedou",
  "輕小說": "qingxiaoshuo", "轻小说": "qingxiaoshuo",
  "懸疑": "xuanyi", "悬疑": "xuanyi",
  "神鬼": "shengui",
  "熱血": "rexue", "热血": "rexue",
  "後宮": "hougong", "后宫": "hougong",
  "異世界": "yishijie", "异世界": "yishijie",
  "轉生": "zhuansheng", "转生": "zhuansheng",
  "治癒": "zhiyu", "治愈": "zhiyu",
  "機戰": "jizhan", "机战": "jizhan"
};

var FILTER_ALLOWED = {};
FILTER_GROUPS.forEach(function (g) {
  var set = {};
  g.options.forEach(function (o) { set[o.id] = true; });
  FILTER_ALLOWED[g.id] = set;
});

var RANK_BOARDS = {
  day_male: { dateType: "day", audienceType: "male" },
  week_male: { dateType: "week", audienceType: "male" },
  month_male: { dateType: "month", audienceType: "male" },
  total_male: { dateType: "total", audienceType: "male" },
  day_female: { dateType: "day", audienceType: "female" },
  week_female: { dateType: "week", audienceType: "female" }
};

function readSettings() {
  var region = "1";
  var quality = "800";
  try {
    var s = host.settings ? host.settings() : null;
    if (s && typeof s === "object") {
      if (s.region === "0" || s.region === "1") {
        region = s.region;
      }
      if (s.quality === "800" || s.quality === "1200" || s.quality === "1500") {
        quality = s.quality;
      }
    }
  } catch (error) {}
  return { region: region, quality: quality };
}

function apiHeaders(extra) {
  var cfg = readSettings();
  var headers = {
    "User-Agent": API_UA,
    "Accept": "application/json",
    "Accept-Language": "zh-HK,zh-TW;q=0.9,zh-CN;q=0.8,en;q=0.5",
    "Referer": REFERER,
    "source": "copyApp",
    "platform": "3",
    "version": "2.2.5",
    "webp": "1",
    "region": cfg.region
  };
  if (extra) {
    Object.keys(extra).forEach(function (k) { headers[k] = extra[k]; });
  }
  return headers;
}

function webHeaders(referer) {
  return {
    "User-Agent": USER_AGENT,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-HK,zh-TW;q=0.9,zh-CN;q=0.8,en;q=0.5",
    "Referer": referer || REFERER
  };
}

function pageOf(page) {
  var n = Number(page);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
}

function pickFilter(filters, groupId) {
  if (!filters || typeof filters !== "object") {
    return "";
  }
  var raw = filters[groupId];
  if (raw === undefined || raw === null) {
    return "";
  }
  var val = String(raw).trim();
  return FILTER_ALLOWED[groupId] && FILTER_ALLOWED[groupId][val] ? val : "";
}

function cleanText(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeImageUrl(url, quality) {
  var u = String(url || "").trim();
  if (!u) {
    return "";
  }
  if (u.indexOf("//") === 0) {
    u = "https:" + u;
  } else if (/^http:\/\//i.test(u)) {
    u = "https://" + u.slice(7);
  }
  if (quality) {
    u = u.replace(/\.c\d+x\.(jpg|jpeg|png|webp)$/i, ".c" + quality + "x.$1");
  }
  return u;
}

function orderedApiMirrors() {
  var list = API_MIRRORS.slice();
  try {
    var best = (host.cacheGet && host.cacheGet("mangacopy:best_api")) ||
      (host.loadState && host.loadState("best_api")) || "";
    if (best && typeof best === "string") {
      var idx = list.indexOf(best);
      if (idx > 0) {
        list.splice(idx, 1);
        list.unshift(best);
      }
    }
  } catch (e) {}
  return list;
}

function fetchApiJson(path) {
  var mirrors = orderedApiMirrors();
  var errs = [];
  for (var i = 0; i < mirrors.length; i++) {
    var base = mirrors[i];
    var hostName = base.replace(/^https?:\/\//, "");
    var url = base + path;
    try {
      var res = host.fetch({
        url: url,
        headers: apiHeaders(),
        timeoutMs: i === 0 ? 8000 : 5000,
        limit: 6 * 1024 * 1024,
        acceptStatus: [400, 403, 404, 429, 500, 502, 503]
      });
      var status = (res && res.status) || 200;
      if (status < 200 || status >= 300) {
        errs.push(hostName + ":" + status);
        continue;
      }
      var body = String((res && res.body) || "").trim();
      if (!body || body.charAt(0) === "<") {
        errs.push(hostName + ":html");
        continue;
      }
      var parsed = JSON.parse(body);
      if (parsed && parsed.code !== undefined && parsed.code !== 200) {
        errs.push(hostName + ":code" + parsed.code);
        continue;
      }
      try {
        if (host.cacheSet) {
          host.cacheSet("mangacopy:best_api", base, 30 * 60 * 1000);
        }
        if (host.saveState && base !== (host.loadState && host.loadState("best_api"))) {
          host.saveState("best_api", base);
        }
      } catch (ce) {}
      return parsed;
    } catch (error) {
      var msg = String((error && error.message) || error || "err").slice(0, 24);
      errs.push(hostName + ":" + msg);
    }
  }
  throw new Error("拷貝漫畫 API 不可用（" + errs.slice(0, 4).join(", ") + "）");
}

function decodeHtmlEntities(text) {
  return String(text || "")
    .replace(/&quot;/g, "\"")
    .replace(/&#34;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function parseWebCatalogHtml(html, categoryName) {
  var items = [];
  var seen = {};
  var raw = String(html || "");
  var listAttr = /class="[^"]*exemptComic-box[^"]*"[^>]*list="([^"]+)"/i.exec(raw) ||
    /list="(\[\{&quot;[^"]+)"/i.exec(raw);
  if (listAttr && listAttr[1]) {
    try {
      var arr = JSON.parse(decodeHtmlEntities(listAttr[1]));
      if (Array.isArray(arr)) {
        for (var i = 0; i < arr.length; i++) {
          var d = toDrama(arr[i], categoryName);
          if (d && !seen[d.sourceId]) {
            seen[d.sourceId] = true;
            items.push(d);
          }
        }
      }
    } catch (e) {}
  }
  if (!items.length) {
    var blockRe = /<div[^>]*class="[^"]*exemptComicItem[^"]*"[^>]*>([\s\S]{0,1800}?)<\/div>\s*<\/div>/gi;
    var bm;
    while ((bm = blockRe.exec(raw)) !== null) {
      var chunk = bm[1];
      var linkM = /href="\/comic\/([A-Za-z0-9_-]{1,120})"/i.exec(chunk);
      if (!linkM || seen[linkM[1]]) {
        continue;
      }
      var slug = linkM[1];
      seen[slug] = true;
      var titleM = /<p[^>]*class="[^"]*twoLines[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(chunk) ||
        /title="([^"]+)"/i.exec(chunk);
      var imgM = /data-src="([^"]+)"/i.exec(chunk) || /<img[^>]*src="([^"]+)"/i.exec(chunk);
      var title = titleM ? cleanText(decodeHtmlEntities(titleM[1].replace(/<[^>]+>/g, " "))) : slug;
      var cover = imgM ? normalizeImageUrl(decodeHtmlEntities(imgM[1]), "") : "";
      items.push({
        id: host.dramaId(slug),
        source: host.source,
        sourceId: slug,
        title: title,
        name: title,
        desc: "",
        intro: "",
        cover: cover,
        coverUrl: cover,
        tags: [],
        categoryName: categoryName || "",
        onlineDate: "",
        totalEpisode: 0,
        episodeCount: 0
      });
    }
  }
  return items;
}

function parseWebDetailHtml(html, slug) {
  var raw = String(html || "");
  var titleM = /<h6[^>]*title="([^"]+)"/i.exec(raw) || /<h6[^>]*>([\s\S]*?)<\/h6>/i.exec(raw) || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
  var title = titleM ? cleanText(decodeHtmlEntities(titleM[1].replace(/<[^>]+>/g, " ")).replace(/[-–—|].*$/, "")) : slug;
  var imgM = /class="[^"]*comicParticulars-left-img[^"]*"[\s\S]{0,400}?(?:data-src|src)="([^"]+)"/i.exec(raw) ||
    /property="og:image"[^>]*content="([^"]+)"/i.exec(raw);
  var cover = imgM ? normalizeImageUrl(decodeHtmlEntities(imgM[1]), "") : "";
  var introM = /<p[^>]*class="[^"]*intro[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(raw);
  var intro = introM ? cleanText(decodeHtmlEntities(introM[1].replace(/<[^>]+>/g, " "))) : "";
  var tags = [];
  var tagRe = /href="\/comics\?theme=[^"]+"[^>]*>([^<]+)<\/a>/gi;
  var tm;
  while ((tm = tagRe.exec(raw)) !== null && tags.length < 8) {
    var t = cleanText(decodeHtmlEntities(tm[1]).replace(/^#/, ""));
    if (t && tags.indexOf(t) < 0) {
      tags.push(t);
    }
  }
  return {
    id: host.dramaId(slug),
    source: host.source,
    sourceId: slug,
    title: title || slug,
    name: title || slug,
    desc: intro,
    intro: intro,
    cover: cover,
    coverUrl: cover,
    tags: tags,
    categoryName: tags[0] || "",
    onlineDate: "",
    totalEpisode: 0,
    episodeCount: 0
  };
}

function fetchWebText(path, referer) {
  var lastErr = null;
  for (var i = 0; i < WEB_MIRRORS.length; i++) {
    var url = WEB_MIRRORS[i] + path;
    try {
      var res = host.fetch({
        url: url,
        headers: webHeaders(referer),
        timeoutMs: 20000,
        limit: 6 * 1024 * 1024,
        acceptStatus: [400, 403, 404, 429, 500, 502, 503]
      });
      var status = (res && res.status) || 200;
      if (status >= 200 && status < 300 && res.body) {
        return String(res.body);
      }
      lastErr = new Error("拷貝漫畫網頁 HTTP " + status);
    } catch (error) {
      lastErr = error;
    }
  }
  throw lastErr || new Error("拷貝漫畫網頁均無法連線");
}

function unpadPkcs7(bytes) {
  if (!bytes || !bytes.length) {
    return bytes;
  }
  var pad = bytes[bytes.length - 1];
  if (pad < 1 || pad > 16 || pad > bytes.length) {
    return bytes;
  }
  for (var i = bytes.length - pad; i < bytes.length; i++) {
    if (bytes[i] !== pad) {
      return bytes;
    }
  }
  return bytes.slice(0, bytes.length - pad);
}

function aesDecryptCopy(raw) {
  var text = String(raw || "").trim();
  if (text.length <= 16) {
    return "";
  }
  var ivStr = text.slice(0, 16);
  var cipherHex = text.slice(16);
  var keyBytes = host.utf8Encode(AES_KEY);
  var ivBytes = host.utf8Encode(ivStr);
  var cipherBytes = host.hexDecode(cipherHex);
  var plainBytes = host.aesCbcDecrypt(keyBytes, ivBytes, cipherBytes);
  var stripped = unpadPkcs7(plainBytes);
  return host.utf8Decode(stripped);
}

function extractNames(list) {
  var out = [];
  if (!Array.isArray(list)) {
    return out;
  }
  for (var i = 0; i < list.length; i++) {
    var item = list[i];
    var name = typeof item === "string" ? item : (item && item.name);
    name = cleanText(name);
    if (name && out.indexOf(name) < 0) {
      out.push(name);
    }
  }
  return out;
}

function toDrama(item, categoryName) {
  if (!item || typeof item !== "object") {
    return null;
  }
  var comic = item.comic && typeof item.comic === "object" ? item.comic : item;
  var slug = cleanText(comic.path_word);
  if (!slug || !SLUG_RE.test(slug)) {
    return null;
  }
  var title = cleanText(comic.name) || slug;
  var cover = normalizeImageUrl(comic.cover, "");
  var authors = extractNames(comic.author);
  var themes = extractNames(comic.theme);
  var tags = themes.slice(0, 8);
  if (comic.status && comic.status.display) {
    var st = cleanText(comic.status.display);
    if (st && tags.indexOf(st) < 0) {
      tags.unshift(st);
    }
  }
  var introParts = [];
  if (authors.length) {
    introParts.push("作者：" + authors.join("、"));
  }
  if (comic.datetime_updated) {
    introParts.push("更新：" + cleanText(comic.datetime_updated));
  }
  if (comic.brief) {
    introParts.push(cleanText(comic.brief));
  }
  var intro = introParts.join("\n");
  return {
    id: host.dramaId(slug),
    source: host.source,
    sourceId: slug,
    title: title,
    name: title,
    desc: intro,
    intro: intro,
    cover: cover,
    coverUrl: cover,
    tags: tags,
    categoryName: categoryName || "全部漫畫",
    onlineDate: cleanText(comic.datetime_updated),
    totalEpisode: 0,
    episodeCount: 0
  };
}

function validCategory(category) {
  return !!CATEGORY_MAP[String(category || "")];
}

function categories() {
  return CATEGORIES.map(function (c) {
    return { id: c.id, name: c.name };
  });
}

function filters(category) {
  var def = CATEGORY_MAP[String(category || "")] || CATEGORIES[0];
  return FILTER_GROUPS.filter(function (g) {
    return !(def.dim === g.id && def.value);
  });
}

function catalogPage(page, category, activeFilters) {
  var current = pageOf(page);
  var def = CATEGORY_MAP[String(category || "")] || CATEGORIES[0];
  var ordering = def.dim === "ordering" ? def.value : (pickFilter(activeFilters, "ordering") || "-popular");
  var theme = def.dim === "theme" ? def.value : pickFilter(activeFilters, "theme");
  var offset = (current - 1) * PAGE_LIMIT;
  var path = "/api/v3/comics?free_type=1&_update=true&platform=3&limit=" + PAGE_LIMIT +
    "&offset=" + offset +
    "&ordering=" + encodeURIComponent(ordering);
  if (theme) {
    path += "&theme=" + encodeURIComponent(theme);
  }
  var catLabel = "全部漫畫";
  try {
    var data = fetchApiJson(path);
    var results = (data && data.results) || {};
    var rawList = Array.isArray(results.list) ? results.list : [];
    var items = [];
    for (var i = 0; i < rawList.length; i++) {
      var d = toDrama(rawList[i], catLabel);
      if (d) {
        items.push(d);
      }
    }
    var total = Number(results.total) || 0;
    var hasMore = total > 0 ? (offset + rawList.length < total) : (rawList.length >= PAGE_LIMIT);
    return { items: items, hasMore: hasMore };
  } catch (apiErr) {
    var webPath = "/comics?ordering=" + encodeURIComponent(ordering) + "&offset=" + offset + "&limit=" + PAGE_LIMIT;
    if (theme) {
      webPath += "&theme=" + encodeURIComponent(theme);
    }
    var html = fetchWebText(webPath, REFERER);
    var webItems = parseWebCatalogHtml(html, catLabel);
    if (!webItems.length) {
      throw apiErr;
    }
    return { items: webItems, hasMore: webItems.length >= 16 };
  }
}

function search(page, query, activeFilters) {
  var keyword = cleanText(query);
  if (!keyword) {
    return { items: [], hasMore: false };
  }
  var current = pageOf(page);
  var offset = (current - 1) * PAGE_LIMIT;
  var hasUserFilter = activeFilters && typeof activeFilters === "object" && activeFilters.q_type;
  if (!hasUserFilter) {
    var mappedTheme = THEME_BY_NAME[keyword];
    if (mappedTheme) {
      return catalogPage(current, "all", { theme: mappedTheme, ordering: "-popular" });
    }

  }
  var qType = "";
  if (activeFilters && typeof activeFilters === "object" && activeFilters.q_type) {
    var qt = String(activeFilters.q_type).trim();
    if (qt === "name" || qt === "author" || qt === "local") {
      qType = qt;
    }
  }
  var data = null;
  var lastErr = null;
  var apiPath = "/api/v3/search/comic?format=json&limit=" + PAGE_LIMIT + "&offset=" + offset + "&q=" + encodeURIComponent(keyword) + (qType ? "&q_type=" + encodeURIComponent(qType) : "");
  var webSearchPath = "/api/kb/web/searchs/comics?offset=" + offset + "&platform=2&limit=" + PAGE_LIMIT + "&q=" + encodeURIComponent(keyword) + (qType ? "&q_type=" + encodeURIComponent(qType) : "");
  try {
    data = fetchApiJson(apiPath);
  } catch (error) {
    lastErr = error;
  }
  if (!data || !data.results) {
    try {
      var webJsonText = String(fetchWebText(webSearchPath, REFERER + "search") || "").trim();
      if (webJsonText && webJsonText.charAt(0) !== "<") {
        data = JSON.parse(webJsonText);
      }
    } catch (webErr) {
      lastErr = lastErr || webErr;
    }
  }
  if (!data || !data.results) {
    throw lastErr || new Error("拷貝漫畫搜尋失敗");
  }
  var results = data.results || {};
  var rawList = Array.isArray(results.list) ? results.list : [];
  var items = [];
  for (var i = 0; i < rawList.length; i++) {
    var d = toDrama(rawList[i], "");
    if (d) {
      items.push(d);
    }
  }
  var total = Number(results.total) || 0;
  var hasMore = total > 0 ? (offset + rawList.length < total) : (rawList.length >= PAGE_LIMIT);
  return { items: items, hasMore: hasMore };
}

function fetchGroupChaptersApi(slug, groupPathWord) {
  var all = [];
  var offset = 0;
  for (var round = 0; round < 10; round++) {
    var path = "/api/v3/comic/" + encodeURIComponent(slug) +
      "/group/" + encodeURIComponent(groupPathWord) +
      "/chapters?limit=" + CHAPTER_PAGE_LIMIT + "&offset=" + offset;
    var data = fetchApiJson(path);
    var res = (data && data.results) || {};
    var list = Array.isArray(res.list) ? res.list : [];
    for (var i = 0; i < list.length; i++) {
      all.push(list[i]);
    }
    var total = Number(res.total) || 0;
    offset += list.length;
    if (!list.length || (total > 0 && offset >= total) || list.length < CHAPTER_PAGE_LIMIT) {
      break;
    }
  }
  return all;
}

function fetchChaptersWebFallback(slug) {
  var text = String(fetchWebText("/comicdetail/" + encodeURIComponent(slug) + "/chapters", REFERER + "comic/" + encodeURIComponent(slug)) || "").trim();
  if (!text || text.charAt(0) === "<") {
    return [];
  }
  var wrapper = JSON.parse(text);
  if (!wrapper || !wrapper.results) {
    return [];
  }
  var decrypted = aesDecryptCopy(wrapper.results);
  var payload = JSON.parse(decrypted);
  var groups = (payload && payload.groups) || {};
  var out = [];
  Object.keys(groups).forEach(function (gKey) {
    var g = groups[gKey] || {};
    var gName = cleanText(g.name);
    var list = Array.isArray(g.chapters) ? g.chapters : [];
    for (var i = 0; i < list.length; i++) {
      out.push({
        uuid: cleanText(list[i].id || list[i].uuid),
        name: cleanText(list[i].name),
        groupName: gName
      });
    }
  });
  return out;
}

function detail(sourceId) {
  var slug = cleanText(sourceId);
  if (!slug || !SLUG_RE.test(slug)) {
    throw new Error("拷貝漫畫作品編號無效");
  }
  var results = {};
  var drama = null;
  var useWebOnly = false;
  try {
    var infoData = fetchApiJson("/api/v3/comic2/" + encodeURIComponent(slug) + "?platform=3");
    results = (infoData && infoData.results) || {};
    drama = toDrama(results.comic || {}, "");
  } catch (infoErr) {
    useWebOnly = true;
    var detailHtml = fetchWebText("/comic/" + encodeURIComponent(slug), REFERER);
    drama = parseWebDetailHtml(detailHtml, slug);
  }
  if (!drama) {
    drama = {
      id: host.dramaId(slug),
      source: host.source,
      sourceId: slug,
      title: slug,
      name: slug,
      desc: "",
      intro: "",
      cover: "",
      coverUrl: "",
      tags: [],
      categoryName: "",
      onlineDate: "",
      totalEpisode: 0,
      episodeCount: 0
    };
  }

  var rawChapters = [];
  var groupsObj = results.groups || {};
  var groupKeys = Object.keys(groupsObj);
  if (!groupKeys.length) {
    groupKeys = ["default"];
  }
  var multiGroup = groupKeys.length > 1;
  if (useWebOnly) {
    rawChapters = fetchChaptersWebFallback(slug);
  } else try {
    for (var gi = 0; gi < groupKeys.length; gi++) {
      var gInfo = groupsObj[groupKeys[gi]] || {};
      var gPath = cleanText(gInfo.path_word) || groupKeys[gi];
      var gName = cleanText(gInfo.name);
      var list = fetchGroupChaptersApi(slug, gPath);
      for (var li = 0; li < list.length; li++) {
        rawChapters.push({
          uuid: cleanText(list[li].uuid),
          name: cleanText(list[li].name),
          groupName: multiGroup ? gName : ""
        });
      }
    }
  } catch (apiErr) {
    rawChapters = fetchChaptersWebFallback(slug);
  }
  if (!rawChapters.length) {
    try {
      rawChapters = fetchChaptersWebFallback(slug);
    } catch (webErr) {}
  }

  var seen = {};
  var chapters = [];
  for (var ci = 0; ci < rawChapters.length; ci++) {
    var ch = rawChapters[ci];
    if (!ch.uuid || seen[ch.uuid]) {
      continue;
    }
    seen[ch.uuid] = true;
    var label = ch.name || ("第" + (chapters.length + 1) + "話");
    if (ch.groupName && ch.groupName !== "默認" && ch.groupName !== "默认") {
      label = "[" + ch.groupName + "] " + label;
    }
    chapters.push({
      id: host.chapterId(slug, ch.uuid),
      source: host.source,
      title: label,
      currentEpisode: chapters.length + 1,
      pageUrl: REFERER + "comic/" + encodeURIComponent(slug) + "/chapter/" + encodeURIComponent(ch.uuid),
      referer: REFERER,
      vip: false
    });
  }
  drama.totalEpisode = chapters.length;
  drama.episodeCount = chapters.length;
  return { drama: drama, chapters: chapters };
}

function reorderContents(contents, words) {
  if (!Array.isArray(contents) || !contents.length) {
    return [];
  }
  if (!Array.isArray(words) || words.length !== contents.length) {
    return contents.slice();
  }
  var ordered = new Array(contents.length);
  var valid = true;
  for (var i = 0; i < words.length; i++) {
    var idx = Number(words[i]);
    if (!Number.isInteger(idx) || idx < 0 || idx >= contents.length || ordered[idx] !== undefined) {
      valid = false;
      break;
    }
    ordered[idx] = contents[i];
  }
  return valid ? ordered : contents.slice();
}

function parseTaskSlugAndUuid(task) {
  var chapter = (task && task.chapter) || {};
  var pageUrl = String(chapter.pageUrl || "");
  var m = /\/comic\/([^\/?#]+)\/chapter\/([^\/?#]+)/i.exec(pageUrl);
  if (m) {
    return { slug: decodeURIComponent(m[1]), uuid: decodeURIComponent(m[2]) };
  }
  var parts = String(chapter.id || "").split(":");
  if (parts.length >= 3) {
    return { slug: parts[parts.length - 2], uuid: parts[parts.length - 1] };
  }
  return { slug: "", uuid: "" };
}

function comicPages(task) {
  var ids = parseTaskSlugAndUuid(task);
  if (!SLUG_RE.test(ids.slug) || !UUID_RE.test(ids.uuid)) {
    throw new Error("拷貝漫畫章節資訊無效");
  }
  var cfg = readSettings();
  var pageCacheKey = "mangacopy:pages:" + ids.slug + ":" + ids.uuid + ":" + cfg.quality;
  try {
    var cachedPages = host.cacheGet ? host.cacheGet(pageCacheKey) : "";
    if (typeof cachedPages === "string" && cachedPages) {
      var parsedPages = JSON.parse(cachedPages);
      if (parsedPages && Array.isArray(parsedPages.pages) && parsedPages.pages.length) {
        return parsedPages;
      }
    }
  } catch (ce) {}
  var urls = [];

  var apiPaths = [
    "/api/v3/comic/" + encodeURIComponent(ids.slug) + "/chapter2/" + encodeURIComponent(ids.uuid) + "?platform=3",
    "/api/v3/comic/" + encodeURIComponent(ids.slug) + "/chapter/" + encodeURIComponent(ids.uuid) + "?platform=3"
  ];
  for (var ai = 0; ai < apiPaths.length && !urls.length; ai++) {
    try {
      var data = fetchApiJson(apiPaths[ai]);
      var ch = data && data.results && data.results.chapter;
      if (ch && Array.isArray(ch.contents) && ch.contents.length) {
        var ordered = reorderContents(ch.contents, ch.words);
        for (var i = 0; i < ordered.length; i++) {
          var u = normalizeImageUrl(ordered[i] && ordered[i].url, cfg.quality);
          if (u) {
            urls.push(u);
          }
        }
      }
    } catch (error) {}
  }

  if (!urls.length) {
    try {
      var html = fetchWebText(
        "/comic/" + encodeURIComponent(ids.slug) + "/chapter/" + encodeURIComponent(ids.uuid),
        REFERER + "comic/" + encodeURIComponent(ids.slug)
      );
      var keyMatch = /contentKey\s*=\s*["']([^"']+)["']/i.exec(html) ||
        /imageData[^>]*contentKey=["']([^"']+)["']/i.exec(html);
      if (keyMatch && keyMatch[1]) {
        var plain = aesDecryptCopy(keyMatch[1]);
        var list = JSON.parse(plain);
        if (Array.isArray(list)) {
          for (var j = 0; j < list.length; j++) {
            var wu = normalizeImageUrl(list[j] && list[j].url, cfg.quality);
            if (wu) {
              urls.push(wu);
            }
          }
        }
      }
    } catch (webPageErr) {}
  }

  if (!urls.length) {
    throw new Error("拷貝漫畫呢一話未搵到圖片清單");
  }
  var out = {
    pages: urls.map(function (u) {
      return { url: u, referer: REFERER };
    })
  };
  try {
    if (host.cacheSet) {
      host.cacheSet(pageCacheKey, JSON.stringify(out), 30 * 60 * 1000);
    }
  } catch (ce) {}
  return out;
}

function rankingPage(boardId, page) {
  var current = pageOf(page);
  var key = String(boardId || "day_male");
  var cfg = RANK_BOARDS[key] || RANK_BOARDS.day_male;
  var offset = (current - 1) * PAGE_LIMIT;
  var path = "/api/v3/ranks?offset=" + offset +
    "&limit=" + PAGE_LIMIT +
    "&date_type=" + encodeURIComponent(cfg.dateType) +
    "&audience_type=" + encodeURIComponent(cfg.audienceType);
  var data = fetchApiJson(path);
  var results = (data && data.results) || {};
  var rawList = Array.isArray(results.list) ? results.list : [];
  var items = [];
  for (var i = 0; i < rawList.length; i++) {
    var entry = rawList[i] || {};
    var drama = toDrama(entry, "");
    if (!drama) {
      continue;
    }
    var popular = entry.popular || (entry.comic && entry.comic.popular);
    items.push({
      rank: offset + items.length + 1,
      drama: drama,
      metric: popular ? ("熱度 " + popular) : ""
    });
  }
  var total = Number(results.total) || 0;
  var hasMore = total > 0 ? (offset + rawList.length < total) : (rawList.length >= PAGE_LIMIT);
  return {
    boardId: key,
    page: current,
    items: items,
    hasMore: hasMore
  };
}

var SUGGEST_CACHE_MS = 2 * 60 * 1000;

function suggestions(query) {
  try {
    var keyword = cleanText(query);
    if (!keyword || keyword.length > 128) {
      return [];
    }
    var cacheKey = "mangacopy:suggest:" + keyword.toLowerCase();
    try {
      var cached = host.cacheGet(cacheKey);
      if (typeof cached === "string" && cached) {
        var parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (error) {}
    var res = search(1, keyword, null);
    var items = (res && res.items) || [];
    var names = [];
    for (var i = 0; i < items.length && names.length < 10; i++) {
      var title = cleanText(items[i] && items[i].title);
      if (title && names.indexOf(title) < 0) {
        names.push(title);
      }
    }
    try {
      host.cacheSet(cacheKey, JSON.stringify(names), SUGGEST_CACHE_MS);
    } catch (error) {}
    return names;
  } catch (error) {
    return [];
  }
}

function validRecommendation(genre, cursor) {
  return true;
}

function recPageOf(cursor) {
  if (typeof cursor === "number" && cursor > 0) {
    return Math.floor(cursor);
  }
  if (cursor && typeof cursor === "object" && typeof cursor.page === "number" && cursor.page > 0) {
    return Math.floor(cursor.page);
  }
  if (typeof cursor === "string" && /^\d+$/.test(cursor)) {
    return Math.max(1, parseInt(cursor, 10));
  }
  return 1;
}

function recommendations(genre, cursor, seen) {
  var current = recPageOf(cursor);
  var exclude = {};
  if (Array.isArray(seen)) {
    seen.forEach(function (v) { exclude[String(v)] = true; });
  } else if (seen && typeof seen === "object") {
    Object.keys(seen).forEach(function (k) { exclude[k] = true; });
  }
  var offset = (current - 1) * PAGE_LIMIT;
  var items = [];
  var hasMore = false;
  var genreId = cleanText(genre);
  if (genreId && CATEGORY_MAP[genreId]) {
    var catRes = catalogPage(current, genreId, null);
    items = catRes.items;
    hasMore = catRes.hasMore;
  } else {
    try {
      var data = fetchApiJson("/api/v3/recs?pos=3200102&limit=" + PAGE_LIMIT + "&offset=" + offset);
      var results = (data && data.results) || {};
      var rawList = Array.isArray(results.list) ? results.list : [];
      for (var i = 0; i < rawList.length; i++) {
        var d = toDrama(rawList[i], "推薦");
        if (d) {
          items.push(d);
        }
      }
      var total = Number(results.total) || 0;
      hasMore = total > 0 ? (offset + rawList.length < total) : (rawList.length >= PAGE_LIMIT);
    } catch (error) {
      var fallback = catalogPage(current, "all", null);
      items = fallback.items;
      hasMore = fallback.hasMore;
    }
  }
  items = items.filter(function (it) {
    return !exclude[it.id] && !exclude[it.sourceId];
  });
  return { items: items, cursor: current + 1, hasMore: hasMore };
}

function sourceIdOfDrama(drama, id) {
  var sid = cleanText(id);
  if (!sid && drama && typeof drama === "object") {
    sid = cleanText(drama.sourceId);
  }
  if (!sid && drama && typeof drama === "object") {
    var full = cleanText(drama.id);
    var prefix = host.source + ":";
    if (full.indexOf(prefix) === 0) {
      sid = full.slice(prefix.length);
    }
  }
  return sid;
}

function coverAddress(drama, id) {
  if (drama && typeof drama === "object") {
    var existing = cleanText(drama.cover || drama.coverUrl);
    if (existing) {
      return existing;
    }
  }
  var slug = sourceIdOfDrama(drama, id);
  if (!slug || !SLUG_RE.test(slug)) {
    throw new Error("拷貝漫畫作品編號無效");
  }
  var info = fetchApiJson("/api/v3/comic2/" + encodeURIComponent(slug) + "?platform=3");
  var cover = info && info.results && info.results.comic && info.results.comic.cover;
  return normalizeImageUrl(cover, "");
}

function needsExtraMetadata(drama) {
  if (!drama || typeof drama !== "object") {
    return false;
  }
  var hasTags = Array.isArray(drama.tags) && drama.tags.length > 0;
  var intro = cleanText(drama.intro || drama.desc || drama.description);
  return !hasTags || !intro;
}

function extraMetadata(drama, id) {
  try {
    var slug = sourceIdOfDrama(drama, id);
    if (!slug || !SLUG_RE.test(slug)) {
      return null;
    }
    var info = fetchApiJson("/api/v3/comic2/" + encodeURIComponent(slug) + "?platform=3");
    var comic = info && info.results && info.results.comic;
    var parsed = toDrama(comic, "");
    if (!parsed) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

function resolveMedia(task) {
  throw new Error("漫畫模組不支援播放，請用漫畫閱讀器");
}

module.exports = {
  validCategory: validCategory,
  categories: categories,
  filters: filters,
  catalogPage: catalogPage,
  search: search,
  detail: detail,
  resolveMedia: resolveMedia,
  comicPages: comicPages,
  rankingPage: rankingPage,
  suggestions: suggestions,
  validRecommendation: validRecommendation,
  recommendations: recommendations,
  coverAddress: coverAddress,
  needsExtraMetadata: needsExtraMetadata,
  extraMetadata: extraMetadata
};
