# UniFi Protect API Notes

Source: Official API documentation, cross-checked against
`specs/protect-integration-v2-openapi.json` downloaded from the console itself
(`https://YOUR_CONSOLE_IP/proxy/protect/api-docs/integration.json`, needs a logged-in session; Redoc UI at
`/unifi-api/protect`).  
**API version: v7.3.74 spec** — Local base URL: `https://YOUR_CONSOLE_IP/proxy/protect/integration`.
Cloud connector base URL: `https://api.ui.com/v1/connector/consoles/{consoleId}/proxy/protect/integration`.

Local and cloud Protect V2 expose the same REST endpoint set. The app treats cloud as REST-only:
WebSocket/realtime device and event updates remain local-only until a supported cloud realtime path is adopted.

Updated 2026-11-07: `specs/protect-integration-v2-openapi.json` replaced with the spec served by a
console running Protect 7.3.74 (`info.version` 7.3.74; 55 paths / 74 operations, 302 schemas). Compared to
v7.2.105 there are **no new or removed endpoints**; only schema additions (all optional for the app, none used
by current code):
- `fob`: new required `armControlSettings` (`fobArmControlSettings`: `enabled`, `armProfileId`,
  `nightProfileId` — external arm profiles armed by Arm/Night buttons) and `keypadSettings`
  (`fobKeypadSettings`: `beepEnabled`, `beepVolume` 0-100); `fobFeatureFlags.hasKeypad`.
- `linkStation`: new required `threadState` (`linkStationThreadState` → nullable `network`
  `linkStationThreadNetwork`: `status` ready|error, `role`, `networkName`, `channel`, `panId`,
  `extendedPanId`, `joinedDeviceCount`, `errorReason`, `lastUpdatedAt`). Only on Thread-capable gateways.
- `alarmHubStatus.deviceTamperStatus` (tampered|restored); `alarmHubDeviceTamper` event
  `metadata.userName` (string).
- `posTransactionResponse` now `additionalProperties: true`.

---

## Authentication

### v2 Integration API (API Key)
1. Generate key in UniFi Console → Protect → Settings → Integrations → Add New Integration
2. All requests include header: `X-API-KEY: <apiKey>`
3. Local WebSocket connections include same header
4. Cloud REST requests use the same header through `api.ui.com` and require the UniFi console ID
5. Keys are long-lived — no expiry, manual revocation only

### v1 Legacy (Cookie)
1. `POST /api/auth/login` with `{username, password}`
2. Merge **all** `Set-Cookie` headers by name into `_cookieToken` (`library/cookie-jar.js`, attributes dropped); `X-CSRF-Token` / `X-Updated-CSRF-Token` → `_csrfToken`. HTTP 401 = session rejected, 403 = missing permission
3. Cookie refreshed every **45 minutes** in `app-protect.js`

### Access v2 (Bearer)
1. API key from UniFi Console → Access → Settings → Integrations
2. Header: `Authorization: Bearer <apiKey>`
3. Port **12445** for WebSocket

---

## How to Create an API Key

### UniFi Protect API Key
1. Log in to UniFi Console (`https://<NVR_IP>`)
2. **UniFi Protect** → **Settings** → **Integrations** → **Local Access**
3. Click **Add New Integration** → give it a name (e.g. "Homey")
4. Copy the generated key → paste in Homey app Settings → **UniFi Protect V2 API Key**

### UniFi Access API Key
1. Log in to UniFi Console (`https://<NVR_IP>`)
2. **UniFi Access** → **Settings** → **Integrations** → **Local Access**
3. Click **Add New Integration** → copy key → paste in Homey app Settings → **API Key** (Access tab)

> ⚠️ **Security**: Create a dedicated local user/integration with minimal permissions. Never use admin or cloud accounts. See [security-and-secrets.md](security-and-secrets.md).

---

## Official REST Endpoints (v2)

All paths are relative to either `https://<NVR_IP>:443/proxy/protect/integration` or
`https://api.ui.com/v1/connector/consoles/{consoleId}/proxy/protect/integration`.

### Meta
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/meta/info` | Get application version info |

### Cameras
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/cameras` | Get all cameras |
| `GET` | `/v1/cameras/{id}` | Get camera details |
| `PATCH` | `/v1/cameras/{id}` | Patch camera settings |
| `GET` | `/v1/cameras/{id}/snapshot` | Get camera snapshot |
| `POST` | `/v1/cameras/{id}/rtsps-stream` | Create RTSPS stream |
| `DELETE` | `/v1/cameras/{id}/rtsps-stream` | Delete RTSPS stream |
| `GET` | `/v1/cameras/{id}/rtsps-stream` | Get RTSPS stream |
| `POST` | `/v1/cameras/{id}/talkback-session` | Create talkback session |
| `POST` | `/v1/cameras/{id}/disable-mic-permanently` | Permanently disable mic |

### Camera PTZ
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/v1/cameras/{id}/ptz/patrol/start/{slot}` | Start PTZ patrol |
| `POST` | `/v1/cameras/{id}/ptz/patrol/stop` | Stop PTZ patrol |
| `POST` | `/v1/cameras/{id}/ptz/goto/{slot}` | Go to PTZ preset (`-1` is home) |

### Sensors
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/sensors` | Get all sensors |
| `GET` | `/v1/sensors/{id}` | Get sensor details |
| `PATCH` | `/v1/sensors/{id}` | Patch sensor settings |

### Sirens
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/sirens` | Get all sirens |
| `GET` | `/v1/sirens/{id}` | Get siren details |
| `PATCH` | `/v1/sirens/{id}` | Patch siren settings |
| `POST` | `/v1/sirens/{id}/play` | Activate siren |
| `POST` | `/v1/sirens/{id}/stop` | Stop siren |
| `POST` | `/v1/sirens/{id}/test-sound` | Test siren sound |

### Speakers
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/speakers` | Get all speakers |
| `GET` | `/v1/speakers/{id}` | Get speaker details |
| `PATCH` | `/v1/speakers/{id}` | Patch speaker settings |
| `POST` | `/v1/speakers/{id}/test-sound` | Test speaker sound |

### Fobs
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/fobs` | Get all fobs |
| `GET` | `/v1/fobs/{id}` | Get fob details |
| `PATCH` | `/v1/fobs/{id}` | Patch fob settings |

### Bridges and Alarm Hubs
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/bridges` | Get all bridges |
| `GET` | `/v1/bridges/{id}` | Get bridge details |
| `PATCH` | `/v1/bridges/{id}` | Patch bridge settings |
| `GET` | `/v1/link-stations` | Get all link stations |
| `GET` | `/v1/link-stations/{id}` | Get link station details |
| `PATCH` | `/v1/link-stations/{id}` | Patch link station settings |
| `GET` | `/v1/alarm-hubs` | Get all alarm hubs |
| `GET` | `/v1/alarm-hubs/{id}` | Get alarm hub details |
| `PATCH` | `/v1/alarm-hubs/{id}` | Patch alarm hub settings |
| `POST` | `/v1/alarm-hubs/{id}/outputs/{outputId}/trigger` | Trigger alarm hub output |

### NVR
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/nvrs` | Get NVR details (returns array) |

> ⚠️ **Important**: The official v2 integration API keeps `nvrs` read-only (GET only, no PATCH).  
> Alarm arming is handled via dedicated alarm action endpoints (see **NVR Alarm / Away Mode** below), not via `PATCH /v1/nvrs/{id}`.

### Chimes
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/chimes` | Get all chimes |
| `GET` | `/v1/chimes/{id}` | Get chime details |
| `PATCH` | `/v1/chimes/{id}` | Patch chime settings |

### Chime test tone (v1 API)
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `chimes/{id}/play-speaker` | Play test tone on chime speaker |

### Viewers
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/viewers` | Get all viewers |
| `GET` | `/v1/viewers/{id}` | Get viewer details |
| `PATCH` | `/v1/viewers/{id}` | Patch viewer settings (`name`, `liveview`) |

### Live Views
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/v1/liveviews` | Get all live views |
| `GET` | `/v1/liveviews/{id}` | Get live view details |
| `PATCH` | `/v1/liveviews/{id}` | Patch live view |
| `POST` | `/v1/liveviews` | Create live view |

---

## WebSocket Subscriptions (v2)

### `/v1/subscribe/events` — Protect Events
- URL: `wss://<NVR_IP>:443/proxy/protect/integration/v1/subscribe/events`
- Auth: `X-API-KEY` header
- Implemented: `library/protect-api-v2/web-socket-events.js`

**Message format:**
```json
{
  "type": "add" | "update",
  "item": {
    "id": "66d025b301ebc903e80003ea",
    "modelKey": "event",
    "type": "ring" | "motion" | "smartDetectZone" | "...",
    "start": 1445408038748,
    "end": 1445408048748,
    "device": "<deviceId>",
    "metadata": { "...": "type-specific, see table below" }
  }
}
```
`type` is a discriminator with **38** possible values (per `components.schemas.event` in
`specs/protect-integration-v2-openapi.json`, spec v7.3.74). The table below is the full spec
catalogue — the "Handled" column shows which are actually dispatched today by
`library/protect-api-v2/web-socket-events.js` (checked via `itemType === '...'`). Unhandled
types currently arrive over the socket and are silently ignored by the app.

**V1/V2 classification** (added after cross-checking `library/websocket.js`, the V1 legacy
websocket client, against the same catalogue): most event types fall into one of three buckets —
**(A)** V1 already dispatched it (or was ported after confirming sensor-scoped `event` records
carry `payload.device` directly on V1 too, same as V2's `item.device` — the same low-risk pattern
used for `sensorVape`/`sensorSmokeNeedsCleaning`/`sensorExtremeValues`/`sensorAlarm`/
`sensorTamper`), **(B)** neither stack ever built it (genuinely new — kept V2-only, either because
there's no real precedent/way to verify V1 carries the event at all (`alarmHub*`, not yet tested
against real hardware in either stack), or because the discrete event would be redundant with
capability coverage that's already continuous on both stacks (`sensorBatteryLow`,
`sensorSmokeNeedsCleaning`'s siblings)), or **(C)** not a real gap — already
covered by the continuous `/v1/subscribe/devices` device-state channel in both stacks via the
shared `onParseWebsocketMessage` handlers.

| `item.type` | Device category | `metadata` fields | V1 (`library/websocket.js`) | V2 (`web-socket-events.js`) |
|---|---|---|---|---|
| `ring` | Doorbell (camera) | — | ✅ | ✅ (`:242`) |
| `motion` | Camera | — | ✅ | ✅ (`:250`) |
| `smartDetectZone` | Camera | (top-level `smartDetectTypes`, not under `metadata`) | ✅ | ✅ (`:273`) |
| `smartAudioDetect` | Camera | (top-level `smartDetectTypes`) | ✅ | ✅ (`:291`) |
| `smartDetectLine` | Camera (line-crossing) | (top-level `smartDetectTypes`, same shape as `smartDetectZone`) | ✅ (B, added — was only a commented-out debug line) | ✅ (B, `:273`) |
| `smartDetectLoiterZone` | Camera (loitering) | (top-level `smartDetectTypes`, same shape as `smartDetectZone`) | ✅ (B, added) | ✅ (B, `:273`) |
| `cameraDigitalInputChanged` | Camera (digital input) | `inputState.text` (`circuitClosed`/`circuitOpen`), `inputToken`, `inputChannel` | ❌ | ❌ (out of scope — niche hardware) |
| `lightMotion` | Light | — | (C) covered via device-state `isPirMotionDetected` | (C) covered via device-state, both stacks (`web-socket-devices.js:248`) |
| `relayInputChanged` | Relay | `inputState.text` (`circuitClosed`/`circuitOpen`), `inputChannel` | (C) covered via device-state `payload.inputs` | (C) covered via device-state, both stacks |
| `sensorVape` | Sensor (UP-AirQuality) | — | ✅ (A, added — sensor-scoped events carry `payload.device` directly, no `_resolveCameraId` needed) | ✅ (`:308`) |
| `sensorExtremeValues` | Sensor | `sensorType.text`, `sensorValue.text`, `status.text` | ✅ (A, added — AQI/CO2/VOC/PM measures had no continuous fallback, so this was a real V1 gap, not just redundant) | ✅ (`:318`) |
| `sensorAlarm` | Sensor | `alarmType.text` | ✅ (A, added — `alarm_smoke`/`alarm_co` already had continuous coverage, but `alarm_glassbreak` did not) | ✅ (`:329`) |
| `sensorTamper` | Sensor | — | ✅ (A, added — `alarm_tamper` had no continuous fallback) | ✅ (`:338`) |
| `sensorBatteryLow` | Sensor | `sensorBatteryPercentage` | ❌ (deliberately not ported — `alarm_battery` already has full continuous coverage via `onBatteryStatusChange`, both stacks; this discrete event would be redundant) | ✅ (`:346`) |
| `sensorWaterLeak` | Sensor (leak, USL-Environmental) | none observed (no `metadata` on 7.4.118) | (C) covered via device-state `leakDetectedAt` | (C) covered via device-state; event only logged (`web-socket-events.js`), see [Water Leak](#water-leak-usl-environmental-80) |
| `sensorOpened` | Sensor (contact, opened) | `sensorMountType` | (C) covered via device-state `isOpened` | (C) covered via device-state, both stacks (`drivers/protectsensor/driver.js:127`) |
| `sensorClosed` | Sensor (contact, closed) | `sensorMountType` | (C) covered via device-state `isOpened` | (C) covered via device-state, both stacks |
| `sensorMotion` | Sensor (PIR) | — | (C) covered via device-state `motionDetectedAt`/`isMotionDetected` | (C) covered via device-state, both stacks |
| `sensorButtonPressed` | Sensor (fob/alarm-hub-panel/wired-input button) | `button.text` | ✅ (routes to `app.js#onFobWebsocketMessage` → `library/fob-handler.js`) | ✅ (A, added — adapts the V2 item into the V1 packet shape `fob-handler.js` expects, `:` fob block) |
| `sensorSmokeTest` | Sensor (smoke, test mode) | `source` | ❌ (B, spec-only) | ✅ (B, added — `alarm_smoke_test` capability, `onSmokeSubEvent`; also backed continuously on **both** V1 and V2 via `smokeStatus.testing`, see note below) |
| `sensorSmokeBatteryLow` | Sensor (smoke) | — | ❌ (B, spec-only) | ✅ (B, added — reuses existing `alarm_battery`) |
| `sensorSmokeNeedsCleaning` | Sensor (smoke) | — | ✅ (A, added) | ✅ (B, added — `alarm_smoke_needs_cleaning` capability; no continuous `smokeStatus` equivalent exists, so this stays event-driven on both stacks) |
| `sensorSmokeFault` | Sensor (smoke) | — | ❌ (B, spec-only) | ✅ (B, added — `alarm_smoke_fault` capability; also backed continuously on **both** V1 and V2 via `smokeStatus.smokeSensorFault`) |
| `sensorCoFault` | Sensor (CO) | — | ❌ (B, spec-only) | ✅ (B, added — `alarm_co_fault` capability; also backed continuously on **both** V1 and V2 via `smokeStatus.coSensorFault`) |
| `sensorSmokeEndOfLife` | Sensor (smoke) | — | ❌ (B, spec-only) | ✅ (B, added — `alarm_smoke_end_of_life` capability; also backed continuously on **both** V1 and V2 via `smokeStatus.endOfLife`) |
| `alarmHubMotion` | Alarm hub zone (`protect-nvr-alarm` driver) | `pin.text`, `status`, `deviceId`, `deviceName` | ❌ (B, spec-only — kept V2-only, see below) | ✅ (B, added — generic `ufp_nvr_alarm_zone_event` trigger) |
| `alarmHubEntryOpened` | Alarm hub zone | `pin.text`, `status`, `deviceId`, `deviceName` | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubEntryClosed` | Alarm hub zone | `pin.text`, `status`, `deviceId`, `deviceName` | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubSmoke` | Alarm hub zone | `pin.text`, `status`, `alarmType`, `deviceId`, `deviceName` | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubGlassBreak` | Alarm hub zone | `pin.text`, `status`, `alarmType`, `deviceId`, `deviceName` | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubButtonPress` | Alarm hub zone | `pin.text`, `status`, `button`, `alarmType`, `deviceId`, `deviceName` | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubTamper` | Alarm hub zone | `pin.text`, `status`, `alarmType`, `deviceId`, `deviceName` | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubDeviceTamper` | Alarm hub zone | `status`, `deviceId`, `deviceName`, `userName` (7.3.74) | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubRelaySwitched` | Alarm hub zone | — | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubBatteryLow` | Alarm hub zone | — | ❌ (B, spec-only) | ✅ (B, added) |
| `alarmHubBatteryConnected` | Alarm hub zone | — | ❌ (B, spec-only) | ✅ (B, added) |
| `nfcCardScanned` | Access reader (camera/doorbell) | `metadata.nfc` (`$ref: nfcMetadata`) | ✅ (`:457`) | ✅ (A, added — driver/device layer was already fully built, V2 just never dispatched it) |
| `fingerprintIdentified` | Access reader (camera/doorbell) | `metadata.fingerprint` (`$ref: fingerprintMetadata`) | ✅ (`:439`) | ✅ (A, added) |
| `access` | NVR (login/session log, not a physical door) | `userName`, `ip`, `clientPlatform` | ✅ (A, added — `library/websocket.js` → `app.js#onNvrAccessWebsocketMessage` → `ufp_nvr_access` global trigger) | ❌ (not part of the v2 `components.schemas.event` discriminator list — V1-only) |

The only sensor-family event kept V2-only by deliberate choice is `sensorBatteryLow` — its
capability (`alarm_battery`) already has full continuous coverage on both stacks, so the discrete
event would be redundant (see its table row above). Every other sensor-scoped event that had no
V1 dispatch (`sensorVape`, `sensorExtremeValues`, `sensorAlarm`, `sensorTamper`,
`sensorSmokeNeedsCleaning`) has now been ported to V1 using the same low-risk `payload.device`
lookup pattern.

`alarmHub*` (11 events) is a different case: it's genuinely **not verified against real Alarm Hub
hardware** at all yet (V1 or V2) — the alarm-hub `metadata.deviceId`/`deviceName` semantics in
particular are ambiguous in the spec's own field descriptions (see
`drivers/protect-nvr-alarm/device.js#onAlarmHubZoneEvent`) — so it stays V2-only for now; porting
to V1 before that's confirmed would just double the unverified surface.

**Note on `alarm_smoke_fault`/`alarm_co_fault`/`alarm_smoke_end_of_life`/`alarm_smoke_test`:**
unlike `alarm_smoke_needs_cleaning`, these four also get updated from the continuous
`sensor.smokeStatus` feed (`onSmokeStatusChange`, `drivers/protectsensor/device.js`) — the same
shared handler that already backs `alarm_smoke`/`alarm_co` on both V1 and V2. So even without the
discrete event dispatch, a V1-only setup keeps these capabilities current; the discrete event
(`onSmokeSubEvent`, now dispatched on both stacks for `sensorSmokeNeedsCleaning`, V2-only for the
rest) only adds slightly earlier/more explicit updates for those four. `alarm_smoke_needs_cleaning`
has no equivalent field in `smokeStatus`, so it depends entirely on the (now V1+V2) discrete event.

### `/v1/subscribe/devices` — Device State Updates
- URL: `wss://<NVR_IP>:443/proxy/protect/integration/v1/subscribe/devices`
- Auth: `X-API-KEY` header
- Implemented: `library/protect-api-v2/web-socket-devices.js`

**Message format — single item (from official docs):**
```json
{
  "type": "add" | "update" | "remove",
  "item": {
    "id": "66d025b301ebc903e80003ea",
    "modelKey": "nvr" | "camera" | "chime" | "light" | "viewer" | "speaker" | "bridge" | "sensor" | "siren" | "fob" | "relay" | "aiprocessor" | "aiport" | "linkstation",
    "name": "string",
    "...": "device-specific fields"
  }
}
```
`modelKey` is a discriminator with **14** values (`components.schemas.device` in the spec).
`library/protect-api-v2/web-socket-devices.js` handles 12 of these today (`camera`, `light`,
`relay`, `sensor`, `chime`, `viewer`, `speaker`, `fob`, `aiport`, `siren`, `nvr`, plus doorbell
routing via `camera`) — `bridge` and `aiprocessor`/`linkstation` are not explicitly wired up.

**Bulk variant:** the spec's `deviceEvent` schema (used by `/v1/subscribe/devices`) is an
`anyOf` of two discriminated unions — besides the single-item `add|update|remove` shown above,
it also allows a **bulk** form:
```json
{
  "type": "add" | "update" | "remove",
  "item": [ /* array of devices, for bulk add/remove */ ]
}
```
mapped via schemas `devicesAdd` / `devicesBulkUpdate` / `devicesBulkRemove`
(`item: deviceBulkPartialWithReference` for the bulk-update case). Not currently handled or
documented beyond this note — `web-socket-devices.js` assumes a single `item` object.

---

## Smart Detection Lifecycle (`smartDetectZone` / `smartDetectLine` / `smartDetectLoiterZone`)

- `add`: event opens, often with `smartDetectTypes: []`. Types arrive in a later `update`.
- `update` with `end` (ms epoch): Protect closes the detection. The closing frame is repeated 2-3 times, and may carry empty `smartDetectTypes` (V2) or only `{end}` (V1).
- App behaviour: `SmartDetectionMixin.onSmartDetectionEnd` fires the `ufp_smart_detection_ended` / `ufp_device_*_smart_detection_ended` triggers **once per event id** (`SmartDetectionEvent.endedFired`). Events that never received types never fire an ended trigger. Audio events (`kind: 'audio'`) are excluded.
- Tokens: `smart_detection_type` (comma-separated), `score`, `zones`, `duration` (seconds).

### License plate and direction tokens

- `metadata.licensePlate.name` (V1) often arrives on a later frame than the `licensePlate` type, and V2 websocket frames carry no metadata at all (official `cameraSmartDetectZoneEvent` has no plate field). When the type is seen without text, a 3 s grace timer starts (`_scheduleLicensePlateFallback`): it asks the V1 API (`GET events/{id}` via `api.getEvent`, when V1 is available) up to 3 times, 3 s apart, reads `metadata.licensePlate.name`, then fires the plate trigger once with whatever is known (empty if nothing). The closing frame also flushes, so the trigger never depends on the `end` frame alone. Unverified on real hardware that the V1 event carries the plate: check the debug log.
- `direction` token (generic + ended triggers): taken from `metadata.direction` when it is a non-empty string, remembered on the event, empty otherwise. The field name comes from the `ProtectEventMetadataInterface` types of the reference project; no real line-crossing sample is in the repo yet, so verify the values on real hardware (the issue reporter offered measurements). V2 has no direction.

### Zone argument on smart detection triggers

- Device triggers (camera + doorbell, all smart detection types and ended) have an optional autocomplete `zone` argument ("Any zone" + the camera's `smartDetectZones` names). Flows without it match every zone.
- Matching uses zone **ids** from `metadata.zonesStatus` (entries whose `status !== 'none'`), passed as trigger state `{ zone_ids }`; logic in `library/smart-detection-zone.js`. The `zones` text token is unchanged.
- The autocomplete list reads zones live from the V1 bootstrap (fallback: snapshot `_smartDetectZones` from device init). The official V2 API exposes no detection zones, so with an API key only the list shows just "Any zone" (with a hint, `flow.zones_need_v1`).
- V2 (API key) frames carry no `metadata`, so `zone_ids` is empty there: a specific zone never matches, "Any zone" always does. Zone filtering needs the V1 login.

## NVR Alarm / Away Mode

Protect firmware now exposes alarm actions through dedicated **v2** endpoints, with **v1** fallback for compatibility.

### Preferred v2 endpoints (observed on UNVR Instant 7.1.69)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/v2/alarms/profiles/{profileId}/actions/arm` | Arm selected alarm profile |
| `POST` | `/api/v2/alarms/profiles/{profileId}/actions/disarm` | Disarm selected alarm profile |
| `POST` | `/api/v2/alarms/actions/disarm` | Generic disarm fallback endpoint |

Notes:
- These calls use cookie + CSRF auth (same as v1 web session), not `X-API-KEY`.
- Current app behavior: try profile-specific v2 endpoint first, then fallback.

### v1 endpoints (primary; v2 profiles above are the fallback)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/proxy/protect/api/arm/enable` | Enable away mode (arm) |
| `POST` | `/proxy/protect/api/arm/disable` | Disable away mode (disarm) |

> ⚠️ **Important**: Do NOT use `PATCH /proxy/protect/api/nvr` with `isAway` for alarm control.  
> Use alarm action endpoints only: `arm/enable|disable` (v1) first, `/api/v2/alarms/...` as fallback (`ProtectAPI.setNvrAwayMode` / `setNvrArmMode`). 401/403 are never retried.

### State sources used by the app

Primary state comes from bootstrap (`nvr.armMode`) and websocket events.

`nvr.armMode` can include statuses such as:
```json
{ "status": "armed" }
```
or
```json
{ "status": "disarmed" }
```
or
```json
{ "status": "disabled" }
```

Legacy shapes also occur on older paths:
```json
{ "isEnabled": true }
```
```json
{ "isAway": true }
```

### WebSocket alarm state messages (observed)

The app now handles all three patterns below:

1) **NVR model update** (`modelKey: nvr`) with `payload.armMode` and/or `payload.isAway`.

2) **NVR event message** (`modelKey: event`, `recordModel: nvr`) with `payload.type`:
```json
{
  "action": { "action": "add", "modelKey": "event", "recordModel": "nvr" },
  "payload": {
    "type": "armed",
    "metadata": {
      "armProfileId": "019e3e47-6673-7c32-b4bf-37da150c9ed9",
      "armProfileName": "Alarm Profiel Thuis"
    }
  }
}
```
and
```json
{
  "action": { "action": "add", "modelKey": "event", "recordModel": "nvr" },
  "payload": {
    "type": "disarmed",
    "metadata": {
      "armProfileId": "019e3e47-6673-7c32-b4bf-37da150c9ed9",
      "armProfileName": "Alarm Profiel Thuis"
    }
  }
}
```

3) **External alarm profile update** (`modelKey: externalArmProfile`) with `payload.state` (`armed`/`disarmed`).

---

## Sensor Alarm & Extreme-Value Events (new in 7.1.87)

As of API v7.1.87 the `sensor` device schema and its event set grew several security/alarm
features. Diffed against the previously checked-in v7.1.69 spec, the **only** real additions are
Sensor-related; no REST paths were added or removed (54 paths, identical set, both versions).

### New `sensor` schema fields

| Field | Type | Notes |
|---|---|---|
| `glassBreakSettings` | `{isEnabled, sensitivity, sensitivityWhenArmed}` | Glass-break detection config |
| `alarmSettings` | `{isEnabled}` | Smoke + CO alarm sensor toggle |
| `scheduleMode` | `"always" \| "when_armed"` | Applies to both glass-break and motion detection |
| `armProfileIds` | `string[] \| null` | Restricts `when_armed` detection to specific arm profiles |
| `hasCustomSensitivityWhenArmed` | `boolean` | Use `sensitivityWhenArmed` values while armed |

> ⚠️ `sensorStats` (the official v2 OpenAPI `stats.{light,humidity,temperature}` schema returned
> for every sensor) is **unchanged** — it still has no AQI/CO2/VOC/PM field, documented or
> otherwise. **However**, a real UP-AirQuality bootstrap capture confirms continuous readings
> for these metrics *do* exist — just outside that schema, under `sensor.airQuality` (see
> below). That field is undocumented in the official OpenAPI spec; it's only confirmed present
> via the **v1 legacy bootstrap/websocket** (`library/protectapi.js`, `library/websocket.js`),
> which this app already runs as its primary/fallback API path. It's unconfirmed whether it's
> also present on the v2 `/v1/sensors/{id}` REST response or the v2 `/v1/subscribe/devices`
> websocket for this device.

### UP-AirQuality continuous readings (`sensor.airQuality`, v1 legacy only, confirmed on real hardware)

Real bootstrap capture (`GET bootstrap`, API v1) for a UP-AirQuality unit (`type:
"UP-AirQuality"`, `modelKey: "sensor"` - same collection as every other Sensor) includes:

```json
"airQuality": {
  "aqi": {"value": 0, "status": "neutral"},
  "vape": {"value": 0, "status": "neutral"},
  "tvoc": {"value": 11.6, "status": "neutral"},
  "pm1p0": {"value": 0, "status": "neutral"},
  "pm2p5": {"value": 0, "status": "neutral"},
  "pm4p0": {"value": 0, "status": "neutral"},
  "pm10p0": {"value": 0, "status": "neutral"},
  "humidity": {"value": 40.2, "status": "neutral"},
  "temperature": {"value": 28.07, "status": "neutral"},
  "voc": {"value": 74, "status": "neutral"},
  "co2": {"value": 494, "status": "neutral"}
}
```

Refreshed at `airQualitySettings.readingInterval` seconds (15s by default) - this is a genuine
live feed, not event-only. Note `sensor.stats.{humidity,temperature}` stay `null` on this device;
`sensor.airQuality.{humidity,temperature}` is the real source for those two on UP-AirQuality.
`sensor.airQuality.vape` is a 0-100 index (separate from the `alarm_vape`/`sensorVapeEvent`
boolean detection signal) - not currently mapped to a Homey capability (no system "vape index"
capability exists).

Also present on the same device object:
- `sensor.smokeStatus`: `{smokeAlarm, coAlarm, batteryLow, smokeSensorFault, coSensorFault,
  endOfLife, enabled, ready, testing, smokeValue, coValue, batteryVoltage, ...}` - continuous
  smoke/CO alarm state, complements the discrete `sensorAlarmEvent`.
- `sensor.batteryStatus`: `{percentage, isLow, modelKey: "sensorBatteryStatus"}` - present on
  every sensor; `percentage` stays `null` on wired/PoE units like UP-AirQuality.
- `sensor.airQualitySettings`: per-metric enable + threshold config (`aqiSettings`,
  `tvocSettings`, `pm1p0Settings`, ..., `vapeSettings.{isEnabled,lowThreshold,highThreshold}`,
  `vapeSensitivitySettings`, `ringLedMetric` (`0`=CO2, `1`=AQI), `readingInterval`,
  `nightModeEnabled`/`nightModeStartTime`/`nightModeEndTime`).

All of the above are consumed in `drivers/protectsensor/device.js` via
`onAirQualityChange`/`onBatteryStatusChange`/`onSmokeStatusChange` (live updates, routed from
`payload.airQuality`/`batteryStatus`/`smokeStatus` in `driver.js::onParseWebsocketMessage`) and
in `_createMissingCapabilities`/`_initSensorData` (bootstrap).

**Confirmed against a real captured websocket stream** (v1 `modelKey: "sensor"` update packets,
UP-AirQuality unit, `readingInterval: 1`s in that capture):
- `payload: {"airQuality": {...}, "nvrMac": "..."}` - `airQuality` updates arrive **alone**,
  never bundled with a `stats` key. So the theoretical risk previously noted here (`library/
  websocket.js`'s `shouldProcessEvent()` drops any sensor `update` packet whose payload contains
  a `stats` key, `if (updatePacket.payload.stats) return false;` - added to filter noisy camera
  video-stats updates) does not materialize in practice for this device.
- `airQualitySettings` changes push live as their own `payload: {"airQualitySettings": {...}}`
  packet - not currently consumed (capability gating only re-evaluates from a fresh full
  bootstrap fetch, same as every other settings-driven capability in this driver, e.g.
  `motionSettings`), so a live settings change (e.g. enabling vape alerting) only takes effect on
  next reconnect/bootstrap refresh, not instantly. Consistent with existing behavior elsewhere in
  this driver, not a regression.
- Battery/wireless sensors (unrelated to UP-AirQuality) confirm `payload.batteryStatus` arrives
  standalone too: `{"percentage": 96, "isLow": false, "modelKey": "sensorBatteryStatus"}`,
  exactly matching `onBatteryStatusChange`'s expected shape.

### New/extended events (`/v1/subscribe/events`)

| `item.type` | Schema | Payload | Meaning |
|---|---|---|---|
| `sensorVape` | `sensorVapeEvent` | `{id, modelKey, type, start, end, device}` | Sensor detected vape (UP-AirQuality) |
| `sensorAlarm` | `sensorAlarmEvent` | `+ metadata.alarmType.text` | Alarm state started/ended. `alarmType.text` enum extended to: `smoke`, `CO`, `glassBreak`, `sensorButtonPress`, `tamper`, `short`, `cut` (previously only `smoke`/`CO`/`sensorButtonPress`) |
| `sensorExtremeValues` | `sensorExtremeValueEvent` | `+ metadata.sensorType.text`, `metadata.sensorValue.text`, `metadata.status.text` | A metric went in/out of its configured range. `sensorType.text` enum extended with UP-AirQuality metrics: `aqi`, `vape`, `tvoc`, `pm1p0`, `pm2p5`, `pm4p0`, `pm10p0`, `co2`, `voc` (previously only `temperature`/`light`/`humidity`) |
| `sensorTamper` | `sensorTamperEvent` | `{id, modelKey, type, start, end, device}` | Tamper detected (`add`); cleared when an `update` carries `end`. Bootstrap `sensor.tamperingDetectedAt` is `null` when not tampered and is used to resync `alarm_tamper` on start / every sensor update |
| `sensorBatteryLow` | `sensorBatteryLowEvent` | `{id, modelKey, type, start, end, device}` | Battery low |

None of these are currently routed by `library/protect-api-v2/web-socket-events.js` — that file
today only dispatches camera/doorbell `itemType`s (`ring`, `motion`, `smartDetectZone`,
`smartAudioDetect`). Sensor event routing was added to support the UP-AirQuality ("Vape
Detection & Air Quality Sensor") device — see `drivers/protectsensor/device.js`
(`onVapeDetected`, `onExtremeValue`, `onSensorAlarm`).

### Metric → Homey capability mapping

Same mapping used for both the continuous `sensor.airQuality.<metric>.value` (bootstrap/live) and
the discrete `sensorExtremeValues.metadata.sensorType.text` event - see
`AIR_QUALITY_METRIC_CAPABILITIES` in `drivers/protectsensor/device.js`. Almost all map to
existing Homey **system** capabilities (`node_modules/homey-lib/assets/capability/capabilities/`)
- only `measure_pm4` is custom since Homey has no PM4.0 tier:

| metric key | Homey capability | System or custom |
|---|---|---|
| `aqi` | `measure_aqi` | system |
| `co2` | `measure_co2` | system |
| `voc` | `measure_tvoc_index` | system (unitless VOC index, matches Ubiquiti's 1-500 range) |
| `tvoc` | `measure_tvoc` | system (µg/m³ concentration) |
| `pm1p0` | `measure_pm1` | system |
| `pm2p5` | `measure_pm25` | system |
| `pm4p0` | `measure_pm4` | **custom** (`.homeycompose/capabilities/measure_pm4.json`) |
| `pm10p0` | `measure_pm10` | system |
| `vape` | *(no numeric capability; `alarm_vape` is sourced from `sensorVapeEvent` instead)* | — |

`sensorAlarmEvent.metadata.alarmType.text` → capability: `smoke`→`alarm_smoke` (system),
`CO`→`alarm_co` (system), `tamper`→`alarm_tamper` (system), `glassBreak`→`alarm_glassbreak`
(**custom**, no system equivalent). `sensorButtonPress`/`short`/`cut` have no capability mapping
yet. `sensorVapeEvent` → `alarm_vape` (**custom**). `alarm_smoke`/`alarm_co` are also kept live
from the continuous `sensor.smokeStatus.{smokeAlarm,coAlarm}` (see above), not just the discrete
event. `sensor.batteryStatus.isLow`/`.percentage` → `alarm_battery`/`measure_battery` (both
system), present on every sensor (not just UP-AirQuality).

---

## Water Leak (USL-Environmental, #80)

Confirmed on real hardware: 2× `USL-Environmental-EU` (Protect 7.4.118, Integration API v2,
`GET sensors` + `subscribe/devices` + `subscribe/events`). Fixture:
`test/fixtures/sensor-usl-environmental.json`.

**Detecting support.** Every sensor carries `leakDetectedAt`, `externalLeakDetectedAt` and
`leakSettings` - door sensors (`USL-Entry-EU`) too, with `null`/`false`. The fields alone mean
nothing. The USL-Environmental reports `mountType: "none"` (not `"leak"` as the schema suggests);
support shows up only in `featureFlags.waterLeak.channelCount` (2 = internal contacts + external
probe). `featureFlags` lists only real hardware features (door sensor: `open`, `tamper`;
Environmental: `temperature`, `humidity`, `light`, `waterLeak`).

```json
"featureFlags": {"temperature": {"channelCount": 1}, "humidity": {"channelCount": 1},
                 "light": {"channelCount": 1}, "waterLeak": {"channelCount": 2}},
"leakDetectedAt": null,
"externalLeakDetectedAt": null,
"leakSettings": {"isInternalEnabled": true, "isExternalEnabled": true}
```

**State changes.** Device-state websocket, timestamp while wet, `null` once dry:

```json
{"type": "update", "item": {"id": "…", "modelKey": "sensor", "leakDetectedAt": 1797540011030}}
{"type": "update", "item": {"id": "…", "modelKey": "sensor", "leakDetectedAt": null}}
```

The events websocket sends `sensorWaterLeak` (`add` with `end: null`, `update` with `end`) for the
same cycle, without `metadata` - so internal vs. external probe can only be told apart via the
device-state fields. The external probe (`externalLeakDetectedAt`) was not triggered in the
capture; it is implemented per schema.

**App mapping** (`drivers/protectsensor`): `getWaterLeakSupport()` → `alarm_water` (system
capability, Homey's built-in flow cards) when `featureFlags.waterLeak` is present, with
`leakSettings.isInternalEnabled` / `mountType: "leak"` as fallbacks; `alarm_water_external`
(custom capability, own flow cards `alarm_water_external_true/_false`, condition
`ufp_sensor_alarm_water_external`) when `leakSettings.isExternalEnabled` and ≥ 2 channels.
A leak update for a sensor without the capability creates it lazily (same idiom as `alarm_vape`).

**API-key-only setups.** Capability sync and initial values used to read only the v1 bootstrap,
so without a username/password login a sensor kept every capability from pairing and had no
initial values. `Sensor#_getSensorData()` now falls back to v2 `GET sensors` (same ids and field
names); it is fetched once per `initSensor()`. `refreshSensorData()` (called on every device
websocket message) stays v1-only on purpose, to avoid an HTTP call per update.

## v1 Bootstrap changes (7.0.107 → 7.3.74)

Key-path diff of `GET /proxy/protect/api/bootstrap` (v1, cookie auth) between the sample captured on
NVR 7.0.107 and one captured 2026-11-14 on NVR 7.3.74 (`ucoreVersion` 6.0.130; UDM-class console).
Samples live in `specs/` (gitignored: they hold real MACs/IPs/names). Only field **presence/shape**
was compared: arrays that were empty in one sample hide their children, so a "missing" path is
not evidence of removal.

**None of the new fields are consumed by the app yet.** The v1 consumers tolerate the new shape.

### Top level
- New `locks` array (empty on the sample; Protect-native door locks, no shape confirmed).
- `deviceGroups` no longer present (was 3 entries in the old sample). The app never read it.

### `nvr`
| Group | Fields |
|---|---|
| Connectivity/health | `hasInternet`, `emergencyMode` (`"none"` observed), `serialNumber`, `systemInfo.degradation` `{level, loadLevel, pressures[], updatedAt}`, `systemInfo.ustorage.disks[].life_span`, `isEdgeDevice`, `teleportAvailability` (`"UNSUPPORTED"`) |
| AI features | `aiFeatureSettings.{aiSummary,deepUnderstanding,faceEnhance,faceRecognition,licensePlateRecognition,recognizeAnything,reverification,speechToText}Settings` each `{enabled, allCameras, cameras[]}`; capability flags in `featureFlags.aiFeatureFlag.*` (`supportFaceRecognition`, `supportLicensePlateRecognition`, `supportAiSummary`, `supportRecognizeAnything`, …) |
| Access migration | `canMigrateAccessDevices`, `accessMigrationStatus`, `accessMigratedAt`, `hasMigratableAccessDevices`, `pendingAccessMigrationDevices`, `offlineAccessDevices`, `isAccessAdoptedByUid`, `canSwitchBackToAccess` (Access devices adopted into Protect) |
| Storage | `expansionUnits`, `expansionUnitRetention`, `storageConsoleCameraCounts[]`, `storageConsoleFailoverSettings`, `switchPorts[]` (`linkUp`, `poeConsumption`, `rxBytes`/`txBytes`, …) |
| Video signing / evidence | `isVideoSigningEnabled`, `videoSigningEnabledAt`, `registeredEvidence(V2)Key*` |
| Encoding | `isSuperEncodingEnabled`, `isSuperEncodingAdjusting`, `superEncodingCodec` (`"h265"`), `superEncodingCameraTargetCodecs` (`null` observed, shape unconfirmed). With Super Encoding on, live streams are H.265 and Homey's h264 demuxer shows black video: `RtspUrlMixin._updateVideoWarning` raises `warnings.super_encoding` (user fix: set Super/Enhanced Encoding to Standard in Protect) |
| Ports | `ports.dsIngest`, `dsProxy`, `edgeCameraHttps`, `onvifDiscovery` |

### `cameras[]`
| Field | Notes |
|---|---|
| `isRecordingsPaused`, `isRecordingsPausedChangedAt`, `recordingsPausedReason` | `false`/`null` when recording normally |
| `lastMotionDetectionTypes` | `string[] \| null`, e.g. `["person"]`, `["vehicle"]`, `["motion"]`: type of the most recent detection (can seed state after restart) |
| `isEntry`, `location`, `hasPackageCamera`, `fogDetection`, `poePortNumber` | placement / hardware info |
| `overlaySettings`, `useGlobalOverlaySettings` | on-video overlay config (`topLeft`…`bottomRight`, `datetimeFormat`, `capabilities.*`) |
| `recordingPathSettings`, `recordingPathFailedAt` | storage failover (`isAutoFailoverEnabled`, `failoverTimeoutMs`) |
| `thirdPartyCameraInfo.*` | ONVIF profile / digital input / relay output tokens, auto fps/compression |
| `channels[].isAiPortRtspEnabled`, `aiPortRtspAlias` | RTSP re-export via AI Port |
| `featureFlags` | `radar`, `clarityZones`, `hasSafetyZones`, `hasMotionDetection`, `hasLocalBufferRecording`, `supportPtzVehicleTracking`, `teleportState`, `supportAccessManagedByProtect`, `reader.{supportPinCodeShuffle,supportStatusSound,supportThirdPartySip,supportGifInterfaceImage}`, `hotplug.extender.hasBuzzer` |
| `readerSettings.twoFactorAuth`, `showUnlockSchedule` | Access reader adopted as camera device |
| `doorbellSession.{directoryId,currentGroupIndex}`, `accessControlPlane`, `spatialIntelligenceZones` | |

### `sensors[]`
- Alarm timestamps: `smokeAlarmTriggeredAt`, `coAlarmTriggeredAt`, `glassBreakTriggeredAt` (`null` when idle; same semantics as `tamperingDetectedAt`).
- `isTestModeActive`, `testModeExpiresAt`, `canSilenceTrouble`, `micSoundLevel`.
- `scheduleMode` (`"always"` observed), `armProfileIds` (`null` observed), `motionSettings.sensitivityWhenArmed`, `glassBreakSettings.sensitivityWhenArmed`, `hasCustomSensitivityWhenArmed`: confirmed in v1 bootstrap (previously only in the v2 schema).
- `sensorWidget` `{isEnabled, enabledMetrics[]}` (`temperature`, `humidity`, `light`, `leak`, `door`, `tamper`, `battery`).
- `featureFlags.{temperature,humidity,light,smoke,waterLeak}` `{channelCount, …}`, `featureFlags.alarmTypes`, `isBidirectional`.
- UP-AirQuality: `airQualitySettings.nightMode{Enabled,Brightness,StartTime,EndTime}`, `vapeSensitivitySettings`.
- `wirelessConnectionSettings.{loraSpreadingFactor,supportedLoraSpreadingFactors}`.

### All device types (bridges, cameras, chimes, lights, sensors)
Firmware revert metadata: `isReverting`, `minFirmwareVersion`, `previousFirmwareVersion`,
`previousFirmwareUrl`, `releaseNotePath`. `lights[].platform` (chip id, e.g. `qca953x`).

### `users[]`
`notificationsV2` (per-device `inheritFromParent` + `trigger.{when,schedules,location,sendAnyway}`),
extended `notifications.detectionNotifications`/`systemEventNotifications`,
`cloudProviders.*.continuousArchive*` and `cloudProviders.unifiCloudStorage` (quota/subscription),
`ucoreUserId`.

### Candidate app uses (not implemented)
1. **Sensor alarm resync**: mirror `smokeAlarmTriggeredAt`/`coAlarmTriggeredAt`/`glassBreakTriggeredAt` into `alarm_smoke`/`alarm_co`/glass-break on start and every sensor update, like the existing `tamperingDetectedAt` resync in `drivers/protectsensor/device.js`.
2. **Camera recording paused**: boolean capability + flow condition from `isRecordingsPaused`.
3. **Seed smart-detect state** from `lastMotionDetectionTypes` after restart.
4. **NVR health**: `hasInternet` / `emergencyMode` on the NVR/unifi-os device.

---

## v1 Legacy Endpoints

All paths relative to `https://<NVR_IP>:<port>/proxy/protect/api/`.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/login` | Login → returns cookie + CSRF |
| `GET` | `bootstrap` | Full bootstrap (all devices, users, NVR info) |
| `GET` | `nvr` | NVR info |
| `PATCH` | `nvr` | **Update NVR settings (e.g. `isAway`)** |
| `GET` | `cameras` | Camera list |
| `PATCH` | `cameras/{id}` | Update camera |
| `GET` | `cameras/{id}/snapshot` | Camera snapshot |
| `GET` | `cameras/{id}/package-snapshot` | Package camera snapshot |
| `GET` | `sirens` | Siren list |
| `PATCH` | `sirens/{id}` | Update siren |

---

## Known Quirks

- `GET /v1/nvrs` returns an **array** — always take `result[0]` or find by ID
- Device IDs are strings in v2 but may be numbers from v1 bootstrap — always `String()` compare
- `rejectUnauthorized: false` is required — NVRs use self-signed TLS certificates
- WebSocket connections need a **ping every 30 seconds** to prevent timeout
- The v2 `/subscribe/devices` NVR item does NOT include `isAway` in its official schema
- Newer firmware can emit alarm transitions as `event` (`recordModel: nvr`, `type: armed|disarmed`) and `externalArmProfile` updates instead of only `nvr.armMode` updates

### Snapshots: v1 vs v2 (observed on UDM SE, Protect 7.3.70)

| Camera | v1 `snapshot` (any `w`/`h`) | v2 `snapshot` (no params) | v2 `highQuality=true` |
|--------|------|------|------|
| G3 / G3 Dome (max 1920x1080) | 640x360 | 1920x1080 | 1920x1080 (no difference) |
| G4 Doorbell Pro (max 1600x1200) | 480x360 | 1600x1200 | 1600x1200 (no difference) |
| G4 Doorbell Pro package camera | 480x360 (`package-snapshot`) | 960x720 (`channel=package`) | 960x720 (no difference) |
| G5 Flex (max 2688x1512) | 640x360 | 640x360 | **400** `Camera does not support full HD snapshot` |

Notes:
- v1 always returns the low stream and ignores `w`, `h` and `highQuality`.
- v2 returns the highest stream by default. `highQuality=true` adds nothing and fails on cameras without full HD snapshot support, so the app does not send it.
- v2 `channel=package` returns the package camera image.
- Current app behavior: v2 first for snapshots (unlike the usual v1-first order), v1 as fallback on any error.

### UniFi Access — door position (`dps`) vs. lock relay

UA Gate Hubs and UA Access Hubs expose **two independent things** per door, both reported under
`state` in the `access.data.v2.location.update` websocket event and under `data` from
`GET /doors/:id`:

- `lock` — the relay that locks/unlocks. There is no separate "open"/"close" action for a
  gate: unlocking pulses the same relay the gate controller uses to open **or** close,
  depending on the gate's own physical state.
- `dps` (door position sensor) — the actual open/closed reading, from a reed switch wired to a
  *different* set of contacts. Values seen: `'open'`, `'close'`/`'closed'`, and `'none'`.
- `dps_connected` (boolean) — whether a position sensor is wired up at all. Gate Hubs are
  commonly installed *without* one (the gate controller board handles open/close logic itself),
  in which case `dps` is `'none'` and `dps_connected` is `false`.

**`dps: 'none'` / `dps_connected: false` means "unknown", not "closed".** Treating it as closed
caused [issue #49](https://github.com/steffjenl/com-homey-unifiprotect/issues/49): the "Opened"
flow trigger fired on both open and close (because every state transition looked like
`unknown → open`), fired multiple times per toggle, and "Closed" never fired at all.
`library/door-state.js#normalizeDoorState()` centralises this mapping; door/garagedoor/intercom
devices poll `GET /doors/:id` every `ACCESS_DOOR_POLL_INTERVAL_MS` (30s) in addition to the
websocket event, since gate motors take time to move and the `dps` value can lag behind the
unlock toggle by several seconds.

Example payload (hub with no door position sensor wired up):
```json
{
  "event": "access.data.v2.location.update",
  "data": {
    "id": "ce884336-...",
    "location_type": "door",
    "state": { "lock": "locked", "dps": "none", "dps_connected": false }
  }
}
```


### UniFi Access — UGT Double Driveway Mode (`entry_method`)

A UA Hub Gate (UGT) in Double Driveway Mode drives two gate motors from **one** door id. The
motor is selected with a query parameter on the normal unlock endpoint (confirmed from
`py-unifi-access` 1.6.1 / `imhotep/hass-unifi-access` 3.0.15):

```
PUT /api/v1/developer/doors/:id/unlock?entry_method=in    # first motor
PUT /api/v1/developer/doors/:id/unlock?entry_method=out   # second motor
```

- Query string, **not** body. `control_cmd` is a different parameter (open/close/stop, three-button mode).
- Access exposes no field saying a door is wired dual-relay, so the app cannot detect the mode;
  the "Open gate (In)" / "Open gate (Out)" flow cards (`ufv_garagedoor_open_in/out`) are always
  offered on Access garage door devices. Plain `ufv_set_reader_garagedoor_unlock` is unchanged.
- Devices stay keyed on the door UUID; the UGT hub `location_id` may differ from it, so the
  unlock call must use the door id, never the hub id.


### UniFi Access — UGT gate control buttons (`control_cmd`)

A UA Hub Gate whose **Gate Control Mode** is *Two-Button Control (Open and Close)* or
*Three-Button Control (Open, Stop, and Close)* has a separate gate operator output per action.
The output is selected with another query parameter on the same unlock endpoint (Access API
reference §7.9, UniFi Access **4.2.16+**):

```
PUT /api/v1/developer/doors/:id/unlock?control_cmd=open
PUT /api/v1/developer/doors/:id/unlock?control_cmd=close
PUT /api/v1/developer/doors/:id/unlock?control_cmd=stop
```

- The reference only documents it for three-button mode. Verified on a real UGT (Access 4.3.22)
  that `open`/`close` also work in **two-button** mode. Without `control_cmd` the hub fires its
  default (Open) output, so a plain unlock cannot close a two/three-button gate.
- Access does not expose the hub's Gate Control Mode, so it is a per-device setting
  `ufp:gate_control_mode` (`single` default / `two_button` / `three_button`) on Access garage
  door devices. Two/three-button adds device-view buttons (`gate_open_button`,
  `gate_stop_button`, `gate_close_button`, order Open | Stop | Close like the Access app) and
  makes the `garagedoor_closed` toggle send `open`/`close` by requested state.
- Flow cards `ufv_garagedoor_gate_open/close/stop` are always offered (like the In/Out cards).
- Logic: `library/gate-control.js`; tests: `test/unit/gate-control.test.js`, `test/unit/access-api.test.js`.


## UniFi Access — `access.logs.add` and the `ufp_door_access` app trigger

`data._source` of the Access websocket message (Access API reference §9, py-unifi-access):

```json
{
  "actor": { "id": "<user id>", "type": "user", "display_name": "John Doe" },
  "authentication": { "credential_provider": "FACE" },
  "event": { "type": "access.door.unlock", "result": "ACCESS" },
  "target": [
    { "type": "device_config", "id": "door_entry_method", "display_name": "entry" },
    { "type": "door", "id": "<door id>", "display_name": "Front door" }
  ]
}
```

- `ufp_door_access` fires for every credential provider when `result` is `ACCESS`, the type starts with
  `access.door.unlock` and the actor is a user. No paired Access device and no V1 login needed.
- Name/email come from `GET /api/v1/developer/users/:id` (permission `view:user`); when that fails the
  trigger still fires with the actor's id and display name.
- V1 `doorAccess` reports the same access. `AppAccess.claimDoorAccess()` lets only the first one per
  user fire within `ignoreEventsNfcFingerprint` seconds.
- Keypad device triggers are unchanged and still need a paired door / garage door device.


## Camera Zone Motion Sensor (`protect-zone-sensor`)

- Virtual device, one per camera detection zone (paired from `smartDetectZones`; device data `{ id: "<cameraId>:<zoneId>", cameraId, zoneId }`). Capability `alarm_motion`, class `sensor`; checkboxes `ufp:type_<type>` choose which detection types count (default person, vehicle, animal).
- Fed by `SmartDetectionMixin` through the driver (`onSmartDetectionUpdate` / `onSmartDetectionEnded`), so the WS classes hold no device references. The sensor keeps the set of open event ids in its zone: on while the set is non-empty, off when Protect closes the last one. A 15 min stale timer per event guards against a lost closing frame; timers are cleared in `onDeleted`/`onUninit`.
- Needs zone ids from `metadata.zonesStatus` (V1 login). V2-only (API key) frames carry no zone metadata, so the sensor never turns on there.
- No `waitForBootstrap`: the device makes no API calls. No repair flow.
