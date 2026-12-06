'use strict';

const BaseClass = require('./baseclass');
const UfvConstants = require('./constants');

class AppAccess extends BaseClass {

  async onInit() {
    this.homey.app.debug('AppAccess onInit');
    this._notificationDebounceTimeout = null;
    this._lastNotificationTimestamp = 0;
    this._doorAccessClaims = new Map();
    this._setupConnectionMonitoring();
    await this.registerFlowAndActionCards();
  }

  _setupConnectionMonitoring() {
    if (this.homey.app.accessApi) {
      this.homey.app.accessApi.on('access-connection-error', (details) => {
        this._handleConnectionError(details);
      });
      this.homey.app.accessApi.on('access-connection-change', (details) => {
        if (details.state === 'connected') {
          if (this._notificationDebounceTimeout) {
            this.homey.clearTimeout(this._notificationDebounceTimeout);
            this._notificationDebounceTimeout = null;
          }
        }
      });
    }
  }

  _handleConnectionError(details) {
    if (this._notificationDebounceTimeout) {
      return;
    }

    this._notificationDebounceTimeout = this.homey.setTimeout(() => {
      this._notificationDebounceTimeout = null;

      const now = Date.now();
      if (now - this._lastNotificationTimestamp < 600000) {
        return;
      }
      this._lastNotificationTimestamp = now;

      const host = details.host || 'unknown';
      const port = details.port || '443';

      try {
        this.homey.notifications.createNotification({
          excerpt: this.homey.__('notification.controller_error_body', { ip: host, port: String(port) }),
        }).catch(this.error);
      } catch (err) {
        this.homey.app.debug(`[AppAccess] Failed to create notification: ${err}`);
      }
    }, 20000);
  }

  async registerFlowAndActionCards() {

    const _setReaderAccessMethodWaveConfig = this.homey.flow.getActionCard('ufv_set_reader_access_method_wave');
    _setReaderAccessMethodWaveConfig.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        return this.homey.app.accessApi.setReaderWave(args.device.getData().id, args.enabled);
      }
      return Promise.resolve(true);
    });
    const _setReaderAccessMethodNGCConfig = this.homey.flow.getActionCard('ufv_set_reader_access_method_nfc');
    _setReaderAccessMethodNGCConfig.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        return this.homey.app.accessApi.setReaderNFC(args.device.getData().id, args.enabled);
      }
      return Promise.resolve(true);
    });
    const _setReaderAccessMethodMobileButtonConfig = this.homey.flow.getActionCard('ufv_set_reader_access_method_bt-button');
    _setReaderAccessMethodMobileButtonConfig.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        return this.homey.app.accessApi.setReaderMobileButton(args.device.getData().id, args.enabled);
      }
      return Promise.resolve(true);
    });
    const _setReaderAccessMethodMobileTapConfig = this.homey.flow.getActionCard('ufv_set_reader_access_method_bt-tap');
    _setReaderAccessMethodMobileTapConfig.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        return this.homey.app.accessApi.setReaderMobileTap(args.device.getData().id, args.enabled);
      }
      return Promise.resolve(true);
    });
    const _setDoorTempLockingRule = this.homey.flow.getActionCard('ufv_set_reader_door_locking_rule');
    _setDoorTempLockingRule.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        const intervalSeconds = args.interval * 60;
        this.homey.app.debug(`[AppAccess] setTempDoorLockingRule door type=${args.type} interval=${args.interval}min (${intervalSeconds}s)`);
        return this.homey.app.accessApi.setTempDoorLockingRule(args.device.getData().id, args.type, intervalSeconds);
      }
      return Promise.resolve(true);
    });
    const _setGarageDoorTempLockingRule = this.homey.flow.getActionCard('ufv_set_reader_garagedoor_locking_rule');
    _setGarageDoorTempLockingRule.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        const intervalSeconds = args.interval * 60;
        this.homey.app.debug(`[AppAccess] setTempDoorLockingRule garagedoor type=${args.type} interval=${args.interval}min (${intervalSeconds}s)`);
        return this.homey.app.accessApi.setTempDoorLockingRule(args.device.getData().id, args.type, intervalSeconds);
      }
      return Promise.resolve(true);
    });
    const _setDoorUnlock = this.homey.flow.getActionCard('ufv_set_reader_door_unlock');
    _setDoorUnlock.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        return this.homey.app.accessApi.setDoorUnLock(args.device.getData().id);
      }
      return Promise.resolve(true);
    });
    const _setGarageDoorUnlock = this.homey.flow.getActionCard('ufv_set_reader_garagedoor_unlock');
    _setGarageDoorUnlock.registerRunListener(async (args, state) => {
      if (typeof args.device.getData().id !== 'undefined') {
        return this.homey.app.accessApi.setDoorUnLock(args.device.getData().id);
      }
      return Promise.resolve(true);
    });
    // UGT in Double Driveway Mode: entry_method selects which gate motor fires
    [
      [UfvConstants.ACTION_ACCESS_GARAGEDOOR_OPEN_IN, UfvConstants.ACCESS_ENTRY_METHOD_IN],
      [UfvConstants.ACTION_ACCESS_GARAGEDOOR_OPEN_OUT, UfvConstants.ACCESS_ENTRY_METHOD_OUT],
    ].forEach(([cardId, entryMethod]) => {
      this.homey.flow.getActionCard(cardId).registerRunListener(async (args) => {
        if (typeof args.device.getData().id !== 'undefined') {
          return this.homey.app.accessApi.setDoorUnLock(args.device.getData().id, entryMethod);
        }
        return Promise.resolve(true);
      });
    });
    // UA Hub Gate in two/three-button gate control mode: control_cmd selects the operator output
    [
      [UfvConstants.ACTION_ACCESS_GARAGEDOOR_GATE_OPEN, UfvConstants.ACCESS_CONTROL_CMD_OPEN],
      [UfvConstants.ACTION_ACCESS_GARAGEDOOR_GATE_CLOSE, UfvConstants.ACCESS_CONTROL_CMD_CLOSE],
      [UfvConstants.ACTION_ACCESS_GARAGEDOOR_GATE_STOP, UfvConstants.ACCESS_CONTROL_CMD_STOP],
    ].forEach(([cardId, controlCmd]) => {
      this.homey.flow.getActionCard(cardId).registerRunListener(async (args) => {
        if (typeof args.device.getData().id !== 'undefined') {
          this.homey.app.debug(`[AppAccess] gate control_cmd=${controlCmd} door=${args.device.getData().id}`);
          return this.homey.app.accessApi.setDoorUnLock(args.device.getData().id, undefined, controlCmd);
        }
        return Promise.resolve(true);
      });
    });

    const _conditionDoorIsOpen = this.homey.flow.getConditionCard(UfvConstants.CONDITION_ACCESS_DOOR_IS_OPEN);
    _conditionDoorIsOpen.registerRunListener(async (args, state) => {
      try {
        if (args.device && typeof args.device.isDoorOpen === 'function') {
          return Promise.resolve(args.device.isDoorOpen());
        }
      } catch (error) {
        this.error(error);
      }
      return Promise.resolve(false);
    });

    const _conditionDoorIsClosed = this.homey.flow.getConditionCard(UfvConstants.CONDITION_ACCESS_DOOR_IS_CLOSED);
    _conditionDoorIsClosed.registerRunListener(async (args, state) => {
      try {
        if (args.device && typeof args.device.isDoorClosed === 'function') {
          return Promise.resolve(args.device.isDoorClosed());
        }
      } catch (error) {
        this.error(error);
      }
      return Promise.resolve(false);
    });

    const _conditionGarageDoorIsOpen = this.homey.flow.getConditionCard(UfvConstants.CONDITION_ACCESS_GARAGEDOOR_IS_OPEN);
    _conditionGarageDoorIsOpen.registerRunListener(async (args, state) => {
      try {
        if (args.device && typeof args.device.isDoorOpen === 'function') {
          return Promise.resolve(args.device.isDoorOpen());
        }
      } catch (error) {
        this.error(error);
      }
      return Promise.resolve(false);
    });

    const _conditionGarageDoorIsClosed = this.homey.flow.getConditionCard(UfvConstants.CONDITION_ACCESS_GARAGEDOOR_IS_CLOSED);
    _conditionGarageDoorIsClosed.registerRunListener(async (args, state) => {
      try {
        if (args.device && typeof args.device.isDoorClosed === 'function') {
          return Promise.resolve(args.device.isDoorClosed());
        }
      } catch (error) {
        this.error(error);
      }
      return Promise.resolve(false);
    });

    // Device trigger: keypad / PIN used
    this._deviceAccessKeypaddUsedTrigger = this.homey.flow.getDeviceTriggerCard('ufv_device_access_keypad_used');
    this._deviceAccessGarageDoorKeypaddUsedTrigger = this.homey.flow.getDeviceTriggerCard('ufv_device_access_garagedoor_keypad_used');
    this._deviceAccessKeypaddGrantedTrigger = this.homey.flow.getDeviceTriggerCard('ufv_device_access_keypad_granted');
    this._deviceAccessKeypaddDeniedTrigger = this.homey.flow.getDeviceTriggerCard('ufv_device_access_keypad_denied');
    this._deviceAccessGarageDoorKeypaddGrantedTrigger = this.homey.flow.getDeviceTriggerCard('ufv_device_access_garagedoor_keypad_granted');
    this._deviceAccessGarageDoorKeypaddDeniedTrigger = this.homey.flow.getDeviceTriggerCard('ufv_device_access_garagedoor_keypad_denied');

  }

  async loginToAccess() {
    // Validate Access address, this is configured separately from the Protect V1 settings
    const { host, port } = this.homey.app.getAccessConnection();
    if (!host) {
      this.log('Access IP address not set.');
      return;
    }

    // Validate NVR credentials
    const tokens = this.homey.settings.get('ufp:tokens');
    if (!tokens) {
      this.log('Tokens not set.');
      return;
    }

    this.homey.app.accessApi.setSettings(host, port, tokens.accessApiKey);

    this.homey.app.accessApi.websocket.reconnectNotificationsListener();

    this.homey.app.accessApi.loggedInStatus = 'Connected';
  }

  /**
   * The same door access is reported by both Protect V1 (`doorAccess`) and Access
   * (`access.logs.add`). Claim it right before triggering, so only the first one fires.
   *
   * @param {string} userId Unique ID of the user
   * @returns {boolean} false when this user already triggered within the ignore window
   */
  claimDoorAccess(userId) {
    const now = Date.now();
    const windowMs = this.homey.app.ignoreEventsNfcFingerprint * 1000;
    this._doorAccessClaims.forEach((timestamp, id) => {
      if (now - timestamp >= windowMs) {
        this._doorAccessClaims.delete(id);
      }
    });

    if (this._doorAccessClaims.has(String(userId))) {
      this.homey.app.debug('DoorAccess event ignored to prevent duplicates!');
      return false;
    }
    this._doorAccessClaims.set(String(userId), now);
    return true;
  }

  _triggerDoorAccess(userId, tokens) {
    if (!this.claimDoorAccess(userId)) {
      return;
    }
    this.homey.app._doorAccessTrigger.trigger(tokens).catch(this.error);
  }

  /** Door access reported by the Protect V1 websocket. */
  onDoorAccess(payload) {
    this.homey.app.debug(`[APP] onDoorAccess ${JSON.stringify(payload)}`);

    if (typeof payload !== 'undefined'
            && typeof payload.type !== 'undefined'
            && payload.type === 'doorAccess'
            && typeof payload.metadata !== 'undefined'
            && typeof payload.metadata.uniqueId !== 'undefined'
            && payload.metadata.uniqueId !== null
            && payload.metadata.uniqueId !== '') {
      this.homey.app.api.getCloudUserById(payload.metadata.uniqueId).then((user) => {
        // Generic trigger
        if (user) {
          this._triggerDoorAccess(user.unique_id, {
            ufp_door_access_person: (user.email !== '' ? user.email : user.username),
            ufp_door_access_first_name: user.first_name,
            ufp_door_access_last_name: user.last_name,
            ufp_door_access_user_unique_id: user.unique_id,
            ufp_door_access_direction: payload.metadata.direction,
            ufp_door_access_door_name: payload.metadata.doorName,
          });
        }
      }).catch(this.error);
      return true;
    }

    this.homey.app.debug('DoorAccess event is not valid!');
    return false;
  }

  /**
   * Door access reported by the UniFi Access websocket (`access.logs.add`). Needs only the
   * Access API token.
   *
   * @param {object} source `data._source` of the websocket message
   * @returns {Promise<boolean>} true when the message is a granted door access by a user
   */
  async onAccessLogDoorAccess(source) {
    const event = (source && source.event) || {};
    const actor = (source && source.actor) || {};

    // Only granted access may ever fire this trigger, flows use it to open locks.
    if (event.result !== 'ACCESS' || !String(event.type || '').startsWith('access.door.unlock')) {
      return false;
    }
    // Skip unlocks without a user, e.g. our own API unlock, which could otherwise loop a flow.
    if (!actor.id || (actor.type && actor.type !== 'user')) {
      return false;
    }

    let user = {};
    try {
      user = await this.homey.app.accessApi.getUser(actor.id);
    } catch (error) {
      // Still trigger: the unique ID and display name come with the event itself.
      this.homey.app.debug(`[AppAccess] user lookup failed (API token needs view:user): ${error}`);
    }

    const targets = Array.isArray(source.target) ? source.target : [];
    const door = targets.find((target) => target.type === 'door');
    const direction = targets.find((target) => target.type === 'device_config' && target.id === 'door_entry_method');

    this._triggerDoorAccess(actor.id, {
      ufp_door_access_person: user.user_email || user.email || actor.display_name || '',
      ufp_door_access_first_name: user.first_name || '',
      ufp_door_access_last_name: user.last_name || '',
      ufp_door_access_user_unique_id: String(actor.id),
      ufp_door_access_direction: (direction && direction.display_name) || '',
      ufp_door_access_door_name: (door && door.display_name) || '',
    });
    return true;
  }

  async checkWebSocketConnection() {
    // Clear any existing interval to prevent duplicates on app restart
    if (this._checkWebSocketConnectionInterval) {
      this.homey.clearInterval(this._checkWebSocketConnectionInterval);
      this._checkWebSocketConnectionInterval = null;
    }

    // Store the interval handle on instance so it can be cleared later
    this._checkWebSocketConnectionInterval = this.homey.setInterval(() => {
      try {
        this.homey.app.debug('Reconnect Access WebSocket if not connected...');

        const tokens = this.homey.settings.get('ufp:tokens');
        if (tokens) {
          this.accessApiKey = tokens.accessApiKey;
          this.protectV2ApiKey = tokens.protectV2ApiKey;
        }

        if (
          tokens && typeof tokens.accessApiKey !== 'undefined'
                    && tokens.accessApiKey !== ''
                    && !this.homey.app.accessApi.websocket.isWebsocketConnected()
        ) {
          this.loginToAccess().catch(this.error);
        }
      } catch (error) {
        this.homey.error(`${JSON.stringify(error)}`);
      }
    }, this.homey.app._refreshAuthTokensnterval);
  }

}

module.exports = AppAccess;
