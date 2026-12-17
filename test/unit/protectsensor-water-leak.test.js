'use strict';

const { getWaterLeakSupport } = require('../../drivers/protectsensor/device');
const SensorDriver = require('../../drivers/protectsensor/driver');
const { createFakeSensorDevice, createFakeBootstrapDevice } = require('../mocks/fake-sensor-device');
const fixture = require('../fixtures/sensor-usl-environmental.json');

const sensorById = (id) => JSON.parse(JSON.stringify(fixture.sensors.find((s) => s.id === id)));
const deviceMessages = fixture.leakCycleMessages.filter((m) => m.socket === 'devices').map((m) => m.message.item);

// #80: water-leak status of the USL-Environmental sensor
describe('protectsensor water leak', () => {
  describe('getWaterLeakSupport', () => {
    test('USL-Environmental with internal contacts only', () => {
      expect(getWaterLeakSupport(sensorById('usl-env-internal'))).toEqual({ internal: true, external: false });
    });

    test('USL-Environmental with external probe enabled', () => {
      expect(getWaterLeakSupport(sensorById('usl-env-external'))).toEqual({ internal: true, external: true });
    });

    test('door sensor carries leak fields but has no leak support', () => {
      const sensor = sensorById('usl-entry');
      expect(sensor).toHaveProperty('leakDetectedAt', null);
      expect(getWaterLeakSupport(sensor)).toEqual({ internal: false, external: false });
    });

    test('falls back to leakSettings without featureFlags', () => {
      expect(getWaterLeakSupport({ leakSettings: { isInternalEnabled: true, isExternalEnabled: true } }))
        .toEqual({ internal: true, external: true });
    });

    test('falls back to the UP-Sense leak mount', () => {
      expect(getWaterLeakSupport({ mountType: 'leak' })).toEqual({ internal: true, external: false });
    });

    test('external probe needs a second channel when featureFlags are present', () => {
      const sensor = { featureFlags: { waterLeak: { channelCount: 1 } }, leakSettings: { isExternalEnabled: true } };
      expect(getWaterLeakSupport(sensor)).toEqual({ internal: true, external: false });
    });
  });

  describe('capabilities from bootstrap', () => {
    test.each([
      ['usl-env-internal', true, false],
      ['usl-env-external', true, true],
      ['usl-entry', false, false],
    ])('%s: alarm_water=%s, alarm_water_external=%s', async (id, hasInternal, hasExternal) => {
      const device = createFakeBootstrapDevice(sensorById(id));
      await device._createMissingCapabilities();
      expect(device.capabilities.has('alarm_water')).toBe(hasInternal);
      expect(device.capabilities.has('alarm_water_external')).toBe(hasExternal);
    });

    test('removes alarm_water_external once the probe is disabled in Protect', async () => {
      const sensor = sensorById('usl-env-external');
      sensor.leakSettings.isExternalEnabled = false;
      const device = createFakeBootstrapDevice(sensor);
      device.capabilities.add('alarm_water_external');
      await device._createMissingCapabilities();
      expect(device.capabilities.has('alarm_water_external')).toBe(false);
    });

    test.each([
      ['dry', null, false],
      ['leak', 1797540011030, true],
    ])('initial value: %s', async (_label, leakDetectedAt, expected) => {
      const sensor = sensorById('usl-env-internal');
      sensor.leakDetectedAt = leakDetectedAt;
      const device = createFakeBootstrapDevice(sensor);
      device.capabilities.add('alarm_water');
      await device._initSensorData();
      expect(device.capabilityValues.alarm_water).toBe(expected);
    });

    test('bootstrap without leak fields does not touch alarm_water', async () => {
      const sensor = sensorById('usl-env-internal');
      delete sensor.leakDetectedAt;
      const device = createFakeBootstrapDevice(sensor);
      device.capabilities.add('alarm_water');
      device.capabilityValues.alarm_water = true;
      await device._initSensorData();
      expect(device.capabilityValues.alarm_water).toBe(true);
    });
  });

  describe('websocket updates (real capture)', () => {
    test('leak start and end from the device-state websocket', async () => {
      const device = createFakeSensorDevice();
      device.capabilities.add('alarm_water');
      const [start, end] = deviceMessages;

      await device.onWaterLeakChange('alarm_water', start.leakDetectedAt);
      expect(device.capabilityValues.alarm_water).toBe(true);

      await device.onWaterLeakChange('alarm_water', end.leakDetectedAt);
      expect(device.capabilityValues.alarm_water).toBe(false);
    });

    test('a leak creates the capability lazily', async () => {
      const device = createFakeSensorDevice();
      await device.onWaterLeakChange('alarm_water', 1797540011030);
      expect(device.capabilities.has('alarm_water')).toBe(true);
      expect(device.capabilityValues.alarm_water).toBe(true);
    });

    test('a dry update does not create the capability', async () => {
      const device = createFakeSensorDevice();
      await device.onWaterLeakChange('alarm_water_external', null);
      expect(device.capabilities.has('alarm_water_external')).toBe(false);
    });

    test.each([
      ['leakDetectedAt', 'alarm_water'],
      ['externalLeakDetectedAt', 'alarm_water_external'],
    ])('driver routes %s to %s', (field, capability) => {
      const driver = Object.create(SensorDriver.prototype);
      driver.error = jest.fn();
      const sensor = {
        _events: {},
        onWaterLeakChange: jest.fn().mockResolvedValue(),
        refreshSensorData: jest.fn(),
      };

      driver.onParseWebsocketMessage(sensor, { id: 'usl-env-external', modelKey: 'sensor', [field]: 1797540011030 });
      expect(sensor.onWaterLeakChange).toHaveBeenCalledWith(capability, 1797540011030);
    });
  });
});
