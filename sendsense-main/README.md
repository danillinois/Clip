# AURA H5 prototype

Desktop-friendly mobile web demo for the AURA AI motion coaching concept.

## Run

```bash
npm install
npm run dev
```

The app-specific implementation lives in `src/Prototype.tsx` and `src/prototype.css`. Mock API-shaped data and TypeScript contracts live in `src/mockData.ts` so backend responses can replace them directly.

## Demo flow

1. Review weekly progress on Home.
2. Open Practice and choose upload or camera.
3. Start and stop a simulated recording.
4. Review the AI score, radar chart, and key clips.
5. Open Profile to review stats and saved sessions.
