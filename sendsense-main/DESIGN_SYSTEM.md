# AURA UI Design System

The product uses Airbnb-like clarity, hierarchy, and breathing room while preserving AURA's own warm-orange, near-black, white, and warm-gray palette.

## Foundations

- Color: primary `#FF792E`, near-black `#0D0D0E`, white `#FFFFFF`, page `#FAF9F7`, muted surface `#F2F2F0`.
- Typography: system Chinese fonts for Chinese copy; Roboto for Latin labels, scores, dates, durations, and other numerals.
- Minimum visible text: 12px. Body copy: 14px. Supporting body: 16px. Section title: 22px. Page title: 28px.
- Numerals: lining and tabular figures, tight `-0.045em` tracking, bold weights for scores and metrics.
- Spacing: 8px primary grid with 4px for micro-adjustments. Standard values are 8, 12, 16, 20, 24, 32, and 40px.
- Page gutter: 20px. Section gap: 32px. Default card padding: 20px.
- Radius: controls 12px, standard cards 18px, feature cards 20px, capsules fully rounded. Nested media and compact tiles use 8–12px so their radius always remains tighter than the parent surface.
- Elevation: default surfaces are flat, with no card shadow or glass blur. Separate groups with warm-gray fills, hairline borders, and spacing; reserve subtle elevation for transient feedback and device chrome only.

## Components

- Primary action: 52px tall, 12px radius, warm-orange background, 14px semibold text.
- Secondary action: 52px tall with the same geometry and a high-contrast surface treatment.
- Cards: one clear content group per card; align internal spacing to 12/16/20px. Use a light warm-gray fill on white pages instead of a floating white card treatment.
- Section headers: 22px title, optional 12px uppercase eyebrow, 16px clearance before content.
- Metric labels and badges: never smaller than 12px. Keep labels concise enough for one line.
- Numeric metrics: Roboto tabular figures, strong weight, tight tracking; numbers should be visually dominant over their labels.
- Radar charts: six labeled axes, light neutral grid, warm-orange stroke and translucent fill, visible data points, and a centered composite score where space allows.
- Split analysis cards may pair a compact radar with synchronized horizontal score bars; both views must use the same underlying data.
- Bottom navigation: preserve the iOS safe area and current raised central Practice action; tab labels remain at least 12px.

## Interaction and Accessibility

- Interactive controls have at least a 44px touch target.
- Keyboard focus uses a 2px warm-orange outline with a 2px offset.
- Do not rely on color alone for selected, success, or recording states; pair color with labels or icons.
- Keep ordinary text at WCAG AA contrast and avoid placing fine text directly over a busy image without a contrast surface.
