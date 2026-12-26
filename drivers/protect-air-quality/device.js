'use strict';

const Homey = require('homey');
const ConnectionMonitorMixin = require('../../library/ConnectionMonitorMixin');

// UP-AirQuality readings: sensor.airQuality (V1 bootstrap) / payload.airQuality (websocket
// update), keyed by metric name. See specs/unifi-protect-api-notes.md.
const METRIC_CAPABILITIES = {
  aqi: 'measure_aqi',
  co2: 'measure_co2',
  voc: 'measure_tvoc_index',
  tvoc: 'measure_tvoc',
  pm1p0: 'measure_pm1',
  pm2p5: 'measure_pm25',
  pm4p0: 'measure_pm4',
  pm10p0: 'measure_pm10',
  vape: 'measure_vape',
  temperature: 'measure_temperature',
  humidity: 'measure_humidity',
};

class AirQualityDevice extends Homey.Device {
  /**
     * onInit is called when the device is initialized.
     */
  async onInit() {
    this._startConnectionMonitoring('v2');
    await this.waitForBootstrap();
    this.homey.app.debug('[AirQualityDevice] Device has been initialized');
  }

  /**
     * onAdded is called when the user adds the device, called just after pairing.
     */
  async onAdded() {
    this.homey.app.debug('[AirQualityDevice] Device has been added');
  }

  /**
     * onDeleted is called when the user deleted the device.
     */
  async onDeleted() {
    this._stopConnectionMonitoring('v2');
    if (this._bootstrapTimer) {
      this.homey.clearTimeout(this._bootstrapTimer);
      this._bootstrapTimer = null;
    }
    this.homey.app.debug('[AirQualityDevice] Device has been deleted');
  }

  async waitForBootstrap() {
    const v1Ready = typeof this.homey.app.api.getLastUpdateId() !== 'undefined' && this.homey.app.api.getLastUpdateId() !== null;
    // The readings are only in the V1 bootstrap: with V1 credentials, wait for it even if V2 is ready.
    const v2Ready = this.homey.app.isV2Available() && !this.homey.settings.get('ufp:credentials');

    if (v1Ready || v2Ready) {
      await this.initDevice();
    } else {
      this._bootstrapTimer = this.homey.setTimeout(() => {
        this._bootstrapTimer = null;
        this.waitForBootstrap().catch((error) => this.error(error));
      }, 250);
    }
  }

  async initDevice() {
    await this._createMissingCapabilities();
    this._initAirQualityData();
  }

  async _createMissingCapabilities() {
    for (const capability of [...Object.values(METRIC_CAPABILITIES), 'alarm_vape']) {
      if (!this.hasCapability(capability)) {
        await this.addCapability(capability);
        this.homey.app.debug(`[AirQualityDevice] created capability ${capability} for ${this.getName()}`);
      }
    }
  }

  _initAirQualityData() {
    // Vape detection is event-only: start from "not detected" instead of an unknown value.
    if (typeof this.getCapabilityValue('alarm_vape') !== 'boolean') {
      this.setCapabilityValue('alarm_vape', false).catch((error) => this.error(error));
    }

    const bootstrapData = this.homey.app.api.getBootstrap();
    if (bootstrapData && bootstrapData.sensors) {
      const sensor = bootstrapData.sensors.find((item) => String(item.id) === String(this.getData().id));
      if (sensor) {
        this.onAirQualityChange(sensor.airQuality);
      }
    }
  }

  /**
     * Set the readings that are present. Each is { value, status }; value is null while the
     * sensor has nothing to report.
     */
  onAirQualityChange(airQuality) {
    if (!airQuality) {
      return;
    }

    for (const [metric, capability] of Object.entries(METRIC_CAPABILITIES)) {
      const reading = airQuality[metric];
      if (reading && typeof reading.value === 'number') {
        this.setCapabilityValue(capability, reading.value).catch((error) => this.error(error));
      }
    }
  }

  /**
     * A metric went in or out of its configured range (sensorExtremeValueEvent).
     */
  onExtremeValue(metric, value) {
    const numericValue = parseFloat(value);
    if (!Number.isNaN(numericValue)) {
      this.onAirQualityChange({ [metric]: { value: numericValue } });
    }
  }

  /**
     * Vape detected/cleared (sensorVapeEvent).
     */
  onVapeDetected(eventType, start, end) {
    if (eventType === 'add') {
      this.homey.app.debug(`[AirQualityDevice] vape detected on ${this.getName()}`);
      this.setCapabilityValue('alarm_vape', true).catch((error) => this.error(error));
    } else if (eventType === 'update' && end) {
      this.setCapabilityValue('alarm_vape', false).catch((error) => this.error(error));
    }
  }

  isVapeDetected() {
    return this.getCapabilityValue('alarm_vape') === true;
  }
}

Object.assign(AirQualityDevice.prototype, ConnectionMonitorMixin);

module.exports = AirQualityDevice;
