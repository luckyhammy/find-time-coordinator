# Requirements → Components Mapping

This document maps each take-home test requirement to the correct file and component in the codebase.

---

## Test 1 — Find Time Coordinator (AI Agent)

| Requirement | Where It Lives | Notes |
|-------------|----------------|--------|
| **Create coordination** (title, duration 15/30/60, timezone) | `FindTimeScreen.tsx` — state: `title`, `duration`, `timezone`; UI: section "1. Create Coordination" | Duration chips; timezone from `Intl.DateTimeFormat().resolvedOptions().timeZone` |
| **Add participants** (2–5, mock contacts) | `FindTimeScreen.tsx` — `participants` (Contact[]), `addParticipant` / `removeParticipant` | Email input → Contact with id, name, email |
| **Collect availability** (each participant submits time windows) | `FindTimeScreen.tsx` — After creating a meeting: select "Host" or a participant, then add slots with **Date (YYYY-MM-DD)** and **Start/End (HH:MM)**. **Seconds are 00.** Persisted via `Meeting.hostAvailability` and `Meeting.participants[].availability` (UTC). | Per-participant; `FindTimeStorageService.updateMeeting` (host) and `updateParticipantAvailability` (participants). |
| **Availability model** (structured) | `src/types/findtime.ts` — `TimeWindow`, `Availability`, `Participant.availability` | Used by planner and storage |
| **AI Agent proposes top 3 times** | `src/ai/findtimePlanner.ts` — `FindTimePlanner.rankMeetingTimes(availability, constraints, duration)` → `RankMeetingTimesResult` | Tool 1: returns `proposals[]` with score, reasoning, availableParticipants |
| **Follow-up prompts** ("Prefer afternoons", "Avoid Fridays", "This week only") | `FindTimeScreen.tsx` — chat input; `FindTimePlanner.parseConstraints(message)` → `AgentConstraint[]` | Section "3. Refine with AI"; constraints applied on next "Get AI Proposals" |
| **Confirm (host selects time)** | `FindTimeScreen.tsx` — `confirmMeeting(proposal)` → `FindTimeStorageService.confirmMeetingTime(id, startTime)` | Section "4. AI Suggested Times" — "Select This Time" |
| **summarizeConflicts** (tool 2) | `src/ai/findtimePlanner.ts` — `FindTimePlanner.summarizeConflicts(availability, chosenTime, participantNames)` → `SummarizeConflictsResult` | Called in `confirmMeeting` before persisting |
| **Confirmation summary + participant status** | `FindTimeScreen.tsx` — `confirmSummary` overlay: time, summary, conflicts, recommendations | Shown after confirm; then dismiss |
| **Planner (rule-based, extensible)** | `src/ai/findtimePlanner.ts` — `FindTimePlanner` class | `rankMeetingTimes`, `summarizeConflicts`, `parseConstraints`; can swap for LLM + tool calls |
| **Chat-style interface** | `FindTimeScreen.tsx` — Section 3: text input + "Send"; constraints listed as "Active: ..." | No full chat history; refinement only |
| **Persistence (meetings)** | `src/storage/findtimeStorage.ts` — `FindTimeStorageService` (AsyncStorage key `@findtime_meetings`) | saveMeeting, getMeetingById, updateMeeting, confirmMeetingTime, updateParticipantAvailability |
| **Timezone handling** | All timestamps in UTC in types/storage; display via `formatInTimezone(utcMs, timezone)` in FindTimeScreen | `findtime.ts`: TimeWindow.startTime/endTime; Meeting.timezone for display |
| **Edge cases** (empty availability, no overlap) | `FindTimePlanner.rankMeetingTimes` returns empty proposals + reasoning; UI shows "No overlapping times found" and empty state text | Handled in planner and screen |
| **Loading/empty/error states** | `FindTimeScreen.tsx` — `isCreating`, `isProposing`, `error` banner; empty text when no slots/proposals | ActivityIndicator on buttons; error banner at top |

---

## Test 2 — Jobsite Photo + Location Capture

| Requirement | Where It Lives | Notes |
|-------------|----------------|--------|
| **Take photo** (camera or camera roll) | `JobsiteCaptureScreen.tsx` — `takePhoto()` (launchCameraAsync), `pickImage()` (launchImageLibraryAsync) | Section "1. Photo" |
| **Capture GPS** (lat, lng, accuracy, timestamp) | `JobsiteCaptureScreen.tsx` — `getLocation()`; `LocationData` in `src/types/jobsite.ts` | Section "2. Location"; stored in log as `location` or null if opt-out |
| **Location opt-out** | `JobsiteCaptureScreen.tsx` — `locationOptOut` Switch; when true, `location` not stored (null in log) | "Opt out of location" |
| **Voice note OR type text** (fallback) | `JobsiteCaptureScreen.tsx` — `voiceNoteText` (TextInput); `VoiceNote` type has uri/duration/transcript | Section "3. Voice Note / Description"; text is primary, voice optional |
| **AI structuring** (extract structured object) | `src/ai/jobsiteExtractor.ts` — `JobsiteAIExtractor.extract(text)` → `AIExtractionResult` | project, area, trade, status, progress_summary, risks, next_steps, materials_on_site, percent_complete, tags, confidence |
| **Structured object shape** | `src/types/jobsite.ts` — `AIExtractionResult`, `JobsiteProgressLog` | Matches spec: Trade, ProgressStatus, arrays, confidence 0–1 |
| **Validation layer** | `src/ai/jobsiteExtractor.ts` — `JobsiteAIExtractor.validate(result)` → reject invalid percent, confidence, empty data | Used in JobsiteCaptureScreen after extract; Alert on invalid |
| **Review & edit** (all fields before submit) | `JobsiteCaptureScreen.tsx` — Section "4. Review & Edit": project, area, trade, status, progressSummary, percentComplete, tags (+ risks/nextSteps/materials) | All fields editable; then "Save Progress Log" |
| **Upload / DestinationConnector** | `src/connectors/uploadConnector.ts` — `DestinationConnector.upload(media, metadata)` → `UploadResult` | Interface + ProcoreConnector (mock) + HTTPConnector (real) |
| **Two connectors** | `uploadConnector.ts` — `ProcoreConnector` (mock), `HTTPConnector(endpoint)` (e.g. httpbin); `ConnectorRegistry` | UI: "Upload to Procore" / "Upload via HTTP" |
| **Persist entries** (photo ref + metadata + transcript + log) | `src/storage/jobsiteStorage.ts` — `JobsiteStorageService.saveLog(log)`; key `@jobsite_logs` | JobsiteProgressLog: photoUri, location, voiceNote, all extracted fields, uploadStatus |
| **Offline / Pending upload** | `jobsiteStorage.ts` — `uploadStatus`: 'pending' \| 'uploading' \| 'uploaded' \| 'failed'; `getPendingUploads()` | Save as pending; upload later from list |
| **Permissions** (camera, mic, location) | `JobsiteCaptureScreen.tsx` — `requestPermissions()` (media library); location in `getLocation()`; graceful messages | Camera roll requested; location: "Location unavailable" if denied |
| **Graceful degradation** | Location denied → "Location unavailable"; mic not required (text fallback) | No crash; opt-out and messages documented in README |
| **Trade** | `src/types/jobsite.ts` — `Trade = 'Electrical' \| 'Mechanical' \| 'GC' \| 'Other'` | Chip UI in screen; extractor keywords in jobsiteExtractor |
| **Status** | `ProgressStatus = 'Not Started' \| 'In Progress' \| 'Blocked' \| 'Completed'` | Chip UI; validation in extractor |
| **All attributes** (risks, next_steps, materials_on_site, percent_complete, tags, confidence) | Types in jobsite.ts; extraction in jobsiteExtractor.ts; UI state and edit in JobsiteCaptureScreen | Implemented; risks/nextSteps/materials editable in Review section |

---

## AI / API Key Usage

| Item | Location | Purpose |
|------|----------|---------|
| **OpenAI / AI API key** | **`src/constants/config.ts`** (and optionally `.env` / `app.config.js`) | Single place for `EXPO_PUBLIC_OPENAI_API_KEY` or similar; used only if you enable real LLM in jobsiteExtractor or findtimePlanner. |
| **Stubbed vs real LLM** | Currently: **rule-based** (no API key required). To use real OpenAI: add a small client in `src/ai/` that reads from config and calls API; keep extractor/planner interface unchanged. | See README "Where to set API key". |

---

## File Quick Reference

| Layer | Test 1 (Find Time) | Test 2 (Jobsite) |
|-------|--------------------|------------------|
| **Types** | `src/types/findtime.ts` | `src/types/jobsite.ts` |
| **AI / Domain** | `src/ai/findtimePlanner.ts` | `src/ai/jobsiteExtractor.ts` |
| **Storage** | `src/storage/findtimeStorage.ts` | `src/storage/jobsiteStorage.ts` |
| **Integration** | — | `src/connectors/uploadConnector.ts` |
| **UI** | `src/screens/findtime/FindTimeScreen.tsx` | `src/screens/jobsite/JobsiteCaptureScreen.tsx` |
| **Entry (tabs)** | `app/(tabs)/findtime.tsx` | `app/(tabs)/jobsite.tsx` |

---

## Tool-Calling (Test 1) and Connector (Test 2) Alignment

- **Test 1 tools:**  
  - `rankMeetingTimes(availability, constraints)` → implemented in `FindTimePlanner.rankMeetingTimes`.  
  - `summarizeConflicts(availability, chosenTime)` → implemented in `FindTimePlanner.summarizeConflicts`.  
  Chat refinement feeds `parseConstraints` → constraints array → re-run `rankMeetingTimes`.

- **Test 2 connectors:**  
  - `DestinationConnector.upload(media, metadata)` → implemented by `ProcoreConnector` and `HTTPConnector`; `ConnectorRegistry.upload(connectorId, media, metadata)` used from JobsiteCaptureScreen.

All required attributes (project, area, trade, status, progress_summary, risks, next_steps, materials_on_site, percent_complete, tags, confidence) are defined in types, extracted in JobsiteAIExtractor, validated, and persisted; Review & Edit section allows editing every field before save.

---

## Jobsite: Attributes Checklist (all implemented)

| Attribute | Type / source | In `JobsiteProgressLog` | In UI (Review & Edit) | In extractor |
|-----------|----------------|--------------------------|------------------------|--------------|
| project | string \| null | ✓ | ✓ TextInput | ✓ extractProject |
| area | string \| null | ✓ | ✓ TextInput | ✓ extractArea |
| trade | Electrical \| Mechanical \| GC \| Other | ✓ | ✓ Chips | ✓ extractTrade |
| status | Not Started \| In Progress \| Blocked \| Completed | ✓ | ✓ Chips | ✓ extractStatus |
| progressSummary | string \| null | ✓ | ✓ TextInput | ✓ extractProgressSummary |
| risks | string[] | ✓ | ✓ TextInput (comma-sep) | ✓ extractRisks |
| nextSteps | string[] | ✓ | ✓ TextInput (comma-sep) | ✓ extractNextSteps |
| materialsOnSite | string[] | ✓ | ✓ TextInput (comma-sep) | ✓ extractMaterials |
| percentComplete | number \| null (0–100) | ✓ | ✓ TextInput | ✓ extractPercentComplete |
| tags | string[] | ✓ | ✓ TextInput (comma-sep) | ✓ extractTags |
| confidence | number (0–1) | ✓ | From extraction (extractedConfidence) | ✓ calculateConfidence |
| photoUri, location, locationOptOut, voiceNote | — | ✓ | Photo + Location sections | — |
| createdAt, updatedAt, uploadStatus, uploadedAt | — | ✓ | — | — |
