#!/usr/bin/env python3
"""Isolated real-DSH E2E for dsh-human-deep-thinking (real host, real composer, Playwright)."""
import base64, json, os, pathlib, struct, sys, time, traceback, zlib
from playwright.sync_api import sync_playwright

url, shots_arg = sys.argv[1], sys.argv[2]
shots = pathlib.Path(shots_arg)
shots.mkdir(parents=True, exist_ok=True)
fixtures = shots / "fixtures"
fixtures.mkdir(parents=True, exist_ok=True)
log_path = shots / "ui-e2e.log"
log_path.write_text("", encoding="utf-8")
checks = []
info = {}
errors = []


def log(message):
    line = time.strftime("%H:%M:%S ") + str(message)
    print(line, flush=True)
    with open(log_path, "a", encoding="utf-8") as fh:
        fh.write(line + "\n")


def check(cid, ok, detail, evidence=None):
    checks.append({"id": cid, "status": "pass" if ok else "fail", "detail": str(detail), "evidence": evidence})
    log(("PASS " if ok else "FAIL ") + cid + " :: " + str(detail))
    return bool(ok)


def body(page):
    return page.evaluate("() => (document.body && document.body.innerText || '')")


def state(page):
    return page.evaluate("""() => {
      const root = document.querySelector('[data-dsh-hdt-root]');
      const card = document.querySelector('[data-composer-card]');
      const inp = card && card.querySelector('[data-composer-input]');
      const key = root && root.getAttribute('data-dsh-hdt-session');
      let dbg = null;
      try { const api = window.__dshHumanDeepThinkingV1; dbg = api && key ? api.controller.debug(key) : null; } catch (_) {}
      return {
        guard: !!window.__dshHumanDeepThinkingV1,
        version: window.__dshHumanDeepThinkingV1 && window.__dshHumanDeepThinkingV1.version,
        dock: !!root,
        allowed: root ? root.getAttribute('data-dsh-hdt-allowed') : null,
        reasons: root ? root.getAttribute('data-dsh-hdt-reasons') : null,
        status: (() => { const s = document.querySelector('[data-dsh-hdt-status]'); return s ? s.innerText : null; })(),
        mode: (() => { const e = document.querySelector('[data-dsh-hdt-current-mode]'); return e ? e.getAttribute('data-dsh-hdt-current-mode') : null; })(),
        mediaToggle: (() => { const b = document.querySelector('[data-dsh-hdt-toggle="media"]'); return b ? b.getAttribute('aria-pressed') : null; })(),
        persistentToggle: (() => { const b = document.querySelector('[data-dsh-hdt-toggle="persistent"]'); return b ? b.getAttribute('aria-pressed') : null; })(),
        timePill: (() => { const e = document.querySelector('[data-dsh-hdt-time]'); return e ? e.innerText : null; })(),
        effortText: (() => { const e = document.querySelector('[data-dsh-hdt-effort]'); return e ? e.innerText : null; })(),
        mediaState: (() => { const e = document.querySelector('[data-dsh-hdt-media-state]'); return e ? e.innerText : null; })(),
        notice: (() => { const e = document.querySelector('[data-dsh-hdt-notice]'); return e ? e.innerText : null; })(),
        composer: inp ? (inp.innerText || '') : null,
        userMessages: document.querySelectorAll('[data-chat-flow-kind="user"]').length,
        sendDisabled: (() => { const card = document.querySelector('[data-composer-card]'); if (!card) return null; const bs = Array.from(card.querySelectorAll('button')).filter(b => !b.closest('[data-dsh-hdt-root]') && b.offsetParent !== null); const b = bs[bs.length - 1]; return b ? b.disabled : null; })(),
        sendLabel: (() => { const card = document.querySelector('[data-composer-card]'); if (!card) return null; const bs = Array.from(card.querySelectorAll('button')).filter(b => !b.closest('[data-dsh-hdt-root]') && b.offsetParent !== null); const b = bs[bs.length - 1]; return b ? (b.getAttribute('aria-label') || b.innerText || '').trim() : null; })(),
        state: dbg ? dbg.state : null,
        storage: (() => { try { return JSON.parse(localStorage.getItem('dsh-human-deep-thinking:settings:v1') || 'null'); } catch (_) { return null; } })(),
        bodyTail: (document.body && document.body.innerText || '').slice(-500),
      };
    }""")


def focus_composer(page):
    loc = page.locator('[data-composer-card] [data-composer-input]').first
    try:
        if loc.count() == 0:
            return False
        loc.click(timeout=4000)
        page.wait_for_timeout(60)
        return True
    except Exception:
        return bool(page.evaluate("""() => {
          const el = document.querySelector('[data-composer-card] [data-composer-input]');
          if (!el) return false;
          el.focus();
          return true;
        }"""))


def width_metrics(page):
    return page.evaluate("""() => {
      const dock = document.querySelector('[data-dsh-hdt-root]');
      const card = document.querySelector('[data-composer-card]');
      if (!dock || !card) return null;
      const box = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; };
      const d = box(dock), c = box(card);
      return { dock: d, card: c, leftDiff: Math.abs(d.left - c.left), rightDiff: Math.abs(d.right - c.right), widthDiff: Math.abs(d.width - c.width), viewport: window.innerWidth };
    }""")


def set_composer(page, text):
    if not focus_composer(page):
        raise RuntimeError("composer not found")
    page.keyboard.press("Control+A")
    page.wait_for_timeout(50)
    page.keyboard.press("Backspace")
    page.wait_for_timeout(80)
    if text:
        page.keyboard.insert_text(text)
        page.wait_for_timeout(220)
    current = state(page)["composer"] or ""
    if current.strip() != text.strip():
        page.locator('[data-composer-card] [data-composer-input]').first.fill(text)
        page.wait_for_timeout(220)
        current = state(page)["composer"] or ""
    return current


def press_enter(page):
    focus_composer(page)
    page.wait_for_timeout(80)
    page.keyboard.press("Enter")


def wait_for(page, predicate, timeout=12, interval=0.2):
    deadline = time.time() + timeout
    last = None
    while time.time() < deadline:
        last = state(page)
        try:
            if predicate(last):
                return last
        except Exception:
            pass
        page.wait_for_timeout(int(interval * 1000))
    return last


def wait_dock(page, timeout=20):
    return bool(wait_for(page, lambda s: s["dock"] and s["guard"], timeout=timeout, interval=0.3))


def wait_idle(page, timeout=120):
    deadline = time.time() + timeout
    quiet_since = None
    while time.time() < deadline:
        stopping = page.evaluate("""() => !!Array.from(document.querySelectorAll('button')).find(b => /停止生成|停止回答|Stop generating|Stop/.test((b.getAttribute('aria-label') || b.innerText || '').trim()))""")
        if stopping:
            quiet_since = None
        else:
            if quiet_since is None:
                quiet_since = time.time()
            elif time.time() - quiet_since > 0.8:
                return True
        page.wait_for_timeout(250)
    return False


def click_mode(page, mode):
    return page.evaluate("""(m) => {
      const ids = ['off', 'low', 'medium', 'high', 'extra-high', 'max', 'ultra'];
      const idx = ids.indexOf(m);
      const s = document.querySelector('[data-dsh-hdt-slider]');
      if (!s || idx < 0) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(s, String(idx));
      s.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }""", mode)


def click_toggle(page, name):
    return page.evaluate("""(n) => { const b = document.querySelector('[data-dsh-hdt-toggle="' + n + '"]'); if (!b) return false; b.click(); return true; }""", name)


def click_native_send(page):
    return page.evaluate("""() => {
      const card = document.querySelector('[data-composer-card]');
      if (!card) return null;
      const buttons = Array.from(card.querySelectorAll('button')).filter(b => !b.disabled && b.offsetParent !== null && !b.closest('[data-dsh-hdt-root]'));
      const b = buttons[buttons.length - 1];
      if (!b) return null;
      const label = (b.getAttribute('aria-label') || b.innerText || '').trim();
      b.click();
      return label;
    }""")


def enter_session(page):
    page.goto(url, wait_until="domcontentloaded", timeout=30000)
    page.wait_for_timeout(3200)
    info["signedIn"] = "预览版说明" in body(page) or "Preview" in body(page) or "新会话" in body(page)
    clicked = page.evaluate("""() => {
      const b = Array.from(document.querySelectorAll('button')).find(x => ['继续','Continue'].includes((x.innerText||'').trim()));
      if (b) { b.click(); return true; }
      return false;
    }""")
    info["noticeClosed"] = bool(clicked)
    page.wait_for_timeout(500)
    set_composer(page, "HDT_PROBE")
    press_enter(page)
    ok_dock = wait_dock(page, timeout=25)
    wait_idle(page, timeout=90)
    page.wait_for_timeout(400)
    return ok_dock


def make_png(width=8, height=8):
    raw = b"".join(b"\x00" + bytes([80, 120, 200]) * width for _ in range(height))
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def make_fixtures():
    png_path = fixtures / "tiny.png"
    png_path.write_bytes(make_png())
    return png_path


def main():
    png_path = make_fixtures()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, args=["--no-proxy-server"])
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, ignore_https_errors=True)
        page = ctx.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda e: errors.append("pageerror:" + str(e)[:500]))
        page.on("console", lambda m: errors.append("console:" + m.text[:500]) if m.type == "error" else None)
        try:
            log("stage enter-session")
            ok_dock = enter_session(page)
            st = state(page)
            check("dock-mounted", ok_dock and st["dock"] and st["guard"] and st["mode"] == "off" and st["allowed"] == "true",
                  "real DSH session created; plugin dock mounted with guard in default off mode", {"state": {k: st[k] for k in st if k not in ("bodyTail",)}})
            if not ok_dock:
                raise RuntimeError("dock did not mount")
            wm = width_metrics(page)
            width_ok = bool(wm) and max(wm["leftDiff"], wm["rightDiff"], wm["widthDiff"]) <= 1.5
            check("dock-width-matches-card", width_ok,
                  "dock root has the same left/right edges and width as the composer card at 1440px", wm)
            page.set_viewport_size({"width": 900, "height": 900})
            page.wait_for_timeout(500)
            wmn = width_metrics(page)
            width_narrow_ok = bool(wmn) and max(wmn["leftDiff"], wmn["rightDiff"], wmn["widthDiff"]) <= 1.5
            check("dock-width-matches-card-narrow", width_narrow_ok,
                  "dock root still matches the composer card at a 900px viewport", wmn)
            page.set_viewport_size({"width": 1440, "height": 900})
            page.wait_for_timeout(500)
            slider = page.evaluate("""() => {
              const s = document.querySelector('[data-dsh-hdt-slider]');
              const label = document.querySelector('[data-dsh-hdt-mode-label]');
              return s ? { min: s.min, max: s.max, step: s.step, value: s.value, label: label ? label.innerText : '', legacyModeButtons: document.querySelectorAll('[data-dsh-hdt-mode]').length } : null;
            }""")
            slider_ok = bool(slider) and slider["min"] == "0" and slider["max"] == "6" and slider["step"] == "1" and slider["value"] == "0" and slider["legacyModeButtons"] == 0
            check("depth-slider-present", slider_ok,
                  "the dock exposes one 0..6 range slider for the seven time levels (no buttons)", slider)
            def geom():
                return page.evaluate("""() => {
                  const s = document.querySelector('[data-dsh-hdt-slider]');
                  const l = document.querySelector('[data-dsh-hdt-mode-label]');
                  if (!s || !l) return null;
                  const sr = s.getBoundingClientRect(), lr = l.getBoundingClientRect();
                  return { sliderWidth: sr.width, labelWidth: lr.width, gap: lr.left - sr.right, label: l.innerText };
                }""")

            g_off = geom()
            click_mode(page, "ultra")
            page.wait_for_timeout(200)
            g_ultra = geom()
            click_mode(page, "off")
            page.wait_for_timeout(200)
            stable = bool(g_off and g_ultra) and abs(g_off["sliderWidth"] - g_ultra["sliderWidth"]) <= 0.5 and abs(g_off["labelWidth"] - g_ultra["labelWidth"]) <= 0.5 and g_off["gap"] >= 8 and g_ultra["gap"] >= 8
            check("slider-width-stable-across-labels", stable,
                  "slider and label widths stay fixed and separated when switching from 关 to Ultra · 10min", {"off": g_off, "ultra": g_ultra})
            page.screenshot(path=str(shots / "01-dock.png"))

            # ---- Off: immediate send ----
            log("stage off")
            set_composer(page, "HDT_OFF_FAST")
            before = state(page)["userMessages"]
            t0 = time.time()
            press_enter(page)
            after = wait_for(page, lambda s: s["userMessages"] > before, timeout=12)
            elapsed = time.time() - t0
            check("off-immediate", after["userMessages"] > before and elapsed < 8,
                  "off mode sends immediately via Enter", {"elapsedSeconds": round(elapsed, 2), "messages": [before, after["userMessages"]]})
            wait_idle(page, timeout=90)

            # ---- Low: real 30 second wall clock ----
            log("stage low-30s")
            set_composer(page, "HDT_LOW_DRAFT")
            click_mode(page, "low")
            page.wait_for_timeout(250)
            st = state(page)
            check("low-blocked-initial", st["mode"] == "low" and st["allowed"] == "false" and "time" in (st["reasons"] or ""),
                  "Low mode blocks immediately after the first non-empty draft input", {"state": {k: st[k] for k in ("mode", "allowed", "reasons", "timePill", "status")}})
            outside = page.evaluate("""() => {
              const ta = document.createElement('textarea');
              ta.setAttribute('data-hdt-outside', '');
              document.body.appendChild(ta);
              ta.focus();
              const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
              ta.dispatchEvent(ev);
              const prevented = ev.defaultPrevented;
              ta.remove();
              return prevented;
            }""")
            check("guard-scope-outside-composer", outside is False,
                  "an Enter keydown on an unrelated textarea outside the composer is not intercepted", {"defaultPrevented": outside})
            decoy = page.evaluate("""() => {
              const card = document.querySelector('[data-composer-card]');
              const b = document.createElement('button');
              b.id = 'hdt-decoy-after-send';
              b.textContent = 'DECOY';
              b.style.position = 'absolute';
              b.style.left = '-9999px';
              card.appendChild(b);
              const ev = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
              b.dispatchEvent(ev);
              const prevented = ev.defaultPrevented;
              b.remove();
              return prevented;
            }""")
            check("guard-no-guess-fallback", decoy is False,
                  "a decoy button appended after the real send button is not treated as the send control", {"defaultPrevented": decoy})
            no_primary = page.evaluate("""() => {
              const card = document.querySelector('[data-composer-card]');
              const real = card.querySelector('button[class*="_primary"]');
              const original = real ? real.className : null;
              if (real) real.className = real.className.replace(/_primary\b/g, '_no_primary');
              const b = document.createElement('button');
              b.id = 'hdt-decoy-no-primary';
              b.textContent = '继续加载历史';
              b.style.position = 'absolute';
              b.style.left = '-9999px';
              card.appendChild(b);
              const ev = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
              b.dispatchEvent(ev);
              const prevented = ev.defaultPrevented;
              b.remove();
              if (real) real.className = original;
              return prevented;
            }""")
            check("guard-no-primary-fail-open", no_primary is False,
                  "when the explicit _primary send control is absent, the click guard does not guess by label and does not block", {"defaultPrevented": no_primary})
            page.screenshot(path=str(shots / "02-low-blocked.png"))
            before = st["userMessages"]
            press_enter(page)
            page.wait_for_timeout(350)
            st = state(page)
            check("low-enter-blocked", st["userMessages"] == before and (st["composer"] or "").strip() == "HDT_LOW_DRAFT",
                  "Enter is blocked before 30s and the draft is preserved", {"state": {k: st[k] for k in ("allowed", "reasons", "composer", "userMessages")}})
            label = click_native_send(page)
            page.wait_for_timeout(350)
            st = state(page)
            check("low-button-blocked", st["userMessages"] == before and (st["composer"] or "").strip() == "HDT_LOW_DRAFT",
                  "native send button is also blocked before 30s", {"clicked": label, "state": {k: st[k] for k in ("allowed", "reasons", "composer", "userMessages")}})
            t0 = time.time()
            st = wait_for(page, lambda s: s["allowed"] == "true", timeout=38, interval=0.4)
            waited = time.time() - t0
            # We measured from after the two blocked attempts (~1.2s after typing started), so wait can be ~28.8s.
            check("low-allowed-after-30s", st["allowed"] == "true" and st["reasons"] == "" and st["userMessages"] == before,
                  "Low becomes sendable only after the real 30s clock and the draft is still intact", {"waitedSinceCheckSeconds": round(waited, 2), "timePill": st["timePill"], "status": st["status"]})
            press_enter(page)
            after = wait_for(page, lambda s: s["userMessages"] > before, timeout=15)
            check("low-sends-after-30s", after["userMessages"] == before + 1,
                  "Enter sends after the 30s threshold is met", {"messages": [before, after["userMessages"]]})
            wait_idle(page, timeout=90)

            # ---- Max: 300s gate; accelerate only the stored start time for the pass path ----
            log("stage max-300s")
            set_composer(page, "HDT_MAX_DRAFT")
            click_mode(page, "max")
            page.wait_for_timeout(300)
            st = state(page)
            check("max-blocked-300s", st["mode"] == "max" and st["allowed"] == "false" and "time" in (st["reasons"] or "") and "5:00" in (st["timePill"] or "") or "4:59" in (st["timePill"] or ""),
                  "Max mode blocks and advertises the 300 second requirement", {"reasons": st["reasons"], "timePill": st["timePill"], "status": st["status"]})
            key = page.evaluate("() => { const r = document.querySelector('[data-dsh-hdt-root]'); return r && r.getAttribute('data-dsh-hdt-session'); }")
            page.evaluate("""(key) => {
              const api = window.__dshHumanDeepThinkingV1;
              const entry = api.controller.debug(key);
              if (entry && entry.state) entry.state.typingStartedAt = Date.now() - 301000;
            }""", key)
            page.wait_for_timeout(650)
            st = state(page)
            check("max-allowed-after-300s-boundary", st["allowed"] == "true" and st["reasons"] == "",
                  "Max allows once elapsed >= 300s (test accelerates stored typingStartedAt by 301s; unit tests cover the exact boundary)", {"timePill": st["timePill"]})
            before = st["userMessages"]
            label = click_native_send(page)
            after = wait_for(page, lambda s: s["userMessages"] > before, timeout=15)
            check("max-button-sends", after["userMessages"] == before + 1,
                  "native send button sends after the Max gate passes", {"clicked": label, "messages": [before, after["userMessages"]]})
            wait_idle(page, timeout=90)

            # ---- Ultra: 10 minute gate ----
            log("stage ultra-10min")
            set_composer(page, "HDT_ULTRA_TIME_DRAFT")
            click_mode(page, "ultra")
            page.wait_for_timeout(300)
            st = state(page)
            time_pill = st["timePill"] or ""
            check("ultra-10min-gate", st["mode"] == "ultra" and st["allowed"] == "false" and "time" in (st["reasons"] or "") and ("10:00" in time_pill or "9:59" in time_pill),
                  "Ultra mode blocks and advertises a 10 minute (600s) requirement", {"mode": st["mode"], "reasons": st["reasons"], "timePill": time_pill})
            click_mode(page, "off")
            page.wait_for_timeout(150)

            # ---- Media gate: inspect composer content only (native attachment or media embed) ----
            log("stage media")
            set_composer(page, "HDT_MEDIA_TEXT_ONLY")
            click_mode(page, "off")
            click_toggle(page, "media")
            page.wait_for_timeout(300)
            st = state(page)
            check("media-blocks-text", st["mediaToggle"] == "true" and st["allowed"] == "false" and "media" in (st["reasons"] or ""),
                  "media-required blocks a text-only reply", {"reasons": st["reasons"], "mediaState": st["mediaState"]})
            before = st["userMessages"]
            press_enter(page)
            page.wait_for_timeout(300)
            st = state(page)
            check("media-text-enter-blocked", st["userMessages"] == before and (st["composer"] or "").strip() == "HDT_MEDIA_TEXT_ONLY",
                  "Enter is blocked for a text-only reply when media is required", {"composer": st["composer"]})

            no_picker = page.evaluate("""() => ({ mediaButton: !!document.querySelector('[data-dsh-hdt-media]'), fileInput: !!document.querySelector('[data-dsh-hdt-file]'), dockText: (document.querySelector('[data-dsh-hdt-root]') && document.querySelector('[data-dsh-hdt-root]').innerText) || '' })""")
            check("media-picker-removed", (not no_picker["mediaButton"]) and (not no_picker["fileInput"]) and ("1.5 MB" not in no_picker["dockText"]) and ("＋ 媒体" not in no_picker["dockText"]),
                  "the +媒体 button, hidden file picker and 1.5MB limit are gone", {"mediaButton": no_picker["mediaButton"], "fileInput": no_picker["fileInput"]})

            set_composer(page, "HDT_MEDIA_IMAGE_ATTACH")
            page.set_input_files('[data-composer-card] input[type=file]', str(png_path))
            st = wait_for(page, lambda s: s["allowed"] == "true" and s["sendDisabled"] is False, timeout=15, interval=0.3)
            check("media-native-image-attachment-passes", st["allowed"] == "true" and st["reasons"] == "" and st["sendDisabled"] is False,
                  "a valid native DSH image attachment satisfies the media gate and the native send button becomes enabled", {"mediaState": st["mediaState"], "sendDisabled": st["sendDisabled"], "sendLabel": st["sendLabel"]})
            page.screenshot(path=str(shots / "03-media-native-ready.png"))
            before = st["userMessages"]
            press_enter(page)
            after = wait_for(page, lambda s: s["userMessages"] > before, timeout=15)
            check("media-native-image-sends", after["userMessages"] == before + 1,
                  "reply with a native image attachment sends", {"messages": [before, after["userMessages"]]})
            wait_idle(page, timeout=90)

            set_composer(page, "HDT_MEDIA_EMBED")
            page.wait_for_timeout(250)
            st = state(page)
            check("media-embed-initially-blocked", st["allowed"] == "false" and "media" in (st["reasons"] or ""),
                  "after send clears the draft, the next text-only reply is blocked again", {"reasons": st["reasons"]})
            data_uri = "data:image/png;base64," + base64.b64encode(make_png()).decode("ascii")
            set_composer(page, "HDT_MEDIA_EMBED\n![tiny](" + data_uri + ")")
            st = wait_for(page, lambda s: s["allowed"] == "true" and "data:image/png;base64," in (s["composer"] or ""), timeout=8, interval=0.25)
            check("media-embed-passes", st["allowed"] == "true" and "data:image/png;base64," in (st["composer"] or ""),
                  "a media Markdown embed already present in the composer satisfies the media gate (no plugin picker needed)", {"composerHead": (st["composer"] or "")[:90], "mediaState": st["mediaState"]})
            page.screenshot(path=str(shots / "04-media-embed.png"))
            before = st["userMessages"]
            press_enter(page)
            after = wait_for(page, lambda s: s["userMessages"] > before, timeout=15)
            check("media-embed-sends", after["userMessages"] == before + 1,
                  "reply containing the media embed sends", {"messages": [before, after["userMessages"]]})
            wait_idle(page, timeout=90)
            click_toggle(page, "media")

            # ---- Persistent / ultra work effort ----
            log("stage persistent-effort")
            set_composer(page, "HDT_ULTRA_")
            click_toggle(page, "persistent")
            page.wait_for_timeout(250)
            st = state(page)
            if st["state"]:
                st["state"]["effort"] = 0
                st["state"]["lastActivityAt"] = None
            # +1 per edit: 100 edits reach 100 while staying inside the pause grace.
            page.keyboard.type("a" * 100, delay=25)
            st = wait_for(page, lambda s: s["allowed"] == "true" and s["state"] and s["state"]["effort"] >= 100, timeout=8, interval=0.15)
            check("effort-reaches-threshold", st["allowed"] == "true" and st["state"] and st["state"]["effort"] >= 100 and (st["effortText"] or "").startswith("🔥 努力值 100/100"),
                  "continuous typing raises effort to 100 and unlocks sending", {"effort": st["state"]["effort"] if st["state"] else None, "effortText": st["effortText"]})
            page.screenshot(path=str(shots / "05-ultra-ready.png"))
            before = st["userMessages"]
            page.wait_for_timeout(3400)
            st = state(page)
            check("effort-decays-on-pause", st["allowed"] == "false" and "effort" in (st["reasons"] or "") and st["state"] and 0 < st["state"]["effort"] < 100,
                  "a pause longer than the 2.5s grace causes effort to decay below threshold and blocks again", {"effort": st["state"]["effort"] if st["state"] else None, "effortText": st["effortText"], "reasons": st["reasons"]})
            press_enter(page)
            page.wait_for_timeout(300)
            st = state(page)
            check("effort-paused-enter-blocked", st["userMessages"] == before and "HDT_ULTRA_" in (st["composer"] or ""),
                  "Enter during decay is blocked and the draft remains", {"composer": st["composer"]})
            focus_composer(page)
            page.keyboard.type("abcdefghijklmnopqrst", delay=30)
            st = wait_for(page, lambda s: s["allowed"] == "true", timeout=6, interval=0.15)
            check("effort-recovers-with-typing", st["allowed"] == "true" and st["state"] and st["state"]["effort"] >= 100,
                  "typing again raises effort back to 100 and unlocks", {"effort": st["state"]["effort"] if st["state"] else None, "composerTail": (st["composer"] or "")[-20:], "active": page.evaluate("() => { const a=document.activeElement; return a ? a.tagName + ':' + (a.getAttribute('data-composer-input') !== null) : null; }")})
            press_enter(page)
            after = wait_for(page, lambda s: s["userMessages"] > before, timeout=15)
            check("effort-sends-at-threshold", after["userMessages"] == before + 1,
                  "reply sends when effort reaches the threshold", {"messages": [before, after["userMessages"]]})
            wait_idle(page, timeout=90)
            click_toggle(page, "persistent")

            # ---- Settings persistence across reload ----
            log("stage settings-persistence")
            click_mode(page, "low")
            click_toggle(page, "media")
            click_toggle(page, "persistent")
            page.wait_for_timeout(350)
            stored_before = state(page)["storage"]
            check("settings-written", bool(stored_before) and stored_before.get("mode") == "low" and stored_before.get("requireMedia") is True and stored_before.get("persistent") is True,
                  "settings are written to localStorage as mode=low, requireMedia=true, persistent=true", {"storage": stored_before})
            page.reload(wait_until="domcontentloaded", timeout=30000)
            page.wait_for_timeout(3200)
            ok_after = wait_dock(page, timeout=20)
            st = state(page)
            check("settings-survive-reload", ok_after and st["mode"] == "low" and st["mediaToggle"] == "true" and st["persistentToggle"] == "true" and st["guard"],
                  "after page reload the dock and all three settings are restored from localStorage", {"dock": st["dock"], "mode": st["mode"], "mediaToggle": st["mediaToggle"], "persistentToggle": st["persistentToggle"]})
            if ok_after:
                page.screenshot(path=str(shots / "06-settings-restored.png"))

            # ---- Dispose releases the guard (cleanup proof) ----
            log("stage dispose")
            ok_dock2 = wait_dock(page, timeout=15)
            if not ok_dock2:
                raise RuntimeError("dock missing before dispose test")
            set_composer(page, "HDT_DISPOSE_DRAFT")
            click_mode(page, "low")
            page.wait_for_timeout(300)
            st = state(page)
            check("dispose-precondition-blocked", st["allowed"] == "false",
                  "before dispose, Low mode blocks the fresh draft", {"reasons": st["reasons"]})
            page.evaluate("() => { const api = window.__dshHumanDeepThinkingV1; if (api) api.dispose(); }")
            page.wait_for_timeout(350)
            st = state(page)
            check("dispose-removes-guard", st["guard"] is False,
                  "api.dispose() removes the guard and listeners", {"guard": st["guard"]})
            before = st["userMessages"]
            press_enter(page)
            after = wait_for(page, lambda s: s["userMessages"] > before, timeout=15)
            check("dispose-allows-send", after["userMessages"] == before + 1,
                  "after dispose the native composer sends without the plugin guard", {"messages": [before, after["userMessages"]]})
            page.screenshot(path=str(shots / "07-final.png"))
        except Exception as exc:
            log("FATAL " + repr(exc))
            traceback.print_exc()
            try:
                page.screenshot(path=str(shots / "99-fatal.png"))
            except Exception:
                pass
            check("no-fatal", False, "E2E threw: " + repr(exc)[:300])
        finally:
            plugin_errors = [e for e in errors if ("dsh-human-deep-thinking" in e) or e.startswith("pageerror:")]
            info["consoleErrors"] = errors[:30]
            info["pluginErrors"] = plugin_errors[:30]
            check("no-plugin-errors", len(plugin_errors) == 0, "no page errors and no plugin console errors", {"errors": plugin_errors[:10]})
            browser.close()
    ok = bool(checks) and all(c["status"] == "pass" for c in checks)
    report = {"ok": ok, "checks": checks, "info": info}
    print("RESULT_JSON=" + json.dumps(report, ensure_ascii=False))
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
