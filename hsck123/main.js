// 黃色倉庫 (hsck123.25img.com) — Hopeapp module for the aggregator
// hsck123.com （黄色仓库， ~250k videos). Research + live verification
// 2026-11-27 (~/workspace/exe-build/module-work/hsck123-research/RESEARCH.md):
// no Cloudflare, no login, no paywall; datacenter IPs reach it fine.
//
// Playback chain (simplest kind): the detail page embeds a hidden
//   <img id="video_img" alt="<cover jpg>" src="<m3u8>">
// The m3u8 is a plain VOD playlist: no token, no signature, no AES key,
// no Referer requirement (all verified live). Stream/cover hosts vary
// per video (t0.97img.com, tNN.cdn2020.com, aliyun.cctv05.com, ...);
// media playback is not gated by manifest hosts, so only the page host
// matters for fetching. resolveMedia re-fetches the detail page and
// extracts the video_img src fresh on every play.
//
// Covers are video stills with mixed aspect ratios (0.74–1.70 sampled)
// and inconsistent subject position — NOT DVD-style right-crop covers,
// so no coverAlign is declared; the app's centre crop is right.
//
// Detail pages carry no tag links and no reliable per-video category
// (the nav "active" item is hardcoded to ycgc on every page — verified
// on a 日本有码 video), so detail tags stay empty rather than guessed.

const SITE = "https://hsck123.25img.com";
const channel = "黃色倉庫";
const PAGE_SIZE = 40;
const SEARCH_KEY = "ndafeoafa"; // fixed string the site's search21() sends

const CATS = [
  { id: "ycgc", name: "國產新片" },
  { id: "gc", name: "國產視頻" },
  { id: "gcjp", name: "國產舊篇" },
  { id: "wz", name: "無碼中文字幕" },
  { id: "yz", name: "有碼中文字幕" },
  { id: "qp", name: "騎兵破解" },
  { id: "rw", name: "日本無碼" },
  { id: "ry", name: "日本有碼" },
  { id: "om", name: "歐美高清" },
  { id: "dm", name: "動漫劇情" },
];

function str(value) {
  return value === undefined || value === null ? "" : String(value);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function truncate(text, max) {
  const s = str(text);
  return s.length > max ? s.slice(0, max) : s;
}

function decodeHtml(text) {
  return str(text)
    .replace(/&#x([0-9a-fA-F]+);/g, (m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function stripTags(html) {
  return decodeHtml(str(html).replace(/<[^>]+>/g, " "));
}

function catEntry(category) {
  const id = str(category);
  for (const entry of CATS) {
    if (entry.id === id) return entry;
  }
  return CATS[0];
}

function validCategory(category) {
  const id = str(category);
  if (id === "") return true;
  for (const entry of CATS) {
    if (entry.id === id) return true;
  }
  return false;
}

function categoryName(category) {
  return catEntry(category).name;
}

function fetchPage(url, what) {
  let response;
  try {
    response = host.fetch({
      url: url,
      method: "GET",
      headers: { Referer: SITE + "/" },
      timeoutMs: 25000,
    });
  } catch (failure) {
    throw new Error(channel + " 連線失敗（" + what + "）：" + str(failure && failure.message));
  }
  const status = response.status || 0;
  if (status < 200 || status >= 300) {
    throw new Error(channel + " 請求失敗（" + what + "）：HTTP " + status);
  }
  return str(response.body);
}

function cardDrama(block, catName) {
  const href = /href="\/view\/\?id=([A-Za-z0-9]+)"/.exec(block);
  if (!href) return null;
  const sourceId = href[1];
  const titleMatch = /title="([^"]+)"/.exec(block);
  const title = titleMatch ? decodeHtml(titleMatch[1]) : "";
  if (!title) return null;
  const coverMatch = /data-original="([^"]+)"/.exec(block);
  const cover = coverMatch ? decodeHtml(coverMatch[1]) : "";
  return {
    id: host.dramaId(sourceId),
    source: host.source,
    sourceId: sourceId,
    title: truncate(title, 512),
    name: truncate(title, 512),
    cover: cover,
    coverUrl: cover,
    categoryName: catName || "",
    remark: "",
  };
}

function cardsFromHtml(html, catName) {
  const items = [];
  const seen = {};
  const blocks = str(html).split(/<div class="stui-vodlist__box">/);
  for (let i = 1; i < blocks.length; i++) {
    const drama = cardDrama(blocks[i], catName);
    if (drama && !seen[drama.sourceId]) {
      seen[drama.sourceId] = true;
      items.push(drama);
    }
  }
  return items;
}

function listResult(html, catName) {
  const items = cardsFromHtml(html, catName);
  return { items: items, hasMore: items.length >= PAGE_SIZE };
}

function videoImg(html) {
  const tag = /<img[^>]*id="video_img"[^>]*>/.exec(str(html));
  if (!tag) return null;
  const alt = /alt="([^"]*)"/.exec(tag[0]);
  const src = /src="([^"]*)"/.exec(tag[0]);
  return {
    cover: alt ? decodeHtml(alt[1]) : "",
    m3u8: src ? decodeHtml(src[1]) : "",
  };
}

function detailTitle(html) {
  const heads = str(html).match(/<h3 class="title">[^<]*<\/h3>/g) || [];
  for (const head of heads) {
    const text = stripTags(head);
    if (text && text !== "目录" && text !== "为你推荐") return text;
  }
  const titleTag = /<title>([^<]*)<\/title>/.exec(str(html));
  if (titleTag) {
    const text = decodeHtml(titleTag[1]);
    const cut = text.indexOf(" - 黄色仓库");
    return cut > 0 ? text.slice(0, cut).trim() : text;
  }
  return "";
}

function checkSourceId(sourceId) {
  const sid = str(sourceId);
  if (!/^[A-Za-z0-9]{4,32}$/.test(sid)) {
    throw new Error(channel + " 條目 ID 無效，請返回列表重新選擇");
  }
  return sid;
}

// —— Extended API (1.0.83): suggestions only. The theme's MacCMS
// suggest endpoint is dead on this domain (404 + image body), so
// suggestions are derived from page-1 search titles. Cache-first
// per query and fail-soft: any error returns [] and never throws.
// Existing flows above are untouched; this only runs when the app
// calls suggestions().

function cacheGet(key) {
  try {
    return host.cacheGet(key);
  } catch (failure) {
    return null;
  }
}

function cacheSet(key, value, ttl) {
  try {
    host.cacheSet(key, value, ttl);
  } catch (failure) {}
}

function suggestions(query) {
  const q = str(query).trim();
  if (!q) return [];
  try {
    const memoKey = "suggest:" + q;
    const memo = cacheGet(memoKey);
    if (Array.isArray(memo)) return memo;
    const url = SITE + "/?search2=" + SEARCH_KEY + "&search=" + encodeURIComponent(q) + "&p=1";
    const html = fetchPage(url, "搜尋建議");
    const items = cardsFromHtml(html, "");
    const out = [];
    const seen = {};
    for (const item of items) {
      const title = str(item.title).trim();
      if (title && !seen[title] && out.length < 10) {
        seen[title] = true;
        out.push(title);
      }
    }
    cacheSet(memoKey, out, 5 * 60 * 1000);
    return out;
  } catch (failure) {
    return [];
  }
}

module.exports = {
  validCategory,

  categories() {
    return CATS.map((entry) => ({ id: entry.id, name: entry.name }));
  },

  categoryName,

  catalogPage(page, category) {
    if (!validCategory(category)) {
      throw new Error(channel + " 沒有這個分類");
    }
    const entry = catEntry(category);
    const url = SITE + "/?type=" + entry.id + "&p=" + (page <= 1 ? 1 : page);
    return listResult(fetchPage(url, "讀取列表"), entry.name);
  },

  search(page, query) {
    const q = str(query).trim();
    if (!q) return { items: [], hasMore: false };
    const url = SITE + "/?search2=" + SEARCH_KEY + "&search=" + encodeURIComponent(q) +
      "&p=" + (page <= 1 ? 1 : page);
    return listResult(fetchPage(url, "搜尋"), "");
  },

  detail(sourceId) {
    const sid = checkSourceId(sourceId);
    const pageUrl = SITE + "/view/?id=" + sid;
    const html = fetchPage(pageUrl, "讀取詳情頁");
    const img = videoImg(html);
    if (!img || !img.m3u8) {
      throw new Error(channel + " 找不到這一部影片（可能已下架）");
    }
    const title = detailTitle(html);
    if (!title) throw new Error(channel + " 找不到這一部影片");
    const dateMatch = /时间：\s*([\d-]+)/.exec(html);
    const drama = {
      id: host.dramaId(sid),
      source: host.source,
      sourceId: sid,
      title: truncate(title, 512),
      name: truncate(title, 512),
      cover: img.cover,
      coverUrl: img.cover,
      // No tag links and no reliable per-video category on the detail
      // page (nav "active" is hardcoded) — leave empty, don't guess.
      tags: [],
      categoryName: "",
      onlineDate: dateMatch ? dateMatch[1] : "",
      totalEpisode: 1,
    };
    const chapters = [
      {
        id: host.chapterId(sid, "1"),
        source: host.source,
        title: "1",
        currentEpisode: 1,
        pageUrl: pageUrl,
        vip: false,
      },
    ];
    return { drama: drama, chapters: chapters };
  },

  resolveMedia(task) {
    const chapter = task && isRecord(task.chapter) ? task.chapter : {};
    let pageUrl = str(chapter.pageUrl);
    if (!pageUrl) {
      const parts = str(chapter.id).split(":");
      const sid = parts.length >= 2 ? parts[1] : "";
      if (sid && /^[A-Za-z0-9]{4,32}$/.test(sid)) {
        pageUrl = SITE + "/view/?id=" + sid;
      }
    }
    if (!pageUrl) {
      throw new Error(channel + " 播放資訊無效，請返回詳情重新進入");
    }
    const img = videoImg(fetchPage(pageUrl, "讀取詳情頁"));
    if (!img || !img.m3u8) {
      throw new Error(channel + " 取流失敗：詳情頁搵唔到串流地址（網站可能改咗版）");
    }
    return host.finishMedia({ url: img.m3u8, referer: pageUrl });
  },

  suggestions,
};
