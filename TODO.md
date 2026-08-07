# Implementation TODO

## Phase 12 – Institutional-Grade Trading Terminal (Market View)

- [ ] 1. `AdvancedChart.jsx`: Upgrade chart rendering — premium candlesticks (border/width/wick/spacing), smooth anti-aliased EMA lines, improved Volume + RSI panels with bands, adaptive price & time formatting, professional crosshair with floating price/time labels, premium shimmer loading overlay, subtle watermark.
- [ ] 2. `utils/indicators.js`: Refine volume colors to premium palette.
- [ ] 3. `Markets.jsx`: Maximize chart area, reduce padding, better fullscreen (wrap whole workspace), responsive.
- [ ] 4. `index.css`: Add shimmer/spinner loading animation keyframes + helper classes.
- [ ] 5. Structure chart code for future AI overlay layers (Entry/SL/TP/Order Blocks/FVG/Liquidity/BOS/CHoCH) without redesign.
- [ ] 6. Run `npm run build` — must complete with 0 errors.
- [ ] 7. Verify all existing AI/trading features unchanged + high FPS.

---

## Phase 11 – UI/UX (Header Tabs + Full-Screen Dashboard / Market View / Build Strategy)

- [x] 1. `AnimatedCandles.jsx`: Canvas-based animated candlestick background (right→left scroll, random-walk market movement, Hammer/Shooting Star/Bullish Engulfing/Bearish Engulfing patterns, grid + price axis, DPR-aware resize).
- [x] 2. `EconomicCalendar.jsx`: Floating bottom-left panel with live Upcoming Events & High-Impact Market News, auto-updating timers/countdowns, impact color-coding (HIGH/MEDIUM/LOW), collapsible + responsive.
- [x] 3. `BuildStrategy.jsx`: Coming Soon page only.
- [x] 4. `Topbar.jsx`: Add center header tabs (Dashboard / Market View / Build Strategy) with framer-motion active indicator; keep existing header elements; add brand logo (sidebar hidden).
- [x] 5. `AppLayout.jsx`: Hide legacy sidebar (code kept for future use), route-aware padding (full-bleed pages), smooth tab transitions via AnimatePresence + motion.div around Outlet.
- [x] 6. `Dashboard.jsx`: Full-width/full-height animated candlestick background + centered hero + floating Economic Calendar bottom-left.
- [x] 7. `Markets.jsx`: Full width & full height terminal layout (measured flex chart height); all features unchanged.
- [x] 8. `App.jsx`: Add `/build-strategy` route; keep all legacy routes.
- [x] 9. Run `npm run build` in `dashboard/frontend` to verify no build errors.
- [x] 10. Manual verification of tab navigation (no reload), responsive layout, and full-screen pages.

---

## Phase 10 Verification & Decision Engine Fix

- [ ] 1. Add `_get_field(drawing, key, default)` helper to `decision_engine.py` supporting both dict and `Drawing` dataclass inputs.
- [ ] 2. Update `_structure_bias()`, `_zone_bias()`, `_fvg_bias()`, `_liquidity_bias()` to use the helper.
- [ ] 3. Add unit tests covering both dict and `Drawing` dataclass inputs for identical behavior.
- [ ] 4. Re-run full test suite (`pytest`).
- [ ] 5. Re-run frontend build (`npm run build`).
- [ ] 6. Verify BUY/SELL decisions are correctly generated when valid bullish/bearish drawings are present.

