'use strict';

const Homey = require('homey');
const ConnectionMonitorMixin = require('../../library/ConnectionMonitorMixin');

class Chime extends Homey.Device {
  /**
   * onInit is called when the device is initialized.
   */
  async onInit() {
    this._startConnectionMonitoring('v2');
    await this.waitForBootstrap();
    this.homey.app.debug('UnifiChime Device has been initialized');
  }

  /**
   * onAdded is called when the user adds the device, called just after pairing.
   */
  async onAdded() {
    this.homey.app.debug('UnifiChime Device has been added');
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
    this.homey.app.debug('UnifiChime Device settings where changed');
  }

  /**
   * onRenamed is called when the user updates the device's name.
   * This method can be used this to synchronise the name to the device.
   * @param {string} name The new name
   */
  async onRenamed(name) {
    this.homey.app.debug('UnifiChime Device was renamed');
  }

  /**
   * onDeleted is called when the user deleted the device.
   */
  async onDeleted() {
    this.homey.app.debug('UnifiChime Device has been deleted');
  }

  async initChime() {
    this.registerCapabilityListener('onoff', (value) => {
      return this.homey.app.api.setChimeVolume(this.getData(), (value === true ? this.getCapabilityValue('volume_set') : 0));
    });

    this.registerCapabilityListener('volume_set', (value) => {
      return this.homey.app.api.setChimeVolume(this.getData(), value);
    });

    await this._createMissingCapabilities();
    await this._initChimeData();
  }

  async waitForBootstrap() {
    const v1Ready = typeof this.homey.app.api.getLastUpdateId() !== 'undefined' && this.homey.app.api.getLastUpdateId() !== null;
    const v2Ready = this.homey.app.isV2Available();

    if (v1Ready || v2Ready) {
      await this.initChime();
    } else {
      this.homey.setTimeout(() => {
        this.waitForBootstrap().catch(this.error);
      }, 250);
    }
  }

  async _createMissingCapabilities() {
    if (this.getClass() !== 'sensor') {
      this.homey.app.debug(`changed class to sensor for ${this.getName()}`);
      await this.setClass('sensor');
    }
  }

  async _initChimeData() {
    const bootstrapData = this.homey.app.api.getBootstrap();
    if (bootstrapData) {
      bootstrapData.chimes.forEach((chime) => {
        if (chime.id === this.getData().id) {
          if (this.hasCapability('onoff')) {
            this.setCapabilityValue('onoff', (chime.volume > 0)).catch(this.error);
          }
          if (this.hasCapability('volume_set')) {
            this.setCapabilityValue('volume_set', chime.volume / 100).catch(this.error);
          }
        }
      });
    }
  }

  onIsChimeOn(volume) {
    if (this.hasCapability('onoff')) {
      this.setCapabilityValue('onoff', (volume > 0)).catch(this.error);
    }
    if (this.hasCapability('volume_set')) {
      this.setCapabilityValue('volume_set', volume / 100).catch(this.error);
    }
  }
}

Object.assign(Chime.prototype, ConnectionMonitorMixin);

module.exports = Chime;
