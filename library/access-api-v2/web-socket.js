'use strict';

const WebSocket = require('ws');
const BaseClass = require('./base-class');
const { ACCESS_KEYPAD_CREDENTIAL_PROVIDERS } = require('../constants');

class AccessWebSocket extends BaseClass {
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
  }

  heartbeat() {
    this.homey.log('Send heartbeat ping to websocket');
    this.homey.clearInterval(this.pingTimeout);

    if (typeof this._eventListener !== 'undefined' && this._eventListener !== null) {
      this.pingTimeout = this.homey.setInterval(() => {
        try {
          if (this._eventListener && this._eventListener.readyState === WebSocket.OPEN) {
            this._eventListener.ping();
          }
        } catch (error) {
          this.homey.app.log(`[AccessWS] heartbeat ping failed: ${error}`);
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
    this.homey.app.log(`[AccessWS] WebSocket disconnected, reconnect attempt #${reconnectAttempt} in ${reconnectDelayMs / 1000}s`);

    this._reconnectAttempt += 1;
    this._reconnectTimeout = this.homey.setTimeout(() => {
      this._reconnectTimeout = null;
      // Keep the attempt counter so the backoff actually grows between retries.
      this.reconnectNotificationsListener({ resetBackoff: false });
    }, reconnectDelayMs);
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

  notificationsUrl() {

    return `wss://${this.homey.app.accessApi.webclient._serverHost}:${this.homey.app.accessApi.webclient._serverPort}/api/v1/developer/devices/notifications`;
  }

  launchNotificationsListener() {

    // If we already have a listener, we're already all set.
    if (this._eventListener) {
      return true;
    }

    this.homey.app.log(`Update listener: ${this.notificationsUrl()}`);

    try {
      this._isDisconnectRequested = false;
      this.loggedInStatus = 'Connecting';

      const _ws = new WebSocket(this.notificationsUrl(), {
        headers: {
          Authorization: `Bearer ${this.homey.app.accessApi.webclient._apiToken}`,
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
      _ws.on('open', (event) => {
        // Ignore stray events from a socket that has since been replaced/disconnected -
        // without this guard a late event from a stale socket can clobber state that
        // belongs to the current connection (or process the same message twice).
        if (this._eventListener !== _ws) return;
        this.homey.app.log(`${this.homey.app.accessApi.webclient._serverHost}: Connected to the UniFi realtime update events API.`);
        this.loggedInStatus = 'Connected';
        this._reconnectAttempt = 0;
        this._clearReconnectTimeout();
        this.homey.app.accessApi.emit('access-connection-change', { state: 'connected', host: this.homey.app.accessApi.webclient._serverHost, port: this.homey.app.accessApi.webclient._serverPort });
        this.heartbeat();
      });

      _ws.on('pong', (event) => {
        this.homey.log('Received pong from access websocket');
      });

      _ws.on('close', () => {
        if (this._eventListener !== _ws) return;
        // terminate and cleanup websocket connection and timers
        delete this._eventListener;
        this._eventListenerConfigured = false;
        this.homey.clearInterval(this.pingTimeout);
        this.loggedInStatus = 'Disconnected';
        this.homey.app.accessApi.emit('access-connection-change', {
          state: 'disconnected',
          host: this.homey.app.accessApi.webclient._serverHost,
          port: this.homey.app.accessApi.webclient._serverPort,
        });
        this._scheduleReconnect();
      });

      _ws.on('error', (error) => {
        if (this._eventListener !== _ws) return;
        this.homey.app.log(error);
        // If we're closing before fully established it's because we're shutting down the API - ignore it.
        if (error.message !== 'WebSocket was closed before the connection was established') {
          this.homey.app.log(`${this.homey.app.accessApi.webclient._serverHost}: ${error}`);
          this.homey.app.accessApi.emit('access-connection-error', { error, host: this.homey.app.accessApi.webclient._serverHost, port: this.homey.app.accessApi.webclient._serverPort });
        }

        this.loggedInStatus = error.message;
      });
    } catch (error) {
      this.homey.app.log(`${this.homey.app.accessApi.webclient._serverHost}: Error connecting to the realtime update events API: ${error}`);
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
        // Detach every listener before closing so a message/close/error event that the
        // socket has already queued cannot still fire after it has been replaced - that
        // was causing every Access websocket event to be processed twice on reconnect.
        this._eventListener.removeAllListeners();
        try {
          this._eventListener.close();
        } catch {
          // Socket was closed before the connection was established - safe to ignore.
        }
        delete this._eventListener;
      }
      this._eventListenerConfigured = false;
      resolve(true);
    });
  }

  reconnectNotificationsListener({ resetBackoff = true } = {}) {
    this.homey.app.log('Called reconnectUpdatesListener');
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
    if (!updatePacket || updatePacket === 'Hello') {
      return false;
    }
    const jsonData = JSON.parse(updatePacket);
    if (!jsonData || !jsonData.data || jsonData.data.length === 0) {
      return false;
    }
    //
    if (jsonData.event === 'access.base.info') {
      return false;
    }

    if (jsonData.event === 'access.logs.insights.add') {
      return false;
    }

    if (jsonData.event === 'access.data.device.update') {
      return false;
    }

    if (jsonData.event === 'access.data.v2.device.update') {
      if (Object.prototype.hasOwnProperty.call(jsonData.data, 'configs')) {
        return false;
      }
    }

    /* eslint-disable max-len */
    /*
        {
            "event":"access.data.v2.location.update","receiver_id":"","event_object_id":"9f485e3a-b4a2-46b1-bd14-5780539f0aee","save_to_history":false,
            "data":{"id":"ce884336-81c8-4f6a-8725-60c8ca76d91f","location_type":"door","name":"Hub Mini","up_id":"7dd4125f-4f38-4645-9739-7f279c1cdaf7","extras":null,"device_ids":["245a4c4ece14","1c0b8beec87e","672e0e8103aadb03e40003ff"],"state":{"lock":"locked","dps":"none","dps_connected":false,"emergency":{"software":"none","hardware":"none"},"is_unavailable":false},"thumbnail":{"type":"thumbnail","url":"/preview/camera_672e0e8103aadb03e40003ff_ce884336-81c8-4f6a-8725-60c8ca76d91f_1756391020.png","door_thumbnail_last_update":1756391020},"last_activity":1756394054},"meta":{"object_type":"location","target_field":null,"all_field":true,"id":"ce884336-81c8-4f6a-8725-60c8ca76d91f","source":""}}
         */
    /* eslint-enable max-len */

    return true;
  }

  configureNotificationsListener() {
    // Only configure the event listener if it exists and it's not already configured.
    if (!this._eventListener || this._eventListenerConfigured) {
      return true;
    }

    const _ws = this._eventListener;

    // Listen for any messages coming in from our listener.
    _ws.on('message', (event) => {
      // Ignore a message from a socket that has since been replaced - removeAllListeners()
      // in disconnectEventListener() should already prevent this, but this is cheap insurance
      // against double-processing the same Access event on reconnect.
      if (this._eventListener !== _ws) return;

      const recorder = this.homey.app.debugRecorder;
      if (recorder) recorder.record('access', event);

      if (!this.shouldProcessEvent(event.toString())) {
        return;
      }

      const eventData = JSON.parse(event.toString());

      this.lastWebsocketMessage = this.homey.app.toLocalTime(new Date()).toISOString().slice(0, 16);

      // this.homey.app.log('Websocket event received: ' + JSON.stringify(eventData));

      if (
        eventData.event === 'access.data.v2.device.update'
                && typeof eventData.data !== 'undefined'
                && typeof eventData.data.location_states !== 'undefined'
      ) {
        this.homey.app.log('access.data.v2.device.update location_states event received');

        const driverHub = this.homey.drivers.getDriver('access-hub');
        const deviceHub = driverHub.getUnifiDeviceById(eventData.data.id);
        if (deviceHub) {
          driverHub.onParseWebsocketMessage(deviceHub, eventData.data);
        }
      } else if (
        eventData.event === 'access.data.v2.device.update'
                && typeof eventData.data !== 'undefined'
                && typeof eventData.data.access_method !== 'undefined'
      ) {
        this.homey.app.log('access.data.v2.device.update access_method event received');
        const driverHub = this.homey.drivers.getDriver('access-reader');
        const deviceHub = driverHub.getUnifiDeviceById(eventData.data.id);
        if (deviceHub) {
          driverHub.onParseWebsocketMessage(deviceHub, eventData.data);
        }
      } else if (
        eventData.event === 'access.data.v2.location.update'
      ) {
        this.homey.app.log('access.data.v2.location.update event received');
        const driverDoor = this.homey.drivers.getDriver('access-door');
        const deviceDoor = driverDoor.getUnifiDeviceById(eventData.data.id);
        if (deviceDoor) {
          driverDoor.onParseWebsocketMessage(deviceDoor, eventData.data);
        }

        const driverGarageDoor = this.homey.drivers.getDriver('access-garagedoor');
        const deviceGarageDoor = driverGarageDoor.getUnifiDeviceById(eventData.data.id);
        if (deviceGarageDoor) {
          driverGarageDoor.onParseWebsocketMessage(deviceGarageDoor, eventData.data);
        }

        const driverIntercom = this.homey.drivers.getDriver('access-intercom');
        const deviceIntercom = driverIntercom.getUnifiDeviceById(eventData.data.id);
        if (deviceIntercom) {
          driverIntercom.onParseWebsocketMessage(deviceIntercom, eventData.data);
        }
      } else if (eventData.event === 'access.logs.add') {
        this.homey.app.debug(`[AccessWS] access.logs.add received: ${JSON.stringify(eventData)}`);
        this._dispatchAccessLogEvent(eventData).catch((err) => this.homey.app.debug(`[AccessWS] _dispatchAccessLogEvent error: ${err}`));
      } else {
        // this.homey.app.log('Websocket unhandled event received: ' + JSON.stringify(eventData));
      }
    });
    this._eventListenerConfigured = true;
    return true;
  }

  async _dispatchAccessLogEvent(eventData) {
    // Bug fixes vs original: use _source (not source), use event_object_id for MAC, compare case-insensitively
    const source = eventData.data && eventData.data._source;
    if (!source) return;

    // App trigger: any credential provider, no paired hub or door device needed
    if (this.homey.app.appAccess) {
      this.homey.app.appAccess.onAccessLogDoorAccess(source)
        .catch((err) => this.homey.app.debug(`[AccessWS] onAccessLogDoorAccess error: ${err}`));
    }

    const hubMac = eventData.event_object_id;
    const credentialProvider = source.authentication && source.authentication.credential_provider;
    const actor = source.actor && source.actor.display_name;
    const result = source.event && source.event.result;

    if (!hubMac || !credentialProvider) return;
    if (!ACCESS_KEYPAD_CREDENTIAL_PROVIDERS.includes(credentialProvider.toLowerCase())) return;

    this.homey.app.debug(`[AccessWS] access.logs.add hubMac=${hubMac} credential=${credentialProvider} actor=${actor} result=${result}`);

    // Resolve hub MAC → door UUID via the Access REST API.
    // access.logs.add events identify the door by hub MAC (event_object_id), but Homey devices
    // are keyed by door location UUID (from getDoors). The devices endpoint returns hub objects
    // with a `mac` field and a `location_id` field pointing to the door UUID.
    let doorId;
    try {
      const hubs = await this.homey.app.accessApi.getHubs();
      const hub = hubs.find((h) => String(h.mac || '').toLowerCase() === hubMac.toLowerCase());
      if (!hub) {
        this.homey.app.debug(`[AccessWS] access.logs.add: no hub found for hubMac=${hubMac}`);
        return;
      }
      if (!hub.location_id) {
        this.homey.app.debug(`[AccessWS] access.logs.add: hub found but missing location_id for hubMac=${hubMac}`);
        return;
      }
      doorId = String(hub.location_id);
    } catch (err) {
      this.homey.app.debug(`[AccessWS] access.logs.add getHubs failed: ${err}`);
      return;
    }

    const driverDoor = this.homey.drivers.getDriver('access-door');
    const deviceDoor = driverDoor.getUnifiDeviceById(doorId);
    if (deviceDoor) {
      driverDoor.onAccessLogKeypaddEvent(deviceDoor, { credentialProvider, actor: actor || '', result: result || '' });
      return;
    }

    const driverGarageDoor = this.homey.drivers.getDriver('access-garagedoor');
    const deviceGarageDoor = driverGarageDoor.getUnifiDeviceById(doorId);
    if (deviceGarageDoor) {
      driverGarageDoor.onAccessLogKeypaddEvent(deviceGarageDoor, { credentialProvider, actor: actor || '', result: result || '' });
    }
  }

}

module.exports = AccessWebSocket;
