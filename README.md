# Take-Home Tests — React Native (Expo) Implementation

This app implements **Test 1 (Find Time Coordinator)** and **Test 2 (Jobsite Photo + Location Capture)** with an AI agent layer, local persistence, and clear UI/domain/data boundaries.

---

## Setup & Run

### Prerequisites

- Node.js 18+
- npm or yarn
- Expo Go (device) or Android/iOS emulator

### Where to set OpenAI / AI API key

- **Option 1 (recommended):** Create a `.env` in the project root (see `.env.example`). Set `EXPO_PUBLIC_OPENAI_API_KEY=sk-your-key`. With Expo, `EXPO_PUBLIC_*` vars are available as `process.env.EXPO_PUBLIC_OPENAI_API_KEY` at build time.
- **Option 2:** The app reads the key from `src/constants/config.ts`, which uses `process.env.EXPO_PUBLIC_OPENAI_API_KEY` or `OPENAI_API_KEY`. You can wire your build (e.g. EAS or app.config.js) to inject these.
- **Current behavior:** The app uses **rule-based** extraction and planning (no API key required). To use a real LLM, add a client in `src/ai/` that calls the API using the key from `src/constants/config.ts` and keep the same `extract` / `rankMeetingTimes` interfaces.

Optional: `EXPO_PUBLIC_HTTP_UPLOAD_ENDPOINT` overrides the HTTP connector endpoint (default: https://httpbin.org/post).

### Commands

```bash
cd my-app
npm install
npx expo start
```

- Press **`a`** for Android, **`i`** for iOS, or scan the QR code with Expo Go.

### Android (emulator or device)

```bash
npx expo start --android
```

---

## Architecture Overview

### High-level

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              UI (Screens)                                 │
│  Find Time: Create → Availability → AI Proposals → Confirm → Summary     │
│  Jobsite:   Photo + Location + Voice/Text → AI Extract → Review → Upload │
└─────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         Domain / AI Layer                                │
│  Find Time: FindTimePlanner (rankMeetingTimes, summarizeConflicts)       │
│  Jobsite:   JobsiteAIExtractor (extract, validate)                       │
└─────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         Data & Integration                               │
│  Storage: FindTimeStorageService, JobsiteStorageService (AsyncStorage)   │
│  Connectors: DestinationConnector (Procore mock, HTTP real)             │
└─────────────────────────────────────────────────────────────────────────┘
```

### Find Time — agent tools

```
User flow:
  Create (title, duration, timezone, participants)
       → Collect availability (time windows, UTC)
       → "Get AI Proposals" → rankMeetingTimes(availability, constraints)
       → Optional chat: "prefer afternoons" → parseConstraints → re-run proposals
       → User selects time → summarizeConflicts(availability, chosenTime)
       → confirmMeetingTime(id, startTime) → show confirmation summary
```

### Jobsite — connectors

```
DestinationConnector interface:
  upload(media: { uri, type }, metadata: Partial<JobsiteProgressLog>) → UploadResult

Implementations:
  1. ProcoreConnector (mock) — simulates delay, returns success + externalId
  2. HTTPConnector(endpoint) — POSTs FormData to e.g. https://httpbin.org/post

ConnectorRegistry registers both; UI calls connectorRegistry.upload(connectorId, media, log).
```

### Project structure

```
src/
├── types/           # findtime.ts, jobsite.ts
├── storage/         # findtimeStorage.ts, jobsiteStorage.ts (AsyncStorage)
├── ai/              # findtimePlanner.ts, jobsiteExtractor.ts
├── connectors/      # uploadConnector.ts (DestinationConnector + Registry)
├── screens/
│   ├── findtime/    # FindTimeScreen.tsx
│   └── jobsite/     # JobsiteCaptureScreen.tsx
└── __tests__/       # ai.test.ts, storage.test.ts, connectors.test.ts
```

---

## Test 1: Find Time Coordinator

- **Create**: Title, duration (15/30/60), timezone, add participants (mock contacts).
- **Availability**: Manual time windows (stored as UTC).
- **AI proposals**: Top 3 times via `rankMeetingTimes`; chat refinements via `parseConstraints` ("prefer afternoon", "avoid fridays", "this week only").
- **Confirm**: Host selects a time → `summarizeConflicts` → persist with `confirmMeetingTime` → show confirmation summary and participant status.
- **Persistence**: Meetings in AsyncStorage; timestamps in UTC.
- **UX**: Loading (creating, generating proposals), empty (no availability, no overlap), error (create/propose failures).

---

## Test 2: Jobsite Photo + Location Capture

- **Capture**: Photo (camera or gallery), GPS (lat/lng, accuracy, timestamp), location opt-out.
- **Voice/Text**: Text input with AI extraction (voice recording optional; text is fallback).
- **AI**: `JobsiteAIExtractor.extract()` → structured object (project, area, trade, status, progress_summary, risks, next_steps, materials_on_site, percent_complete, tags, confidence); `validate()` rejects invalid percent/confidence and empty data.
- **Review & edit**: All fields editable before save.
- **Upload**: Two connectors — **Procore** (mock), **HTTP** (e.g. httpbin). Save as "Pending upload"; upload later.
- **Permissions**: Camera, location, (optional) mic. If location denied → "Location unavailable"; if mic denied → text fallback.
- **Persistence**: Logs in AsyncStorage; offline save as pending.

### Sample exported payload(s)

See `docs/sample-exported-payload.json`. It contains two example logs: one **uploaded** (all attributes + location) and one **pending** (location opt-out, offline save). Shape matches `JobsiteProgressLog`: photoUri, location (or null if opt-out), voiceNote.transcript, project, area, trade, status, progressSummary, risks, nextSteps, materialsOnSite, percentComplete, tags, confidence, uploadStatus, timestamps.

---

## Permissions (Jobsite)

| Permission   | Purpose              | If denied                    |
|-------------|----------------------|------------------------------|
| Camera      | Take/select photo    | User must grant to capture   |
| Location    | GPS for log          | Show "Location unavailable"  |
| Microphone  | Voice note (optional)| Use text description only   |

Configured in `app.json` (iOS `infoPlist`, Android `permissions`).

---

## Tradeoffs

1. **Persistence**: AsyncStorage instead of SQLite/Room — simpler for a 24h scope; migration path to expo-sqlite is straightforward.
2. **Find Time AI**: Rule-based planner, not a real LLM — clear, testable, and easy to swap for an LLM + tool-calling API later.
3. **Jobsite voice**: Text-first with optional voice — ensures "voice or text fallback" and avoids mic permission blocking.
4. **Time**: All stored in UTC; displayed in user/timezone via `toLocaleString` and `formatInTimezone`.
5. **Connectors**: One mock (Procore), one real HTTP (httpbin) — demonstrates interface and real network.

---

## What I’d do next (with more time)

- **Find Time**: Calendar read-only integration; push/local notification on "time confirmed"; analytics ("proposed", "refined", "confirmed").
- **Jobsite**: Real voice recording + transcription; EXIF in export; map preview of capture location; batch capture (multi-photo, one note); background upload queue with retries.
- **Shared**: Migrate to expo-sqlite for structured queries; add E2E/UI test for critical flows.

---

## Testing

At least 5 tests (unit-focused):

- **AI (Find Time)**: `parseConstraints`, `rankMeetingTimes` (empty + overlapping), `summarizeConflicts` (conflicts / no conflicts).
- **AI (Jobsite)**: `extract` (trade, status, percent, tags, project, area), `validate` (valid, invalid percent/confidence, empty).
- **Storage**: FindTimeStorageService and/or JobsiteStorageService (save, get, update, delete).
- **Connectors**: ProcoreConnector and HTTPConnector (mock fetch) return expected `UploadResult`.

Run tests:

```bash
npm test
```

---

## Evaluation alignment

- **Architecture & code clarity**: Layered UI / domain / data; shared types; single responsibility.
- **Time handling**: UTC storage; timezone-aware display; edge cases (empty availability, no overlap).
- **AI agent**: Planner with two tools; chat-style refinement; extensible for LLM.
- **UX**: Loading, empty, and error states; confirmation summary; location unavailable handling.
- **Testing**: Unit tests for AI, storage, and connectors; README with setup, architecture, and sample payload.
