"use strict";
function paintCover(canvas, v) {
  const c = canvas.getContext("2d");
  if (!c) return;
  const W = 256,
    H = 144;
  c.clearRect(0, 0, W, H);
  const palettes = {
    tape: ["#303258", "#b4b9ef", "#dac7ff"],
    gate: ["#d6d1f1", "#6d67b4", "#514ca0"],
    chip: ["#313f69", "#9cb4e7", "#d9caff"],
    stack: ["#ddd4f4", "#7762a0", "#33386b"],
  };
  const [bg, mid, fg] = palettes[v.art];
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.lineWidth = 0.55;
  c.strokeStyle = mid;
  c.globalAlpha = 0.34;
  for (let x = 0; x < W; x += 20) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, H);
    c.stroke();
  }
  for (let y = 0; y < H; y += 20) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
  }
  c.globalAlpha = 1;
  c.strokeStyle = mid;
  c.fillStyle = mid;
  if (v.art === "tape") {
    for (let i = 0; i < 18; i++) {
      let x = i * 14 + 8,
        y = 78 + Math.sin(i * 0.41) * 20 + Math.sin(i * 2.1) * 10 - i * 1.8;
      c.fillStyle = i % 3 ? mid : fg;
      c.fillRect(x, y - 11, 2, 35);
      c.fillRect(x - 3, y - 2, 8, 15 + (i % 4) * 3);
    }
  }
  if (v.art === "gate") {
    c.fillStyle = mid;
    c.beginPath();
    c.moveTo(35, 50);
    c.lineTo(128, 12);
    c.lineTo(220, 50);
    c.closePath();
    c.fill();
    c.fillStyle = bg;
    c.beginPath();
    c.moveTo(58, 46);
    c.lineTo(128, 20);
    c.lineTo(196, 46);
    c.closePath();
    c.fill();
    c.fillStyle = mid;
    for (let i = 0; i < 6; i++) {
      let x = 52 + i * 28;
      c.fillRect(x, 56, 12, 54);
      c.fillRect(x - 2, 53, 16, 3);
      c.fillRect(x - 2, 110, 16, 3);
    }
    c.fillRect(41, 117, 173, 5);
    c.fillRect(33, 126, 190, 4);
  }
  if (v.art === "chip") {
    c.save();
    c.translate(130, 72);
    c.rotate(-0.22);
    for (let n = 0; n < 6; n++) {
      c.strokeStyle = n % 2 ? fg : mid;
      c.lineWidth = 1.5;
      c.strokeRect(-46 + n * 4, -38 + n * 4, 92 - n * 8, 76 - n * 8);
    }
    for (let i = -32; i < 35; i += 8) {
      c.beginPath();
      c.moveTo(-49, i);
      c.lineTo(-68, i);
      c.lineTo(-80, i + 12);
      c.lineTo(-130, i + 12);
      c.moveTo(49, i);
      c.lineTo(68, i);
      c.lineTo(82, i - 15);
      c.lineTo(135, i - 15);
      c.stroke();
    }
    c.fillStyle = fg;
    c.font = "bold 24px monospace";
    c.fillText("AI", -13, 9);
    c.restore();
  }
  if (v.art === "stack") {
    for (let j = 0; j < 3; j++) {
      let x = 60 + j * 62;
      for (let i = 0; i < 3 + j * 2; i++) {
        c.fillStyle = bg;
        c.beginPath();
        c.ellipse(x, 107 - i * 8, 32, 11, -0.12, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = fg;
        c.lineWidth = 2;
        c.stroke();
      }
    }
  }
}
const topicNames = {
  stocks: "주식",
  interest_rate: "금리",
  technology: "기술주",
  dividends: "배당",
  etf: "ETF",
  crypto: "가상자산",
  fx: "외환",
  policy: "정책",
  macro: "거시경제",
  commodities: "원자재",
  real_estate: "부동산",
  bonds: "채권",
};
const issues = [
  ["FOMC", /FOMC|연방공개시장위원회/i],
  ["엔비디아", /엔비디아|NVIDIA|\bNVDA\b/i],
  ["비트코인", /비트코인|bitcoin|\bBTC\b/i],
  ["한국은행", /한국은행|금통위/],
  ["반도체", /반도체|메모리칩/],
  ["환율", /환율|원달러|원·달러/],
  ["배당", /배당|분배금/],
  ["코스피", /코스피|KOSPI/i],
  ["물가", /소비자물가|\bCPI\b/i],
];
const colors = [
  ["#404779", "#e5e3ff"],
  ["#494079", "#e8e1ff"],
  ["#dbc8fa", "#594082"],
  ["#5a547d", "#e4def6"],
  ["#dbe7fb", "#304f85"],
  ["#e6def7", "#4d4272"],
];
const DAY = 86400000;
const koreanDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const koreanTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const shortDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "2-digit",
  day: "2-digit",
});
const state = {
  page: "briefing",
  topic: "",
  channel: "",
  query: "",
  sort: "desc",
  limit: 4,
};
let channels = [],
  videos = [],
  topics = [],
  channelById = new Map(),
  focus = null;
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const label = (t) => topicNames[t] || t;
const videoUrl = (id) =>
  "https://www.youtube.com/watch?v=" + encodeURIComponent(id);
function pairFor(rows, predicate) {
  const first = rows.find(predicate);
  if (!first) return null;
  const other = rows.find((v) => v.channel !== first.channel && predicate(v));
  return other ? [first, other] : null;
}
function chooseFocus(rows, asOf) {
  const recent = rows.filter((v) => v.time >= asOf - 7 * DAY && v.time <= asOf);
  const specific = issues.map(([name, pattern]) => [
    name,
    pairFor(recent, (v) => pattern.test(v.title)),
  ]);
  const broad = topics
    .filter((t) => t !== "macro")
    .map((t) => [label(t), pairFor(recent, (v) => v.tags.includes(t))]);
  for (const pool of [specific, broad]) {
    const ranked = pool
      .filter(([, pair]) => pair)
      .sort(
        (a, b) => b[1][1].time - a[1][1].time || b[1][0].time - a[1][0].time,
      );
    if (ranked.length) return { name: ranked[0][0], videos: ranked[0][1] };
  }
  return null;
}
function readData(data) {
  if (!Array.isArray(data.channels) || !Array.isArray(data.videos))
    throw Error("Invalid dashboard data");
  channels = data.channels
    .filter((c) => c.channel_id)
    .map((c, index) => ({
      id: String(c.channel_id),
      name: c.display_name || c.handle || "채널",
      desc: c.description || label(c.category_primary || "macro"),
      initials:
        c.short_name ||
        Array.from(c.display_name || "채널")
          .slice(0, 2)
          .join(""),
      colors: colors[index % colors.length],
    }));
  channelById = new Map(channels.map((c) => [c.id, c]));
  videos = data.videos
    .filter(
      (v) =>
        /^[\w-]{11}$/.test(v.video_id) &&
        channelById.has(v.channel_id) &&
        Number.isFinite(Date.parse(v.published_at)),
    )
    .map((v) => ({
      id: v.video_id,
      channel: v.channel_id,
      title: v.title || "제목 없음",
      description: String(v.description || "").trim(),
      time: Date.parse(v.published_at),
      tags: [...new Set(v.topics || [])],
    }))
    .sort((a, b) => b.time - a.time);
  topics = [...new Set(videos.flatMap((v) => v.tags))];
  const ts = Date.parse(data.generated_at);
  focus = chooseFocus(videos, Number.isFinite(ts) ? ts : Date.now());
  $("updated").textContent = Number.isFinite(ts)
    ? koreanDate.format(ts) + " " + koreanTime.format(ts) + " KST 수집"
    : "수집 시각 미상";
  if (Number.isFinite(ts)) $("updated").dateTime = new Date(ts).toISOString();
}
function tag(t) {
  const cls =
    t === "interest_rate" || t === "dividends"
      ? "rate"
      : t === "technology"
        ? "tech"
        : "";
  return '<span class="tag ' + cls + '">' + esc(label(t)) + "</span>";
}
function avatar(c) {
  return (
    '<span aria-hidden="true" class="avatar" style="background:' +
    c.colors[0] +
    ";color:" +
    c.colors[1] +
    '">' +
    esc(c.initials) +
    "</span>"
  );
}
function renderChannels() {
  $("channelCount").textContent = channels.length;
  $("channelsShort").innerHTML = channels
    .map(
      (c) =>
        '<button class="chrow" data-channel="' +
        esc(c.id) +
        '">' +
        avatar(c) +
        '<span><b class="chname">' +
        esc(c.name) +
        '</b><span class="chdesc">' +
        esc(c.desc) +
        '</span></span><span class="chev" aria-hidden="true"></span></button>',
    )
    .join("");
  $("directory").innerHTML = channels
    .map(
      (c) =>
        '<article class="card"><div class="dir-head">' +
        avatar(c) +
        "<div><h2>" +
        esc(c.name) +
        '</h2><span class="note">' +
        esc(c.desc) +
        "</span></div></div><p>수집 영상 " +
        videos.filter((v) => v.channel === c.id).length +
        '편</p><div class="dir-actions"><button data-channel="' +
        esc(c.id) +
        '">영상 모아보기</button><a target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/channel/' +
        encodeURIComponent(c.id) +
        '">YouTube 채널</a></div></article>',
    )
    .join("");
}
function renderBriefing() {
  $("issueTitle").innerHTML = focus
    ? esc(focus.name) + ",<br>두 채널의 시선"
    : "핀플루언서 브리핑";
  $("issueDescription").textContent = focus
    ? focus.videos.map((v) => channelById.get(v.channel).name).join(" · ")
    : "같은 주제의 영상이 두 채널에서 모이면 비교할 수 있습니다.";
  $("compare").hidden = !focus;
  const counts = topics
    .map((t) => [t, videos.filter((v) => v.tags.includes(t)).length])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  $("bars").innerHTML = counts
    .map(
      ([t, n]) =>
        '<button class="bar-row" data-topic="' +
        esc(t) +
        '" aria-label="' +
        esc(label(t)) +
        " 영상 " +
        n +
        '편 보기"><span>' +
        esc(label(t)) +
        '</span><span class="bar-track"><i style="width:' +
        (n / counts[0][1]) * 100 +
        '%"></i></span><span class="bar-n">' +
        n +
        "편</span></button>",
    )
    .join("");
  $("chartNote").textContent =
    "수집 영상 " + videos.length + "편 기준 · 상위 5개 주제 · 중복 집계";
}
function descriptionExcerpt(video) {
  const lines = video.description
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length >= 20 &&
        !/(https?:|www\.|URL|구독|협업|강연|신청|멤버십|후원|광고|특강|모집|무단|투자자문|사칭|이벤트|문의|^#|^@)/i.test(
          line,
        ),
    );
  const text = lines[0] || "";
  if (!text) return "";
  const excerpt = text.length > 150 ? text.slice(0, 150) + "…" : text;
  return (
    '<p class="description-excerpt"><span>영상 설명 발췌</span>' +
    esc(excerpt) +
    "</p>"
  );
}
function renderCompare() {
  if (!focus) return;
  $("dTitle").textContent = focus.name + ", 두 채널의 시선";
  $("comp").innerHTML = focus.videos
    .map(
      (v) =>
        '<article class="compcard"><div class="meta">' +
        esc(channelById.get(v.channel).name) +
        " · " +
        shortDate.format(v.time) +
        "</div><h3>" +
        esc(v.title) +
        '</h3><div class="vidtags">' +
        v.tags.map(tag).join("") +
        "</div>" +
        descriptionExcerpt(v) +
        '<a target="_blank" rel="noopener noreferrer" href="' +
        videoUrl(v.id) +
        '"><span class="play" aria-hidden="true"></span>원본 영상 보기</a></article>',
    )
    .join("");
  $("dialog").showModal();
}
function rowHtml(v) {
  const c = channelById.get(v.channel);
  return (
    '<a class="video" href="' +
    videoUrl(v.id) +
    '" target="_blank" rel="noopener noreferrer" aria-label="' +
    esc(v.title + " · " + c.name + " · YouTube 새 창") +
    '"><span class="cover" aria-hidden="true"><canvas width="256" height="144"></canvas></span><div><div class="meta"><span>' +
    esc(c.name) +
    '</span><span class="bullet" aria-hidden="true">·</span><time datetime="' +
    new Date(v.time).toISOString() +
    '" title="' +
    koreanDate.format(v.time) +
    '">' +
    shortDate.format(v.time) +
    '</time></div><h3 class="vidtitle">' +
    esc(v.title) +
    '</h3><div class="vidtags">' +
    v.tags.map(tag).join("") +
    '</div></div><span class="play" aria-hidden="true"></span></a>'
  );
}
function renderFeed() {
  const q = state.query.trim().toLocaleLowerCase("ko");
  const rows = videos.filter(
    (v) =>
      (!state.channel || state.channel === v.channel) &&
      (!state.topic || v.tags.includes(state.topic)) &&
      [v.title, channelById.get(v.channel).name, ...v.tags.map(label)]
        .join(" ")
        .toLocaleLowerCase("ko")
        .includes(q),
  );
  if (state.sort === "asc") rows.reverse();
  const visible = rows.slice(0, state.limit);
  $("count").textContent = rows.length;
  $("chips").innerHTML = ["", ...topics]
    .map(
      (t) =>
        '<button class="chip" data-topic="' +
        esc(t) +
        '" aria-pressed="' +
        (state.topic === t) +
        '">' +
        esc(t ? label(t) : "전체") +
        "</button>",
    )
    .join("");
  $("activefilters").innerHTML =
    (state.channel
      ? '<button class="clear" data-clear="channel">' +
        esc(channelById.get(state.channel)?.name) +
        " ×</button>"
      : "") +
    (q
      ? '<button class="clear" data-clear="query">검색 ‘' +
        esc(state.query) +
        "’ ×</button>"
      : "");
  $("list").innerHTML = visible.length
    ? visible.map(rowHtml).join("")
    : '<div class="empty"><h3>표시할 영상이 없습니다</h3><p>검색어나 선택한 필터를 확인해 주세요.</p><button class="clear" data-clear="all">필터 초기화</button></div>';
  $("list")
    .querySelectorAll("canvas")
    .forEach((canvas, i) => {
      const tags = visible[i].tags;
      const art = tags.includes("technology")
        ? "chip"
        : tags.includes("dividends") || tags.includes("etf")
          ? "stack"
          : tags.includes("interest_rate") || tags.includes("policy")
            ? "gate"
            : "tape";
      paintCover(canvas, { art });
    });
  $("more").hidden = rows.length <= state.limit;
}
function render() {
  const home = state.page === "briefing",
    directory = state.page === "channels";
  document.querySelectorAll("[data-page]").forEach((b) => {
    if (b.dataset.page === state.page) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("brief").hidden = !home;
  $("sidebar").hidden = !home;
  $("contentgrid").hidden = directory;
  $("contentgrid").style.display = home ? "" : "block";
  $("directory").hidden = !directory;
  $("feed").classList.toggle("fullfeed", !home);
  $("pageTitle").textContent = home
    ? "핀플루언서 브리핑"
    : directory
      ? "핀플루언서 채널"
      : "영상 피드";
  $("feedTitle").textContent = home ? "최신 영상" : "영상 목록";
  $("subtitle").hidden = home;
  $("subtitle").textContent = directory
    ? "금융 콘텐츠를 수집하는 " + channels.length + "개 채널"
    : "채널과 주제로 찾아보는 금융 영상";
  $("search").value = state.query;
  $("sort").value = state.sort;
  renderFeed();
}
function applyRoute() {
  const url = new URL(location.href),
    hash = url.hash.slice(1),
    id = url.searchParams.get("channel_id");
  state.page = channelById.has(id)
    ? "videos"
    : hash === "channels"
      ? "channels"
      : hash === "videos"
        ? "videos"
        : "briefing";
  state.channel = channelById.has(id) ? id : "";
  state.query = url.searchParams.get("q") || "";
  state.topic = url.searchParams.get("topic") || "";
  state.sort = "desc";
  state.limit = state.page === "videos" ? 12 : 4;
  render();
  if (hash === "topicSentimentSection") $("bars").scrollIntoView();
}
function navigate(page, filters = {}, replace = false) {
  const url = new URL(location.href);
  url.hash = page;
  for (const key of ["channel_id", "q", "topic", "popup"])
    url.searchParams.delete(key);
  for (const [key, value] of Object.entries(filters))
    if (value) url.searchParams.set(key, value);
  if (url.href !== location.href)
    history[replace ? "replaceState" : "pushState"](null, "", url);
  applyRoute();
}
function filters() {
  return { channel_id: state.channel, q: state.query, topic: state.topic };
}
document.addEventListener("click", (event) => {
  const b = event.target.closest("button");
  if (!b) return;
  if ("page" in b.dataset) {
    navigate(b.dataset.page);
    window.scrollTo(0, 0);
  }
  if ("channel" in b.dataset) {
    navigate("videos", { channel_id: b.dataset.channel });
    window.scrollTo(0, 0);
  }
  if ("topic" in b.dataset) {
    const next = state.topic === b.dataset.topic ? "" : b.dataset.topic;
    navigate(state.page, { ...filters(), topic: next }, true);
    if (b.classList.contains("bar-row")) $("feed").scrollIntoView();
  }
  if (b.dataset.clear) {
    const values = filters();
    if (b.dataset.clear === "channel") values.channel_id = "";
    if (b.dataset.clear === "query") values.q = "";
    navigate(state.page, b.dataset.clear === "all" ? {} : values, true);
  }
});
document.querySelector(".brand").addEventListener("click", (e) => {
  e.preventDefault();
  navigate("briefing");
  window.scrollTo(0, 0);
});
$("allChannels").onclick = () => {
  navigate("channels");
  window.scrollTo(0, 0);
};
$("compare").onclick = renderCompare;
$("close").onclick = () => $("dialog").close();
$("dialog").onclick = (e) => {
  if (e.target !== e.currentTarget) return;
  const r = e.currentTarget.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    e.currentTarget.close();
};
$("sort").onchange = (e) => {
  state.sort = e.target.value;
  renderFeed();
};
$("more").onclick = () => {
  state.limit += state.page === "videos" ? 12 : 4;
  renderFeed();
};
function search() {
  navigate("videos", { ...filters(), q: $("search").value }, true);
}
$("searchForm").onsubmit = (e) => {
  e.preventDefault();
  search();
};
$("search").oninput = search;
document.addEventListener("keydown", (e) => {
  if (
    e.key === "/" &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) &&
    !$("dialog").open
  ) {
    e.preventDefault();
    $("search").focus();
  }
});
window.addEventListener("popstate", applyRoute);
async function load() {
  try {
    const response = await fetch("./data/latest.json", { cache: "no-store" });
    if (!response.ok) throw Error("HTTP " + response.status);
    readData(await response.json());
    renderBriefing();
    renderChannels();
    applyRoute();
    $("status").hidden = true;
  } catch (error) {
    $("status").hidden = false;
    $("status").innerHTML =
      '수집 데이터를 불러오지 못했습니다. <button class="clear" id="retry">다시 시도</button>';
    $("retry").onclick = load;
    $("brief").hidden = true;
    $("contentgrid").hidden = true;
    $("directory").hidden = true;
  }
}
load();
