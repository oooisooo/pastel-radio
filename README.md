# Pastel Radio 📻

*A soft corner of the dial.* — **Jazz · Classical · Indie · Brazil**

An ad-free, trackless, pastel-toned live internet radio PWA: **40 hand-picked radio stations** (10 per genre), all verified **HTTPS MP3 / AAC** streams so they play natively in iPhone Safari `<audio>` — no `.m3u`, no mixed content.

**Live app:** https://oooisooo.github.io/pastel-radio/
**iPhone:** open in Safari → Share → **Add to Home Screen** to run it like a native app.

---

## Features

- **Genre tabs** — 전체 / 재즈 / 클래식 / 인디 / 브라질, each with its own pastel accent
  - Jazz: butterscotch `#F6D7B8`
  - Classical: lavender `#DCD6F7`
  - Indie: sage mint `#CDE8DC`
  - Brazil: blush `#F8D0D4`
- **Region filter** — All · US · Europe · Brazil · Korea/Japan · Other
- **Favorites** — ♥ toggle on every card, persisted in `localStorage`, viewable as a filter
- **Sticky bottom mini-player** — spinning pastel vinyl disc, ON AIR equalizer, Prev / Play-Pause / Next, volume slider + mute, Media Session (lock-screen) controls
- **Sleep timer** — off / 15 / 30 / 60 min; fades the volume out gently and pauses; live `mm:ss` countdown in the player
- **Fallback on failure** — if a stream errors or stalls, a toast explains and the player auto-skips to the next station
- **Light & soft-twilight dark mode** — follows the system theme, with a manual toggle; all body text ≥ 5.2:1 contrast in both modes
- **PWA** — `manifest.webmanifest`, pastel SVG vinyl icon, maskable icon, apple-touch-icon, offline app-shell service worker
- Keyboard: `Space` play/pause, `←` / `→` prev/next

## Verified station list (40 / 40 OK — 2026-12-30 23:27 EST)

| Genre | Stations |
| --- | --- |
| **Jazz** | Jazz24 · WBGO Jazz 88.3 · Radio Swiss Jazz · KCSM Jazz 91 · FIP · Jazz FM · KJazz 88.1 · WRTI 90.1 Jazz · The Jazz Groove · Jazz.FM91 |
| **Classical** | WQXR · Classic FM · KUSC 91.5 · Radio Swiss Classic · Klassik Radio · France Musique · WCRB 99.5 · Classical KING FM · BR-Klassik · NPO Klassiek |
| **Indie** | KEXP 90.3 · KCRW 89.9 · WXPN 88.5 · SomaFM Indie Pop Rocks! · WFUV 90.7 · Radio Paradise · NTS Radio 1 · The Current 89.3 · FIP Pop · ByteFM |
| **Brazil** | Novabrasil FM SP · Antena 1 Brasil · Alpha MPB · Rádio Eldorado FM · Paul in Rio · Radio Monte Carlo Bossa Nova · SomaFM Bossa Beyond · Ella Radio Smooth Bossa Nova · Smooth FM Bossa Nova · AshiyaRadio |

Every URL was probed with a real `GET` (HTTP 200, audio content-type, first bytes received, `icy-br` bitrate recorded). See [`verification.json`](verification.json). Station metadata comes from the public [radio-browser.info](https://www.radio-browser.info/) API; all streams are public broadcasts of their respective stations.

## Files

```
index.html               app shell (hero, filters, grid, sticky mini-player, sleep timer)
styles.css               pastel design system (light + twilight dark, responsive)
app.js                   playback engine, filters, favorites, sleep timer, toasts, theme
stations.js              window.PASTEL_STATIONS — the 40 curated stations
manifest.webmanifest     PWA manifest
sw.js                    service worker — caches app shell only, never touches streams
icon.svg / icon-*.png    pastel vinyl app icons (incl. maskable + apple-touch-icon)
verification.json        stream verification report (40/40)
```

## Run locally

```bash
python3 -m http.server 8080
# open http://localhost:8080/
```

No build step, no dependencies, no analytics.
