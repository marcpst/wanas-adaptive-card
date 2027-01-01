/* Focused functional and visual browser tests for WANAS Adaptive Card (mock Home Assistant only). */
(function () {
  "use strict";
  const T = window.__WA3_TEST__;
  const api = T.api;
  const test = window.__WA_TEST__;
  let passed = 0;
  const failures = [];
  const groups = [];

  const check = (condition, message) => { if (condition) { passed += 1; return true; } failures.push(message); return false; };
  const eq = (actual, expected, message) => check(actual === expected, `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  const text = (element) => element ? (element.textContent || "").replace(/\s+/g, " ").trim() : "";
  const q = (card, selector) => api.q(card, selector);
  const qa = (card, selector) => api.qa(card, selector);
  const baseConfig = (extra = {}) => Object.assign({ type: "custom:wanas-adaptive-v3-card", schema_version: 4, name: "Rekuperacja", sections: {}, entities: {}, tiles: [] }, extra);

  async function group(name, fn) {
    const before = passed; const failedBefore = failures.length;
    try { await fn(); } catch (error) { failures.push(`${name}: exception ${error && error.message || error}`); }
    groups.push({ name, passed: passed - before, failed: failures.length - failedBefore });
  }
  function cleanup() {
    const card = document.getElementById("wa3-card");
    if (card && typeof card._closeModal === "function") { try { card._closeModal(false); } catch (_error) { /* ignore */ } }
    document.querySelectorAll('[data-wa3-modal="open"]').forEach((element) => element.remove());
    api.stage.innerHTML = "";
    api.resetRecorders();
    api.resetStageWidth();
    api.clearStorage();
  }
  async function fresh(config = baseConfig(), options = {}, open = null) {
    cleanup();
    const hass = api.makeHass(options);
    const card = api.loadCard(config, hass);
    await api.waitFrames(2);
    if (open) await openSection(card, open);
    return { card, hass };
  }
  async function openSection(card, name) {
    const button = q(card, `[data-wa3-header-nav="${name}"]`);
    check(!!button, `navigation pill ${name} exists`);
    if (button && button.getAttribute("aria-pressed") !== "true") { button.click(); await api.waitFrames(2); }
    return button;
  }
  async function setRange(element, value, commit) {
    if (!element) return false;
    element.value = String(value);
    element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    if (commit) element.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    await api.waitFrames(1);
    return true;
  }
  async function setInput(element, value) {
    if (!element) return false;
    element.value = String(value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    await api.waitFrames(1);
    return true;
  }

  function parseColor(value) {
    const input = String(value || "").trim();
    let match = /^rgba?\(([^)]+)\)$/i.exec(input);
    if (match) {
      const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }
    match = /^color\(srgb\s+([^)]+)\)$/i.exec(input);
    if (match) {
      const parts = match[1].split(/[\s/]+/).filter(Boolean).map(Number);
      return { r: parts[0] * 255, g: parts[1] * 255, b: parts[2] * 255, a: parts.length > 3 ? parts[3] : 1 };
    }
    return null;
  }
  function contrast(foreground, background) {
    const fg = parseColor(foreground); const bg = parseColor(background);
    if (!fg || !bg || fg.a < 0.95 || bg.a < 0.95) return 0;
    const luminance = (color) => {
      const channel = (value) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
    };
    const a = luminance(fg); const b = luminance(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  function inside(inner, outer, tolerance = 2) {
    return inner.left >= outer.left - tolerance && inner.right <= outer.right + tolerance && inner.top >= outer.top - tolerance && inner.bottom <= outer.bottom + tolerance;
  }
  function noHorizontalOverflow(card, label) {
    const root = q(card, ".wa3-root"); const cardEl = q(card, ".wa3-card");
    check(!!root && !!cardEl && api.isVisible(cardEl), `${label}: card is rendered and visible`);
    check(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, `${label}: no horizontal overflow (${cardEl.scrollWidth}/${cardEl.clientWidth})`);
    check(root.scrollWidth <= Math.ceil(root.clientWidth) + 1, `${label}: root has no horizontal overflow (${root.scrollWidth}/${root.clientWidth})`);
    check(document.documentElement.scrollWidth <= window.innerWidth + 1, `${label}: document has no horizontal overflow`);
  }
  function assertMainView(card, label) {
    const title = q(card, ".wa3-card-title");
    const cardEl = q(card, ".wa3-card");
    eq(text(title), "Rekuperacja", `${label}: title`);
    check(api.isVisible(title) && parseFloat(getComputedStyle(title).fontSize) >= 20, `${label}: title is readable`);
    const titleContrast = contrast(getComputedStyle(title).color, getComputedStyle(cardEl).backgroundColor);
    check(titleContrast >= 4.5, `${label}: title contrast ${titleContrast.toFixed(2)} >= 4.5`);

    const telemetry = qa(card, ".wa3-telemetry-tile");
    eq(telemetry.length, 2, `${label}: two telemetry tiles`);
    check(telemetry.every((tile) => api.isVisible(tile)), `${label}: telemetry tiles visible`);
    const efficiency = q(card, "[data-wa3-efficiency]");
    const reading = efficiency && efficiency.querySelector(".wa3-efficiency-value");
    const unit = efficiency && efficiency.querySelector(".wa3-efficiency-unit");
    const gauge = efficiency && efficiency.querySelector("[data-wa3-efficiency-gauge]");
    check(!!reading && !!unit && !!gauge && api.isVisible(reading) && api.isVisible(unit), `${label}: efficiency reading, unit and gauge visible`);
    const rr = reading.getBoundingClientRect(); const ur = unit.getBoundingClientRect(); const gr = gauge.getBoundingClientRect();
    check(rr.right <= gr.left + 6 && ur.right <= gr.left + 6, `${label}: reading and unit do not collide with gauge (${rr.right.toFixed(1)}/${ur.right.toFixed(1)} vs ${gr.left.toFixed(1)})`);
    check(inside(rr, efficiency.getBoundingClientRect(), 3) && inside(gr, efficiency.getBoundingClientRect(), 3), `${label}: efficiency contents stay inside tile`);
    const readingContrast = contrast(getComputedStyle(reading).color, getComputedStyle(efficiency).backgroundColor);
    check(readingContrast >= 4.5, `${label}: main reading contrast ${readingContrast.toFixed(2)} >= 4.5`);

    const tiles = qa(card, ".wa3-status-tile");
    eq(tiles.length, 6, `${label}: six compact function tiles`);
    const contentProblems = []; const geometryProblems = []; const typeProblems = [];
    for (const tile of tiles) {
      const key = tile.dataset.wa3Function;
      const tileRect = tile.getBoundingClientRect();
      const head = tile.querySelector(":scope > .wa3-tile-head"); const copy = tile.querySelector(":scope > .wa3-tile-copy");
      const name = head && head.querySelector(".wa3-tile-name"); const value = copy && copy.querySelector(".wa3-tile-value");
      if (!name || !value || !text(name) || !text(value) || !api.isVisible(name) || !api.isVisible(value)) { contentProblems.push(key); continue; }
      const nr = name.getBoundingClientRect(); const vr = value.getBoundingClientRect(); const hr = head.getBoundingClientRect();
      if (!inside(nr, tileRect, 2) || !inside(vr, tileRect, 2) || vr.top < hr.bottom - 1.5) geometryProblems.push(key);
      const ns = getComputedStyle(name); const number = value.querySelector(".wa3-tile-value-number"); const vs = getComputedStyle(number || value);
      if (ns.overflowWrap === "anywhere" || ns.wordBreak === "break-all" || name.scrollWidth > Math.ceil(name.clientWidth) + 3 || value.scrollWidth > Math.ceil(value.clientWidth) + 3 || parseFloat(vs.fontSize) < 16 || parseFloat(ns.fontSize) < 13) typeProblems.push(key);
    }
    check(contentProblems.length === 0, `${label}: all tiles have visible names and values (${contentProblems.join(",")})`);
    check(geometryProblems.length === 0, `${label}: all values stay below the icon/name row inside their tiles (${geometryProblems.join(",")})`);
    check(typeProblems.length === 0, `${label}: tile text remains readable and unclipped without mid-word splitting (${typeProblems.join(",")})`);
    noHorizontalOverflow(card, label);
  }
  async function assertScheduleView(card, label) {
    await openSection(card, "schedule");
    const wrap = q(card, ".wa3-schedule-wrap");
    check(!!wrap && api.isVisible(wrap), `${label}: schedule is visible`);
    const days = qa(card, ".wa3-day");
    check(days.length === 7 && days.every((day) => api.isVisible(day) && day.getBoundingClientRect().width >= 20), `${label}: seven usable weekday buttons`);
    check((text(wrap).match(/\d{2}:\d{2}/g) || []).length >= 5 && /Bieg|Temp/.test(text(wrap)), `${label}: schedule periods and values are rendered`);
    check(wrap.scrollWidth <= Math.ceil(wrap.clientWidth) + 1, `${label}: schedule has no hidden horizontal overflow (${wrap.scrollWidth}/${wrap.clientWidth})`);
    return wrap;
  }
  async function assertSettingsView(card, label) {
    await openSection(card, "settings");
    const list = q(card, "[data-wa3-settings-grid]");
    check(!!list && api.isVisible(list), `${label}: settings list is visible`);
    const tiles = qa(card, "[data-wa3-setting]").filter((tile) => api.isVisible(tile));
    check(tiles.length >= 10 && tiles.every((tile) => text(tile).length > 0), `${label}: settings controls are readable`);
    check(list.scrollWidth <= Math.ceil(list.clientWidth) + 1, `${label}: settings have no hidden horizontal overflow`);
    return list;
  }
  async function assertDiagnosticsView(card, label) {
    const details = q(card, "details[data-wa3-diagnostics-details]");
    check(!!details && text(q(card, ".wa3-diag-summary-title")) === "Diagnostyka", `${label}: diagnostics disclosure exists`);
    const summary = q(card, ".wa3-diag-summary");
    if (details && !details.open) { summary.click(); await api.waitFrames(2); }
    const panel = q(card, "[data-wa3-diag-panel]");
    check(!!panel && details.open && api.isVisible(panel), `${label}: diagnostics panel opens`);
    const rows = qa(card, ".wa3-diag-row").filter((row) => text(row).length > 0);
    check(rows.length >= 20 && text(panel).includes("Wersja karty") && text(panel).includes("3.8.22"), `${label}: diagnostics rows and card version are visible`);
    check(panel.scrollWidth <= Math.ceil(panel.clientWidth) + 1, `${label}: diagnostics panel has no hidden horizontal overflow`);
  }
  async function closeModal(card) {
    const close = api.modalQuery(".wa3-modal-close");
    if (close) close.click(); else if (card && typeof card._closeModal === "function") card._closeModal(false);
    await api.waitFrames(2);
  }


  const approx = (actual, expected, tolerance = 1.1) => Math.abs(actual - expected) <= tolerance;
  function colorChannels(value) {
    const color = parseColor(value);
    return color ? [color.r, color.g, color.b, color.a] : null;
  }
  function colorsClose(a, b, tolerance = 2) {
    const ca = colorChannels(a); const cb = colorChannels(b);
    return !!ca && !!cb && ca.every((value, index) => Math.abs(value - cb[index]) <= tolerance);
  }
  function isGreenish(color) {
    const c = colorChannels(color);
    return !!c && c[1] > c[0] + 6 && c[1] > c[2] + 6;
  }
  function isReddish(color) {
    const c = colorChannels(color);
    return !!c && c[0] > c[1] + 6 && c[0] > c[2] + 6;
  }
  function visibleDirectChildren(element, selector = "*") {
    return Array.from(element.children).filter((child) => child.matches(selector) && api.isVisible(child));
  }
  function boxGaps(elements) {
    const rects = elements.map((element) => element.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const rows = [];
    for (const rect of rects.slice().sort((a, b) => a.top - b.top || a.left - b.left)) {
      let row = rows.find((candidate) => Math.abs(candidate.items[0].top - rect.top) <= 2);
      if (!row) { row = { items: [] }; rows.push(row); }
      row.items.push(rect);
    }
    rows.sort((a, b) => a.items[0].top - b.items[0].top);
    const horizontal = []; const vertical = [];
    for (const row of rows) {
      row.items.sort((a, b) => a.left - b.left);
      for (let index = 1; index < row.items.length; index += 1) {
        horizontal.push(row.items[index].left - row.items[index - 1].right);
      }
    }
    for (let index = 1; index < rows.length; index += 1) {
      const previous = rows[index - 1].items;
      const current = rows[index].items;
      const previousBottom = Math.max(...previous.map((item) => item.bottom));
      const currentTop = Math.min(...current.map((item) => item.top));
      vertical.push(currentTop - previousBottom);
    }
    return { horizontal, vertical };
  }
  function assertUnifiedSpacing(card, label, expectedGaps = null) {
    const root = q(card, ".wa3-root"); const cardEl = q(card, ".wa3-card");
    const content = q(card, ".wa3-content"); const topRow = q(card, ".wa3-top-row"); const header = q(card, ".wa3-card-header");
    const telemetry = q(card, ".wa3-telemetry");
    check(!!root && !!cardEl && !!content && !!topRow && !!telemetry && api.isVisible(cardEl), `${label}: card content and telemetry exist`);
    if (!cardEl || !content || !topRow || !telemetry) return;
    const issues = [];
    const expect = (condition, message) => { if (!condition) issues.push(message); };
    const zeroMargins = (element, name) => {
      const style = getComputedStyle(element);
      for (const side of ["marginTop", "marginRight", "marginBottom", "marginLeft"]) {
        expect(approx(parseFloat(style[side]), 0), `${name} ${side}=${style[side]}`);
      }
    };
    const gapValues = (gaps, expected, name) => {
      expect(gaps.every((gap) => approx(gap, expected)), `${name} gaps ${gaps.map((gap) => gap.toFixed(2)).join(",") || "none"} != ${expected.toFixed(2)}px`);
    };
    const gridSpacing = (selector, childSelector) => {
      for (const grid of qa(card, selector).filter((item) => api.isVisible(item))) {
        const style = getComputedStyle(grid);
        expect(approx(parseFloat(style.rowGap), gapY) && approx(parseFloat(style.columnGap), gapX), `${selector} gap ${style.rowGap}/${style.columnGap} != ${gapY.toFixed(2)}/${gapX.toFixed(2)}px`);
        const items = Array.from(grid.children).filter((child) => child.matches(childSelector) && api.isVisible(child));
        if (!items.length) continue;
        const gaps = boxGaps(items);
        gapValues(gaps.horizontal, gapX, `${selector} horizontal`);
        gapValues(gaps.vertical, gapY, `${selector} vertical`);
      }
    };
    const ts = getComputedStyle(telemetry);
    const gapX = parseFloat(ts.columnGap); const gapY = parseFloat(ts.rowGap);
    check(Number.isFinite(gapX) && Number.isFinite(gapY) && gapX >= 0 && gapY >= 0, `${label}: tile gaps resolve (${gapX}/${gapY})`);
    const rootStyle = getComputedStyle(cardEl);
    check(rootStyle.getPropertyValue("--wa3-grid-gap").trim().length > 0, `${label}: canonical --wa3-grid-gap token is defined`);
    check(!rootStyle.getPropertyValue("--wa3-tile-gap-x").trim() && !rootStyle.getPropertyValue("--wa3-tile-gap-y").trim(), `${label}: split legacy tile-gap X/Y tokens are removed`);
    if (expectedGaps) check(approx(gapX, expectedGaps.x) && approx(gapY, expectedGaps.y), `${label}: configured tile gaps ${gapX.toFixed(2)}/${gapY.toFixed(2)} != ${expectedGaps.x}/${expectedGaps.y}px`);
    const cs = getComputedStyle(content);
    expect(cs.display === "grid" && approx(parseFloat(cs.rowGap), gapY) && approx(parseFloat(cs.columnGap), gapY), `.wa3-content display/gap ${cs.display}/${cs.gap} != grid/${gapY.toFixed(2)}px`);
    expect(approx(parseFloat(getComputedStyle(topRow).marginBottom), gapY), `top row margin-bottom ${getComputedStyle(topRow).marginBottom} != ${gapY.toFixed(2)}px`);
    if (header) expect(approx(parseFloat(getComputedStyle(header).marginBottom), 12), `header margin-bottom must stay 12px`);
    const blocks = Array.from(content.children).filter((element) => api.isVisible(element));
    if (blocks[0]) expect(approx(blocks[0].getBoundingClientRect().top - topRow.getBoundingClientRect().bottom, gapY), `top row to first content gap != ${gapY.toFixed(2)}px`);
    for (const block of blocks) zeroMargins(block, `content ${block.className || block.tagName}`);
    for (let index = 1; index < blocks.length; index += 1) {
      const gap = blocks[index].getBoundingClientRect().top - blocks[index - 1].getBoundingClientRect().bottom;
      expect(approx(gap, gapY), `content gap before ${blocks[index].className || blocks[index].tagName} = ${gap.toFixed(2)}px != ${gapY.toFixed(2)}px`);
    }
    for (const section of qa(card, ".wa3-section").filter((item) => api.isVisible(item))) {
      const ss = getComputedStyle(section);
      expect(ss.display === "flex" && ss.flexDirection === "column" && approx(parseFloat(ss.rowGap), gapY), `section ${section.className} flex/gap ${ss.display}/${ss.gap} != column/${gapY.toFixed(2)}px`);
      zeroMargins(section, `section ${section.className}`);
      const head = section.querySelector(":scope > .wa3-section-head"); const body = section.querySelector(":scope > .wa3-section-body");
      if (!head || !body || !api.isVisible(head) || !api.isVisible(body)) continue;
      const headStyle = getComputedStyle(head); const bodyStyle = getComputedStyle(body);
      expect(approx(parseFloat(headStyle.paddingTop), 0) && approx(parseFloat(headStyle.marginTop), 0) && approx(parseFloat(headStyle.marginBottom), 0), `section head ${section.className} has extra padding/margins`);
      expect(approx(parseFloat(bodyStyle.paddingTop), 0), `section body ${section.className} has extra top padding`);
      zeroMargins(body, `section body ${section.className}`);
      expect(bodyStyle.display === "flex" && bodyStyle.flexDirection === "column" && approx(parseFloat(bodyStyle.rowGap), gapY), `section body ${section.className} flex/gap ${bodyStyle.display}/${bodyStyle.gap} != column/${gapY.toFixed(2)}px`);
      const headToBody = body.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
      expect(approx(headToBody, gapY), `section ${section.className} head-to-body ${headToBody.toFixed(2)}px != ${gapY.toFixed(2)}px`);
      const bodyKids = visibleDirectChildren(body);
      for (const child of bodyKids) zeroMargins(child, `section body child ${child.className || child.tagName}`);
      for (let index = 1; index < bodyKids.length; index += 1) {
        const gap = bodyKids[index].getBoundingClientRect().top - bodyKids[index - 1].getBoundingClientRect().bottom;
        expect(approx(gap, gapY), `section body child gap ${gap.toFixed(2)}px != ${gapY.toFixed(2)}px`);
      }
      if (bodyKids[0]) {
        const gap = bodyKids[0].getBoundingClientRect().top - head.getBoundingClientRect().bottom;
        expect(approx(gap, gapY), `section ${section.className} head-to-content ${gap.toFixed(2)}px != ${gapY.toFixed(2)}px`);
      }
    }
    gridSpacing(".wa3-telemetry", ".wa3-telemetry-tile");
    gridSpacing(".wa3-status-grid", ".wa3-status-tile");
    gridSpacing(".wa3-settings-grid", "[data-wa3-setting]");
    gridSpacing(".wa3-custom-grid", ".wa3-custom-tile");
    gridSpacing(".wa3-extra-groups", ".wa3-extra-group");
    gridSpacing(".wa3-extra-row", ".wa3-extra-chip");
    gridSpacing(".wa3-error-list", ".wa3-error-item");
    const diagnostics = q(card, "[data-wa3-diag-panel]");
    if (diagnostics && api.isVisible(diagnostics)) {
      const ds = getComputedStyle(diagnostics);
      expect(ds.display === "flex" && ds.flexDirection === "column" && approx(parseFloat(ds.rowGap), gapY), `diagnostics panel gap ${ds.gap} != ${gapY.toFixed(2)}px`);
      const groups = visibleDirectChildren(diagnostics, ".wa3-diag-group");
      gapValues(boxGaps(groups).vertical, gapY, "diagnostics group");
      for (const group of groups) {
        zeroMargins(group, "diagnostic group");
        const gs = getComputedStyle(group);
        expect(gs.display === "flex" && gs.flexDirection === "column" && approx(parseFloat(gs.rowGap), gapY), `diagnostic group gap ${gs.gap} != ${gapY.toFixed(2)}px`);
        const title = group.querySelector(":scope > .wa3-diag-group-title"); const rows = group.querySelector(":scope > .wa3-diag-rows");
        if (title) zeroMargins(title, "diagnostic title");
        if (rows) {
          const rs = getComputedStyle(rows);
          expect(rs.display === "flex" && rs.flexDirection === "column" && approx(parseFloat(rs.rowGap), gapY), `diagnostic rows gap ${rs.gap} != ${gapY.toFixed(2)}px`);
          const rowItems = visibleDirectChildren(rows, ".wa3-diag-row");
          for (const row of rowItems) zeroMargins(row, "diagnostic row");
          gapValues(boxGaps(rowItems).vertical, gapY, "diagnostic row");
          if (title && rowItems[0]) expect(approx(rowItems[0].getBoundingClientRect().top - title.getBoundingClientRect().bottom, gapY), "diagnostic title-to-rows gap mismatch");
        }
      }
    }
    check(issues.length === 0, `${label}: spacing issues (${issues.length}): ${issues.slice(0, 5).join(" | ")}`);
    noHorizontalOverflow(card, label);
    const contained = qa(card, ".wa3-top-pill").filter((pill) => api.isVisible(pill)).every((pill) => {
      const r = pill.getBoundingClientRect(); const row = pill.closest(".wa3-top-row").getBoundingClientRect();
      return r.left >= row.left - 1 && r.right <= row.right + 1;
    });
    check(contained, `${label}: top pills stay inside the top row`);
  }
  function assertConnectionPill(card, label, expectedState = "on") {
    const pill = q(card, ".wa3-top-status"); const dot = pill && pill.querySelector(".wa3-status-dot"); const value = pill && pill.querySelector(".wa3-status-value");
    const reference = qa(card, ".wa3-top-date-time .wa3-top-pill").find((item) => api.isVisible(item));
    check(!!pill && !!dot && !!value && !!reference, `${label}: connection pill and neutral reference pill exist`);
    if (!pill || !dot || !value || !reference) return;
    const expectedText = { on: "Połączono", off: "rozłączono", unavailable: "niedostępny", unknown: "nieznany", missing: "brak połączenia" }[expectedState];
    eq(text(value), expectedText, `${label}: connection status text`);
    const ps = getComputedStyle(pill); const ds = getComputedStyle(dot); const vs = getComputedStyle(value); const rs = getComputedStyle(reference);
    eq(pill.classList.contains("is-offline"), expectedState !== "on", `${label}: offline class matches status`);
    check(approx(parseFloat(ps.height), 28), `${label}: pill height stays 28px`);
    check(ps.paddingLeft === rs.paddingLeft && ps.paddingRight === rs.paddingRight, `${label}: pill padding matches other top pills`);
    check(ps.borderRadius === rs.borderRadius, `${label}: pill radius matches other top pills`);
    check(ps.borderTopWidth === rs.borderTopWidth && ps.borderTopStyle === rs.borderTopStyle, `${label}: pill border matches neutral top pill`);
    check(colorsClose(ps.backgroundColor, rs.backgroundColor), `${label}: pill background stays neutral (${ps.backgroundColor})`);
    check(!isGreenish(ps.backgroundColor), `${label}: pill background carries no green tint`);
    const dotSize = parseFloat(ds.width);
    check(approx(dotSize, parseFloat(ds.height)) && dotSize >= 4 && dotSize <= 6.2, `${label}: status dot stays a 4-6px circle`);
    const dotRect = dot.getBoundingClientRect(); const valueRect = value.getBoundingClientRect();
    const dotTextGap = valueRect.left - dotRect.right;
    check(dotTextGap >= 4 && dotTextGap <= 6.5 && approx(dotTextGap, parseFloat(ps.gap), 0.8), `${label}: dot-to-text gap ${dotTextGap.toFixed(2)} matches pill gap`);
    const pillBg = ps.backgroundColor; const textColor = vs.color;
    if (expectedState === "on") {
      check(isGreenish(ds.backgroundColor), `${label}: connected dot is green (${ds.backgroundColor})`);
      check(colorsClose(textColor, rs.color), `${label}: connected label uses normal text colour (${textColor})`);
      check(ps.fontWeight === rs.fontWeight, `${label}: connected label uses normal pill weight`);
      check(!isGreenish(textColor), `${label}: connected label is not green`);
      check(contrast(textColor, pillBg) >= 4.5, `${label}: connected label remains readable (${contrast(textColor, pillBg).toFixed(2)})`);
    } else {
      check(isReddish(ds.backgroundColor), `${label}: offline/error dot keeps error colour (${ds.backgroundColor})`);
      check(isReddish(textColor), `${label}: offline/error label keeps error colour`);
      check(contrast(textColor, pillBg) >= 4.5, `${label}: offline/error label remains readable (${contrast(textColor, pillBg).toFixed(2)})`);
    }
  }
  async function fullScenarioConfig() {
    return baseConfig({
      name: "Rekuperacja",
      sections: { diagnostics: true },
      tiles: [
        { id: "custom-co2", entity_key: "extsen_co2th_co2_dayzone", label: "CO₂ dzień", order: 1 },
        { id: "custom-temp", entity_key: "extsen_th_temp_livingroom", label: "Temperatura salon", order: 2 },
        { id: "custom-hum", entity_key: "extsen_th_humidity_livingroom", label: "Wilgotność salon", order: 3 },
        { id: "custom-out", entity_key: "outdoor_temp", label: "Temperatura zewnętrzna", order: 4 },
      ],
    });
  }
  const fullSensorOptions = {
    byKey: {
      extsen_th_temp_livingroom: "21.4", extsen_th_humidity_livingroom: "48", extsen_th_temp_bathroom1: "23.1", extsen_th_humidity_bathroom1: "55",
      extsen_th_temp_bathroom2: "22.7", extsen_th_humidity_bathroom2: "53", extsen_co2th_temp_dayzone: "22.2", extsen_co2th_humidity_dayzone: "46",
      extsen_co2th_co2_dayzone: "790", extsen_co2th_temp_nightzone: "20.1", extsen_co2th_humidity_nightzone: "47", extsen_co2th_co2_nightzone: "850",
    },
  };

  async function run() {
    await group("initialization and navigation", async () => {
      api.applyTheme("default-light");
      const { card } = await fresh(baseConfig({ name: "Rekuperacja" }));
      eq(window.WanasAdaptiveV3Card.version, "3.8.22", "public version");
      eq(window.WanasAdaptiveV3Card.schemaVersion, 4, "public schema version");
      eq(card.dataset.wa3Version, "3.8.22", "card version dataset");
      check(!!customElements.get("wanas-adaptive-v3-card") && !!customElements.get("wanas-adaptive-v3-card-editor"), "card and editor are registered");
      check(api.isVisible(q(card, ".wa3-top-row")) && qa(card, ".wa3-top-pill").length === 3, "status/date/time pills render");
      check(!!q(card, '[data-wa3-header-shortcut="cooler_mode"]') && !!q(card, '[data-wa3-header-shortcut="fireplace_mode"]'), "Cooling and Fireplace shortcuts render");
      eq(qa(card, '[data-wa3-header-nav]').length, 2, "Settings and Schedule navigation pills");
      eq(q(card, ".wa3-settings-list"), null, "settings are initially closed");
      assertMainView(card, "initial light");
      await assertScheduleView(card, "navigation schedule");
      check(q(card, '[data-wa3-header-nav="schedule"]').getAttribute("aria-pressed") === "true" && q(card, ".wa3-settings-list") === null, "opening schedule keeps settings closed");
      await assertSettingsView(card, "navigation settings");
      check(q(card, '[data-wa3-header-nav="settings"]').getAttribute("aria-pressed") === "true" && q(card, ".wa3-schedule-wrap") === null, "switching to settings closes schedule");
      q(card, '[data-wa3-header-nav="settings"]').click();
      await api.waitFrames(2);
      check(q(card, '[data-wa3-header-nav="settings"]').getAttribute("aria-pressed") === "false" && q(card, "[data-wa3-settings-grid]") === null, "second click closes settings");
      eq(test.serviceCalls.length, 0, "rendering and navigation do not call services");
    });

    await group("functional: settings and ventilation control", async () => {
      api.applyTheme("default-light");
      const { card, hass } = await fresh(baseConfig(), {}, "settings");
      const toggle = q(card, '[data-action="toggle-switch"][data-key="summer_bypass_mode"]');
      toggle.click();
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "switch service completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "switch", "switch domain");
      eq(test.serviceCalls[0].service, "turn_on", "switch turn_on");
      eq(test.serviceCalls[0].data.entity_id, api.id("summer_bypass_mode"), "switch entity mapping");
      eq(hass.states[api.id("summer_bypass_mode")].state, "on", "switch state applied without writing config");
      check(toggle.getAttribute("aria-checked") === "true" && text(q(card, '[data-wa3-setting-value="summer_bypass_mode"]')) === "włączone", "switch UI follows state");
      toggle.click();
      check(await api.waitFor(() => test.serviceCalls.length === 2 && !card._ui.busy), "second switch service completes");
      eq(test.serviceCalls[1].service, "turn_off", "second click turns switch off");

      api.resetRecorders();
      q(card, '[data-action="open-setting-modal"][data-key="party_mode"]').click();
      await api.waitFrames(2);
      check(!!api.modalHost() && api.isVisible(api.modalQuery('[role="dialog"]')), "numeric setting opens an accessible modal");
      eq(text(api.modalQuery(".wa3-modal-title")), "Impreza", "modal title uses friendly setting label");
      const range = api.modalQuery("input.wa3-vrange");
      check(!!range && getComputedStyle(range).writingMode.includes("vertical"), "vertical range control is rendered");
      await setRange(range, 30, false);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "30 min", "range preview updates live");
      eq(test.serviceCalls.length, 0, "preview does not save before interaction ends");
      range.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "settings autosave completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "number", "setting uses number domain");
      eq(test.serviceCalls[0].service, "set_value", "setting uses set_value");
      eq(test.serviceCalls[0].data.entity_id, api.id("party_mode"), "setting entity mapping");
      eq(test.serviceCalls[0].data.value, 30, "saved setting value");
      eq(hass.states[api.id("party_mode")].state, "30", "mock state updated");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "30 min", "setting tile reflects saved value");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "30 min", "modal stays open with saved value");
      api.resetRecorders();
      await setInput(api.modalQuery("[data-wa3-modal-number]"), 999);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 0, "invalid value is not sent");
      check(text(api.modalQuery(".wa3-modal-error")).includes("zakresie"), "range validation error is shown");
      eq(hass.states[api.id("party_mode")].state, "30", "invalid value leaves device state unchanged");
      await closeModal(card);
      eq(api.modalHost(), null, "close button dismisses modal");
      eq(test.serviceCalls.length, 0, "closing after validation error does not save");

      q(card, '[data-action="open-setting-modal"][data-key="manual_fan_speed"]').click();
      await api.waitFrames(2);
      api.resetRecorders();
      const fan = api.modalQuery("input.wa3-vrange");
      await setRange(fan, 0, true);
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "ventilation speed command completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "number", "fan speed uses number domain");
      eq(test.serviceCalls[0].data.entity_id, api.id("manual_fan_speed"), "fan speed entity mapping");
      eq(test.serviceCalls[0].data.value, 0, "fan speed stop command value");
      eq(hass.states[api.id("manual_fan_speed")].state, "0", "ventilation control state updated");
      check(text(api.modalQuery("[data-wa3-modal-value]")).includes("postój"), "zero speed is presented as stop");
      await closeModal(card);
    });

    await group("functional: schedule editing", async () => {
      api.applyTheme("default-light");
      const { card, hass } = await fresh(baseConfig(), {}, "schedule");
      await openSection(card, "schedule");
      q(card, '[data-action="select-day"][data-day="1"]').click();
      await api.waitFrames(2);
      api.resetRecorders();
      q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]').click();
      await api.waitFrames(2);
      check(!!api.modalHost(), "schedule speed cell opens modal");
      eq(text(api.modalQuery(".wa3-modal-title")), "Ustaw wydajność", "speed modal title");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "2", "speed modal initial value");
      const slider = api.modalQuery("input.wa3-vrange");
      await setRange(slider, 3, false);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "3", "speed preview updates live");
      eq(test.serviceCalls.length, 0, "speed preview is local until commit");
      slider.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "schedule speed save completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "wanas", "schedule domain");
      eq(test.serviceCalls[0].service, "update_weekly_schedule_zone", "schedule service");
      deepScheduleCheck(test.serviceCalls[0].data, { device_id: "dev-mock-wanas", day: 1, zone: 1, speed: 3 });
      eq(hass.states[api.id("weekly_schedule")].attributes["1"]["1"].speed, 3, "mock schedule state updated");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "3", "schedule cell reflects saved speed");
      await closeModal(card);
      eq(test.serviceCalls.length, 1, "closing saved schedule modal does not duplicate service");

      api.resetRecorders();
      q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]').click();
      await api.waitFrames(2);
      eq(text(api.modalQuery(".wa3-modal-title")), "Ustaw temperaturę", "temperature modal title");
      const temp = api.modalQuery("input.wa3-vrange");
      await setRange(temp, 21, true);
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "schedule temperature save completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].data.temp, 21, "temperature payload");
      eq(test.serviceCalls[0].data.speed, undefined, "temperature call omits speed");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "21°C", "schedule cell reflects saved temperature");
      await closeModal(card);
    });

    await group("functional: diagnostics and unavailable data", async () => {
      api.applyTheme("default-light");
      const config = baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } });
      const { card, hass } = await fresh(config, { deviceMeta: { manufacturer: "Wanas", model: "Display V2", sw_version: "0.2.1", serial_number: "SN-MOCK-001" } });
      const details = q(card, "details[data-wa3-diagnostics-details]");
      check(!!details && !details.open, "diagnostics start collapsed");
      q(card, ".wa3-diag-summary").click();
      await api.waitFrames(2);
      const value = (key) => text(q(card, `[data-wa3-diag-row="${key}"] .wa3-diag-value`));
      check(api.isVisible(q(card, "[data-wa3-diag-panel]")), "diagnostics panel expands");
      eq(value("device-name"), "Wanas 355V XF (mock)", "device name from registry");
      eq(value("manufacturer"), "Wanas", "manufacturer from registry");
      eq(value("model"), "Display V2", "model from registry");
      eq(value("card-version"), "3.8.22", "diagnostics card version");
      eq(value("connection"), "Połączono", "connection status from entity");
      check(value("summary-message").includes("Komunikacja działa poprawnie"), "healthy diagnostics summary");

      hass.states[api.id("outdoor_temp")].state = "unavailable";
      hass.states[api.id("supply_airflow")].state = "unknown";
      delete hass.states[api.id("filter_wear_status")];
      api.resetRecorders();
      card.hass = hass;
      await api.waitFrames(3);
      check(api.isVisible(q(card, ".wa3-card")) && qa(card, ".wa3-status-tile").length === 6, "card remains rendered with unavailable/unknown/missing data");
      const filterTile = q(card, '[data-wa3-function="filter_wear_status"]');
      check(filterTile.classList.contains("wa3-status-tile") && /unavailable|unknown|missing/.test(filterTile.dataset.state || "") && text(filterTile).length > 0, "missing entity degrades to an unavailable tile");
      check(q(card, ".wa3-diag-summary") && value("card-version") === "3.8.22", "diagnostics remains available after state degradation");
      noHorizontalOverflow(card, "degraded data");
      eq(test.jsErrors.length + test.consoleErrors.length, 0, "degraded states do not produce runtime errors");
    });

    const sizes = [280, 390, 610];
    for (const themeName of ["default-light", "default-dark"]) {
      await group(`independence: standard HA ${themeName} without Halcyon`, async () => {
        for (const width of sizes) {
          cleanup(); api.applyTheme(themeName);
          const rootStyle = getComputedStyle(document.documentElement);
          const halcyonProps = Array.from(document.documentElement.style).filter((key) => key.startsWith("--halcyon") || key === "--hx-g");
          eq(halcyonProps.length, 0, `${themeName} ${width}: no Halcyon custom properties are defined`);
          check(typeof window.Halcyon === "undefined" && !customElements.get("halcyon-sensor-card"), `${themeName} ${width}: no Halcyon runtime or elements are loaded`);
          check(!rootStyle.getPropertyValue("--halcyon-pad") && !rootStyle.getPropertyValue("--halcyon-on"), `${themeName} ${width}: inherited Halcyon values are absent`);
          const { card } = await fresh(baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } }));
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const label = `${themeName} ${width}px`;
          assertMainView(card, label);
          const cardEl = q(card, ".wa3-card"); const cs = getComputedStyle(cardEl);
          check(parseColor(cs.backgroundColor)?.a === 1 && parseColor(getComputedStyle(q(card, ".wa3-status-tile")).backgroundColor)?.a === 1, `${label}: standard HA supplies opaque card and tile backgrounds`);
          eq(getComputedStyle(q(card, ".wa3-tile-value-number")).fontWeight, "650", `${label}: compact fallback weight`);
          eq(getComputedStyle(q(card, ".wa3-efficiency-value")).fontWeight, "600", `${label}: reading fallback weight`);
          await assertSettingsView(card, label);
          q(card, '[data-action="open-setting-modal"][data-key="party_mode"]').click(); await api.waitFrames(2);
          check(!!api.modalHost() && api.isVisible(api.modalQuery('[role="dialog"]')), `${label}: modal opens with only HA tokens`);
          eq(text(api.modalQuery(".wa3-modal-title")), "Impreza", `${label}: modal content visible`);
          const modalPanel = api.modalQuery(".wa3-modal-panel");
          check(!!modalPanel && parseColor(getComputedStyle(modalPanel).backgroundColor)?.a === 1 && contrast(getComputedStyle(api.modalQuery(".wa3-modal-title")).color, getComputedStyle(modalPanel).backgroundColor) >= 3, `${label}: modal surface and title remain readable`);
          api.resetRecorders();
          const modalRange = api.modalQuery("input.wa3-vrange");
          await setRange(modalRange, 30, true);
          check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), `${label}: modal interaction completes`);
          eq(test.serviceCalls[0].domain, "number", `${label}: interaction sends existing service`);
          await closeModal(card);
          await assertScheduleView(card, label);
          await assertDiagnosticsView(card, label);
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
        }
      });
    }

    const profiles = [
      ["halcyon-v1152-modern-dark", 650, 600], ["halcyon-v1152-modern-light", 650, 600],
      ["halcyon-v1152-minimal-dark", 280, 580], ["halcyon-v1152-minimal-light", 280, 580],
      ["halcyon-v1152-tactile-dark", 700, 600], ["halcyon-v1152-tactile-light", 700, 600],
    ];
    await group("visual: selected Halcyon profiles at 280/390/610 px", async () => {
      for (const [themeName, tileWeight, readingWeight] of profiles) {
        api.applyTheme(themeName);
        check(Array.from(document.documentElement.style).some((key) => key.startsWith("--halcyon-")), `${themeName}: real profile tokens are active`);
        for (const width of sizes) {
          cleanup(); api.applyTheme(themeName);
          const { card } = await fresh(baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } }));
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const label = `${themeName.replace("halcyon-v1152-", "")} ${width}px`;
          assertMainView(card, label);
          eq(getComputedStyle(q(card, ".wa3-tile-value-number")).fontWeight, String(tileWeight), `${label}: profile compact numeric weight`);
          eq(getComputedStyle(q(card, ".wa3-efficiency-value")).fontWeight, String(readingWeight), `${label}: profile reading weight`);
          await assertScheduleView(card, label);
          await assertSettingsView(card, label);
          if (width === 390) await assertDiagnosticsView(card, label);
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
        }
      }
    });


    await group("visual: unified tile spacing and neutral connected status pill", async () => {
      const widths = [360, 390, 640, 1440];
      const themes = [
        ["default-light", 12], ["default-dark", 12],
        ["halcyon-v1152-modern-light", 12], ["halcyon-v1152-modern-dark", 12],
        ["halcyon-v1152-minimal-light", 16.8], ["halcyon-v1152-tactile-dark", 13.8],
      ];
      for (const [themeName, nominalGap] of themes) {
        for (const width of widths) {
          cleanup(); api.applyTheme(themeName);
          const { card } = await fresh(await fullScenarioConfig(), fullSensorOptions);
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const label = `${themeName} ${width}px`;
          assertUnifiedSpacing(card, `${label} main`, { x: nominalGap, y: nominalGap });
          assertConnectionPill(card, `${label} main`, "on");
          if (width === 360 && themeName === "default-light") {
            const telemetry = q(card, ".wa3-telemetry");
            const gaps = boxGaps(Array.from(telemetry.children).filter((tile) => api.isVisible(tile)));
            check(gaps.vertical.length >= 1 && gaps.vertical.every((gap) => approx(gap, 12)), "wrapped telemetry rows keep the 12px tile gap");
          }
          for (const view of ["settings", "schedule"]) {
            await openSection(card, view);
            assertUnifiedSpacing(card, `${label} ${view}`, { x: nominalGap, y: nominalGap });
            await openSection(card, view);
          }
          const summary = q(card, ".wa3-diag-summary");
          if (summary) { summary.click(); await api.waitFrames(3); }
          check(!!q(card, "[data-wa3-diag-panel]") && api.isVisible(q(card, "[data-wa3-diag-panel]")), `${label}: diagnostics panel opens for spacing check`);
          assertUnifiedSpacing(card, `${label} diagnostics`, { x: nominalGap, y: nominalGap });
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
        }
      }
      for (const [gapX, gapY] of [[12, 12], [16, 16], [14, 10], [0, 0]]) {
        for (const width of [360, 390, 640, 1440].filter((value) => gapX === 12 || value === 390 || value === 640)) {
          for (const themeName of gapX === 12 || gapX === 16 ? ["default-light", "halcyon-v1152-modern-dark"] : ["default-light", "halcyon-v1152-minimal-light"]) {
            cleanup(); api.applyTheme(themeName);
            const config = await fullScenarioConfig();
            config.function_tiles = { layout: { gap_x: gapX, gap_y: gapY } };
            const { card } = await fresh(config, fullSensorOptions);
            api.setStageWidth(width + 32); await api.waitFrames(3);
            const label = `custom gaps ${gapX}/${gapY} ${themeName} ${width}px`;
            assertUnifiedSpacing(card, `${label} main`, { x: gapX, y: gapY });
            await openSection(card, "settings");
            assertUnifiedSpacing(card, `${label} settings`, { x: gapX, y: gapY });
            eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
          }
        }
      }
      for (const [themeName, nominalGap] of themes) {
        for (const width of widths) {
          cleanup(); api.applyTheme(themeName);
          const config = await fullScenarioConfig(); config.function_tiles = { layout: { gap_x: 8, gap_y: 8 } };
          const { card } = await fresh(config, fullSensorOptions);
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const label = `legacy saved default gaps 8/8 ${themeName} ${width}px`;
          assertUnifiedSpacing(card, label, { x: nominalGap, y: nominalGap });
          const cardEl = q(card, ".wa3-card");
          check(!(cardEl.getAttribute("style") || "").includes("--wa3-grid-gap"), `${label}: legacy 8/8 inherits the canonical CSS token`);
          check(!getComputedStyle(cardEl).getPropertyValue("--wa3-compat-gap-x").trim(), `${label}: no compatibility override is emitted`);
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
        }
      }
      for (const themeName of ["default-light", "default-dark"]) {
        for (const state of ["off", "unavailable", "unknown", "missing"]) {
          cleanup(); api.applyTheme(themeName);
          const options = state === "missing" ? { ...fullSensorOptions, removeByKey: { connection_status: true } } : { ...fullSensorOptions, byKey: { ...fullSensorOptions.byKey, connection_status: state } };
          const { card } = await fresh(await fullScenarioConfig(), options);
          api.setStageWidth(422); await api.waitFrames(3);
          const label = `${themeName} 390px connection ${state}`;
          assertUnifiedSpacing(card, label, { x: 12, y: 12 });
          assertConnectionPill(card, label, state);
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
        }
      }
      cleanup(); api.applyTheme("default-light");
      const conditionOptions = { ...fullSensorOptions, byKey: { ...fullSensorOptions.byKey, connection_status: "off", extract_fan_error: "on" } };
      const { card: conditionalCard } = await fresh(await fullScenarioConfig(), conditionOptions);
      api.setStageWidth(422); await api.waitFrames(3);
      check(!!q(conditionalCard, ".wa3-banner.warn") && !!q(conditionalCard, "[data-wa3-errors]"), "conditional offline banner and error section render");
      assertUnifiedSpacing(conditionalCard, "conditional banner and errors 390px", { x: 12, y: 12 });
      cleanup(); api.applyTheme("default-light");
      const { card: reducedCard } = await fresh(baseConfig({ name: "Rekuperacja", sections: { diagnostics: false, extraSensors: false, customTiles: false } }));
      api.setStageWidth(392); await api.waitFrames(3);
      check(qa(reducedCard, ".wa3-status-tile").length === 6 && !q(reducedCard, "[data-wa3-extra-sensors]") && !q(reducedCard, "[data-wa3-custom-tiles]"), "conditionally hidden sections are absent");
      assertUnifiedSpacing(reducedCard, "hidden sections 360px", { x: 12, y: 12 });
    });

    await group("visual: diagram-to-tile gap matches the shared row gap", async () => {
      const widths = [360, 390, 640, 1440];
      const themeMatrix = [
        ["halcyon-v1152-modern-dark", 12], ["halcyon-v1152-modern-light", 12],
        ["halcyon-v1152-minimal-light", 16.8], ["halcyon-v1152-tactile-dark", 13.8],
        ["default-light", 12], ["default-dark", 12],
      ];
      const sameGap = (actual, expected) => approx(actual, expected, 0.15);
      const rowsOf = (elements) => {
        const entries = elements.map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0 && rect.height > 0).sort((a, b) => a.top - b.top || a.left - b.left);
        const rows = [];
        for (const rect of entries) {
          let row = rows.find((candidate) => Math.abs(candidate[0].top - rect.top) <= 2);
          if (!row) { row = []; rows.push(row); }
          row.push(rect);
        }
        return rows.map((row) => ({ top: Math.min(...row.map((rect) => rect.top)), bottom: Math.max(...row.map((rect) => rect.bottom)), count: row.length })).sort((a, b) => a.top - b.top);
      };
      const assertDiagramRhythm = (card, label, options = {}) => {
        const { expectedGap = null, expectWrapped = false, expectCustom = false } = options;
        const frame = q(card, "[data-wa3-diagram-frame]"); const wrap = q(card, "[data-wa3-diagram]"); const section = q(card, "[data-wa3-diagram-section]");
        const content = q(card, ".wa3-content"); const topRow = q(card, ".wa3-top-row"); const telemetry = q(card, ".wa3-telemetry"); const grid = q(card, ".wa3-status-grid");
        const telemetryTiles = qa(card, ".wa3-telemetry-tile").filter(api.isVisible); const functionTiles = qa(card, ".wa3-status-tile").filter(api.isVisible); const customTiles = qa(card, ".wa3-custom-tile").filter(api.isVisible);
        check(!!frame && !!wrap && !!section && !!content && !!topRow && !!telemetry && !!grid && telemetryTiles.length === 2 && functionTiles.length === 6, `${label}: diagram, telemetry and function tiles render`);
        if (!frame || !wrap || !section || !content || !topRow || !telemetry || !grid || telemetryTiles.length !== 2 || functionTiles.length !== 6) return null;
        const wrapStyle = getComputedStyle(wrap); const sectionStyle = getComputedStyle(section); const telemetryStyle = getComputedStyle(telemetry); const statusStyle = getComputedStyle(grid);
        const gapY = parseFloat(telemetryStyle.rowGap); const statusGapY = parseFloat(statusStyle.rowGap);
        check(Number.isFinite(gapY) && gapY > 0 && sameGap(statusGapY, gapY), `${label}: shared row gap resolves (${gapY}/${statusGapY})`);
        if (expectedGap !== null) check(sameGap(gapY, expectedGap), `${label}: theme row gap ${gapY.toFixed(2)} != ${expectedGap}px`);
        const frameRect = frame.getBoundingClientRect(); const wrapRect = wrap.getBoundingClientRect(); const sectionRect = section.getBoundingClientRect();
        check(sameGap(parseFloat(wrapStyle.paddingTop), 0) && sameGap(parseFloat(wrapStyle.paddingBottom), 0), `${label}: diagram wrapper has no vertical padding (${wrapStyle.paddingTop}/${wrapStyle.paddingBottom})`);
        check(sameGap(parseFloat(wrapStyle.marginTop), 0) && sameGap(parseFloat(wrapStyle.marginBottom), 0), `${label}: diagram wrapper has no vertical margins`);
        check(sameGap(parseFloat(sectionStyle.paddingTop), 0) && sameGap(parseFloat(sectionStyle.paddingBottom), 0) && sameGap(parseFloat(sectionStyle.marginTop), 0) && sameGap(parseFloat(sectionStyle.marginBottom), 0), `${label}: diagram section adds no vertical padding or margins`);
        check(sameGap(frameRect.top - wrapRect.top, 0) && sameGap(wrapRect.bottom - frameRect.bottom, 0) && sameGap(frameRect.top - sectionRect.top, 0) && sameGap(sectionRect.bottom - frameRect.bottom, 0), `${label}: diagram frame is flush with its layout container (${(frameRect.top - wrapRect.top).toFixed(3)}/${(wrapRect.bottom - frameRect.bottom).toFixed(3)})`);
        check(sameGap(parseFloat(telemetryStyle.paddingTop), 0) && sameGap(parseFloat(telemetryStyle.paddingBottom), 0) && sameGap(parseFloat(telemetryStyle.marginTop), 0) && sameGap(parseFloat(telemetryStyle.marginBottom), 0), `${label}: telemetry grid adds no outer padding or margins`);
        const telemetryRows = rowsOf(telemetryTiles); const functionRows = rowsOf(functionTiles);
        if (expectWrapped) check(telemetryRows.length >= 2, `${label}: telemetry wraps into multiple rows (${telemetryRows.length})`);
        if (expectCustom) check(customTiles.length === 4, `${label}: four conditional custom tiles render (${customTiles.length})`);
        const bands = telemetryRows.concat(functionRows).sort((a, b) => a.top - b.top);
        const rowGaps = bands.slice(1).map((band, index) => band.top - bands[index].bottom);
        const A = bands[0].top - frameRect.bottom; const B = rowGaps[0]; const C = rowGaps[1];
        check(sameGap(A, gapY), `${label}: A diagram → first row ${A.toFixed(2)}px != ${gapY.toFixed(2)}px`);
        if (rowGaps.length) check(rowGaps.every((gap) => sameGap(gap, gapY)), `${label}: consecutive tile-row gaps ${rowGaps.map((gap) => gap.toFixed(2)).join(",")} != ${gapY.toFixed(2)}px`);
        if (bands.length >= 3) check(sameGap(A, B) && sameGap(B, C), `${label}: A/B/C rhythm ${A.toFixed(2)}/${B.toFixed(2)}/${C.toFixed(2)} differs`);
        const blocks = visibleDirectChildren(content); const diagramIndex = blocks.indexOf(section);
        if (diagramIndex > 0) {
          const previous = blocks[diagramIndex - 1].getBoundingClientRect();
          check(sameGap(frameRect.top - previous.bottom, gapY), `${label}: preceding block → diagram frame ${(frameRect.top - previous.bottom).toFixed(2)}px != ${gapY.toFixed(2)}px`);
        } else if (diagramIndex === 0) {
          check(sameGap(frameRect.top - topRow.getBoundingClientRect().bottom, gapY), `${label}: top row → diagram frame ${(frameRect.top - topRow.getBoundingClientRect().bottom).toFixed(2)}px != ${gapY.toFixed(2)}px`);
        }
        return { gapY, A, B, C, bands, rowGaps, telemetryRows, functionRows };
      };
      const offlineOptions = { ...fullSensorOptions, byKey: { ...fullSensorOptions.byKey, connection_status: "off", extract_fan_error: "on" } };
      const hiddenConfig = (wide) => baseConfig({ name: "Rekuperacja", sections: { diagnostics: false, extraSensors: false, customTiles: false }, ...(wide ? { function_tiles: { layout: { columns: 2 } } } : {}) });
      const columnConfig = async (wide) => { const config = await fullScenarioConfig(); if (wide) config.function_tiles = { layout: { columns: 2 } }; return config; };
      for (const [themeName, nominalGap] of themeMatrix) {
        for (const width of widths) {
          const baseLabel = `${themeName} ${width}px`;
          cleanup(); api.applyTheme(themeName);
          const { card } = await fresh(await fullScenarioConfig(), fullSensorOptions);
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const standard = assertDiagramRhythm(card, `${baseLabel} standard`, { expectedGap: nominalGap, expectWrapped: width === 360, expectCustom: true });
          if (width === 1440) {
            check(!!standard && standard.bands.length === 2, `${baseLabel}: default wide grids occupy one tile row each`);
            cleanup(); api.applyTheme(themeName);
            const { card: splitCard } = await fresh(await columnConfig(true), fullSensorOptions);
            api.setStageWidth(width + 32); await api.waitFrames(3);
            const split = assertDiagramRhythm(splitCard, `${baseLabel} three compact rows`, { expectedGap: nominalGap });
            check(!!split && split.bands.length >= 4 && sameGap(split.A, split.B) && sameGap(split.B, split.C) && sameGap(split.C, split.gapY), `${baseLabel}: rendered A/B/C ${split ? [split.A, split.B, split.C].map((gap) => gap.toFixed(2)).join("/") : "missing"} != ${nominalGap}px`);
          } else {
            check(!!standard && standard.bands.length >= 3 && sameGap(standard.A, standard.B) && sameGap(standard.B, standard.C), `${baseLabel}: rendered A/B/C match the shared gap`);
          }
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${baseLabel} standard: no runtime, console or network errors`);

          cleanup(); api.applyTheme(themeName);
          const { card: hiddenCard } = await fresh(hiddenConfig(width === 1440), fullSensorOptions);
          api.setStageWidth(width + 32); await api.waitFrames(3);
          check(!q(hiddenCard, "[data-wa3-custom-tiles]") && !q(hiddenCard, "[data-wa3-extra-sensors]") && !q(hiddenCard, "[data-wa3-diagnostics]"), `${baseLabel}: hidden sections are absent`);
          assertDiagramRhythm(hiddenCard, `${baseLabel} hidden sections`, { expectedGap: nominalGap });

          cleanup(); api.applyTheme(themeName);
          const { card: diagCard } = await fresh(await columnConfig(width === 1440), fullSensorOptions);
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const summary = q(diagCard, ".wa3-diag-summary"); if (summary) { summary.click(); await api.waitFrames(3); }
          check(!!q(diagCard, "[data-wa3-diag-panel]") && api.isVisible(q(diagCard, "[data-wa3-diag-panel]")), `${baseLabel}: diagnostics panel opens`);
          assertDiagramRhythm(diagCard, `${baseLabel} diagnostics`, { expectedGap: nominalGap });

          cleanup(); api.applyTheme(themeName);
          const { card: offlineCard } = await fresh(await columnConfig(width === 1440), offlineOptions);
          api.setStageWidth(width + 32); await api.waitFrames(3);
          check(!!q(offlineCard, ".wa3-banner.warn") && !!q(offlineCard, "[data-wa3-errors]"), `${baseLabel}: offline banner and error section render`);
          assertDiagramRhythm(offlineCard, `${baseLabel} offline`, { expectedGap: nominalGap });
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${baseLabel}: no runtime, console or network errors`);
        }
      }
      for (const themeName of ["halcyon-v1152-modern-dark", "halcyon-v1152-modern-light"]) {
        cleanup(); api.applyTheme(themeName);
        const config = await fullScenarioConfig(); config.function_tiles = { layout: { gap_x: 12, gap_y: 12 } };
        const { card } = await fresh(config, fullSensorOptions);
        api.setStageWidth(422); await api.waitFrames(3);
        const label = `${themeName} 390px configured 12/12px`;
        const metrics = assertDiagramRhythm(card, label, { expectedGap: 12, expectCustom: true });
        check(!!metrics && metrics.bands.length >= 3 && sameGap(metrics.A, metrics.B) && sameGap(metrics.B, metrics.C) && sameGap(metrics.C, 12), `${label}: rendered A/B/C !== 12px`);
        eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
      }
    });

    eq(test.jsErrors.length, 0, "no JavaScript errors during browser suite");
    eq(test.consoleErrors.length, 0, "no console errors during browser suite");
    eq(test.consoleWarnings.length, 0, "no console warnings during browser suite");
    eq(test.wsCalls.length, 0, "no Home Assistant WebSocket calls");
    eq(test.networkAttempts.length, 0, "no network access attempts");
    window.__WA3_TEST_RESULTS__ = { done: true, passed, failed: failures.length, failures, groups, jsErrors: test.jsErrors, consoleErrors: test.consoleErrors, consoleWarnings: test.consoleWarnings, serviceCalls: test.serviceCalls.length, wsCalls: test.wsCalls.length, networkAttempts: test.networkAttempts.length };
  }

  function deepScheduleCheck(actual, expected) {
    for (const [key, value] of Object.entries(expected)) eq(actual[key], value, `schedule payload.${key}`);
    check(!("temp" in actual) && !("start" in actual) && !("end" in actual), "speed payload contains no unrelated fields");
  }

  run().catch((error) => {
    failures.push(`fatal browser test error: ${error && error.stack || error}`);
    window.__WA3_TEST_RESULTS__ = { done: true, passed, failed: failures.length, failures, groups, jsErrors: test.jsErrors, consoleErrors: test.consoleErrors, consoleWarnings: test.consoleWarnings, serviceCalls: test.serviceCalls.length, wsCalls: test.wsCalls.length, networkAttempts: test.networkAttempts.length };
  });
})();
