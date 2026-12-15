var BASE = "https://duanjujui.com";
var UA = "Mozilla/5.0 (Linux; Android 14; 22127RK46C/Pixel5) Chrome/120 Mobile";
var CATEGORIES = [
  { id: "new", name: "最新" },
  { id: "duan-ju", name: "真人剧" },
  { id: "AIman-ju", name: "AI 漫剧" }
];

function clean(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function abs(value) {
  var url = String(value || "").trim();
  if (!url) {
    return "";
  }
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  if (url.indexOf("//") === 0) {
    return "https:" + url;
  }
  return BASE + (url.charAt(0) === "/" ? url : "/" + url);
}

function fetchPage(url) {
  var res = host.fetch({
    url: url,
    headers: {
      "User-Agent": UA,
      "Referer": url,
      "Accept-Language": "zh-CN,zh;q=0.9"
    },
    timeoutMs: 15000,
    limit: 4 * 1024 * 1024,
    acceptStatus: [400, 403, 404, 500]
  });
  if (res.status < 200 || res.status >= 300 || !res.body) {
    throw new Error("短剧剧站点返回 HTTP " + res.status);
  }
  return { body: String(res.body), url: res.url || url };
}

function walk(node, visit) {
  if (!node) {
    return;
  }
  visit(node);
  var children = node.children || [];
  for (var i = 0; i < children.length; i++) {
    walk(children[i], visit);
  }
}

function collect(root, predicate) {
  var items = [];
  walk(root, function (node) {
    if (node && node.tag && predicate(node)) {
      items.push(node);
    }
  });
  return items;
}

function first(root, predicate) {
  var found = null;
  walk(root, function (node) {
    if (!found && node && node.tag && predicate(node)) {
      found = node;
    }
  });
  return found;
}

function hasClass(node, name) {
  var value = node && node.attrs ? String(node.attrs.class || "") : "";
  return (" " + value + " ").indexOf(" " + name + " ") >= 0;
}

function attr(node, name) {
  return node && node.attrs ? String(node.attrs[name] || "") : "";
}

function text(node) {
  if (!node) {
    return "";
  }
  var out = node.tag ? "" : String(node.text || "");
  var children = node.children || [];
  for (var i = 0; i < children.length; i++) {
    out += text(children[i]);
  }
  return out;
}

function parseCards(html) {
  var root = host.parseHtml(html);
  var anchors = collect(root, function (node) {
    return node.tag === "a" && hasClass(node, "dj-card");
  });
  var items = [];
  var seen = {};
  for (var i = 0; i < anchors.length; i++) {
    var anchor = anchors[i];
    var href = attr(anchor, "href");
    if (href.indexOf("/juchang/") < 0) {
      continue;
    }
    var slug = href.replace(/\/+$/, "").split("/").pop();
    if (!slug || seen[slug]) {
      continue;
    }
    var titleNode = first(anchor, function (node) {
      return hasClass(node, "dj-card-title");
    });
    var image = first(anchor, function (node) {
      return node.tag === "img";
    });
    var title = clean(text(titleNode)) || clean(attr(image, "alt"));
    if (!title) {
      continue;
    }
    var cover = image ? abs(attr(image, "data-src") || attr(image, "src")) : "";
    var remarkNode = first(anchor, function (node) {
      return hasClass(node, "dj-card-sub");
    });
    var remark = clean(text(remarkNode));
    seen[slug] = true;
    items.push({
      id: host.dramaId(slug),
      source: host.source,
      sourceId: slug,
      title: title,
      name: title,
      cover: cover,
      desc: remark,
      intro: remark,
      remark: remark
    });
  }
  return items;
}

function validCategory(category) {
  for (var i = 0; i < CATEGORIES.length; i++) {
    if (CATEGORIES[i].id === category) {
      return true;
    }
  }
  return category === "" || category === "home";
}

function categories() {
  return CATEGORIES.slice();
}

function catalogPage(page, category) {
  var current = page > 0 ? Math.floor(page) : 1;
  var cat = String(category || "new");
  if (!validCategory(cat)) {
    throw new Error("短剧剧没有分类 " + category);
  }
  var url;
  if (cat === "new" || cat === "home" || cat === "") {
    url = BASE + "/label/new" + (current > 1 ? "/page/" + current : "");
  } else {
    url = BASE + "/vodtype/" + encodeURIComponent(cat) + (current > 1 ? "-" + current : "");
  }
  var result = fetchPage(url);
  var items = parseCards(result.body);
  return { items: items, page: current, hasMore: items.length >= 18 };
}

function search(page, query) {
  var keyword = clean(query);
  if (!keyword) {
    return { items: [], page: 1, hasMore: false };
  }
  var current = page > 0 ? Math.floor(page) : 1;
  var url = BASE + "/vodsearch/" + encodeURIComponent(keyword) + "-------------";
  if (current > 1) {
    url += "/page/" + current;
  }
  var result = fetchPage(url);
  var items = parseCards(result.body);
  return { items: items, page: current, hasMore: items.length >= 18 };
}

function extractPlay(html) {
  var match = /window\.DJ_PLAY\s*=\s*(\{[\s\S]*?\});/.exec(html);
  if (!match) {
    return null;
  }
  try {
    return JSON.parse(match[1]);
  } catch (error) {
    return null;
  }
}

function chapterKey(chapter) {
  var id = chapter && chapter.id ? String(chapter.id) : "";
  var parts = id.split(":");
  return parts.length >= 3 ? parts.slice(2).join(":") : id;
}

function detail(sourceId) {
  var slug = String(sourceId || "").replace(/\/+$/, "").split("/").pop();
  if (!slug) {
    throw new Error("短剧剧缺少短剧 id");
  }
  var pageUrl = BASE + "/juchang/" + encodeURIComponent(slug);
  var html = fetchPage(pageUrl).body;
  var play = extractPlay(html);
  if (!play) {
    throw new Error("短剧剧播放数据解析失败");
  }
  var title = clean(play.vod_name) || slug;
  var cover = play.pic ? abs(play.pic) : "";
  var desc = clean(play.intro) || clean(play.blurb);
  var tags = [];
  if (play.tags && play.tags.length) {
    for (var t = 0; t < play.tags.length; t++) {
      var tag = clean(play.tags[t]);
      if (tag) {
        tags.push(tag);
      }
    }
  }
  var remark = clean(play.ep_label) || clean(play.end_label);
  var playback = play.playback_lines || [];
  var bestLine = -1;
  var bestCount = 0;
  for (var li = 0; li < playback.length; li++) {
    var count = playback[li] && playback[li].episodes ? playback[li].episodes.length : 0;
    if (count > bestCount) {
      bestCount = count;
      bestLine = li;
    }
  }
  var chapters = [];
  var episodeSource = bestLine >= 0 && playback[bestLine] ? playback[bestLine].episodes || [] : play.episodes || [];
  var lineIndex = bestLine >= 0 ? bestLine : 0;
  for (var i = 0; i < episodeSource.length; i++) {
    var episode = episodeSource[i] || {};
    if (!episode.url) {
      continue;
    }
    var number = chapters.length + 1;
    chapters.push({
      id: host.chapterId(slug, lineIndex + "|" + i),
      source: host.source,
      title: clean(episode.name) || ("第" + number + "集"),
      currentEpisode: number,
      pageUrl: pageUrl,
      referer: pageUrl
    });
  }
  if (!chapters.length) {
    throw new Error("短剧剧没有可播放的集数");
  }
  return {
    drama: {
      id: host.dramaId(slug),
      source: host.source,
      sourceId: slug,
      title: title,
      name: title,
      cover: cover,
      desc: desc,
      intro: desc,
      tags: tags,
      totalEpisode: chapters.length,
      episodeCount: chapters.length,
      remark: remark
    },
    chapters: chapters
  };
}

function resolveMedia(task) {
  var chapter = (task && task.chapter) || {};
  var idParts = String(chapter.id || "").split(":");
  var slug = idParts.length >= 2 ? idParts[1] : "";
  if (!slug && chapter.pageUrl) {
    var pageMatch = /\/juchang\/([^/?#]+)/.exec(String(chapter.pageUrl));
    slug = pageMatch ? decodeURIComponent(pageMatch[1]) : "";
  }
  if (!slug) {
    throw new Error("短剧剧缺少播放参数");
  }
  var key = chapterKey(chapter);
  var keyParts = key.split("|");
  var lineIndex = parseInt(keyParts[0], 10);
  var episodeIndex = parseInt(keyParts[1], 10);
  if (!isFinite(lineIndex) || lineIndex < 0) {
    lineIndex = 0;
  }
  if (!isFinite(episodeIndex) || episodeIndex < 0) {
    episodeIndex = 0;
  }
  var pageUrl = BASE + "/juchang/" + encodeURIComponent(slug);
  var html = fetchPage(pageUrl).body;
  var play = extractPlay(html);
  if (!play) {
    throw new Error("短剧剧播放数据解析失败");
  }
  var target = "";
  var playback = play.playback_lines || [];
  if (playback[lineIndex] && playback[lineIndex].episodes && playback[lineIndex].episodes[episodeIndex]) {
    target = clean(playback[lineIndex].episodes[episodeIndex].url);
  }
  if (!target) {
    for (var li = 0; li < playback.length && !target; li++) {
      var episodes = playback[li].episodes || [];
      for (var ei = 0; ei < episodes.length; ei++) {
        if (episodes[ei] && episodes[ei].url) {
          target = clean(episodes[ei].url);
          break;
        }
      }
    }
  }
  if (!target) {
    var extras = play.episodes || [];
    for (var i = 0; i < extras.length; i++) {
      if (extras[i] && extras[i].url) {
        target = clean(extras[i].url);
        break;
      }
    }
  }
  if (!target) {
    throw new Error("短剧剧没有找到播放地址");
  }
  var url = abs(target);
  return {
    url: url,
    referer: pageUrl,
    credentials: {
      userAgent: UA,
      referer: pageUrl
    }
  };
}

module.exports = {
  validCategory: validCategory,
  categories: categories,
  catalogPage: catalogPage,
  search: search,
  detail: detail,
  resolveMedia: resolveMedia
};
