'use strict';

const Homey = require('homey');
const http = require('http');
const https = require('https');
const SmartDetectionMixin = require('../../library/SmartDetectionMixin');
const ConnectionMonitorMixin = require('../../library/ConnectionMonitorMixin');
const RtspUrlMixin = require('../../library/RtspUrlMixin');
const { getRtspStreamUrl } = require('../../library/rtsp-stream-url');
const {
  SETTING_STREAM_QUALITY, SETTING_VIDEO_CODEC, CAMERA_IMAGE_TOKEN_DEFAULT_MINUTES, CAMERA_IMAGE_TOKEN_MAX_MINUTES,
} = require('../../library/constants');
const { resolveCloudUser } = require('../../library/cloud-user');

function requestByUrl(url, options, onResponse) {
  const parsedUrl = new URL(url);
  const isHttps = parsedUrl.protocol === 'https:';
  const transport = isHttps ? https : http;
  const requestOptions = {
    protocol: parsedUrl.protocol,
    hostname: parsedUrl.hostname,
    port: parsedUrl.port || (isHttps ? 443 : 80),
    path: `${parsedUrl.pathname}${parsedUrl.search}`,
    method: options.method || 'GET',
    headers: options.headers || {},
  };

  if (isHttps && options.agent) {
    requestOptions.agent = options.agent;
  }

  return transport.request(requestOptions, onResponse);
}

function isUrlReachable(url, agent) {
  return new Promise((resolve) => {
    const request = requestByUrl(url, { method: 'GET', agent }, (response) => {
      const statusCode = response.statusCode || 0;
      if (statusCode >= 300 && statusCode < 400 && response.headers.location) {
        response.resume();
        resolve(true);
        return;
      }
      response.resume();
      resolve(statusCode >= 200 && statusCode < 300);
    });

    request.on('error', () => resolve(false));
    request.setTimeout(5000, () => {
      request.destroy();
      resolve(false);
    });
    request.end();
  });
}

function requestWithRedirects(url, agent, headers, redirectCount, callback) {
  const request = requestByUrl(url, {
    method: 'GET',
    agent,
    headers: headers || {},
  }, (response) => {
    const statusCode = response.statusCode || 0;
    if (statusCode >= 300 && statusCode < 400 && response.headers.location) {
      if (redirectCount >= 5) {
        response.resume();
        callback(new Error('Could not fetch snapshot image. Too many redirects.'));
        return;
      }

      const nextUrl = new URL(response.headers.location, url).toString();
      response.resume();
      requestWithRedirects(nextUrl, agent, headers, redirectCount + 1, callback);
      return;
    }

    callback(null, response);
  });

  request.on('error', (error) => callback(error));
  request.setTimeout(10000, () => {
    request.destroy(new Error('Snapshot request timeout.'));
  });
  request.end();
}

function pipeHttpsUrlToStream(url, agent, headers, stream) {
  return new Promise((resolve, reject) => {
    requestWithRedirects(url, agent, headers, 0, (requestError, response) => {
      if (requestError) {
        reject(requestError);
        return;
      }

      const statusCode = response.statusCode || 0;
      if (statusCode < 200 || statusCode >= 300) {
        response.resume();
        reject(new Error('Could not fetch snapshot image.'));
        return;
      }

      response.on('error', reject);
      stream.on('error', reject);
      response.pipe(stream);
      resolve(stream);
    });
  });
}

class Doorbell extends Homey.Device {
  /**
     * onInit is called when the device is initialized.
     */
  async onInit() {
    this._startConnectionMonitoring('v2');
    this.device = this;
    this.cloudUrl = null;
    this.cloudUrlPackage = null;
    this.rtspUrl = null;
    this.rtspPackageUrl = null;

    // Migrate useCameraSnapshot from app-wide setting to per-device setting (one-time)
    const migrated = await this.getStoreValue('snapshotMigrated');
    if (!migrated) {
      const appSettings = this.homey.settings.get('ufp:settings');
      if (appSettings && appSettings.useCameraSnapshot === true) {
        await this.setSettings({ useCameraSnapshot: true }).catch(this.error);
      }
      await this.setStoreValue('snapshotMigrated', true).catch(this.error);
    }

    this.settings = this.getSettings();
    await this.waitForBootstrap();
    this.cleanSmartDetectionEvents();
    this.homey.app.debug('UnifiDoorbell Device has been initialized');
  }

  /**
     * onAdded is called when the user adds the device, called just after pairing.
     */
  async onAdded() {
    this.homey.app.debug('UnifiDoorbell Device has been added');
  }

  /**
     * onSettings is called when the user updates the device's settings.
     * @param {object} event the onSettings event data
     * @param {object} event.oldSettings The old settings object
     * @param {object} event.newSettings The new settings object
     * @param {string[]} event.changedKeys An array of keys changed since the previous version
     * @returns {Promise<string|void>} return a custom message that will be displayed
     */
  async onSettings({ oldSettings, newSettings, changedKeys }) {
    if (changedKeys.includes('useCameraSnapshot')) {
      this.settings.useCameraSnapshot = newSettings.useCameraSnapshot;
    }
    if (changedKeys.includes(SETTING_VIDEO_CODEC)) {
      // getSetting still returns the old value inside onSettings, so apply after it has been stored
      this.homey.setTimeout(() => {
        this._createMainVideo().catch((error) => this.error(error));
      }, 0);
    }
    if (changedKeys.includes(SETTING_STREAM_QUALITY)) {
      await this._refreshRtspUrl(newSettings[SETTING_STREAM_QUALITY]);
      this.homey.app.debug(`Stream quality for ${this.getName()} set to ${newSettings[SETTING_STREAM_QUALITY]}`);
    }
    this.homey.app.debug('UnifiDoorbell Device settings where changed');
  }

  /**
     * onRenamed is called when the user updates the device's name.
     * This method can be used this to synchronise the name to the device.
     * @param {string} name The new name
     */
  async onRenamed(name) {
    this.homey.app.debug('UnifiDoorbell Device was renamed');
  }

  /**
     * onDeleted is called when the user deleted the device.
     */
  async onDeleted() {
    this._initialized = false;
    this._clearRtspRetry();
    this.homey.app.debug('UnifiDoorbell Device has been deleted');
  }

  async initDoorbell() {
    this.registerCapabilityListener('camera_microphone_volume', async (value) => {
      this.homey.app.debug('camera_microphone_volume');
      if (this.homey.app.isV1Available()) {
        return this.homey.app.api.setMicVolume(this.getData(), value);
      }
      if (this.homey.app.isV2Available()) {
        return this.homey.app.apiV2.setCamera(this.getData().id, { micVolume: value });
      }
      return undefined;
    });

    this.registerCapabilityListener('doorbell_ring_volume', async (value) => {
      this.homey.app.debug(`[DoorbellDevice] doorbell_ring_volume: ${value}`);
      if (this.homey.app.isV1Available()) {
        return this.homey.app.api.setDoorbellRingVolume(this.getData(), value);
      }
      // V2 does not expose speakerSettings directly
      return undefined;
    });

    this.registerCapabilityListener('doorbell_speaker_volume', async (value) => {
      this.homey.app.debug(`[DoorbellDevice] doorbell_speaker_volume: ${value}`);
      if (this.homey.app.isV1Available()) {
        return this.homey.app.api.setDoorbellTalkbackVolume(this.getData(), value);
      }
      // V2 does not expose speakerSettings directly
      return undefined;
    });

    this.registerCapabilityListener('camera_nightvision_set', async (value) => {
      this.homey.app.debug('camera_nightvision_set');
      if (this.homey.app.isV1Available()) {
        return this.homey.app.api.setNightVisionMode(this.getData(), value);
      }
      // V2 does not expose irLedMode directly
      return undefined;
    });

    await this._createMissingCapabilities();
    await this._createSnapshotImage();
    await this._setVideoUrl();
    await this._initDoorbellData();
    this._initialized = true;
  }

  async waitForBootstrap() {
    const v1Ready = typeof this.homey.app.api.getLastUpdateId() !== 'undefined' && this.homey.app.api.getLastUpdateId() !== null;
    const v2Ready = this.homey.app.isV2Available();

    if (v1Ready || v2Ready) {
      await this.initDoorbell();
    } else {
      this.homey.setTimeout(() => {
        this.waitForBootstrap().catch(this.error);
      }, 250);
    }
  }

  async _createMissingCapabilities() {
    if (this.getClass() !== 'doorbell') {
      this.homey.app.debug(`changed class to doorbell for ${this.getName()}`);
      await this.setClass('doorbell');
    }

    // Doorbell_nightvision_status
    if (!this.hasCapability('camera_nightvision_status')) {
      await this.addCapability('camera_nightvision_status');
      this.homey.app.debug(`created capability camera_nightvision_status for ${this.getName()}`);
    }

    if (!this.hasCapability('camera_nightvision_set')) {
      await this.addCapability('camera_nightvision_set');
      this.homey.app.debug(`created capability camera_nightvision_set for ${this.getName()}`);
    }

    if (!this.hasCapability('last_motion_score')) {
      await this.addCapability('last_motion_score');
      this.homey.app.debug(`created capability last_motion_score for ${this.getName()}`);
    }

    if (!this.hasCapability('last_motion_thumbnail')) {
      await this.addCapability('last_motion_thumbnail');
      this.homey.app.debug(`created capability last_motion_thumbnail for ${this.getName()}`);
    }
    if (!this.hasCapability('last_motion_heatmap')) {
      await this.addCapability('last_motion_heatmap');
      this.homey.app.debug(`created capability last_motion_heatmap for ${this.getName()}`);
    }
    if (this.hasCapability('last_motion_datetime')) {
      await this.removeCapability('last_motion_datetime');
      this.homey.app.debug(`removed capability last_motion_datetime for ${this.getName()}`);
    }
    if (!this.hasCapability('last_motion_date')) {
      await this.addCapability('last_motion_date');
      this.homey.app.debug(`created capability last_motion_date for ${this.getName()}`);
    }
    if (!this.hasCapability('last_motion_time')) {
      await this.addCapability('last_motion_time');
      this.homey.app.debug(`created capability last_motion_time for ${this.getName()}`);
    }

    if (!this.hasCapability('camera_recording_mode')) {
      await this.addCapability('camera_recording_mode');
      this.homey.app.debug(`created capability camera_recording_mode for ${this.getName()}`);
    }
    if (!this.hasCapability('camera_microphone_status')) {
      await this.addCapability('camera_microphone_status');
      this.homey.app.debug(`created capability camera_microphone_status for ${this.getName()}`);
    }
    if (!this.hasCapability('camera_microphone_volume')) {
      await this.addCapability('camera_microphone_volume');
      this.homey.app.debug(`created capability camera_microphone_volume for ${this.getName()}`);
    }
    if (!this.hasCapability('camera_connection_status')) {
      await this.addCapability('camera_connection_status');
      this.homey.app.debug(`created capability camera_connection_status for ${this.getName()}`);
    }
    if (!this.hasCapability('last_ring_at')) {
      await this.addCapability('last_ring_at');
      this.homey.app.debug(`created capability last_ring_at for ${this.getName()}`);
    }
    if (!this.hasCapability('last_smart_detection_at')) {
      await this.addCapability('last_smart_detection_at');
      this.homey.app.debug(`created capability last_smart_detection_at for ${this.getName()}`);
    }
    if (!this.hasCapability('last_smart_detection_score')) {
      await this.addCapability('last_smart_detection_score');
      this.homey.app.debug(`created capability last_smart_detection_score for ${this.getName()}`);
    }
    if (!this.hasCapability('last_smart_detection_date')) {
      await this.addCapability('last_smart_detection_date');
      this.homey.app.debug(`created capability last_smart_detection_date for ${this.getName()}`);
    }
    if (!this.hasCapability('last_smart_detection_time')) {
      await this.addCapability('last_smart_detection_time');
      this.homey.app.debug(`created capability last_smart_detection_time for ${this.getName()}`);
    }
    if (!this.hasCapability('ip_address')) {
      await this.addCapability('ip_address');
      this.homey.app.debug(`created capability ip_address for ${this.getName()}`);
    }
    if (!this.hasCapability('last_fingerprint_identified_at')) {
      await this.addCapability('last_fingerprint_identified_at');
      this.homey.app.debug(`created capability last_fingerprint_identified_at for ${this.getName()}`);
    }
    if (!this.hasCapability('last_nfc_card_scanned_at')) {
      await this.addCapability('last_nfc_card_scanned_at');
      this.homey.app.debug(`created capability last_nfc_card_scanned_at for ${this.getName()}`);
    }
    if (!this.hasCapability('doorbell_ring_volume')) {
      await this.addCapability('doorbell_ring_volume');
      this.homey.app.debug(`created capability doorbell_ring_volume for ${this.getName()}`);
    }
    if (this.hasCapability('volume_set')) {
      await this.removeCapability('volume_set');
      this.homey.app.debug(`removed legacy capability volume_set for ${this.getName()}`);
    }
    if (!this.hasCapability('doorbell_speaker_volume')) {
      await this.addCapability('doorbell_speaker_volume');
      this.homey.app.debug(`created capability doorbell_speaker_volume for ${this.getName()}`);
    }
  }

  async _initDoorbellData() {
    let doorbell = null;

    // Try V1 bootstrap first
    if (this.homey.app.isV1Available()) {
      const bootstrapData = this.homey.app.api.getBootstrap();
      if (bootstrapData && bootstrapData.cameras) {
        doorbell = bootstrapData.cameras.find((c) => c.id === this.getData().id);
      }
    }

    // Fall back to V2 API
    if (!doorbell && this.homey.app.isV2Available()) {
      try {
        doorbell = await this.homey.app.apiV2.getCamera(this.getData().id);
      } catch (e) {
        this.homey.app.debug(`V2 getCamera failed for doorbell ${this.getData().id}: ${e}`);
      }
    }

    if (doorbell) {
      this._smartDetectZones = doorbell.smartDetectZones || [];
      if (this.hasCapability('ip_address') && doorbell.host) {
        this.setCapabilityValue('ip_address', doorbell.host).catch(this.error);
      }
      if (this.hasCapability('camera_recording_status') && typeof doorbell.isRecording !== 'undefined') {
        this.setCapabilityValue('camera_recording_status', doorbell.isRecording).catch(this.error);
      }
      if (this.hasCapability('camera_recording_mode') && doorbell.recordingSettings && doorbell.recordingSettings.mode) {
        this.setCapabilityValue('camera_recording_mode',
          this.homey.__(`events.doorbell.${String(doorbell.recordingSettings.mode)
            .toLowerCase()}`)).catch(this.error);
      }
      if (this.hasCapability('camera_microphone_status') && typeof doorbell.isMicEnabled !== 'undefined') {
        this.setCapabilityValue('camera_microphone_status', doorbell.isMicEnabled).catch(this.error);
      }
      if (this.hasCapability('camera_nightvision_status') && typeof doorbell.isDark !== 'undefined') {
        this.setCapabilityValue('camera_nightvision_status', doorbell.isDark).catch(this.error);
      }
      if (this.hasCapability('camera_microphone_volume') && typeof doorbell.micVolume !== 'undefined') {
        this.setCapabilityValue('camera_microphone_volume', doorbell.micVolume).catch(this.error);
      }
      if (this.hasCapability('doorbell_ring_volume') && doorbell.speakerSettings) {
        this.setCapabilityValue('doorbell_ring_volume', doorbell.speakerSettings.ringVolume).catch(this.error);
      }
      if (this.hasCapability('doorbell_speaker_volume') && doorbell.speakerSettings) {
        this.setCapabilityValue('doorbell_speaker_volume', doorbell.speakerSettings.speakerVolume).catch(this.error);
      }
      if (this.hasCapability('camera_connection_status')) {
        const isConnected = doorbell.state === 'CONNECTED' || doorbell.isConnected === true;
        if (this.getCapabilityValue('camera_connection_status') !== isConnected) {
          this.onConnectionChanged(isConnected);
        }
        this.setCapabilityValue('camera_connection_status', isConnected).catch(this.error);
      }
      if (this.hasCapability('camera_nightvision_set') && doorbell.ispSettings && doorbell.ispSettings.irLedMode) {
        this.setCapabilityValue('camera_nightvision_set', doorbell.ispSettings.irLedMode).catch(this.error);
      }

      // Package camera
      if ((doorbell.featureFlags && doorbell.featureFlags.hasPackageCamera) || doorbell.hasPackageCamera) {
        await this._createSnapshotPackageImage();
      }
    }
  }

  onMotionStart() {
    this.homey.app.debug('onMotionStart');
    this.setCapabilityValue('alarm_motion', true).catch(this.error);
  }

  onMotionEnd() {
    this.homey.app.debug('onMotionEnd');
    this.setCapabilityValue('alarm_motion', false).catch(this.error);
  }

  onIsDark(isDark) {
    // Debug information about playload
    if (this.hasCapability('camera_nightvision_status')) {
      this.setCapabilityValue('camera_nightvision_status', isDark).catch(this.error);
    }
  }

  onNightVisionMode(mode) {
    // Debug information about playload
    if (this.hasCapability('camera_nightvision_set')) {
      this.setCapabilityValue('camera_nightvision_set', mode).catch(this.error);
    }
  }

  onDoorbellRinging(lastRing) {
    const lastRingAt = this.getCapabilityValue('last_ring_at');

    // Check if the event date is newer
    if (!lastRingAt || lastRing > (lastRingAt + this.homey.app.ignoreEventsDoorbell)) {
      this.homey.api.realtime('com.ubnt.unifiprotect.updateWidgetDoorbell', { deviceId: this.getData().id }).catch(this.error);
      this.homey.app._doorbellRingingTrigger.trigger({
        ufp_ringing_camera: this.getName(),
      }).catch(this.error);

      this.driver._doorbellPressetTrigger.trigger(this, {
        ufp_pressed_camera: this.getName(),
      });

      if (this.homey.env.DEBUG) this.homey.app.debug(`set last_ring_at: ${this.getData().id}`);
      this.setCapabilityValue('last_ring_at', lastRing)
        .catch(this.error);
    }
  }

  async createFrozenSnapshotImage(minutes) {
    // Number fields can also get a tag in Advanced Flow, so the value is not guaranteed to be in range
    const lifetimeMinutes = Number.isFinite(minutes) && minutes > 0
      ? Math.min(minutes, CAMERA_IMAGE_TOKEN_MAX_MINUTES)
      : CAMERA_IMAGE_TOKEN_DEFAULT_MINUTES;
    // Read once and serve the same bytes on every pipe, so all cards using the tag see one frame
    const buffer = await this._readSnapshotBuffer();
    const image = await this.homey.images.createImage();
    image.setStream((stream) => {
      stream.end(buffer);
    });
    this.homey.setTimeout(() => {
      image.unregister().catch(this.error);
    }, lifetimeMinutes * 60 * 1000);
    return image;
  }

  async _readSnapshotBuffer() {
    if (!this._snapshotImage) {
      throw new Error('Snapshot image is not ready yet.');
    }
    const stream = await this._snapshotImage.getStream();
    const buffer = await new Promise((resolve, reject) => {
      const chunks = [];
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
    if (buffer.length === 0) {
      throw new Error('Snapshot is empty.');
    }
    return buffer;
  }

  onMotionDetected(lastMotionTime, isMotionDetected) {
    const lastMotionAt = this.getCapabilityValue('last_motion_at');

    if (!lastMotionAt) {
      this.homey.app.debug(`set last_motion_at to last datetime: ${this.getData().id}`);
      this.setCapabilityValue('last_motion_at', lastMotionTime)
        .catch(this.error);
      return;
    }

    // Check if the event date is newer
    if (isMotionDetected && lastMotionTime > lastMotionAt) {
      const lastMotion = this.homey.app.toLocalTime(new Date(lastMotionTime));
      this.homey.app.debug(`new motion detected on Doorbell: ${this.getData().id} on ${lastMotion.toLocaleString()}`);

      this.setCapabilityValue('last_motion_at', lastMotionTime)
        .catch(this.error);
      this.setCapabilityValue('last_motion_date', lastMotion.toLocaleDateString())
        .catch(this.error);
      this.setCapabilityValue('last_motion_time', lastMotion.toLocaleTimeString())
        .catch(this.error);
      this.onMotionStart();
    } else if (!isMotionDetected && lastMotionTime > lastMotionAt) {
      const lastMotion = this.homey.app.toLocalTime(new Date(lastMotionTime));
      this.homey.app.debug(`motion detected ended on Doorbell: ${this.getData().id} on ${lastMotion.toLocaleString()}`);
      this.onMotionEnd();
      this.setCapabilityValue('last_motion_at', lastMotionTime)
        .catch(this.error);
    }
  }

  async onFingerprintIdentified(payload, actionType = null, eventId = null) {
    this.homey.app.debug(`[Object] onFingerprintIdentified ${JSON.stringify(payload)}`);
    const lastFingerprintIdentifiedAt = this.getCapabilityValue('last_fingerprint_identified_at');

    if (typeof payload === 'undefined'
            || typeof payload.metadata === 'undefined'
            || typeof payload.metadata.fingerprint === 'undefined') {
      this.homey.app.debug('Fingerprint event has no metadata');
      return false;
    }
    if (payload.start <= (lastFingerprintIdentifiedAt + this.homey.app.ignoreEventsNfcFingerprint)) {
      this.homey.app.debug('Event is not newer then last event');
      return false;
    }
    this.setCapabilityValue('last_fingerprint_identified_at', payload.start).catch(this.error);
    const ulpId = payload.metadata.fingerprint.ulpId || null;
    if (ulpId) {
      try {
        const user = await resolveCloudUser(this, ulpId);
        this.homey.app.debug(`Fingerprint identified for user: ${JSON.stringify(user)}`);
        const email = user && user.email !== '' ? user.email : null;
        const person = user ? (email || user.username) : '';
        const firstName = user ? user.first_name : '';
        const lastName = user ? user.last_name : '';
        const uniqueId = user ? user.unique_id : ulpId;
        // Generic trigger
        this.homey.app._fingerPrintIdentifiedTrigger.trigger({
          ufp_fingerprint_identified_camera: this.getName(),
          ufp_fingerprint_identified_person: person,
          ufp_fingerprint_identified_first_name: firstName,
          ufp_fingerprint_identified_last_name: lastName,
          ufp_fingerprint_identified_user_unique_id: uniqueId,
        }).catch(this.error);

        // Device trigger
        this.driver._deviceFingerprintIdentifiedTrigger.trigger(this, {
          ufp_device_fingerprint_identified_person: person,
          ufp_device_fingerprint_identified_first_name: firstName,
          ufp_device_fingerprint_identified_last_name: lastName,
          ufp_device_fingerprint_identified_user_unique_id: uniqueId,
        }).catch(this.error);
      } catch (error) {
        this.error(error);
      }
    } else {
      // Unknown fingerprint (ulpId is null) — fire unknown fingerprint triggers
      this.homey.app.debug('[Object] Fingerprint event has no ulpId, firing unknown fingerprint trigger');
      this.homey.app._fingerPrintUnknownTrigger.trigger({
        ufp_fingerprint_unknown_camera: this.getName(),
      }).catch(this.error);

      this.driver._deviceFingerprintUnknownTrigger.trigger(this, {}).catch(this.error);
    }
    return true;
  }

  async onNFCCardScanned(payload, actionType = null, eventId = null) {
    this.homey.app.debug(`[Object] onNFCCardScanned ${JSON.stringify(payload)}`);
    const lastNFCCardScannedAt = this.getCapabilityValue('last_nfc_card_scanned_at');
    if (typeof payload === 'undefined'
            || typeof payload.metadata === 'undefined'
            || typeof payload.metadata.nfc === 'undefined') {
      this.homey.app.debug('NFC Card Event has no metadata');
      return false;
    }
    if (payload.start <= (lastNFCCardScannedAt + this.homey.app.ignoreEventsNfcFingerprint)) {
      this.homey.app.debug('Event is not newer then last event');
      return false;
    }
    this.setCapabilityValue('last_nfc_card_scanned_at', payload.start).catch(this.error);
    const ulpId = payload.metadata.nfc.ulpId || null;
    const nfcId = payload.metadata.nfc.nfcId || null;
    if (ulpId) {
      try {
        const user = await resolveCloudUser(this, ulpId);
        const email = user && user.email !== '' ? user.email : null;
        const person = user ? (email || user.username) : '';
        const firstName = user ? user.first_name : '';
        const lastName = user ? user.last_name : '';
        const uniqueId = user ? user.unique_id : ulpId;
        // Generic trigger
        this.homey.app._nfcCardScannedTrigger.trigger({
          ufp_nfc_card_scanned_camera: this.getName(),
          ufp_nfc_card_scanned_person: person,
          ufp_nfc_card_scanned_first_name: firstName,
          ufp_nfc_card_scanned_last_name: lastName,
          ufp_nfc_card_scanned_user_unique_id: uniqueId,
          ufp_nfc_card_scanned_card_id: nfcId,
          ufp_nfc_card_scanned_nfc_id: nfcId,
        }).catch(this.error);

        // Device trigger
        this.driver._deviceNFCCardScannedTrigger.trigger(this, {
          ufp_device_nfc_card_scanned_person: person,
          ufp_device_nfc_card_scanned_first_name: firstName,
          ufp_device_nfc_card_scanned_last_name: lastName,
          ufp_device_nfc_card_scanned_user_unique_id: uniqueId,
          ufp_device_nfc_card_scanned_card_id: nfcId,
          ufp_device_nfc_card_scanned_nfc_id: nfcId,
        }).catch(this.error);
      } catch (error) {
        this.error(error);
      }
    } else {
      // Unknown NFC card (ulpId is null) — fire unknown card triggers only
      this.homey.app._nfcUnknownCardScannedTrigger.trigger({
        ufp_nfc_unknown_card_scanned_camera: this.getName(),
        ufp_nfc_unknown_card_scanned_nfc_id: nfcId,
      }).catch(this.error);

      this.driver._deviceNFCUnknownCardScannedTrigger.trigger(this, {
        ufp_device_nfc_unknown_card_scanned_nfc_id: nfcId,
      }).catch(this.error);
    }
    return true;
  }

  async onDoorAccess(payload, actionType = null, eventId = null) {
    this.homey.app.debug(`[Object] onDoorAccess ${JSON.stringify(payload)}`);

    if (typeof payload !== 'undefined'
            && typeof payload.type !== 'undefined'
            && payload.type === 'doorAccess'
            && typeof payload.metadata !== 'undefined'
            && typeof payload.metadata.unique_id !== 'undefined'
            && payload.metadata.unique_id !== null) {

      try {
        const user = await this.homey.app.api.getCloudUserById(payload.metadata.unique_id);
        // Generic trigger
        this.homey.app._doorAccessTrigger.trigger({
          ufp_door_access_camera: this.getName(),
          ufp_door_access_person: (user.email !== '' ? user.email : user.username),
          ufp_door_access_first_name: user.first_name,
          ufp_door_access_last_name: user.last_name,
          ufp_door_access_user_unique_id: user.unique_id,
        }).catch(this.error);

        // Device trigger
        this.driver._deviceDoorAccessTrigger.trigger(this, {
          ufp_device_door_access_person: (user.email !== '' ? user.email : user.username),
          ufp_device_door_access_first_name: user.first_name,
          ufp_device_door_access_last_name: user.last_name,
          ufp_device_door_access_user_unique_id: user.unique_id,
        }).catch(this.error);
      } catch (error) {
        this.error(error);
      }

      return true;
    }

    this.homey.app.debug('DoorAccess event is not valid!');
    return false;
  }

  onConnectionChanged(connectionStatus) {
    this.homey.app._connectionStatusTrigger.trigger({
      ufp_connection_status: connectionStatus,
      ufp_connection_camera: this.getName(),
    });
  }

  /**
   * Set a capability value only when the device is fully initialised and owns the capability.
   * WS events can arrive before capabilities are created or after the device is gone.
   */
  _safeSetCapability(capability, value) {
    if (!this._initialized || !this.hasCapability(capability)) return;
    this.setCapabilityValue(capability, value).catch((error) => {
      if (error && String(error.message).includes('Invalid Capability')) {
        this.homey.app.debug(`[DoorbellDevice] skipped ${capability}: ${error.message}`);
        return;
      }
      this.error(error);
    });
  }

  onIsRecording(isRecording) {
    this._safeSetCapability('camera_recording_status', isRecording);
  }

  onIsMicEnabled(isMicEnabled) {
    this._safeSetCapability('camera_microphone_status', isMicEnabled);
  }

  onIsConnected(isConnected) {
    // Debug information about playload
    if (!this._initialized || !this.hasCapability('camera_connection_status')) return;
    if (this.getCapabilityValue('camera_connection_status') !== isConnected) {
      this.onConnectionChanged(isConnected);
    }
    this._safeSetCapability('camera_connection_status', isConnected);
  }

  onMicVolume(micVolume) {
    this._safeSetCapability('camera_microphone_volume', micVolume);
  }

  onRingVolume(volume) {
    this._safeSetCapability('doorbell_ring_volume', volume);
  }

  onSpeakerVolume(volume) {
    this._safeSetCapability('doorbell_speaker_volume', volume);
  }

  onRecordingMode(mode) {
    this._safeSetCapability('camera_recording_mode',
      this.homey.__(`events.Doorbell.${String(mode)
        .toLowerCase()}`));
  }

  async _setVideoUrl() {
    this.homey.app.debug(`Getting rtsp Url for camera ${this.getName()}.`);
    try {
      await this._refreshRtspUrl();
      await this._createMainVideo();

      // Package camera
      // Create the video object
      this.packageVideo = await this.homey.videos.createVideoRTSP({
        allowInvalidCertificates: true,
        demuxer: 'hevc',
      });

      // Register the video url listener
      this.packageVideo.registerVideoUrlListener(async () => {
        return {
          url: this.rtspPackageUrl,
        };
      });

      this.rtspPackageUrl = await getRtspStreamUrl(this.homey.app, this.getData(), { packageCamera: true });
      if (this.rtspPackageUrl) {
        this.log(`RTSP URL configured for doorbell-package ${this.getName()}.`);
      }

      if (!this.rtspPackageUrl) {
        this.homey.app.debug(`No RTSP URL available for package camera ${this.getName()}.`);
      }

      await this.setCameraVideo('package-snapshot', `${this.getName()} Package Video`, this.packageVideo);
    } catch (err) {
      this.error('Error creating camera:', err);
    }
  }

  async _createSnapshotImage(triggerFlow = false) {
    this.homey.app.debug(`Creating snapshot image for doorbell ${this.getName()}.`);

    this._snapshotImage = await this.homey.images.createImage();

    const ipAddress = this.getCapabilityValue('ip_address');

    this._snapshotImage.setStream(async (stream) => {
      try {
        const agent = new https.Agent({
          rejectUnauthorized: false, // rejectUnauthorized: false is intentional — NVR uses self-signed TLS
          keepAlive: false,
        });

        if (this.settings.useCameraSnapshot) {
          const directUrl = `https://${ipAddress}/snap.jpeg`;
          try {
            const directUrlAvailable = await isUrlReachable(directUrl, agent);
            if (directUrlAvailable) {
              try {
                return pipeHttpsUrlToStream(directUrl, agent, {}, stream);
              } catch (directError) {
                this.homey.app.debug(`[DoorbellDevice] Direct snapshot stream failed for ${this.getName()}, falling back to API: ${directError.message}`);
              }
            }
            this.homey.app.debug(`[DoorbellDevice] Direct snapshot URL not available for ${this.getName()}, falling back to API.`);
          } catch (error) {
            this.homey.app.debug(`[DoorbellDevice] Direct snapshot fetch failed for ${this.getName()}, falling back to API: ${error.message}`);
          }
        }

        // V1 ignores the requested size and only returns the low stream
        let v2Error = null;
        if (this.homey.app.isV2Available()) {
          try {
            const snapshotBuffer = await this.homey.app.apiV2.getSnapshot(this.getData().id);
            this.homey.app.debug(`[DoorbellDevice] V2 snapshot for ${this.getName()}: ${snapshotBuffer.length} bytes`);
            stream.end(snapshotBuffer);
            return stream;
          } catch (error) {
            v2Error = error;
            this.homey.app.debug(`[DoorbellDevice] V2 snapshot failed for ${this.getName()}, falling back to V1: ${error.message}`);
          }
        }

        if (this.homey.app.isV1Available()) {
          const snapshotBuffer = await this.homey.app.api.snapshot(this.getData().id);
          this.homey.app.debug(`[DoorbellDevice] V1 snapshot for ${this.getName()}: ${snapshotBuffer.length} bytes`);
          stream.end(snapshotBuffer);
          return stream;
        }

        throw v2Error || new Error('No API available for snapshot retrieval.');
      } catch (error) {
        this.homey.app.debug(`[DoorbellDevice] Snapshot retrieval failed for ${this.getName()}: ${error.message}`);
        throw error;
      }
    });

    if (triggerFlow) {
      const getStreamUrl = async () => {
        return this.rtspUrl || getRtspStreamUrl(this.homey.app, this.getData(), { quality: this.getSetting(SETTING_STREAM_QUALITY) });
      };

      try {
        const rtspUrl = await getStreamUrl();
        this.homey.app._snapshotTrigger.trigger({
          ufv_snapshot_token: this._snapshotImage,
          ufv_snapshot_camera: this.getName(),
          ufv_snapshot_snapshot_url: this._snapshotImage.cloudUrl || '',
          ufv_snapshot_stream_url: rtspUrl,
        }).catch(this.error);
      } catch (error) {
        this.error(error);
      }
    }

    this.setCameraImage('snapshot', this.getName(), this._snapshotImage).catch(this.error);

    this.cloudUrl = this._snapshotImage.cloudUrl;

    this.homey.app.debug(`Created snapshot image for doorbell ${this.getName()}.`);
  }

  async _createSnapshotPackageImage(triggerFlow = false) {
    this._snapshotPackageImage = await this.homey.images.createImage();
    this.homey.app.debug(`Creating snapshot packages image for doorbell ${this.getName()}.`);

    const ipAddress = this.getCapabilityValue('ip_address');

    this._snapshotPackageImage.setStream(async (stream) => {
      try {
        const agent = new https.Agent({
          rejectUnauthorized: false, // rejectUnauthorized: false is intentional — NVR uses self-signed TLS
          keepAlive: false,
        });

        if (this.settings.useCameraSnapshot) {
          const directUrl = `https://${ipAddress}/snap_2.jpeg`;
          try {
            const directUrlAvailable = await isUrlReachable(directUrl, agent);
            if (directUrlAvailable) {
              try {
                return pipeHttpsUrlToStream(directUrl, agent, {}, stream);
              } catch (directError) {
                this.homey.app.debug(`[DoorbellDevice] Direct package snapshot stream failed for ${this.getName()}, falling back to API: ${directError.message}`);
              }
            }
            this.homey.app.debug(`[DoorbellDevice] Direct package snapshot URL not available for ${this.getName()}, falling back to API.`);
          } catch (error) {
            this.homey.app.debug(`[DoorbellDevice] Direct package snapshot fetch failed for ${this.getName()}, falling back to API: ${error.message}`);
          }
        }

        // V1 ignores the requested size and only returns the low stream
        let v2Error = null;
        if (this.homey.app.isV2Available()) {
          try {
            const snapshotBuffer = await this.homey.app.apiV2.getSnapshot(this.getData().id, { channel: 'package' });
            this.homey.app.debug(`[DoorbellDevice] V2 package snapshot for ${this.getName()}: ${snapshotBuffer.length} bytes`);
            stream.end(snapshotBuffer);
            return stream;
          } catch (error) {
            v2Error = error;
            this.homey.app.debug(`[DoorbellDevice] V2 package snapshot failed for ${this.getName()}, falling back to V1: ${error.message}`);
          }
        }

        if (this.homey.app.isV1Available()) {
          const snapshotBuffer = await this.homey.app.api.packageSnapshot(this.getData().id);
          this.homey.app.debug(`[DoorbellDevice] V1 package snapshot for ${this.getName()}: ${snapshotBuffer.length} bytes`);
          stream.end(snapshotBuffer);
          return stream;
        }

        throw v2Error || new Error('No API available for package snapshot retrieval.');
      } catch (error) {
        this.homey.app.debug(`[DoorbellDevice] Package snapshot retrieval failed for ${this.getName()}: ${error.message}`);
        throw new Error(error.message || 'Could not fetch snapshot image.');
      }
    });

    if (triggerFlow) {
      const getStreamUrl = async () => {
        return this.rtspPackageUrl || getRtspStreamUrl(this.homey.app, this.getData(), { packageCamera: true });
      };

      try {
        const rtspUrl = await getStreamUrl();
        this.homey.app._packageSnapshotTrigger.trigger({
          ufv_snapshot_token: this._snapshotPackageImage,
          ufv_snapshot_camera: this.getName(),
          ufv_snapshot_snapshot_url: this._snapshotPackageImage.cloudUrl || '',
          ufv_snapshot_stream_url: rtspUrl,
        }).catch(this.error);
      } catch (error) {
        this.error(error);
      }
    }

    this.setCameraImage('package-snapshot', this.homey.__('package_camera', { name: this.getName() }), this._snapshotPackageImage).catch(this.error);

    this.cloudUrlPackage = this._snapshotPackageImage.cloudUrl;

    this.homey.app.debug(`Created package snapshot image for doorbell ${this.getName()}.`);
  }

}

Object.assign(Doorbell.prototype, SmartDetectionMixin, ConnectionMonitorMixin, RtspUrlMixin);

module.exports = Doorbell;
