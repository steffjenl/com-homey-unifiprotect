'use strict';

const WebSocketEvents = require('ws');
const BaseClass = require('../baseclass');

class ProtectWebSocket extends BaseClass {
  constructor(...props) {
    super(...props);
    this.loggedInStatus = 'Unknown';
    this.lastWebsocketMessage = null;
    this._isDisconnectRequested = false;
    this._reconnectTimeout = null;
    this._reconnectMinDelayMs = 10000;
    this._reconnectMaxDelayMs = 300000;
    this._reconnectJitterRatio = 0.2;
    this._reconnectAttempt = 0;
    this._authFailed = false;
  }

  heartbeat() {
    this.homey.log('Send heartbeat ping to websocket');
    this.homey.clearInterval(this.pingTimeout);

    if (typeof this._eventListener !== 'undefined' && this._eventListener !== null) {
      this.pingTimeout = this.homey.setInterval(() => {
        try {
          if (this._eventListener && this._eventListener.readyState === WebSocketEvents.OPEN) {
            this._eventListener.ping();
          }
        } catch (error) {
          this.homey.app.log(`[V2 Devices WS] heartbeat ping failed: ${error}`);
        }
      }, 30000);
    }
  }

  _clearReconnectTimeout() {
    if (this._reconnectTimeout) {
      this.homey.clearTimeout(this._reconnectTimeout);
      this._reconnectTimeout = null;
    }
  }

  _scheduleReconnect() {
    if (this._isDisconnectRequested || this._reconnectTimeout) {
      return;
    }

    const baseReconnectDelayMs = Math.min(
      this._reconnectMinDelayMs * 2 ** this._reconnectAttempt,
      this._reconnectMaxDelayMs,
    );
    const jitterRangeMs = Math.floor(baseReconnectDelayMs * this._reconnectJitterRatio);
    const jitterOffsetMs = jitterRangeMs > 0
      ? Math.floor((Math.random() * ((jitterRangeMs * 2) + 1)) - jitterRangeMs)
      : 0;
    const reconnectDelayMs = Math.min(
      this._reconnectMaxDelayMs,
      Math.max(this._reconnectMinDelayMs, baseReconnectDelayMs + jitterOffsetMs),
    );
    const reconnectAttempt = this._reconnectAttempt + 1;
    this.homey.app.log(`[V2 Devices WS] WebSocket disconnected, reconnect attempt #${reconnectAttempt} in ${reconnectDelayMs / 1000}s`);

    this._reconnectAttempt += 1;
    this._reconnectTimeout = this.homey.setTimeout(() => {
      this._reconnectTimeout = null;
      // Keep the attempt counter so the backoff actually grows between retries.
      this.reconnectNotificationsListener({ resetBackoff: false });
    }, reconnectDelayMs);
  }

  isWebsocketConnected() {
    if (typeof this._eventListener !== 'undefined' && this._eventListener !== null) {
      if (this._eventListener.readyState === WebSocketEvents.OPEN) {
        return true;
      }
    }
    return false;
  }

  getLastWebsocketMessageTime() {
    return this.lastWebsocketMessage;
  }

  notificationsUrl() {
    const { webclient } = this.homey.app.apiV2;
    const path = webclient.buildApiPath('subscribe/devices');
    return `wss://${webclient.getRequestHost()}:${webclient.getRequestPort()}${path}`;
  }

  launchNotificationsListener() {
    if (this.homey.app.apiV2.webclient.isCloudEnabled()) {
      this.loggedInStatus = 'Disabled (Cloud API)';
      this.homey.app.debug('[V2 Devices WS] Cloud API mode enabled; websocket listener not started.');
      return false;
    }

    // If we already have a listener, we're already all set.
    if (this._eventListener) {
      return true;
    }

    this.homey.app.log(`Update listener: ${this.notificationsUrl()}`);

    try {
      this._isDisconnectRequested = false;
      this._authFailed = false;
      this.loggedInStatus = 'Connecting';

      const _ws = new WebSocketEvents(this.notificationsUrl(), {
        headers: {
          'X-API-KEY': `${this.homey.app.apiV2.webclient._apiToken}`,
        },
        rejectUnauthorized: false,
        perMessageDeflate: false,
      });

      if (!_ws) {
        this.homey.app.log('Unable to connect to the realtime update events API. Will retry again later.');
        delete this._eventListener;
        this._eventListenerConfigured = false;
        return false;
      }

      this._eventListener = _ws;

      // Connection opened
      this._eventListener.on('open', (event) => {
        this.homey.app.log(`${this.homey.app.apiV2.webclient._serverHost}: Connected to the UniFi realtime update events API.`);
        this.loggedInStatus = 'Connected';
        this._reconnectAttempt = 0;
        this._clearReconnectTimeout();
        this.homey.app.apiV2.emit('protectv2-connection-change', { state: 'connected', host: this.homey.app.apiV2.webclient._serverHost, port: this.homey.app.apiV2.webclient._serverPort });
        this.heartbeat();
      });

      this._eventListener.on('pong', (event) => {
        this.homey.log('Received pong from protect v2 devices websocket');
      });

      this._eventListener.on('close', () => {
        // terminate and cleanup websocket connection and timers
        delete this._eventListener;
        this._eventListenerConfigured = false;
        this.homey.clearInterval(this.pingTimeout);
        if (!this._authFailed) {
          this.loggedInStatus = 'Disconnected';
        }
        this.homey.app.apiV2.emit('protectv2-connection-change', { state: 'disconnected', host: this.homey.app.apiV2.webclient._serverHost, port: this.homey.app.apiV2.webclient._serverPort });
        // HTTP 401/403: the API key is wrong, retrying will not help. The hourly auth
        // refresh and a settings save both trigger a fresh attempt.
        if (!this._authFailed) {
          this._scheduleReconnect();
        }
      });

      this._eventListener.on('error', (error) => {
        this.homey.app.log(error);
        // If we're closing before fully established it's because we're shutting down the API - ignore it.
        if (error.message !== 'WebSocket was closed before the connection was established') {
          this.homey.app.log(`${this.homey.app.apiV2.webclient._serverHost}: ${error}`);
          this.homey.app.apiV2.emit('protectv2-connection-error', { error, host: this.homey.app.apiV2.webclient._serverHost, port: this.homey.app.apiV2.webclient._serverPort });
        }

        const authFailure = /Unexpected server response: (401|403)/.exec(String(error && error.message));
        if (authFailure) {
          this._authFailed = true;
          this.loggedInStatus = `Unauthorized (API key rejected, HTTP ${authFailure[1]})`;
          this.homey.app.log(`[V2 Devices WS] API key rejected (HTTP ${authFailure[1]}); not reconnecting until the next auth refresh or settings change.`);
          return;
        }

        this.loggedInStatus = error.message;
      });
    } catch (error) {
      this.homey.app.log(`${this.homey.app.apiV2.webclient._serverHost}: Error connecting to the realtime update events API: ${error}`);
      this.loggedInStatus = error;
    }

    return true;
  }

  disconnectEventListener({ resetBackoff = true } = {}) {
    return new Promise((resolve, reject) => {
      this._isDisconnectRequested = true;
      if (resetBackoff) {
        this._reconnectAttempt = 0;
      }
      this._clearReconnectTimeout();
      this.homey.clearInterval(this.pingTimeout);

      if (typeof this._eventListener !== 'undefined' && this._eventListener !== null) {
        this.homey.app.log('Called terminate websocket');
        this._eventListener.close();
        delete this._eventListener;
      }
      this._eventListenerConfigured = false;
      resolve(true);
    });
  }

  reconnectNotificationsListener({ resetBackoff = true } = {}) {
    this.homey.app.log('Called reconnectUpdatesListener');
    if (this.homey.app.apiV2.webclient.isCloudEnabled()) {
      this._isDisconnectRequested = true;
      this.disconnectEventListener().catch((error) => this.homey.error(error));
      this.loggedInStatus = 'Disabled (Cloud API)';
      return;
    }
    this._isDisconnectRequested = false;
    this.disconnectEventListener({ resetBackoff }).then((res) => {
      this._isDisconnectRequested = false;
      this.launchNotificationsListener();
      this.configureNotificationsListener(this);
    }).catch((error) => {
      this.homey.error(error);
    });
  }

  /*  */
  shouldProcessEvent(updatePacket) {
    return true;
  }

  configureNotificationsListener() {
    // Only configure the event listener if it exists and it's not already configured.
    if (!this._eventListener || this._eventListenerConfigured) {
      return true;
    }

    // Listen for any messages coming in from our listener.
    this._eventListener.on('message', (event) => {
      const recorder = this.homey.app.debugRecorder;
      if (recorder) recorder.record('v2-devices', event);

      if (!this.shouldProcessEvent(event.toString())) {
        return;
      }

      let eventData;
      try {
        eventData = JSON.parse(event.toString());
      } catch (e) {
        this.homey.app.debug(`[V2 Devices WS] ignoring malformed websocket message: ${e.message}`);
        return;
      }

      this.lastWebsocketMessage = this.homey.app.toLocalTime(new Date()).toISOString().slice(0, 16);

      this.homey.app.debug(`Websocket V2 Devices event received: ${JSON.stringify(eventData)}`);

      if (!eventData || !eventData.item || !eventData.item.modelKey) {
        return;
      }

      const payload = eventData.item;
      const { modelKey } = payload;
      const deviceId = payload.id;

      this.homey.app.debug(`[V2 Devices WS] ${modelKey} ${deviceId} ${eventData.type}`);

      try {
        if (modelKey === 'camera') {
          const driverCamera = this.homey.drivers.getDriver('protectcamera');
          const deviceCamera = driverCamera.getUnifiDeviceById(deviceId);
          if (deviceCamera) {
            driverCamera.onParseWebsocketMessage(deviceCamera, payload);
          }

          const driverDoorbell = this.homey.drivers.getDriver('protectdoorbell');
          const deviceDoorbell = driverDoorbell.getUnifiDeviceById(deviceId);
          if (deviceDoorbell) {
            driverDoorbell.onParseWebsocketMessage(deviceDoorbell, payload);
          }
        } else if (modelKey === 'light') {
          const driver = this.homey.drivers.getDriver('protectlight');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
        } else if (modelKey === 'relay') {
          const driver = this.homey.drivers.getDriver('protect-relay');
          const devices = driver.getUnifiDevicesByRelayId(deviceId);
          devices.forEach((device) => {
            driver.onParseWebsocketMessage(device, payload);
          });
        } else if (modelKey === 'sensor') {
          const driver = this.homey.drivers.getDriver('protectsensor');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
          const driverAirQuality = this.homey.drivers.getDriver('protect-air-quality');
          const deviceAirQuality = driverAirQuality.getUnifiDeviceById(deviceId);
          if (deviceAirQuality) {
            driverAirQuality.onParseWebsocketMessage(deviceAirQuality, payload);
          }
        } else if (modelKey === 'chime') {
          const driver = this.homey.drivers.getDriver('protectchime');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
        } else if (modelKey === 'viewer') {
          const driver = this.homey.drivers.getDriver('protect-viewport');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
        } else if (modelKey === 'speaker') {
          const driver = this.homey.drivers.getDriver('protect-horn-speaker');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
        } else if (modelKey === 'fob') {
          const driver = this.homey.drivers.getDriver('protect-fob');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
        } else if (modelKey === 'aiport') {
          const driver = this.homey.drivers.getDriver('protect-ai-port');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
        } else if (modelKey === 'siren') {
          const driver = this.homey.drivers.getDriver('protect-siren');
          const device = driver.getUnifiDeviceById(deviceId);
          if (device) {
            driver.onParseWebsocketMessage(device, payload);
          }
        } else if (modelKey === 'nvr') {
          try {
            const alarmDriver = this.homey.drivers.getDriver('protect-nvr-alarm');
            const alarmDevice = alarmDriver.getNVRAlarmDevice();
            if (alarmDevice) {
              alarmDriver.onParseWebsocketMessage(alarmDevice, payload);
            }
          } catch {
            // driver may not be installed
          }

          try {
            const unifiOsDriver = this.homey.drivers.getDriver('unifi-os');
            const unifiOsDevice = unifiOsDriver.getUnifiDeviceById('unifi-os-controller');
            if (unifiOsDevice) {
              unifiOsDriver.onParseWebsocketMessage(unifiOsDevice, payload);
            }
          } catch {
            // driver may not be installed
          }
        }
      } catch (e) {
        this.homey.app.debug(`[V2 Devices WS] dispatch error: ${e}`);
      }

    });
    this._eventListenerConfigured = true;
    return true;
  }

}

module.exports = ProtectWebSocket;
