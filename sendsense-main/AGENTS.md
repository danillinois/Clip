# Mobile Prototype Agent Guide

## Prototype Instructions

### AURA product decisions

- Keep the product mobile-first but easy to demo inside the desktop device frame.
- The primary flow is weekly progress -> upload/capture -> recording -> AI score and key clips -> profile history.
- Visual direction: use the supplied premium fitness-app collage as the current visual reference. Translate it into mobile UI with a white, warm-orange, and near-black palette, crisp white data cards, bold editorial numerals, compact metric labels, and athletic analysis language. Do not use pink anywhere in the app UI.
- The three primary tabs must remain fixed flush to the bottom of the app viewport, above protected device chrome, never at the top of a page. Use a visibly generous iOS-style custom tab bar with 76px of content height plus the device safe area. Maintain explicit padding between the top divider and icons, as well as between labels and the safe area; do not use an oversized floating pill.
- Label the raised central primary tab “上墙” and use a compact line icon depicting a climber reaching between holds; do not revert it to the generic “练习” label or a video-camera icon.
- Use `public/assets/aura/woman-climbing-atmosphere.png` as the semi-transparent atmospheric background across the upper portion of Home. Mirror it horizontally, render it in grayscale so photographed pink holds do not compete with the orange UI, preserve the climber as the focal point, and fade its lower 30% into the page rather than ending on a hard edge. Keep overlaid copy and training data legible.
- Home's Recent Practice section must list this week's captures by date in ascending order. Each card uses the supplied strict split layout: a compact capture index plus date, duration, and stuck-point count on the left; a light, near-transparent six-axis radar panel with orange data lines and the session score on the right. Never put the mini radar on a black block. Do not show a separate score tile, title, or play button in these Home cards.
- Profile starts with the “Ming” identity card, followed by the summary stats and the labeled six-axis radar for 技术、力量、耐力、柔韧、平衡、策略. Do not show the separate monthly-insight / `+18%` card. Use a light data card, gray grid, warm-orange fill/stroke, and a centered composite score; keep the values in `mockData.ts` for later API replacement. The Home date selection and Profile radar share the selected-day state.
- Profile's identity background image is full-bleed against the top, left, and right app edges, with rounding only on its lower corners. Keep Profile headings direct and free of English eyebrow labels above Ming、六维能力、我的练习.
- Profile keeps the existing full-bleed identity hero and six-axis radar, then folds CLIP profile data into restrained AURA sections: compact climbing-file tags, a three-item AI portrait, and a concise 2 × 3 expression/body-signal grid based on voice, reflection, haptics, motion stability, acceleration, and cadence.
- Keep Profile hero tags minimal: show only “2年” and “右侧主导”, aligned to the right of Ming's identity row. Do not show field labels, the personality badge, grade range, or body measurements in the hero.
- Home places the horizontally draggable date calendar directly above the recent-practice cards, without a separate “HISTORY / 最近练习” heading. Build it with the protected `Carousel`; tapping a date still changes the six-axis radar and composite score for that day. Keep difficulty and terrain cards as period summaries.
- Below Home's difficulty distribution, show a Wall/Terrain Ability card with a five-axis radar plus synchronized score bars for 垂直、斜板、仰角、屋檐、综合. Use the same warm-orange and neutral chart language as the six-axis radar.
- Use Roboto for Latin text, numbers, scores, and compact technical labels to give the interface a sharper athletic-tech character; keep PingFang SC / Noto Sans SC as the Chinese fallback for clarity.
- Follow the shared AURA design system in `DESIGN_SYSTEM.md`: 12px minimum captions, 14px body copy, tabular Roboto numerals, an 8px spacing grid, 20px page gutters, 12px control radii, and 18–20px card radii. Keep nested media at 8–12px and reserve fully rounded geometry for capsules and circular controls. Use Airbnb-like clarity and breathing room without adopting Airbnb's color palette.
- Keep the UI visually flat: use white pages, light warm-gray grouped surfaces, hairline dividers, and solid orange/black actions. Avoid elevated card shadows and glass blur outside image overlays; reserve any depth cue for device chrome or transient feedback only.
- Keep Home section titles Chinese-only. Do not add English eyebrow labels above 训练分析、难度分布、墙型能力, and use Chinese numbering for recent capture cards.
- Keep 10px of extra bottom margin below Home's September date carousel before the recent-practice cards.
- Keep the Home weekly-goal card visually close to the greeting/hero copy; use the compact 100px Home header height so the card begins slightly higher in the atmospheric image.
- Home's weekly-goal card uses an edit icon in its top-right corner. It opens a dedicated goal-settings screen where weekly session count and total minutes can be adjusted and saved back to Home.
- Keep the Chinese title “本周进度” visible at the top-left of Home's black weekly-goal card, opposite the edit icon.
- Use the supplied premium fitness-app collage (`codex-clipboard-29bd88a9-410c-4be7-9e5d-16c8875bb992.jpg`) as the current structural and color reference: bold editorial numerals, deep-black feature cards, clean white metric cards, dense but legible data modules, restrained 18–20px card radii, compact capsule labels, a raised central practice tab, and direct warm-orange highlights. Preserve the reference's white/orange/black balance.
- Use the generated project assets `climber-camera-session.png`, `climber-power-moment.png`, and `climber-balance-moment.png` for the media-led Practice/Camera, Result clips, and Profile surfaces. Keep their gray concrete, black sportswear, and orange-hold art direction consistent if more imagery is added.
- Practice uses a full-screen immersive photographic cover: darkened climbing image, large white/orange editorial copy in the lower half, camera as the dominant orange action, upload as a compact secondary action, and a dark translucent bottom tab bar over the image.
- Practice uses `public/assets/aura/practice-wall-loop.mp4` as its muted, looping background video, with `climber-camera-session.png` retained as the reduced-motion and loading fallback.
- Home defaults to a “综合馆” selector in place of the greeting and right-side initial avatar. Its in-phone overlay switches between the aggregate view and individual gyms, and the weekly summary, analysis metrics, difficulty distribution, and terrain ability must all update to the selected gym while preserving the existing AURA UI language.
- Keep mock data centralized and UI states explicit so backend engineers can replace them with API responses later.
- Home analysis may borrow information architecture from external dashboards—current ability stage, grade progression, strengths, focus areas, and cumulative metrics—but must keep AURA's own white/orange/near-black mobile UI instead of copying the reference's visual skin.
- After capture, Result follows the “Blue Project · V4” review pattern: project/result header, media-led AI tracking, selectable timestamped cruxes, explicit observation/reason/coaching analysis, and one focused adjustment for the next attempt. Keep this analysis content in the AURA orange/black/white system instead of returning to the former score-and-radar report.
- Result must use the shared AURA UI scale rather than the dense typography of the CLIP reference: no visible text below 12px, 14px body copy, 16–22px hierarchy, 20px page gutters/card padding, muted grouped surfaces, and 44–52px controls. Avoid duplicating the next-attempt recommendation in multiple cards.
- Capture is hardware-driven. The climbing clip starts and stops the recording; the app must never expose start/stop/upload controls. Keep the “上墙” tab and its immersive photographic cover, but replace the former camera/upload actions with a read-only status block: “等待硬件启动” when idle and “正在录像” with a live elapsed timer plus `attempt_id` while the clip is recording. The in-app camera screen has been removed. After the hardware stops and uploads, the app surfaces the new session automatically, and jumps to Result if the user is still on 上墙.
- The app follows the hardware hands-free: when the clip starts recording, the app switches to 上墙 on its own so the live status is visible from any tab; when a new attempt finishes uploading, it opens Result for that attempt. Detect new data with the latest attempt id, never the session id, because sessions are aggregated per device per day and their id stays constant across attempts. Result always reviews the latest attempt of the session, not the first one.
- Real backend data comes from the local `hardware-receiver` service through `src/liveData.ts`. Derived-from-sensor fields (dates, durations, attempt counts, IMU peaks used as cruxes, cadence, motion stability, video URLs) are real; fields that need AI analysis (score, six-axis dimensions, grades, terrain skills, gyms, coach copy, thumbnails) stay on `mockData.ts`. When the service is unreachable the UI silently falls back to full mock data.
- Result plays the real recorded MP4 when the backend provides one: selecting a crux seeks the video to that IMU peak, the scrub bar and timestamps follow real playback, and the clip reel seeks and plays instead of only swapping thumbnails.
- Result includes a horizontally draggable reel of 9:16 portrait action clips below the analysis. Use the protected `Carousel`, expose part of the next card as a swipe cue, keep titles and timestamps readable, and let tapping a clip select its related analysis marker and playback state.

In ChatGPT Work Mode, run `sites-preview start "$PWD"`, open `http://terminal.local:4173/` in the cloud browser, and verify the rendered app and its primary interactions. Keep that preview open and tell the user to inspect it in the cloud browser; do not present the local URL as a user-facing chat link. In Codex Desktop, run the local server yourself, open the preview in the in-app browser, and provide the clickable local URL. Do not deploy to Sites unless the user explicitly asks to share, publish, or deploy. Do not give the user server-start instructions when you can run it.

Before planning or implementing any mobile-app change, read this `AGENTS.md` in full. It is the source of truth for the template's runtime and component guidance.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

## Editing Boundary

- Build app-specific UI in `src/Prototype.tsx` and `src/prototype.css`.
- Treat `src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, `public/assets/iphone/`, `public/assets/android/`, `public/assets/status/`, `vite.config.ts`, `worker/index.js`, and `scripts/prepare-sites-build.mjs` as protected runtime files. Do not edit, replace, remove, or recreate them unless the user explicitly asks to change the mobile runtime itself. For an explicit runtime change, update the affected lock hashes only after verifying the new runtime behavior.
- Run `npm run check:runtime` before preview or handoff. If it fails, restore the protected runtime instead of weakening or bypassing the check.
- `npm run build` preserves the mobile runtime and prepares the static Cloudflare Worker output required by Sites. Before a Sites handoff, confirm `dist/client/index.html`, `dist/server/index.js`, `dist/.openai/hosting.json`, and source `.openai/hosting.json` exist, then run `npm run test:sites`. Do not replace this project with a Vinext starter.

## Runtime Contract

- Preserve the mobile device runtime unless the user's task explicitly asks otherwise. Do not replace it with a standalone page. Visual fidelity applies to app-owned content inside the device screen, not to template-owned device chrome.
- Keep `App` composed around `PhoneFrame` -> `KeyboardProvider`, with `StatusBar`, app content, `HomeIndicator`, and `KeyboardDock` mounted inside the phone frame. `StatusBar` and the iOS home indicator are overlaid device chrome. When the Android keyboard is closed, the app viewport reserves the protected navigation-bar region instead of painting behind it. When the Android keyboard is open, preserve the current full-screen keyboard layout: its asset includes the IME navigation strip and the separate black navigation bar is hidden. iOS screens continue to paint behind the home-indicator area and own their safe-area content padding.
- Preserve the `iPhone` / `Pixel 10` device picker and both calibrated device presets. The Pixel screen is `427 x 952`; its `32 x 32` camera circle and `public/assets/android/navigation-bar.svg` bottom navigation bar are protected device chrome, not app content.
- Preserve the device picker's intentionally lightweight Codex styling in the top-right corner: its trigger wrapper is borderless and transparent, its trigger sizes to content, and its right-aligned menu uses the compact 3px inset plus the specified hairline and elevation shadow layers. Keep the prototype root and default app screen white.
- Preserve `StatusBar` as live device chrome, including its platform-specific typography, source status-icon assets, and spacing. Pixel 10 uses Roboto, Android indicators, and 32px top, left, and right padding. iPhone uses its iOS indicators, system typography, and calibrated spacing. Do not hardcode screenshot times like `9:41` into the status bar, replace its real-time clock, or move status bar content into app markup unless the user explicitly asks for a fixed/mock device time.
- `PhoneFrame` owns the calibrated device frame, screen portal, device picker, camera cutout, and custom cursor. Keep device assets in `public/assets/iphone/` and `public/assets/android/`; if an asset fails to load, repair the asset path or restore the asset instead of removing the frame, keyboard, or image render.
- Use `MobileScroll` directly for simple single-screen prototypes. Use `FlowStack` for conventional multi-screen flows whose routes can own their fixed header and footer; when using it, define each route as a `FlowScreen`: `{ id, header?, headerHeight?, footer?, footerHeight?, render }`, and use `flow.push(screen)`, `flow.pop()`, and `flow.replace(screen)` from `FlowStack` render callbacks or `useFlow()` instead of introducing another router.
- Use `Carousel` for a carousel, horizontal rail, swipeable cards, image or media strip, horizontally scrollable cards, chip rail, or other horizontal collection.
- For a layered app shell—such as a persistent composer, independently presented sheet, pushed/peek sidebar, or app-wide transition—compose directly in `Prototype.tsx` rather than forcing it through `FlowStack`. Keep app-owned fixed chrome as sibling layers outside `MobileScroll`.
- When using `FlowScreen`, put route-owned fixed headers or footers in `FlowScreen.header` or `FlowScreen.footer`. Set `headerHeight` to the visible app-toolbar height; `FlowStack` adds the device's top safe-area/status-bar inset automatically. Do not include `StatusBar` or its height in the header. Set `footerHeight` to the full app-footer height. `FlowScreen.footer` is an overlay, not reserved layout space; screens using it must add their own bottom content padding such as `padding-bottom: calc(var(--flow-footer-height) + var(--mobile-safe-area-height) + 24px)` so final content can scroll above the footer while still painting behind it.
- Render only scrollable content inside `MobileScroll`; it is for content that should move with scroll and rubber-band overscroll. Keep app-owned headers, nav bars, tabs, composers, and overlays outside it. This keeps scroll physics, safe areas, keyboard insets, scrollbars, and drag click suppression active without letting content paint under fixed chrome.
- Buttons, links, cards, and images inside `MobileScroll` should still allow drag scrolling when the pointer moves beyond tap slop. Use `data-scroll-drag="ignore"` only for rare controls that must own the drag gesture themselves.
- Do not add `var(--keyboard-height)` to ordinary screen/content padding inside `MobileScroll`; the scroll viewport already shrinks above the simulated keyboard. For custom fixed composers, search bars, or toast chrome, use `useKeyboardInsets().bottomInset`. It is relative to the app viewport: Android returns `0` while the closed-keyboard viewport already reserves navigation, then returns the keyboard height while open; iOS continues to clear the home indicator while closed and ride directly above the keyboard while open. Do not pin custom bottom chrome to `bottom: 0` or only `keyboardHeight`.
- Use `KeyboardInput`, `KeyboardTextarea`, or `MobileTextField` for every text-entry control. A raw `input` or `textarea` disconnects focus, keyboard animation, safe-area insets, and attached surfaces.
- Use `BottomSheet` for phone-scoped sheets. Its props are `open`, `onOpenChange`, `title`, optional `description`, optional `snap`, and `children`; it renders through the phone screen portal and dismisses the keyboard before opening.

## Horizontal Carousels

- Use `Carousel` for horizontally draggable cards, images, media, chips, or other horizontal collections. Do not recreate these with `overflow-x`, custom pointer handlers, or a generic div.
- `Carousel` can be nested directly inside `MobileScroll`. It owns horizontal gestures and automatically yields vertical gestures to the parent.
- Never put `data-scroll-drag="ignore"` on or around a `Carousel`; doing so prevents vertical parent scrolling when a gesture begins inside it.
- Do not add CSS scroll snapping to `Carousel`; its runtime owns momentum and release motion.
- Use `data-scroll-drag="ignore"` only when a control must prevent parent scrolling in every drag direction.

See `src/mobile/COMPONENTS.md` for the full component and gesture contract.

## Keyboard Rule

The simulated keyboard is a separate top-layer component. Before presenting anything that behaves like iOS navigation or modal UI, dismiss it first.

Call `keyboard.hide()` before:

- pushing, popping, or replacing FlowStack routes
- opening bottom sheets, action sheets, dialogs, menus, or navigation sheets
- starting transitions where the destination should not inherit text-input focus

`FlowStack` already hides the keyboard for `push`, `pop`, and `replace`. `BottomSheet` already hides it before opening. If you add new modal/sheet/navigation primitives, follow the same rule.

When a composer, search surface, or other keyboard-attached component closes, call `keyboard.hide()` in the same event before changing that component's open state. Position attached surfaces from `useKeyboardInsets()` rather than a separate timer or visibility flag so both dismiss together.

When any text-entry control loses focus, dismiss the simulated keyboard. If the control is custom or does not use the runtime's keyboard-aware fields, handle its blur event and call `keyboard.hide()` explicitly. Keep the keyboard open only when focus is moving directly to another text-entry control that should share the same keyboard session.

## Interaction Rules

- Do not trigger buttons or inputs after a pointer has become a drag. Preserve the drag suppression behavior in `MobileScroll`.
- Do not allow native browser image/file dragging inside the phone frame. Preserve the phone-level `dragstart` suppression and non-draggable image styles so scroll drags that begin on images still scroll the prototype.
- Use `KeyboardInput`, `KeyboardTextarea`, or `MobileTextField` for text entry so the simulated keyboard and safe-area insets stay connected.
- Fixed phone chrome should not animate with pushed screens. Screen content can animate; the status bar, camera cutout, and preview chrome should stay put.
- Keep the keyboard below the home indicator/safe area layer in z-index, and above ordinary app UI while visible.
- Keep the home indicator as the topmost safe-area layer in the z-index above everything else in the prototype.
