# Step-by-Step Testing Guide — test-app (my-app)

This guide walks you through running the app on an emulator and testing each part of the app.

---

## Quick start (run on emulator)

1. **Start the Android emulator** (Android Studio → Device Manager → Run a device).
2. Open a terminal and run:
   ```bash
   cd E:\2026_project\Job_testing\k.tests\test-app\my-app
   npm install
   npm start
   ```
3. When the Expo dev server is running, press **`a`** to open the app on the Android emulator.
4. Follow **Part 3** below to test each tab step by step.

---

## Part 1: Prerequisites & Setup

### Step 1.1 — Install Node.js and npm

- Ensure **Node.js 18+** is installed: run `node -v` and `npm -v` in a terminal.
- If not installed, download from [nodejs.org](https://nodejs.org).

### Step 1.2 — Install Android Studio (for Android emulator)

1. Download and install [Android Studio](https://developer.android.com/studio).
2. Open **Android Studio** → **More Actions** → **Virtual Device Manager** (or **Tools** → **AVD Manager**).
3. Click **Create Device** → pick a phone (e.g. Pixel 6) → **Next**.
4. Select a system image (e.g. API 34) → **Download** if needed → **Next** → **Finish**.
5. Click the **Play** button next to the device to start the emulator. Wait until the home screen appears.

### Step 1.3 — Open the project

1. Open a terminal (PowerShell or Command Prompt).
2. Go to the app folder:
   ```bash
   cd E:\2026_project\Job_testing\k.tests\test-app\my-app
   ```

### Step 1.4 — Install dependencies

```bash
npm install
```

- If you see peer dependency or resolution errors, try:
  ```bash
  npm install --legacy-peer-deps
  ```

### Step 1.5 — (Optional) Check that the emulator is visible

```bash
adb devices
```

- You should see your emulator listed (e.g. `emulator-5554 device`). If not, start the emulator from Android Studio first.

---

## Part 2: Run the App on the Emulator

### Step 2.1 — Start the Expo dev server

```bash
npm start
```

- A Metro bundler window opens in the terminal and shows a **QR code** and menu.

### Step 2.2 — Open the app on the Android emulator

**Option A — From the terminal**

- Press **`a`** (for Android).  
- Expo will build and install the app on the running emulator and open it.

**Option B — Direct Android command**

- In a **new** terminal (keep `npm start` running in the first one):
  ```bash
  cd E:\2026_project\Job_testing\k.tests\test-app\my-app
  npm run android
  ```

- Wait for the app to install and launch on the emulator.

### Step 2.3 — Confirm the app is running

- The emulator should show the app with a **bottom tab bar**: **Home**, **Jobsite**, **Find Time**, **Explore**.
- The first screen is the **Home** tab.

---

## Part 3: Test Each Screen Step by Step

### Step 3.1 — Home tab

1. You should be on **Home** (house icon).
2. **Check:**
   - “Welcome!” and a wave animation.
   - “Step 1: Try it” and text about editing `app/(tabs)/index.tsx`.
   - “Step 2: Explore” with a link.
3. **Test:** Tap **“Step 2: Explore”**.
   - A **modal** should open with “This is a modal” and “Go to home screen”.
4. **Test:** Tap **“Go to home screen”**.
   - Modal closes and you return to Home.
5. **Check:** “Step 3: Get a fresh start” and text about `npm run reset-project`.

### Step 3.2 — Find Time tab

1. Tap the **Find Time** tab (calendar icon).
2. **Check:**
   - Title/duration/timezone and a way to add participants.
   - Section to add availability.
   - Area for “AI” proposals and chat-style refinement.
3. **Test — Create a coordination:**
   - Enter a **title** (e.g. “Team sync”).
   - Choose **duration** (15 / 30 / 60).
   - Add a **participant** (e.g. type an email and add).
   - Tap **Create** (or equivalent). You should see a success message.
4. **Test — Add availability:**
   - Use “Add availability” (or similar). At least one time window should be added.
5. **Test — Get proposals:**
   - Tap **Generate proposals** (or “Propose times”).  
   - You should see a few proposed times (or a message if none match).
6. **Test — Refine (if available):**
   - Type a constraint in the chat (e.g. “Prefer afternoons”) and send.  
   - Proposals may update or you see feedback.

### Step 3.3 — Jobsite tab

1. Tap the **Jobsite** tab (camera icon).
2. **Check:**
   - UI for **photo capture** and/or **voice note** and **location**.
3. **Test — Permissions (when prompted):**
   - Allow **Camera** and **Microphone** and **Location** if the app asks.
4. **Test — Capture:**
   - Take a **photo** (camera or gallery).
   - Optionally add a **voice note** or **text note**.
   - Optionally confirm **location** is captured.
5. **Test — Review & export:**
   - Check that you can **review** the captured data (and edit if the screen allows).
   - Use **Upload** or **Export** (mock or real). Confirm no crash and a success or error message.

### Step 3.4 — Explore tab

1. Tap the **Explore** tab (paper plane icon).
2. **Check:**
   - “Explore” title and “This app includes example code…”.
   - Collapsible sections: “File-based routing”, “Android, iOS, and web support”, “Images”.
3. **Test:** Open and close each collapsible section.
4. **Test:** Tap “Learn more” link (if present). It should open the Expo router docs in a browser (on device or host).

---

## Part 4: Quick Checklist

| Step | Action | Pass? |
|------|--------|-------|
| 1 | `npm install` completes | ☐ |
| 2 | Android emulator running, `adb devices` shows device | ☐ |
| 3 | `npm start` then press `a` — app opens on emulator | ☐ |
| 4 | Home: Welcome, steps, modal open/close | ☐ |
| 5 | Find Time: create meeting, add availability, get proposals | ☐ |
| 6 | Jobsite: capture photo/note, review, upload/export | ☐ |
| 7 | Explore: collapsibles and link work | ☐ |

---

## Part 5: Troubleshooting

- **“Unable to resolve module” or red box:**  
  Stop the server (Ctrl+C), run `npm start` again, then press `a` to reload on the emulator.

- **Emulator not listed:**  
  Start the AVD from Android Studio first, then run `adb devices` and `npm run android` again.

- **App install fails on emulator:**  
  Ensure the emulator has enough disk space and that you’re using a recent system image (e.g. API 33 or 34).

- **Metro bundler port in use:**  
  Run `npx expo start --clear` or change the port in the Expo start options.

- **Want a clean cache:**  
  ```bash
  npx expo start --clear
  ```
  or
  ```bash
  npm start -- --clear
  ```

---

## Summary

1. **Setup:** Node, Android Studio, emulator, `npm install`.
2. **Run:** `npm start` → press **`a`** (or run `npm run android` in a second terminal).
3. **Test:** Home → Find Time → Jobsite → Explore, following the steps above.

Use this file as your step-by-step reference to run the project on the emulator and test each part of the app.
