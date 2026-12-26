'use strict';

const WebSocket = require('ws');
const zlib = require('zlib');
const BaseClass = require('./baseclass');
const UfvConstants = require('./constants');

class ProtectWebSocket extends BaseClass {
  constructor(...props) {
    super(...props);
    this.loggedInStatus = 'Unknown';
    this.lastWebsocketMessage = null;
    // Maps eventId -> cameraId for firmware that omits recordId in the action frame
    this._eventCameraMap = new Map();
    this._eventCameraMapTimestamps = new Map();
  }

  heartbeat() {
    this.homey.log('Send heartbeat ping to websocket');
    this.homey.clearInterval(this.pingTimeout);

    if (typeof this._eventListener !== 'undefined' && this._eventListener !== null) {
      this.pingTimeout = this.homey.setInterval(() => {
        this._eventListener.ping();
      }, 30000);
    }
  }

  isWebsocketConnected() {
    if (typeof this._eventListener !== 'undefined' && this._eventListener !== null) {
      if (this._eventListener.readyState === WebSocket.OPEN) {
        return true;
      }
    }
    return false;
  }

  getLastWebsocketMessageTime() {
    return this.lastWebsocketMessage;
  }

  // Return the realtime update events API URL.
  updatesUrl() {

    return `wss://${this.homey.app.api.getHost()}/proxy/protect/ws/updates`;
  }

  // Connect to the realtime update events API.
  launchUpdatesListener() {

    // If we already have a listener, we're already all set.
    if (this._eventListener) {
      return true;
    }

    const params = new URLSearchParams({ lastUpdateId: this.homey.app.api._lastUpdateId });

    this.homey.app.debug(`Update listener: ${this.updatesUrl()}?${params.toString()}`);

    try {
      this.homey.api.realtime(UfvConstants.EVENT_SETTINGS_WEBSOCKET_STATUS, 'Connecting');
      this.loggedInStatus = 'Connecting';

      const _ws = new WebSocket(`${this.updatesUrl()}?${params.toString()}`, {
        headers: {
          Cookie: this.homey.app.api.getProxyCookieToken(),
        },
        rejectUnauthorized: false,
        perMessageDeflate: false,
      });

      if (!_ws) {
        this.homey.app.debug('Unable to connect to the realtime update events API. Will retry again later.');
        delete this._eventListener;
        this._eventListenerConfigured = false;
        return false;
      }

      this._eventListener = _ws;

      // Connection opened
      this._eventListener.on('open', (event) => {
        this.homey.app.debug(`${this.homey.app.api.getNvrName()}: Connected to the UniFi realtime update events API.`);
        this.homey.api.realtime(UfvConstants.EVENT_SETTINGS_WEBSOCKET_STATUS, 'Connected');
        this.loggedInStatus = 'Connected';
        this.homey.app.api.emit('protectv1-connection-change', { state: 'connected', host: this.homey.app.api.getHost() });
        try {
          this.homey.drivers.getDriver('protect-zone-sensor').onWebsocketReconnected();
        } catch (error) {
          this.homey.app.debug(`[WS V1] zone sensor resync failed: ${error}`);
        }
        this.heartbeat();
      });

      this._eventListener.on('pong', (event) => {
        this.homey.log('Received pong from protect v1 websocket');
      });

      this._eventListener.on('close', () => {
        // terminate and cleanup websocket connection and timers
        delete this._eventListener;
        this._eventListenerConfigured = false;
        this.homey.clearTimeout(this.pingTimeout);
        this.homey.api.realtime(UfvConstants.EVENT_SETTINGS_WEBSOCKET_STATUS, 'Disconnected');
        this.loggedInStatus = 'Disconnected';
        this.homey.app.api.emit('protectv1-connection-change', { state: 'disconnected', host: this.homey.app.api.getHost() });
      });

      this._eventListener.on('error', (error) => {
        this.homey.app.debug(error);
        // If we're closing before fully established it's because we're shutting down the API - ignore it.
        if (error.message !== 'WebSocket was closed before the connection was established') {
          this.homey.app.debug(`${this.homey.app.api.getHost()}: ${error}`);
          this.homey.app.api.emit('protectv1-connection-error', { error, host: this.homey.app.api.getHost() });
        }

        this.homey.api.realtime(UfvConstants.EVENT_SETTINGS_WEBSOCKET_STATUS, error.message);
        this.loggedInStatus = error.message;
      });
    } catch (error) {
      this.homey.app.debug(`${this.homey.app.api.getNvrName()}: Error connecting to the realtime update events API: ${error}`);
      this.homey.api.realtime(UfvConstants.EVENT_SETTINGS_WEBSOCKET_STATUS, error);
      this.loggedInStatus = error;
    }

    return true;
  }

  disconnectEventListener() {
    return new Promise((resolve, reject) => {
      if (typeof this._eventListener !== 'undefined' && this._eventListener !== null) {
        this.homey.app.debug('Called terminate websocket');
        this._eventListener.close();
        delete this._eventListener;
      }
      this._eventListenerConfigured = false;
      resolve(true);
    });
  }

  reconnectUpdatesListener() {
    this.homey.app.debug('Called reconnectUpdatesListener');
    this.disconnectEventListener().then((res) => {
      this.waitForBootstrap();
    }).catch((error) => this.error(error));
  }

  waitForBootstrap() {
    if (typeof this.homey.app.api._lastUpdateId !== 'undefined' && this.homey.app.api._lastUpdateId !== null) {
      this.homey.app.debug('Called waitForBootstrap');
      this.launchUpdatesListener();
      this.configureUpdatesListener(this);
    } else {
      this.homey.app.debug('Calling waitForBootstrap');
      this.homey.setTimeout(this.waitForBootstrap.bind(this), 250);
    }
  }

  _dispatchNvrAlarmPayload(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return;
    }

    if (this.homey.app.api._bootstrap && this.homey.app.api._bootstrap.nvr) {
      if (typeof payload.armMode !== 'undefined') {
        this.homey.app.api._bootstrap.nvr.armMode = payload.armMode;
      }
      if (typeof payload.isAway !== 'undefined') {
        this.homey.app.api._bootstrap.nvr.isAway = payload.isAway;
      }
    }

    try {
      const alarmDriver = this.homey.drivers.getDriver('protect-nvr-alarm');
      if (!alarmDriver || typeof alarmDriver.getNVRAlarmDevice !== 'function') {
        this.homey.app.debug('[WS Events] protect-nvr-alarm driver not available for dispatch');
      } else {
        const alarmDevice = alarmDriver.getNVRAlarmDevice();
        if (alarmDevice) {
          alarmDriver.onParseWebsocketMessage(alarmDevice, payload);
        }
      }
    } catch (e) {
      this.homey.app.debug(`[WS Events] skipping NVR alarm dispatch: ${e.message}`);
    }
  }

  /**
     * Update actions that we care about (doorbell rings, motion detection, smart detection)
     *
     * Example event:
     *
     * {
     *   action: "update"
     *   id: "someCameraId"
     *   modelKey: "camera"
     *   newUpdateId: "ignorethis"
     * }
     *
     * Example smart detection event
     *
     * {
     *   "action":{
     *     "action":"add",
     *     "newUpdateId":"newUpdateId",
     *     "modelKey":"event",
     *     "id":"id"
     *   },
     *   "payload":{
     *     "type":"smartDetectZone",
     *     "score":82,
     *     "smartDetectTypes":["vehicle"],
     *     "smartDetectEvents":[],
     *     "camera":"someCameraId",
     *     "modelKey":"event"
     *   }
     * }
     */
  shouldProcessEvent(updatePacket) {
    if (!updatePacket || typeof updatePacket !== 'object' || Array.isArray(updatePacket)) {
      return false;
    }

    if (!updatePacket.action || typeof updatePacket.action !== 'object' || Array.isArray(updatePacket.action)) {
      return false;
    }

    if (!updatePacket.payload || typeof updatePacket.payload !== 'object' || Array.isArray(updatePacket.payload)) {
      // Ignore non-object payload packets (format 2/3 frames) to avoid crashes.
      return false;
    }

    if (updatePacket.payload.stats) {
      // We're not interested in stats
      return false;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'camera') {
      // Updates lastMotion or the lastRing
      return true;
    } if (updatePacket.action.action === 'add' && updatePacket.payload.type === 'smartDetectZone') {
      // Smart detections
      return true;
    } if (updatePacket.action.action === 'add' && updatePacket.payload.type === 'smartAudioDetect') {
      // Smart audio detections
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.payload.type === 'smartAudioDetect') {
      // Smart audio detection updates (types filled in after initial add)
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'light') {
      // Updates lastMotion or the lastRing
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'relay') {
      // Relay output / state updates
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'sensor') {
      // Updates lastMotion or the lastRing
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'fob') {
      // FOB state updates
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'speaker') {
      // Speaker state updates
      return true;
    } if (updatePacket.action.action === 'add' && updatePacket.action.modelKey === 'event') {
      // Smart detections
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'event') {
      // Smart detections
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'nvr') {
      // NVR updates
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'externalArmProfile') {
      // Alarm profile state updates
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'chime') {
      // Chime volume updates
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'siren') {
      // Siren volume updates
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'viewer') {
      // Viewport state updates
      return true;
    } if (updatePacket.action.action === 'update' && updatePacket.action.modelKey === 'aiport') {
      // AI Port state updates
      return true;
    }

    return false;
  }

  // Configure the realtime update events API listener to trigger events on accessories, like motion.
  configureUpdatesListener() {
    // Only configure the event listener if it exists and it's not already configured.
    if (!this._eventListener || this._eventListenerConfigured) {
      return true;
    }

    // Listen for any messages coming in from our listener.
    this._eventListener.on('message', (event) => {
      try {
        this._handleUpdateMessage(event);
      } catch (e) {
        // Same policy as the V2 websockets: one bad frame must never escape the ws event emitter.
        this.homey.app.debug(`[WS Events] dispatch error: ${e}`);
      }
    });
    this._eventListenerConfigured = true;
    return true;
  }

  // Decode one realtime update frame and route it to the matching driver/device.
  _handleUpdateMessage(event) {
    // set variable with decoded packet message
    const updatePacket = this.decodeUpdatePacket(event);

    if (!updatePacket) {
      return;
    }

    const recorder = this.homey.app.debugRecorder;
    if (recorder) recorder.record('v1', updatePacket);

    // if (
    //     updatePacket.action.modelKey !== 'nvr'
    //     && updatePacket.action.modelKey !== 'sensor'
    //     && updatePacket.action.modelKey !== 'bridge'
    //     && updatePacket.action.modelKey !== 'user'
    //     && typeof updatePacket.payload.wifiConnectionState === 'undefined'
    //     && typeof updatePacket.payload.stats === 'undefined'
    //     && typeof updatePacket.payload.permissions === 'undefined'
    //     && typeof updatePacket.payload.upSince === 'undefined'
    // ) {
    //     this.homey.app.debug('event: ' + JSON.stringify(updatePacket));
    // }
    //
    // if (updatePacket.action.modelKey === 'event' && ( updatePacket.payload.type === 'smartDetectZone' || updatePacket.payload.type === 'smartDetectLine') ) {
    //     this.homey.app.debug('smartDetectZone event: ' + JSON.stringify(updatePacket));
    // }
    //
    // if (updatePacket.action.modelKey === 'event' && ( updatePacket.payload.type === 'fingerprintIdentified') ) {
    //     this.homey.app.debug('fingerprintIdentified event: ' + JSON.stringify(updatePacket));
    // }
    //
    // if (updatePacket.action.modelKey === 'event' && ( updatePacket.payload.type === 'nfcCardScanned') ) {
    //     this.homey.app.debug('nfcCardScanned event: ' + JSON.stringify(updatePacket));
    // }
    //
    // if (updatePacket.action.modelKey === 'event' && ( updatePacket.payload.type === 'doorAccess') ) {
    //     this.homey.app.debug('doorAccess event: ' + JSON.stringify(updatePacket));
    // }

    // Filter on what actions we're interested in only.
    if (!this.shouldProcessEvent(updatePacket)) {
      return;
    }

    //
    this.lastWebsocketMessage = this.homey.app.toLocalTime(new Date()).toISOString().slice(0, 16);

    // get payload from updatePacket
    const { payload } = updatePacket;

    // Phase 2: Populate event-to-camera map on every add event so that
    // subsequent update events (which don't carry payload.camera) can still
    // be routed to the correct device. Also covers firmware that never sets
    // action.recordId.
    if (
      updatePacket.action.action === 'add'
        && updatePacket.action.modelKey === 'event'
        && updatePacket.payload.camera
    ) {
      const ts = Date.now();
      this._eventCameraMap.set(updatePacket.action.id, updatePacket.payload.camera);
      this._eventCameraMapTimestamps.set(updatePacket.action.id, ts);
      // Prune entries older than 24 h to prevent unbounded growth
      if (this._eventCameraMap.size > 1000) {
        const cutoff = ts - 86400000;
        for (const [eid, ets] of this._eventCameraMapTimestamps) {
          if (ets < cutoff) {
            this._eventCameraMap.delete(eid);
            this._eventCameraMapTimestamps.delete(eid);
          }
        }
      }
    }

    if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'sensorButtonPressed'
    ) {
      this.homey.app.onFobWebsocketMessage(updatePacket);
    } else if (
      updatePacket.action.modelKey === 'event'
                && updatePacket.action.action === 'add'
                && updatePacket.action.recordModel === 'nvr'
                && typeof updatePacket.payload.type !== 'undefined'
                && ['armed', 'disarmed', 'breach'].includes(String(updatePacket.payload.type).toLowerCase())
    ) {
      const stateType = String(updatePacket.payload.type).toLowerCase();
      const alarmPayload = {
        armMode: {
          status: stateType,
          armProfileId: updatePacket.payload.metadata && updatePacket.payload.metadata.armProfileId,
          armProfileName: updatePacket.payload.metadata && updatePacket.payload.metadata.armProfileName,
        },
      };

      if (stateType === 'armed') {
        alarmPayload.isAway = true;
      } else if (stateType === 'disarmed') {
        alarmPayload.isAway = false;
      }

      this.homey.app.debug(`[WS Events] NVR alarm event received: ${stateType}`);
      this._dispatchNvrAlarmPayload(alarmPayload);
    } else if (
      updatePacket.action.modelKey === 'event'
                && !!this._resolveCameraId(updatePacket)
                && typeof updatePacket.payload.smartDetectTypes !== 'undefined'
                && updatePacket.payload.smartDetectTypes.length > 0
    ) {
      this.homey.app.debug('smartDetectZone event filled smartDetectTypes array');
      const resolvedId = this._resolveCameraId(updatePacket);
      // get protectcamera driver
      const driverCamera = this.homey.drivers.getDriver('protectcamera');
      const deviceCamera = driverCamera.getUnifiDeviceById(resolvedId);
      if (deviceCamera) {
        // Parse Websocket payload message
        driverCamera.onParseWebsocketMessage(deviceCamera, payload, updatePacket.action.action, updatePacket.action.id);
      }
      // get doorbell driver
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(resolvedId);
      if (deviceDoorbell) {
        // Parse Websocket payload message
        driverDoorbell.onParseWebsocketMessage(deviceDoorbell, payload, updatePacket.action.action, updatePacket.action.id);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && updatePacket.action.action === 'update'
                && !!updatePacket.payload.end
                && typeof updatePacket.payload.type === 'undefined'
                && typeof updatePacket.payload.smartDetectTypes === 'undefined'
                && this._eventCameraMap.has(updatePacket.action.id)
    ) {
      // Closing frame of a smart detection without type/smartDetectTypes. The mixin
      // ignores ids it does not know (motion etc.) and dedupes repeated frames.
      const resolvedId = this._resolveCameraId(updatePacket);
      const driverCamera = this.homey.drivers.getDriver('protectcamera');
      const deviceCamera = driverCamera.getUnifiDeviceById(resolvedId);
      if (deviceCamera) {
        driverCamera.onParseWebsocketMessage(deviceCamera, payload, updatePacket.action.action, updatePacket.action.id);
      }
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(resolvedId);
      if (deviceDoorbell) {
        driverDoorbell.onParseWebsocketMessage(deviceDoorbell, payload, updatePacket.action.action, updatePacket.action.id);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && !!this._resolveCameraId(updatePacket)
                && typeof updatePacket.payload.type !== 'undefined'
                && ['smartDetectZone', 'smartDetectLine', 'smartDetectLoiterZone'].includes(updatePacket.payload.type)
    ) {
      // smartDetectLine (line-crossing) / smartDetectLoiterZone (loitering) share the
      // same payload shape as smartDetectZone and were never wired up on V1 before
      // (only a commented-out debug line existed, see history above).
      this.homey.app.debug(`${updatePacket.payload.type} event without filled smartDetectTypes array`);
      const resolvedId = this._resolveCameraId(updatePacket);
      // get protectcamera driver
      const driverCamera = this.homey.drivers.getDriver('protectcamera');
      const deviceCamera = driverCamera.getUnifiDeviceById(resolvedId);
      if (deviceCamera) {
        // Parse Websocket payload message
        driverCamera.onParseWebsocketMessage(deviceCamera, payload, updatePacket.action.action, updatePacket.action.id);
      }
      // get doorbell driver
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(resolvedId);
      if (deviceDoorbell) {
        // Parse Websocket payload message
        driverDoorbell.onParseWebsocketMessage(deviceDoorbell, payload, updatePacket.action.action, updatePacket.action.id);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && !!this._resolveCameraId(updatePacket)
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'fingerprintIdentified'
    ) {
      const resolvedId = this._resolveCameraId(updatePacket);
      // Try doorbell driver first, then camera driver (G4 Entry may pair as either)
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(resolvedId);
      if (deviceDoorbell) {
        driverDoorbell.onParseWebsocketMessage(deviceDoorbell, payload, updatePacket.action.action, updatePacket.action.id);
      }
      const driverCamera = this.homey.drivers.getDriver('protectcamera');
      const deviceCamera = driverCamera.getUnifiDeviceById(resolvedId);
      if (deviceCamera) {
        driverCamera.onParseWebsocketMessage(deviceCamera, payload, updatePacket.action.action, updatePacket.action.id);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && !!this._resolveCameraId(updatePacket)
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'nfcCardScanned'
    ) {
      const resolvedId = this._resolveCameraId(updatePacket);
      // Try doorbell driver first, then camera driver (G4 Entry may pair as either)
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(resolvedId);
      if (deviceDoorbell) {
        driverDoorbell.onParseWebsocketMessage(deviceDoorbell, payload, updatePacket.action.action, updatePacket.action.id);
      }
      const driverCamera = this.homey.drivers.getDriver('protectcamera');
      const deviceCamera = driverCamera.getUnifiDeviceById(resolvedId);
      if (deviceCamera) {
        driverCamera.onParseWebsocketMessage(deviceCamera, payload, updatePacket.action.action, updatePacket.action.id);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'doorAccess'
    ) {
      // application event (no camera lookup needed)
      this.homey.app.onParseWebsocketMessage(payload);
    } else if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'access'
    ) {
      // NVR-level login/session access event (distinct from UniFi Access doorAccess)
      this.homey.app.onNvrAccessWebsocketMessage(payload);
    } else if (
      updatePacket.action.modelKey === 'event'
                && !!this._resolveCameraId(updatePacket)
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'smartAudioDetect'
    ) {
      // Audio detection event - smartDetectTypes may be empty initially
      this.homey.app.debug(`smartAudioDetect event: ${JSON.stringify(updatePacket.payload)}`);
      const resolvedId = this._resolveCameraId(updatePacket);
      // get protectcamera driver
      const driverCamera = this.homey.drivers.getDriver('protectcamera');
      const deviceCamera = driverCamera.getUnifiDeviceById(resolvedId);
      if (deviceCamera) {
        // Parse Websocket payload message for audio detection
        deviceCamera.onAudioDetection(updatePacket.payload, updatePacket.action.action, updatePacket.action.id);
      }
      // get doorbell driver
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(resolvedId);
      if (deviceDoorbell) {
        // Parse Websocket payload message for audio detection
        deviceDoorbell.onAudioDetection(updatePacket.payload, updatePacket.action.action, updatePacket.action.id);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && !!this._resolveCameraId(updatePacket)
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'ring'
    ) {
      this.homey.app.debug(`ring event: ${JSON.stringify(updatePacket.payload)}`);
      const resolvedId = this._resolveCameraId(updatePacket);
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(resolvedId);
      if (deviceDoorbell) {
        deviceDoorbell.onDoorbellRinging(updatePacket.payload.start);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'sensorVape'
    ) {
      // Was V2-only until now (no V1 precedent) - sensor-scoped events carry
      // payload.device directly, same as V2's item.device, no camera-id resolution needed.
      this.homey.app.debug(`sensorVape event: ${JSON.stringify(updatePacket.payload)}`);
      const driverSensor = this.homey.drivers.getDriver('protectsensor');
      const deviceSensor = driverSensor.getUnifiDeviceById(updatePacket.payload.device);
      if (deviceSensor) {
        deviceSensor.onVapeDetected(updatePacket.action.action, updatePacket.payload.start, updatePacket.payload.end || null);
      }
      const driverAirQuality = this.homey.drivers.getDriver('protect-air-quality');
      const deviceAirQuality = driverAirQuality.getUnifiDeviceById(updatePacket.payload.device);
      if (deviceAirQuality) {
        deviceAirQuality.onVapeDetected(updatePacket.action.action, updatePacket.payload.start, updatePacket.payload.end || null);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'sensorSmokeNeedsCleaning'
    ) {
      // Was V2-only until now (no V1 precedent, no continuous smokeStatus equivalent either).
      this.homey.app.debug(`sensorSmokeNeedsCleaning event: ${JSON.stringify(updatePacket.payload)}`);
      const driverSensor = this.homey.drivers.getDriver('protectsensor');
      const deviceSensor = driverSensor.getUnifiDeviceById(updatePacket.payload.device);
      if (deviceSensor) {
        deviceSensor.onSmokeSubEvent('sensorSmokeNeedsCleaning', updatePacket.action.action, updatePacket.payload.end || null);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'sensorExtremeValues'
                && updatePacket.payload.metadata
                && updatePacket.payload.metadata.sensorType
    ) {
      // Was V2-only until now. Real gap on V1: AQI/CO2/VOC/PM measures have no
      // continuous fallback (see specs/unifi-protect-api-notes.md) - without this,
      // a V1-only setup never got these values at all.
      const metric = updatePacket.payload.metadata.sensorType.text;
      const value = updatePacket.payload.metadata.sensorValue ? updatePacket.payload.metadata.sensorValue.text : null;
      const status = updatePacket.payload.metadata.status ? updatePacket.payload.metadata.status.text : null;
      this.homey.app.debug(`sensorExtremeValues event: ${metric}=${value} (${status})`);
      const driverSensor = this.homey.drivers.getDriver('protectsensor');
      const deviceSensor = driverSensor.getUnifiDeviceById(updatePacket.payload.device);
      if (deviceSensor) {
        deviceSensor.onExtremeValue(metric, value, status);
      }
      const driverAirQuality = this.homey.drivers.getDriver('protect-air-quality');
      const deviceAirQuality = driverAirQuality.getUnifiDeviceById(updatePacket.payload.device);
      if (deviceAirQuality) {
        deviceAirQuality.onExtremeValue(metric, value);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'sensorAlarm'
                && updatePacket.payload.metadata
                && updatePacket.payload.metadata.alarmType
    ) {
      // Was V2-only until now. alarm_smoke/alarm_co are already covered continuously
      // on V1 (onSmokeStatusChange), but alarm_glassbreak has no continuous fallback.
      const alarmType = updatePacket.payload.metadata.alarmType.text;
      this.homey.app.debug(`sensorAlarm event: ${alarmType} (${updatePacket.action.action})`);
      const driverSensor = this.homey.drivers.getDriver('protectsensor');
      const deviceSensor = driverSensor.getUnifiDeviceById(updatePacket.payload.device);
      if (deviceSensor) {
        deviceSensor.onSensorAlarm(alarmType, updatePacket.action.action, updatePacket.payload.end || null);
      }
    } else if (
      updatePacket.action.modelKey === 'event'
                && typeof updatePacket.payload.type !== 'undefined'
                && updatePacket.payload.type === 'sensorTamper'
                && (updatePacket.action.action === 'add'
                    || (updatePacket.action.action === 'update' && updatePacket.payload.end))
    ) {
      // Was V2-only until now. alarm_tamper has no continuous fallback.
      this.homey.app.debug(`sensorTamper event: ${JSON.stringify(updatePacket.payload)}`);
      const driverSensor = this.homey.drivers.getDriver('protectsensor');
      const deviceSensor = driverSensor.getUnifiDeviceById(updatePacket.payload.device);
      if (deviceSensor) {
        deviceSensor.onTamperDetected(updatePacket.payload.start, updatePacket.payload.end || null);
      }
    } else if (
      typeof updatePacket.action.modelKey !== 'undefined'
                && updatePacket.action.modelKey === 'nvr'
    ) {
      // get unifi-os driver
      const driver = this.homey.drivers.getDriver('unifi-os');
      const device = driver.getUnifiDeviceById('unifi-os-controller');
      if (device) {
        driver.onParseWebsocketMessage(device, payload);
      }

      // Dispatch armMode / isAway changes to protect-nvr-alarm driver
      if (payload && typeof payload === 'object' && !Array.isArray(payload)
          && (typeof payload.armMode !== 'undefined' || typeof payload.isAway !== 'undefined')) {
        this._dispatchNvrAlarmPayload(payload);
      }
    } else if (updatePacket.action.modelKey === 'externalArmProfile') {
      if (payload && typeof payload.state !== 'undefined') {
        const profileState = String(payload.state).toLowerCase();
        if (['armed', 'disarmed', 'breach'].includes(profileState)) {
          const externalAlarmPayload = {
            armMode: {
              status: profileState,
              armProfileId: payload.id,
              armProfileName: payload.title,
            },
          };

          if (profileState === 'armed') {
            externalAlarmPayload.isAway = true;
          } else if (profileState === 'disarmed') {
            externalAlarmPayload.isAway = false;
          }

          this.homey.app.debug(`[WS Events] externalArmProfile state received: ${profileState}`);
          this._dispatchNvrAlarmPayload(externalAlarmPayload);
        }
      }
    } else if (updatePacket.action.modelKey === 'light') {
      // get protectlight driver
      const driver = this.homey.drivers.getDriver('protectlight');
      // Get device from camera id
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        // Parse Websocket payload message
        driver.onParseWebsocketMessage(device, payload);
      }
    } else if (updatePacket.action.modelKey === 'relay') {
      // get protect-relay driver
      const driver = this.homey.drivers.getDriver('protect-relay');
      const relayId = updatePacket.action.id;
      const devices = driver.getUnifiDevicesByRelayId(relayId);
      devices.forEach((device) => {
        driver.onParseWebsocketMessage(device, payload);
      });
    } else if (updatePacket.action.modelKey === 'sensor') {
      // get protectsensor driver
      const driver = this.homey.drivers.getDriver('protectsensor');
      // Get device from camera id
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        // Parse Websocket payload message
        driver.onParseWebsocketMessage(device, payload);
      }
      // get protect-air-quality driver
      const driverAirQuality = this.homey.drivers.getDriver('protect-air-quality');
      const deviceAirQuality = driverAirQuality.getUnifiDeviceById(deviceId);
      if (deviceAirQuality) {
        driverAirQuality.onParseWebsocketMessage(deviceAirQuality, payload);
      }
    } else if (updatePacket.action.modelKey === 'fob') {
      const driver = this.homey.drivers.getDriver('protect-fob');
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        driver.onParseWebsocketMessage(device, payload);
      }
    } else if (updatePacket.action.modelKey === 'speaker') {
      const driver = this.homey.drivers.getDriver('protect-horn-speaker');
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        driver.onParseWebsocketMessage(device, payload);
      }
    } else if (updatePacket.action.modelKey === 'chime') {
      // get protectsensor driver
      const driver = this.homey.drivers.getDriver('protectchime');
      // Get device from camera id
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        // Parse Websocket payload message
        driver.onParseWebsocketMessage(device, payload);
      }
    } else if (updatePacket.action.modelKey === 'siren') {
      // get protect-siren driver
      const driver = this.homey.drivers.getDriver('protect-siren');
      // Get device from siren id
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        // Parse Websocket payload message
        driver.onParseWebsocketMessage(device, payload);
      }
    } else if (updatePacket.action.modelKey === 'viewer') {
      const driver = this.homey.drivers.getDriver('protect-viewport');
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        driver.onParseWebsocketMessage(device, payload);
      }
    } else if (updatePacket.action.modelKey === 'aiport') {
      const driver = this.homey.drivers.getDriver('protect-ai-port');
      const deviceId = updatePacket.action.id;
      const device = driver.getUnifiDeviceById(deviceId);
      if (device) {
        driver.onParseWebsocketMessage(device, payload);
      }
    } else {
      // get protectcamera driver
      const driverCamera = this.homey.drivers.getDriver('protectcamera');
      // Get device from camera id
      const deviceId = updatePacket.action.id;
      const deviceCamera = driverCamera.getUnifiDeviceById(deviceId);
      if (deviceCamera) {
        // Parse Websocket payload message
        driverCamera.onParseWebsocketMessage(deviceCamera, payload);
      }

      // get doorbell driver
      const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
      // Get device from camera id
      const deviceDoorbellId = updatePacket.action.id;
      const deviceDoorbell = driverDoorbell.getUnifiDeviceById(deviceDoorbellId);
      if (deviceDoorbell) {
        // Parse Websocket payload message
        driverDoorbell.onParseWebsocketMessage(deviceDoorbell, payload);
      }
    }
  }

  // Resolve the camera/device ID from a WebSocket update packet.
  // Priority:
  //   1. action.recordId  — present on newer firmware
  //   2. payload.camera   — present on add-events, older firmware
  //   3. _eventCameraMap  — populated from step 2; used for update-events that
  //                         carry no camera reference at all
  _resolveCameraId(updatePacket) {
    if (typeof updatePacket.action.recordId !== 'undefined') {
      return updatePacket.action.recordId;
    }
    if (updatePacket.payload && updatePacket.payload.camera) {
      return updatePacket.payload.camera;
    }
    return this._eventCameraMap.get(updatePacket.action.id) || undefined;
  }

  // Process an update data packet and return the action and payload.
  decodeUpdatePacket(packet) {

    // What we need to do here is to split this packet into the header and payload, and decode them.

    let dataOffset;

    try {

      // The fourth byte holds our payload size. When you add the payload size to our header frame size, you get the location of the
      // data header frame.
      dataOffset = packet.readUInt32BE(4) + UfvConstants.UPDATE_PACKET_HEADER_SIZE;

      // Validate our packet size, just in case we have more or less data than we expect. If we do, we're done for now.
      if (packet.length !== (dataOffset + UfvConstants.UPDATE_PACKET_HEADER_SIZE + packet.readUInt32BE(dataOffset + 4))) {
        throw new Error('Packet length doesn\'t match header information.');
      }

    } catch (error) {

      this.homey.app.debug('Realtime update API: error decoding update packet: %s', error);
      return null;

    }

    // Decode the action and payload frames now that we know where everything is.
    let actionFrame;
    let payloadFrame;
    try {
      actionFrame = this.decodeUpdateFrame(packet.slice(0, dataOffset), 1);
      payloadFrame = this.decodeUpdateFrame(packet.slice(dataOffset), 2);
    } catch (error) {
      // Corrupt JSON or a broken deflate stream inside a correctly sized frame.
      this.homey.app.debug('Realtime update API: error decoding update frame: %s', error);
      return null;
    }

    dataOffset = null;

    if (!actionFrame || !payloadFrame) {
      return null;
    }

    return ({
      action: actionFrame,
      payload: payloadFrame,
    });
  }

  // Decode a frame, composed of a header and payload, received through the update events API.
  decodeUpdateFrame(packet, packetType) {

    // Read the packet frame type.
    const frameType = packet.readUInt8(0);

    // This isn't the frame type we were expecting - we're done.
    if (packetType !== frameType) {
      return null;
    }

    // Read the payload format.
    const payloadFormat = packet.readUInt8(1);

    // Check to see if we're compressed or not, and inflate if needed after skipping past the 8-byte header.
    const payload = packet.readUInt8(2) ? zlib.inflateSync(packet.slice(UfvConstants.UPDATE_PACKET_HEADER_SIZE)) : packet.slice(UfvConstants.UPDATE_PACKET_HEADER_SIZE);

    // If it's an action, it can only have one format.
    if (frameType === 1) {
      return (payloadFormat === 1) ? JSON.parse(payload.toString()) : null;
    }

    // Process the payload format accordingly.
    switch (payloadFormat) {
      case 1:
        // If it's data payload, it can be anything.
        return JSON.parse(payload.toString());

      case 2:
        return payload.toString('utf8');

      case 3:
        return payload;

      default:
        this.homey.app.debug('Unknown payload packet type received in the realtime update events API: %s.', payloadFormat);
        return null;
    }
  }
}

module.exports = ProtectWebSocket;
