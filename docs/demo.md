# Recording a demo

These steps give a short (about one minute) screen capture of Visa Diagnostics with the fictional sample applicant. No real documents and no API key are needed. Nothing is sent over the network.

## Before you record

1. Build the extension:
   ```bash
   npm install
   npm run build
   ```
   The dashboard generates the sample PDFs when you load them, dated from that day, so the trip dates are always in the future.
2. Use a clean Chrome profile (or one with no Visa Diagnostics data). The sample button only shows when no documents are loaded. While the sample is loaded, you can't add your own files.
3. Set the window to about 1280 × 800 and close unrelated tabs.

## Steps

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder. The dashboard opens in a new tab.
3. Start recording.
4. On the dashboard, under the drop zone, click **Try with a sample applicant**.
   - The progress bar shows the six SAMPLE PDFs being read.
   - "Your documents" lists them sorted: passport, bank statement, salary slip, employment letter / NOC, tax return, flight reservation. Each shows the facts read from it (expiry, statement period and balance, salary, joining date, flight dates).
   - "Check your details" is filled in from the documents.
   - The side card shows the readiness band ("High risk", with a warning that six required documents are missing), how many fixes reach the next band ("Fix 3 things to reach Needs work") and the published Schengen refusal rate.
5. Open a new tab and go to `https://visa.vfsglobal.com/pak/en/deu/`. The panel slides in on the right. (If it does not, click the toolbar icon.)
6. In the panel, show each tab in turn:
   - **Documents**: the checklist with five sample files ticked under Required, the tax return under Recommended, and the missing ones crossed. Click **Open** next to the passport to show the red SAMPLE watermark, then close that tab.
   - **Why**: the published refusal rate and its source, then each factor with its High, Medium or Low impact.
   - **Improve**: the missing documents and other fixes, biggest impact first.
   - **AI review** shows that it is off while the sample is loaded. Nothing can be sent to Anthropic in demo mode, even with a saved API key.
7. Stop recording.

## After recording

1. Go back to the dashboard and click **Clear sample data**. It removes the sample documents and restores the profile you had before.
2. Check the capture shows no personal browser data (bookmarks bar, other profiles, notifications).

## What to say (optional voice-over)

- "Drop in your documents once; the extension sorts and reads them offline."
- "The readiness band shows how prepared the file is. It does not predict the decision."
- "Improve tells you what to fix first."
