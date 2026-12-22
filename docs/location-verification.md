# CRM location verification

## Local scope and records

The CRM stores its accounts, shifts and visits in PostgreSQL. The Android app uses the same employee login and keeps its session cookie and queued positions in Android Keystore-encrypted storage. Managers retain their existing same-department reporting-team scope. The owner can review the workspace.

Set the location configuration in the CRM server environment using [.env.example](../.env.example). Run the backend locally with a development PostgreSQL database. Historical browser check-ins have no independent verification record and display as unverified in verification views. Existing shifts without a working-hours cutoff close when the new policy is applied.

The daily working window defaults to 09:00–18:00 Asia/Kolkata. An overnight window is supported by setting a start later than the end. All staff share the workspace deployment's configured window. Server time is used for attendance. An Android position queued during a shift can sync within 24 hours and stays unverified. The Android app starts continuous tracking only with the existing shift check-in, with a visible foreground notification. Visit check-ins record point-in-time evidence. The app deliberately does not resume collection after a reboot or task removal without a user resuming an active shift.

The server checks record expiry on reads and removes expired PostgreSQL records during API traffic. The effective retention is the smaller of the workspace retention and deployment limit. Old coordinates and checkout photos embedded in the existing workspace are pruned on the next authenticated workspace access. Changes to retention apply to new audit records and embedded workspace data. Existing audit records keep their original expiry. Reviews are appended to the audit. A manual decision appears independently of the original automated verdict. Location reports are handled as evidence, with no disciplinary action based on an anomaly.

## Environment and external setup

- **Office.** Set `LOCATION_OFFICE_PUBLIC_IPS` to comma-separated, exact public addresses. Office verification uses the Vercel-observed network address. Local development and check-ins without a matching configured address are recorded as unverified. Android check-ins also require a verified Play Integrity verdict for a verified status.
- **SMS.** Configure `LOCATION_OTP_SECRET` independently, plus `LOCATION_TWILIO_ACCOUNT_SID`, `LOCATION_TWILIO_AUTH_TOKEN` and `LOCATION_TWILIO_FROM`. Use a Twilio sender enabled for the destination and complete any required sender registration. Assign the visit to a linked CRM client with an E.164 phone number such as `+919876543210`. The API chooses the recipient from that client record. A code is single-use, valid for five minutes, with a five-attempt limit. The provider adapter lives in `src/server/location-providers.mjs`. [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource)
- **Google Cloud and Play Console.** Create or select the Play app and link a Google Cloud project under **App integrity → Play Integrity API**. Enable the API in Cloud and create a service account authorized for Play Integrity decoding for the linked project. Put its email and PEM private key in `LOCATION_GOOGLE_SERVICE_ACCOUNT_EMAIL` and `LOCATION_GOOGLE_PRIVATE_KEY` on the server. Match `LOCATION_ANDROID_PACKAGE` to the Play app and set `LOCATION_ANDROID_CERT_SHA256` to the unpadded base64url SHA-256 digest of the **Play app-signing certificate**, shown in Play Console. Use the download labelled App signing key certificate. For example, run `node -e "console.log(Buffer.from(process.argv[1].replace(/:/g,''),'hex').toString('base64url'))" "<certificate-SHA256-hex>"`. Set `CRM_PLAY_CLOUD_PROJECT_NUMBER` and the HTTPS test origin `CRM_ANDROID_BASE_URL` in the Gradle build shell. Use a release-signed AAB on an internal Play test track and install from Play with an enrolled tester. [Standard requests](https://developer.android.com/google/play/integrity/standard) · [Play Integrity verdicts](https://developer.android.com/google/play/integrity/verdicts)
- **Thresholds.** Configure `LOCATION_TIME_ZONE`, `LOCATION_WORK_START`, `LOCATION_WORK_END`, `LOCATION_RETENTION_DAYS`, `LOCATION_MAX_ACCURACY_M`, `LOCATION_MAX_FIX_AGE_MS`, `LOCATION_MAX_SPEED_KMH` and `LOCATION_JUMP_M`. The existing CRM settings provide visit radius and ping interval.

Missing credentials cannot produce a verified decision for the relevant evidence. An unsigned or unregistered Android report is rejected. If Google is temporarily unavailable, a signed report from an already bound device can be stored as unverified. An explicit failed Play verdict is rejected. The Android package and permission setup do not require background location permission.

## Build and manual test checklist

1. Run `npm run test:location` and `npm run build`. The tests create and drop an isolated schema using the configured development PostgreSQL connection. They run without SMS or Google credentials.
2. Build Android with JDK 17, Gradle 8.9, Android SDK 35 and `android\gradlew.bat -p android assembleDebug lintDebug` on Windows or `sh android/gradlew -p android assembleDebug lintDebug` on other platforms. Use the internal Play app for actual integrity verification.
3. On the real phone, sign in as an employee, read and accept consent, grant precise location and notification permission, and register the device. Confirm a second device is rejected, then reset it with a reason as the manager. Confirm an unrelated manager cannot reset it.
4. During working hours, check in on the configured office network. End the shift and try from an outside network. The second check-in should be recorded as unverified.
5. Schedule a visit with a registered client phone. Send the OTP, verify a wrong code fails, then enter the received code before expiry and confirm the review record. Check out with a visit note.
6. Confirm the Android notification stays visible. Try a mock fix and poor-accuracy fix. Disconnect data during a checked-in shift, then reconnect and check that synced pings remain unverified. End the shift and verify that collection stops. Repeat at the end of the configured work window.
7. Inspect **Team locations → Verification review**, including status, evidence, maps, filters, acknowledgements and overrides. Confirm the original audit verdict remains visible after review.

## Evidence limits

| Check | What it establishes and what it cannot establish |
|---|---|
| Office public IP | Observe the office network's public egress. A shared gateway, VPN or office proxy can make that egress available elsewhere. |
| Client SMS OTP | Confirm access to the registered number during the OTP window. It does not establish who received or forwarded the code. |
| Device signature | Bind a report to the registered key and detect changed signed data. The app uses Android Keystore, but the server does not prove hardware backing of that particular key. |
| Play Integrity | Check Play's verdict for the package, signed payload hash, recognized app, device and license. It does not measure physical location or catch every form of compromise. |
| Mock flag, fix age and accuracy | Reject explicit Android mock fixes and stale or poor reported fixes. These signals cannot detect every manipulated fix or explain poor reception. |
| Speed, jumps, identical positions and gaps | Flag unusual trajectories. Driving, immobility, network issues and GPS error can produce legitimate flags. |
| Offline reports | Preserve signed evidence for review, with receipt time recorded by the server. The original capture time cannot be independently established. |
