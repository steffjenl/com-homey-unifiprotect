'use strict';

const AppAccess = require('../../library/app-access');
const AccessWebSocket = require('../../library/access-api-v2/web-socket');

const logSource = (overrides = {}) => ({
  actor: { id: 'user-1', type: 'user', display_name: 'John Doe' },
  authentication: { credential_provider: 'FACE' },
  event: { type: 'access.door.unlock', result: 'ACCESS' },
  target: [
    { type: 'UA-Hub-Door-Mini', id: 'hub-1', display_name: 'Hub' },
    { type: 'device_config', id: 'door_entry_method', display_name: 'entry' },
    { type: 'door', id: 'door-1', display_name: 'Front door' },
  ],
  ...overrides,
});

const setup = () => {
  const trigger = jest.fn(() => Promise.resolve());
  const homey = {
    app: {
      debug: jest.fn(),
      ignoreEventsNfcFingerprint: 5,
      _doorAccessTrigger: { trigger },
      accessApi: {
        getUser: jest.fn(async () => ({ first_name: 'John', last_name: 'Doe', user_email: 'john@example.com' })),
        getHubs: jest.fn(async () => []),
      },
      api: {
        getCloudUserById: jest.fn(async () => ({
          unique_id: 'user-1', email: 'john@example.com', first_name: 'John', last_name: 'Doe',
        })),
      },
    },
    drivers: { getDriver: jest.fn(() => ({ getUnifiDeviceById: () => false })) },
  };
  const appAccess = new AppAccess();
  appAccess.homey = homey;
  appAccess.error = jest.fn();
  appAccess._doorAccessClaims = new Map();
  homey.app.appAccess = appAccess;
  return { appAccess, homey, trigger };
};

const v1Payload = {
  type: 'doorAccess',
  metadata: { uniqueId: 'user-1', direction: 'entry', doorName: 'Front door' },
};

const flush = () => new Promise((resolve) => {
  setImmediate(resolve);
});

describe('ufp_door_access from access.logs.add', () => {
  afterEach(() => jest.restoreAllMocks());

  test('a face unlock fires without any paired hub or door device', async () => {
    const { homey, trigger } = setup();
    const websocket = new AccessWebSocket();
    websocket.homey = homey;

    await websocket._dispatchAccessLogEvent({ event: 'access.logs.add', event_object_id: 'aabbcc', data: { _source: logSource() } });
    await flush();

    expect(trigger).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveBeenCalledWith({
      ufp_door_access_person: 'john@example.com',
      ufp_door_access_first_name: 'John',
      ufp_door_access_last_name: 'Doe',
      ufp_door_access_user_unique_id: 'user-1',
      ufp_door_access_direction: 'entry',
      ufp_door_access_door_name: 'Front door',
    });
  });

  test.each([
    ['blocked access', { event: { type: 'access.door.unlock', result: 'BLOCKED' } }],
    ['another event type', { event: { type: 'access.doorbell', result: 'ACCESS' } }],
    ['no actor id', { actor: { type: 'user', display_name: 'N/A' } }],
    ['non-user actor', { actor: { id: 'x', type: 'api' } }],
  ])('does not fire for %s', async (name, overrides) => {
    const { appAccess, trigger } = setup();
    expect(await appAccess.onAccessLogDoorAccess(logSource(overrides))).toBe(false);
    expect(trigger).not.toHaveBeenCalled();
  });

  test('still fires with the display name when the user lookup fails', async () => {
    const { appAccess, homey, trigger } = setup();
    homey.app.accessApi.getUser.mockRejectedValue(new Error('403'));

    await appAccess.onAccessLogDoorAccess(logSource());

    expect(trigger).toHaveBeenCalledWith(expect.objectContaining({
      ufp_door_access_person: 'John Doe',
      ufp_door_access_first_name: '',
      ufp_door_access_user_unique_id: 'user-1',
    }));
  });

  test('V1 and Access reporting the same access fire once, again after the ignore window', async () => {
    const { appAccess, trigger } = setup();
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000000);

    appAccess.onDoorAccess(v1Payload);
    await appAccess.onAccessLogDoorAccess(logSource());
    await flush();
    expect(trigger).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1005000);
    await appAccess.onAccessLogDoorAccess(logSource());
    expect(trigger).toHaveBeenCalledTimes(2);
  });

  test('a failing V1 user lookup does not swallow the Access trigger', async () => {
    const { appAccess, homey, trigger } = setup();
    homey.app.api.getCloudUserById.mockRejectedValue(new Error('401'));

    appAccess.onDoorAccess(v1Payload);
    await appAccess.onAccessLogDoorAccess(logSource());

    expect(trigger).toHaveBeenCalledTimes(1);
  });
});
