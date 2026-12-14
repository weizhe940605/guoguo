// 自訂 m3u 電視直播 module for Hopeapp.
// User supplies one or more m3u/m3u8 playlist URLs in module settings
// (list setting: one URL per row; the legacy newline/comma separated
// string and JSON-array string are still accepted). The module fetches them, parses
// #EXTINF entries (name / group-title / tvg-logo), groups channels by
// group-title as categories, merges same-name channels into one entry
// with multiple lines (chapters), and returns the stream URL on play.
// Also accepts the plain-text "genre" list format (group,#genre# / name,url).
var USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var DEFAULT_URL = "https://raw.githubusercontent.com/Guovin/iptv-api/gd/output/result.m3u";
var PAGE_SIZE = 60;
var ALL_ID = "all";
var OTHER_GROUP = "其他頻道";

function str(value) {
  return value === undefined || value === null ? "" : String(value);
}

function pageOf(page) {
  var n = Number(page);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
}

function settingsObj() {
  try {
    if (typeof host.settings === "function") return host.settings() || {};
    return host.settings || {};
  } catch (e) {
    return {};
  }
}

// Settings value shapes: new list setting arrives as a JS array
// (Go []any through goja may be array-like, so accept both); the
// legacy text setting is a newline/comma separated string, and a
// JSON-array string is accepted too. Unset/empty falls back to
// the default list, matching the old empty-text behaviour.
function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && typeof value.length === "number") {
    var out = [];
    for (var i = 0; i < value.length; i++) out.push(value[i]);
    return out;
  }
  return null;
}

function playlistUrls() {
  var rawValue = settingsObj().playlistUrls;
  var parts = [];
  var empty = false;
  var arr = asArray(rawValue);
  if (arr) {
    parts = arr;
    empty = arr.length === 0;
  } else if (typeof rawValue === "string") {
    var raw = rawValue.trim();
    if (!raw) {
      empty = true;
    } else if (raw.charAt(0) === "[") {
      var decoded = null;
      try {
        decoded = asArray(JSON.parse(raw));
      } catch (e) {
        decoded = null;
      }
      if (decoded) {
        parts = decoded;
        empty = decoded.length === 0;
      } else {
        parts = raw.split(/[\n\r,;，；]+/);
      }
    } else {
      parts = raw.split(/[\n\r,;，；]+/);
    }
  } else if (rawValue === undefined || rawValue === null) {
    empty = true;
  } else {
    parts = [rawValue];
  }
  if (empty) parts = [DEFAULT_URL];
  var urls = [];
  var seen = {};
  parts.forEach(function (p) {
    var u = str(p).trim();
    if (!/^https?:\/\//i.test(u)) return;
    if (seen[u]) return;
    seen[u] = true;
    urls.push(u);
  });
  return urls;
}

function fetchText(url) {
  var res = host.fetch({
    url: url,
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "*/*",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6"
    },
    timeoutMs: 30000,
    limit: 8 * 1024 * 1024,
    acceptStatus: [400, 401, 403, 404, 500, 502, 503]
  });
  if (!res || (res.status && res.status !== 200)) {
    throw new Error("自訂 m3u 電視直播 播放列表請求失敗（HTTP " + (res ? res.status : 0) + "）");
  }
  return str(res.body);
}

function attrOf(line, key) {
  var re = new RegExp(key + "\\s*=\\s*\"([^\"]*)\"", "i");
  var m = re.exec(line);
  if (m) return m[1].trim();
  re = new RegExp(key + "\\s*=\\s*'([^']*)'", "i");
  m = re.exec(line);
  return m ? m[1].trim() : "";
}

// Channel name is the text after the first comma that is outside quotes.
function nameOfExtinf(line) {
  var inQuote = false;
  for (var i = 0; i < line.length; i++) {
    var ch = line.charAt(i);
    if (ch === '"') inQuote = !inQuote;
    if (ch === "," && !inQuote) return line.slice(i + 1).trim();
  }
  return "";
}

function isPseudoEntry(name, group) {
  // Some generated lists put an update timestamp as the first "channel".
  if (/更新时间|更新時間/.test(group)) return true;
  if (/^\d{4}-\d{2}-\d{2}([ ]\d{2}:\d{2}(:\d{2})?)?$/.test(name)) return true;
  return false;
}

function parseM3u(text) {
  var entries = [];
  var lines = str(text).split(/\r?\n/);
  var pending = null;
  var pendingGroup = "";
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) continue;
    if (line.indexOf("#EXTINF") === 0) {
      var name = nameOfExtinf(line) || attrOf(line, "tvg-name");
      pending = {
        name: name,
        group: attrOf(line, "group-title") || pendingGroup,
        logo: attrOf(line, "tvg-logo"),
        referer: "",
        userAgent: ""
      };
      continue;
    }
    if (line.indexOf("#EXTGRP:") === 0) {
      pendingGroup = line.slice("#EXTGRP:".length).trim();
      if (pending && !pending.group) pending.group = pendingGroup;
      continue;
    }
    if (line.indexOf("#EXTVLCOPT:") === 0) {
      if (pending) {
        var opt = line.slice("#EXTVLCOPT:".length);
        var eq = opt.indexOf("=");
        if (eq > 0) {
          var k = opt.slice(0, eq).trim().toLowerCase();
          var v = opt.slice(eq + 1).trim();
          if (k === "http-referrer") pending.referer = v;
          if (k === "http-user-agent") pending.userAgent = v;
        }
      }
      continue;
    }
    if (line.charAt(0) === "#") continue;
    if (pending && pending.name) {
      if (/^https?:\/\//i.test(line) && !isPseudoEntry(pending.name, pending.group)) {
        entries.push({
          name: pending.name,
          group: pending.group || OTHER_GROUP,
          logo: pending.logo,
          url: line,
          referer: pending.referer,
          userAgent: pending.userAgent
        });
      }
    }
    pending = null;
  }
  return entries;
}

// Plain-text genre format: "group,#genre#" then "name,url" lines.
function parseGenreTxt(text) {
  var entries = [];
  var lines = str(text).split(/\r?\n/);
  var group = OTHER_GROUP;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) continue;
    var comma = line.indexOf(",");
    if (comma < 0) continue;
    var name = line.slice(0, comma).trim();
    var rest = line.slice(comma + 1).trim();
    if (/^#genre#$/i.test(rest)) {
      group = name || OTHER_GROUP;
      continue;
    }
    if (!name || !/^https?:\/\//i.test(rest)) continue;
    if (isPseudoEntry(name, group)) continue;
    entries.push({ name: name, group: group, logo: "", url: rest, referer: "", userAgent: "" });
  }
  return entries;
}

function parsePlaylist(text) {
  if (/#EXTM3U|#EXTINF/.test(text)) return parseM3u(text);
  return parseGenreTxt(text);
}

var cache = { key: "", channels: null, groups: null };

function loadChannels() {
  var urls = playlistUrls();
  if (!urls.length) {
    throw new Error("自訂 m3u 電視直播 未設定播放列表地址，請在模組設定中填寫 m3u 地址");
  }
  var key = urls.join("\n");
  if (cache.key === key && cache.channels) return cache;
  var byName = {};
  var order = [];
  var groupOrder = [];
  var groupSeen = {};
  var errors = [];
  urls.forEach(function (url) {
    var text;
    try {
      text = fetchText(url);
    } catch (e) {
      errors.push(str(e && e.message ? e.message : e));
      return;
    }
    var entries = parsePlaylist(text);
    entries.forEach(function (en) {
      var ch = byName[en.name];
      if (!ch) {
        ch = { name: en.name, group: en.group, logo: en.logo || "", lines: [], urlSeen: {} };
        byName[en.name] = ch;
        order.push(ch);
      }
      if (!ch.logo && en.logo) ch.logo = en.logo;
      if (!groupSeen[ch.group]) {
        groupSeen[ch.group] = true;
        groupOrder.push(ch.group);
      }
      if (!ch.urlSeen[en.url]) {
        ch.urlSeen[en.url] = true;
        ch.lines.push({ url: en.url, referer: en.referer || "", userAgent: en.userAgent || "" });
      }
    });
  });
  if (!order.length) {
    throw new Error("自訂 m3u 電視直播 播放列表中未找到頻道" + (errors.length ? "（" + errors[0] + "）" : ""));
  }
  cache = { key: key, channels: order, groups: groupOrder };
  return cache;
}

function sidOf(name) {
  return "ch:" + encodeURIComponent(name);
}

function nameOfSid(sid) {
  var s = str(sid);
  if (s.indexOf("ch:") === 0) s = s.slice(3);
  try {
    return decodeURIComponent(s);
  } catch (e) {
    return s;
  }
}

function cardOf(ch) {
  var sid = sidOf(ch.name);
  var logo = /^https?:\/\//i.test(ch.logo) ? ch.logo.replace(/^http:\/\//i, "https://") : "";
  return {
    id: host.dramaId(sid),
    source: host.source,
    sourceId: sid,
    title: ch.name,
    name: ch.name,
    desc: ch.group + " · " + ch.lines.length + " 條線路",
    intro: ch.group + " · " + ch.lines.length + " 條線路",
    cover: logo,
    coverUrl: logo,
    remark: ch.group,
    badge: "直播",
    categoryName: ch.group,
    totalEpisode: ch.lines.length,
    episodeCount: ch.lines.length
  };
}

function pageSlice(list, page) {
  var p = pageOf(page);
  var start = (p - 1) * PAGE_SIZE;
  var items = list.slice(start, start + PAGE_SIZE).map(cardOf);
  return { items: items, hasMore: start + PAGE_SIZE < list.length };
}

function validCategory(category) {
  if (category === "" || category === undefined || category === null) return true;
  var cat = String(category);
  if (cat === ALL_ID) return true;
  try {
    return loadChannels().groups.indexOf(cat) >= 0;
  } catch (e) {
    return true;
  }
}

function categories() {
  var data = loadChannels();
  var out = [{ id: ALL_ID, name: "全部頻道" }];
  data.groups.forEach(function (g) {
    out.push({ id: g, name: g });
  });
  return out;
}

function catalogPage(page, category, filters) {
  var data = loadChannels();
  var cat = category === undefined || category === null || category === "" ? ALL_ID : String(category);
  var list = cat === ALL_ID ? data.channels : data.channels.filter(function (ch) { return ch.group === cat; });
  return pageSlice(list, page);
}

function search(page, query, filters) {
  // Support both search(keyword, page) and search(page, query) call shapes.
  var keyword = "";
  var pg = 1;
  if (typeof page === "string" && (query === undefined || typeof query === "number")) {
    keyword = page;
    pg = query === undefined ? 1 : query;
  } else {
    keyword = str(query);
    pg = page;
  }
  var kw = str(keyword).trim().toLowerCase();
  var data = loadChannels();
  var list = kw
    ? data.channels.filter(function (ch) { return ch.name.toLowerCase().indexOf(kw) >= 0; })
    : data.channels;
  return pageSlice(list, pg);
}

function findChannel(sid) {
  var name = nameOfSid(sid);
  var data = loadChannels();
  for (var i = 0; i < data.channels.length; i++) {
    if (data.channels[i].name === name) return data.channels[i];
  }
  return null;
}

function detail(sourceId) {
  var sid = str(sourceId).trim();
  var ch = findChannel(sid);
  if (!ch) {
    throw new Error("自訂 m3u 電視直播 找不到這個頻道，請刷新列表");
  }
  var logo = /^https?:\/\//i.test(ch.logo) ? ch.logo.replace(/^http:\/\//i, "https://") : "";
  var drama = {
    id: host.dramaId(sidOf(ch.name)),
    source: host.source,
    sourceId: sidOf(ch.name),
    title: ch.name,
    name: ch.name,
    desc: ch.group + " · " + ch.lines.length + " 條線路",
    intro: ch.group + " · " + ch.lines.length + " 條線路",
    cover: logo,
    coverUrl: logo,
    remark: "直播中",
    badge: "直播",
    categoryName: ch.group,
    totalEpisode: ch.lines.length,
    episodeCount: ch.lines.length
  };
  var chapters = ch.lines.map(function (line, index) {
    return {
      id: host.chapterId(sidOf(ch.name), String(index)),
      source: host.source,
      title: "線路 " + (index + 1),
      currentEpisode: index + 1,
      pageUrl: line.url,
      referer: line.referer || "",
      userAgent: line.userAgent || ""
    };
  });
  return { drama: drama, chapters: chapters };
}

function resolveMedia(task) {
  var chapter = (task && task.chapter) || {};
  var streamUrl = str(chapter.pageUrl);
  var referer = str(chapter.referer);
  var userAgent = str(chapter.userAgent);
  // Look the line up in the parsed playlist so the per-line
  // #EXTVLCOPT http-user-agent / http-referrer values reach the
  // player; older chapter objects only carry pageUrl + referer.
  var dramaId = str((task && task.dramaId) || "");
  var prefix = host.source + ":";
  var sid = dramaId.indexOf(prefix) === 0 ? dramaId.slice(prefix.length).trim() : "";
  var cid = str(chapter.id || (task && task.chapterId) || "");
  var pos = cid.lastIndexOf(":");
  var index = Number(pos >= 0 ? cid.slice(pos + 1) : cid);
  if (sid && Number.isFinite(index)) {
    var ch = null;
    try {
      ch = findChannel(sid);
    } catch (e) {
      ch = null;
    }
    if (ch && ch.lines && ch.lines[index]) {
      var line = ch.lines[index];
      if (!/^https?:\/\//i.test(streamUrl)) streamUrl = str(line.url);
      if (!referer) referer = str(line.referer);
      if (!userAgent) userAgent = str(line.userAgent);
    }
  }
  if (!/^https?:\/\//i.test(streamUrl)) {
    throw new Error("自訂 m3u 電視直播 播放信息無效，請刷新詳情");
  }
  var credentials = {
    referer: referer,
    userAgent: userAgent || USER_AGENT,
    omitFetchMetadata: true
  };
  var prepared = host.prepareWebMedia({ url: streamUrl, referer: referer, label: "直播", credentials: credentials }, "自訂 m3u 電視直播");
  // Live HLS must not play from the one-shot playlist snapshot:
  // prepareWebMedia inlines the current playlist text and the stream
  // proxy replays that frozen snapshot on every player poll, so
  // playback stops after the few segments it holds. Dropping the
  // snapshot makes the proxy refetch the live playlist on each poll.
  // (App-side fix for this is also in the works; this keeps current
  // app builds working.)
  prepared.playlist = "";
  prepared.durationMs = 0;
  // Make sure the per-line UA/referer survive to the stream proxy
  // even if prepareWebMedia drops them: some IPTV servers cut the
  // stream after a few seconds when the UA does not match the
  // playlist's #EXTVLCOPT http-user-agent.
  prepared.credentials = credentials;
  if (!prepared.referer) prepared.referer = referer;
  return prepared;
}

module.exports = {
  validCategory: validCategory,
  categories: categories,
  catalogPage: catalogPage,
  search: search,
  detail: detail,
  resolveMedia: resolveMedia
};
