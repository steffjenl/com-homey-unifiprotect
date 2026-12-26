'use strict';

const AirQualityDevice = require('../../drivers/protect-air-quality/device');
const AirQualityDriver = require('../../drivers/protect-air-quality/driver');
const compose = require('../../drivers/protect-air-quality/driver.compose.json');
const flow = require('../../drivers/protect-air-quality/driver.flow.compose.json');
const UfvConstants = require('../../library/constants');
const EventsWebSocket = require('../../library/protect-api-v2/web-socket-events');
const DevicesWebSocket = require('../../library/protect-api-v2/web-socket-devices');
const { createWebSocketHarness } = require('../mocks/fake-v2-websocket');
const { createListeningWs } = require('../mocks/fake-v1-websocket');
const fixture = require('../fixtures/bootstrap-sensor-airquality.json');

function createDevice({ bootstrap = { sensors: [fixture] }, credentials = { username: 'x' }, v2 = true } = {}) {
  const device = Object.create(AirQualityDevice.prototype);
  device.capabilities = new Set(compose.capabilities);
  device.values = {};
  device.bootstrap = bootstrap;
  device.hasCapability = (id) => device.capabilities.has(id);
  device.addCapability = async (id) => device.capabilities.add(id);
  device.getCapabilityValue = (id) => (id in device.values ? device.values[id] : null);
  device.setCapabilityValue = async (id, value) => {
    if (!device.capabilities.has(id)) throw new Error(`Invalid Capability: ${id}`);
    device.values[id] = value;
  };
  device.getName = () => 'Air';
  device.getData = () => ({ id: fixture.id });
  device.error = jest.fn();
  device.homey = {
    app: {
      debug: () => {},
      isV2Available: () => v2,
      api: {
        getBootstrap: () => device.bootstrap,
        getLastUpdateId: () => (device.bootstrap ? 'u1' : null),
      },
    },
    settings: { get: (key) => (key === 'ufp:credentials' ? credentials : null) },
    setTimeout: jest.fn(() => 1),
    clearTimeout: jest.fn(),
  };
  return device;
}

const ALL_VALUES = {
  measure_aqi: 0,
  measure_co2: 494,
  measure_tvoc_index: 74,
  measure_tvoc: 11.6,
  measure_pm1: 0,
  measure_pm25: 0,
  measure_pm4: 0,
  measure_pm10: 0,
  measure_vape: 0,
  measure_temperature: 28.07,
  measure_humidity: 40.2,
  alarm_vape: false,
};

describe('protect-air-quality device', () => {
  test('sets every declared capability from the bootstrap', async () => {
    const device = createDevice();
    await device.waitForBootstrap();
    expect(device.values).toEqual(ALL_VALUES);
    expect(Object.keys(device.values).sort()).toEqual([...compose.capabilities].sort());
    expect(device.homey.setTimeout).not.toHaveBeenCalled();
    expect(device.error).not.toHaveBeenCalled();
  });

  test('with V1 credentials it waits for the bootstrap, even when V2 is ready first', async () => {
    const device = createDevice({ bootstrap: null });
    await device.waitForBootstrap();
    expect(device.values).toEqual({});
    expect(device.homey.setTimeout).toHaveBeenCalledWith(expect.any(Function), 250);

    device.bootstrap = { sensors: [fixture] };
    device.homey.setTimeout.mock.calls[0][0]();
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
    expect(device.values).toEqual(ALL_VALUES);
    expect(device.homey.setTimeout).toHaveBeenCalledTimes(1);
  });

  test('a V2-only setup starts without a bootstrap and does not keep polling', async () => {
    const device = createDevice({ bootstrap: null, credentials: null });
    await device.waitForBootstrap();
    expect(device.values).toEqual({ alarm_vape: false });
    expect(device.homey.setTimeout).not.toHaveBeenCalled();
  });

  test('deleting the device stops the polling', async () => {
    const device = createDevice({ bootstrap: null });
    await device.waitForBootstrap();
    await device.onDeleted();
    expect(device.homey.clearTimeout).toHaveBeenCalledWith(1);
  });

  test('null and missing readings keep the last value', () => {
    const device = createDevice();
    device.onAirQualityChange({ co2: { value: 550 }, vape: { value: 12 } });
    device.onAirQualityChange({ co2: { value: null }, vape: null });
    device.onAirQualityChange(null);
    expect(device.values).toEqual({ measure_co2: 550, measure_vape: 12 });
  });

  test('extreme values update their metric; unknown metrics are ignored', () => {
    const device = createDevice();
    device.onExtremeValue('vape', '42');
    device.onExtremeValue('nox', '1');
    device.onExtremeValue('co2', null);
    expect(device.values).toEqual({ measure_vape: 42 });
  });

  test('vape alarm turns on, survives a restart of initDevice and clears on end', async () => {
    const device = createDevice();
    device.onVapeDetected('add', 1, null);
    await device.initDevice();
    expect(device.values.alarm_vape).toBe(true);
    device.onVapeDetected('update', 1, null);
    expect(device.values.alarm_vape).toBe(true);
    device.onVapeDetected('update', 1, 2);
    expect(device.values.alarm_vape).toBe(false);
  });
});

describe('protect-air-quality driver', () => {
  const plain = { id: 'p1', name: 'Door', type: 'UP-Sense' };

  function createDriver({
    v1 = true, v2 = false, v1Sensors = async () => [fixture, plain], v2Sensors = async () => [fixture],
  } = {}) {
    const driver = Object.create(AirQualityDriver.prototype);
    driver.homey = {
      app: {
        debug: () => {},
        isV1Available: () => v1,
        isV2Available: () => v2,
        api: { getSensors: v1Sensors },
        apiV2: { getSensors: v2Sensors },
      },
    };
    return driver;
  }

  const paired = [{ data: { id: fixture.id }, name: fixture.name }];

  test.each([
    ['V1', {}],
    ['V2 only', { v1: false, v2: true }],
    ['V1 failing, V2 available', { v2: true, v1Sensors: async () => Promise.reject(new Error('x')) }],
  ])('pairing lists only air quality sensors (%s)', async (_label, options) => {
    const handlers = {};
    createDriver(options).onPair({
      setHandler: (name, fn) => {
        handlers[name] = fn;
      },
    });
    expect(await handlers.list_devices()).toEqual(paired);
    expect(handlers.validate).toBeDefined();
  });

  test.each([[true, true], [false, false], [null, false]])('vape condition: %s -> %s', (value, expected) => {
    const device = createDevice();
    device.values.alarm_vape = value;
    expect(flow.conditions[0].id).toBe(UfvConstants.CONDITION_VAPE_DETECTED);
    expect(device.isVapeDetected()).toBe(expected);
  });

  test('ignores devices that are not initialized yet', () => {
    const device = { onAirQualityChange: jest.fn() };
    createDriver().onParseWebsocketMessage(device, { airQuality: {} });
    expect(device.onAirQualityChange).not.toHaveBeenCalled();
  });

  test('dispatches air quality readings', () => {
    const device = { _events: {}, onAirQualityChange: jest.fn() };
    createDriver().onParseWebsocketMessage(device, { airQuality: { co2: { value: 1 } }, nvrMac: 'x' });
    expect(device.onAirQualityChange).toHaveBeenCalledWith({ co2: { value: 1 } });
  });

  test('ignores updates without air quality readings', () => {
    const device = { _events: {}, onAirQualityChange: jest.fn() };
    createDriver().onParseWebsocketMessage(device, { name: 'renamed' });
    expect(device.onAirQualityChange).not.toHaveBeenCalled();
  });
});

describe('air quality routing next to protectsensor', () => {
  const update = { airQuality: { co2: { value: 1 } } };
  const extreme = {
    type: 'sensorExtremeValues',
    device: 's1',
    metadata: { sensorType: { text: 'co2' }, sensorValue: { text: '900' }, status: { text: 'high' } },
  };
  const vape = { type: 'sensorVape', device: 's1', start: 1 };

  const createTarget = (device) => ({ getUnifiDeviceById: () => device, onParseWebsocketMessage: jest.fn() });
  const createHandlers = () => ({ onVapeDetected: jest.fn(), onExtremeValue: jest.fn() });
  const cameras = { protectcamera: createTarget(false), protectdoorbell: createTarget(false) };

  // Sends all sensor messages over V1 and V2 with the given drivers.
  function sendAll(drivers) {
    const all = { ...cameras, ...drivers };
    const v1 = createListeningWs({ drivers: all });
    v1.send({ action: 'update', modelKey: 'sensor', id: 's1' }, update);
    v1.send({ action: 'add', modelKey: 'event', id: 'e1' }, vape);
    v1.send({ action: 'add', modelKey: 'event', id: 'e2' }, extreme);
    createWebSocketHarness(DevicesWebSocket, all).emit({ type: 'update', item: { id: 's1', modelKey: 'sensor', ...update } });
    const events = createWebSocketHarness(EventsWebSocket, all);
    events.emit({ type: 'add', item: { id: 'e1', ...vape } });
    events.emit({ type: 'add', item: { id: 'e2', ...extreme } });
  }

  test('all messages reach the air quality device', () => {
    const device = createHandlers();
    const driver = createTarget(device);
    sendAll({ protectsensor: createTarget(false), 'protect-air-quality': driver });
    expect(driver.onParseWebsocketMessage).toHaveBeenCalledTimes(2);
    expect(device.onVapeDetected.mock.calls).toEqual([['add', 1, null], ['add', 1, null]]);
    expect(device.onExtremeValue.mock.calls).toEqual([['co2', '900'], ['co2', '900']]);
  });

  test('protectsensor gets the same calls with, without and with a failing air quality driver', () => {
    const failing = () => {
      throw new Error('boom');
    };
    const variants = [
      {},
      { 'protect-air-quality': createTarget(createHandlers()) },
      { 'protect-air-quality': { getUnifiDeviceById: failing } },
    ];
    const calls = variants.map((extra) => {
      const sensor = createHandlers();
      const driver = createTarget(sensor);
      sendAll({ protectsensor: driver, ...extra });
      return [driver.onParseWebsocketMessage.mock.calls.map(([, payload]) => payload), sensor.onVapeDetected.mock.calls, sensor.onExtremeValue.mock.calls];
    });
    expect(calls[0].map((list) => list.length)).toEqual([2, 2, 2]);
    expect(calls[1]).toEqual(calls[0]);
    expect(calls[2]).toEqual(calls[0]);
  });
});
