#!/usr/bin/env python3
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
import re

import feedparser
import requests

ROOT = Path(__file__).resolve().parents[1]
SEED_PATH = ROOT / "sample_seed_channels.json"
OUT_PATH = ROOT / "docs" / "data" / "latest.json"

TOPIC_RULES = {
    "stocks": [r"주식", r"증시", r"코스피", r"코스닥", r"s&p", r"나스닥", r"다우", r"삼성전자"],
    "commodities": [r"원자재", r"(?<![가-힣])금(?:값|가격|시세|선물|현물|\b)", r"(?<![가-힣])은(?:값|가격|시세|선물|현물)", r"구리", r"유가", r"wti", r"브렌트"],
    "technology": [r"기술주", r"반도체", r"엔비디아", r"하이닉스", r"인공지능", r"(?<![a-z])ai(?![a-z])", r"소프트웨어"],
    "dividends": [r"배당", r"분배금", r"커버드콜"],
    "crypto": [r"비트코인", r"이더리움", r"코인", r"암호화폐", r"btc", r"eth"],
    "etf": [r"etf"],
    "fx": [r"환율", r"달러", r"원화", r"엔화", r"외환", r"fx"],
    "interest_rate": [r"금리", r"기준금리", r"fed", r"fomc", r"연준"],
    "macro": [r"경기", r"거시", r"침체", r"성장률", r"cpi", r"pce", r"실업"],
    "policy": [r"정책", r"재정", r"관세", r"규제", r"법안"],
    "real_estate": [r"부동산", r"아파트", r"전세", r"매매", r"청약"],
    "bonds": [r"채권", r"국채", r"회사채", r"채권금리"],
}


def _handle_url(handle: str) -> str:
    h = handle or ""
    if not h.startswith("@"):
        h = f"@{h}"
    return f"https://www.youtube.com/{h}"


def resolve_channel_meta(handle: str) -> tuple[str | None, str | None]:
    """Return (channel_id, avatar_url) from handle page/oEmbed when possible."""
    if not handle:
        return None, None

    url = _handle_url(handle)

    # 1) oEmbed is often the most reliable on CI
    try:
        r = requests.get(
            "https://www.youtube.com/oembed",
            params={"url": url, "format": "json"},
            timeout=15,
            headers={"User-Agent": "Mozilla/5.0"},
        )
        if r.ok:
            j = r.json()
            author_url = str(j.get("author_url") or "")
            m = re.search(r"/channel/(UC[\w-]{20,})", author_url)
            cid = m.group(1) if m else None
            avatar = j.get("thumbnail_url")
            if cid:
                return cid, avatar
    except Exception:
        pass

    # 2) Handle page fallback
    try:
        r = requests.get(url, timeout=15, headers={"User-Agent": "Mozilla/5.0"})
        if not r.ok:
            return None, None
        text = r.text
        m = re.search(r'"channelId"\s*:\s*"(UC[\w-]{20,})"', text)
        cid = m.group(1) if m else None
        img = re.search(r'<meta[^>]+property="og:image"[^>]+content="([^"]+)"', text)
        avatar = img.group(1) if img else None
        return cid, avatar
    except Exception:
        return None, None


def infer_topics(title: str) -> list[str]:
    text = (title or "").lower()
    out: list[str] = []
    for topic, patterns in TOPIC_RULES.items():
        if any(re.search(p, text, flags=re.IGNORECASE) for p in patterns):
            out.append(topic)
    return out or ["macro"]


def parse_feed(channel_id: str) -> list[dict]:
    url = f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
    response = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=20)
    response.raise_for_status()
    feed = feedparser.parse(response.content)
    if not feed.entries:
        raise ValueError(f"No video entries for {channel_id}")

    rows: list[dict] = []

    for e in feed.entries[:12]:
        video_id = getattr(e, "yt_videoid", None) or (e.get("id", "").split(":")[-1] if e.get("id") else None)
        if not video_id:
            continue

        title = e.get("title", "")
        link = e.get("link") or f"https://www.youtube.com/watch?v={video_id}"
        published = e.get("published") or e.get("updated")
        thumb = None
        media_thumbnail = e.get("media_thumbnail") or []
        if media_thumbnail:
            thumb = media_thumbnail[0].get("url")

        if not re.fullmatch(r"[\w-]{11}", video_id, flags=re.ASCII) or not title or not published:
            continue

        topics = infer_topics(title)
        topic_stances = [{"topic": t, "stance": "neutral"} for t in topics]

        author = e.get("author") or e.get("yt_channelname") or None
        rows.append(
            {
                "video_id": video_id,
                "title": title,
                "description": str(e.get("summary") or e.get("media_description") or "")[:1000],
                "source_url": link,
                "thumbnail_url": thumb,
                "published_at": published,
                "channel_name": author,
                "topics": topics,
                "topic_stances": topic_stances,
            }
        )
    if not rows:
        raise ValueError(f"No usable video entries for {channel_id}")
    return rows


def main() -> None:
    if not SEED_PATH.exists():
        raise SystemExit(f"seed file not found: {SEED_PATH}")

    seeds = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    channels: list[dict] = []
    videos: list[dict] = []

    previous = json.loads(OUT_PATH.read_text(encoding="utf-8")) if OUT_PATH.is_file() else {}
    previous_rows = {}
    for row in previous.get("videos", []):
        previous_rows.setdefault(row.get("channel_id"), []).append(row)
    refreshed = 0

    for s in seeds:
        if not s.get("active", True):
            continue
        handle = s.get("handle")
        cid = s.get("channel_id")
        avatar = s.get("channel_avatar_url")
        if not cid and handle:
            rcid, ravatar = resolve_channel_meta(handle)
            cid = rcid
            avatar = avatar or ravatar

        # Keep seed row even when cid resolve fails (so channel count stays stable)
        key_id = cid or str(handle or s.get("display_name") or "unknown-channel")

        channels.append(
            {
                "channel_id": key_id,
                "display_name": s.get("display_name") or handle or key_id,
                "handle": handle,
                "description": s.get("description", ""),
                "short_name": s.get("short_name", ""),
                "category_primary": s.get("category_primary", "macro"),
                "channel_avatar_url": avatar,
            }
        )

        if not cid:
            continue

        try:
            feed_rows = parse_feed(cid)
            refreshed += 1
        except (requests.RequestException, ValueError) as error:
            feed_rows = previous_rows.get(cid, [])
            print(f"RSS unavailable for {cid}: {error}. Retaining {len(feed_rows)} prior videos.")
            if not feed_rows:
                raise RuntimeError(f"First collection failed for {cid}") from error
        for row in feed_rows:
            row["channel_id"] = cid
            row["channel_name"] = row.get("channel_name") or s.get("display_name") or handle or cid
            row["channel_avatar_url"] = avatar
            videos.append(row)

    if channels and not refreshed:
        raise RuntimeError("No feeds refreshed; keeping the published snapshot")

    videos.sort(key=lambda x: str(x.get("published_at") or ""), reverse=True)
    topics = sorted({t for v in videos for t in (v.get("topics") or [])})

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "channels": channels,
        "topics": topics,
        "videos": videos,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"written: {OUT_PATH} (channels={len(channels)}, videos={len(videos)})")


if __name__ == "__main__":
    main()
