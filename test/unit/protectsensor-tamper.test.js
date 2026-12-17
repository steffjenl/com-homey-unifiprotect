'use strict';

const SensorDriver = require('../../drivers/protectsensor/driver');
const { createFakeSensorDevice, createFakeBootstrapDevice } = require('../mocks/fake-sensor-device');

const tamperCycle = require('../fixtures/sensor-tamper-cycle.json').messages;

// Replays the real capture through the same handlers the websocket classes call.
async function replay(device, messages) {
  const driver = Object.create(SensorDriver.prototype);
  driver.error = jest.fn();
  device._events = {};
  device.refreshSensorData = jest.fn();
  for (const { socket, message } of messages) {
    if (socket === 'devices') {
      driver.onParseWebsocketMessage(device, message.item);
    } else if (message.item.type === 'sensorTamper' && message.type === 'add') {
      await device.onTamperDetected(message.item.start);
    }
  }
}

// #56: alarm_tamper was only ever set to true and never cleared.
// #80 testing: the sensorTamper event is momentary (end === start), so treating `end` as
// "cleared" switched the alarm off right after it went on. Clearing comes only via
// tamperingDetectedAt: null on the device-state websocket.
describe('protectsensor alarm_tamper', () => {
  test('tamper event sets alarm_tamper true', async () => {
    const device = createFakeSensorDevice();
    await device.onTamperDetected(1797542696948);
    expect(device.capabilityValues.alarm_tamper).toBe(true);
  });

  test('real capture: clear, then tamper again ends with alarm on', async () => {
    const device = createFakeSensorDevice();
    device.capabilities.add('alarm_tamper');
    device.capabilityValues.alarm_tamper = true;

    await replay(device, tamperCycle.slice(0, 1));
    expect(device.capabilityValues.alarm_tamper).toBe(false);

    await replay(device, tamperCycle.slice(1));
    expect(device.capabilityValues.alarm_tamper).toBe(true);
  });

  // Tamper cleared in Protect arrives only as a device-state update. Without handling it,
  // API-key-only setups kept alarm_tamper on forever (found while testing #80).
  test('device-state update clears alarm_tamper', () => {
    const device = createFakeSensorDevice();
    device.capabilities.add('alarm_tamper');
    device.onTamperStateChange(1797253353951);
    expect(device.capabilityValues.alarm_tamper).toBe(true);
    device.onTamperStateChange(null);
    expect(device.capabilityValues.alarm_tamper).toBe(false);
  });

  test('device-state update does not add alarm_tamper', () => {
    const device = createFakeSensorDevice();
    device.onTamperStateChange(null);
    expect(device.capabilities.has('alarm_tamper')).toBe(false);
  });

  test('driver routes tamperingDetectedAt to onTamperStateChange', () => {
    const driver = Object.create(SensorDriver.prototype);
    const sensor = { _events: {}, onTamperStateChange: jest.fn(), refreshSensorData: jest.fn() };
    driver.onParseWebsocketMessage(sensor, { id: 'sensor-1', modelKey: 'sensor', tamperingDetectedAt: null });
    expect(sensor.onTamperStateChange).toHaveBeenCalledWith(null);
  });

  test.each([
    ['tamperingDetectedAt null', null, false],
    ['tamperingDetectedAt set', 1779653018028, true],
  ])('bootstrap sync: %s', async (_label, tamperingDetectedAt, expected) => {
    const sensor = {
      id: 'sensor-1',
      isOpened: false,
      tamperingDetectedAt,
      stats: { light: { value: null }, humidity: { value: null }, temperature: { value: null } },
    };
    const device = createFakeBootstrapDevice(sensor);
    device.capabilities.add('alarm_tamper');

    await device._initSensorData();
    expect(device.capabilityValues.alarm_tamper).toBe(expected);
  });
});
