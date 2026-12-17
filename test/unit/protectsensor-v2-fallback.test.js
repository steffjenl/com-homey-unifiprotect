'use strict';

const { createFakeSensorDevice } = require('../mocks/fake-sensor-device');
const fixture = require('../fixtures/sensor-usl-environmental.json');

const clone = (value) => JSON.parse(JSON.stringify(value));

// Capabilities that a sensor gets at pairing (driver.compose.json) and that the
// USL-Environmental does not have.
const PAIRING_LEFTOVERS = ['alarm_motion', 'last_motion_at', 'last_motion_date', 'last_motion_time',
  'alarm_smoke', 'alarm_co', 'alarm_glassbreak'];

// API-key-only setup: no v1 bootstrap, sensor data comes from GET sensors (v2).
function createV2OnlyDevice(sensorId, { sensors = clone(fixture.sensors), getSensors } = {}) {
  const device = createFakeSensorDevice();
  device.getData = () => ({ id: sensorId });
  device.getClass = () => 'sensor';
  device.setClass = async () => {};
  device.registerCapabilityListener = () => {};
  device.homey.app.api = { getBootstrap: () => null };
  device.homey.app.isV2Available = () => true;
  device.homey.app.apiV2 = { getSensors: getSensors || jest.fn().mockResolvedValue(sensors) };
  return device;
}

describe('protectsensor without v1 login (v2 fallback)', () => {
  test('initSensor syncs capabilities and values from GET sensors', async () => {
    const device = createV2OnlyDevice('usl-env-external');
    PAIRING_LEFTOVERS.forEach((capability) => device.capabilities.add(capability));

    await device.initSensor();

    PAIRING_LEFTOVERS.forEach((capability) => expect(device.capabilities.has(capability)).toBe(false));
    expect(device.capabilities.has('alarm_water')).toBe(true);
    expect(device.capabilities.has('alarm_water_external')).toBe(true);
    expect(device.capabilityValues).toMatchObject({
      measure_temperature: 21.62,
      measure_humidity: 42,
      measure_luminance: 0,
      measure_battery: 100,
      alarm_water: false,
      alarm_water_external: false,
    });
  });

  test('door sensor: empty stats.light does not create measure_luminance', async () => {
    const device = createV2OnlyDevice('usl-entry');
    device.capabilities.add('measure_luminance');

    await device.initSensor();

    expect(device.capabilities.has('measure_luminance')).toBe(false);
    expect(device.capabilities.has('alarm_contact')).toBe(true);
  });

  test('without featureFlags the light stat alone still decides', async () => {
    const sensors = clone(fixture.sensors);
    sensors.forEach((sensor) => delete sensor.featureFlags);
    const device = createV2OnlyDevice('usl-entry', { sensors });

    await device.initSensor();

    expect(device.capabilities.has('measure_luminance')).toBe(true);
  });

  test('fetches the sensor list only once per init', async () => {
    const device = createV2OnlyDevice('usl-env-internal');
    await device.initSensor();
    expect(device.homey.app.apiV2.getSensors).toHaveBeenCalledTimes(1);
  });

  test('matches ids as strings', async () => {
    const sensors = clone(fixture.sensors);
    sensors[0].id = 42;
    const device = createV2OnlyDevice('42', { sensors });
    expect(await device._getSensorData()).toBe(sensors[0]);
  });

  test('prefers the v1 bootstrap when it holds the sensor', async () => {
    const device = createV2OnlyDevice('usl-env-internal');
    const v1Sensor = clone(fixture.sensors[1]);
    device.homey.app.api = { getBootstrap: () => ({ sensors: [v1Sensor] }) };

    expect(await device._getSensorData()).toBe(v1Sensor);
    expect(device.homey.app.apiV2.getSensors).not.toHaveBeenCalled();
  });

  test('a failing v2 call leaves the device untouched', async () => {
    const device = createV2OnlyDevice('usl-env-internal', {
      getSensors: jest.fn().mockRejectedValue(new Error('HTTP 500')),
    });
    device.capabilities.add('alarm_smoke');

    await device.initSensor();

    expect(device.capabilities.has('alarm_smoke')).toBe(true);
    expect(device.capabilityValues).toEqual({});
  });

  test('no v1 and no v2 connection: nothing to sync', async () => {
    const device = createV2OnlyDevice('usl-env-internal');
    device.homey.app.isV2Available = () => false;
    expect(await device._getSensorData()).toBeNull();
  });
});
