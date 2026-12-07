'use strict';

const DoorbellDevice = require('../../drivers/protectdoorbell/device');
const CameraDevice = require('../../drivers/protectcamera/device');
const { resolveCloudUser } = require('../../library/cloud-user');

// Regression: issue #78. After a UniFi OS update the V1 API stopped working. The V1 user lookup
// threw, was swallowed and the fingerprint/NFC flow triggers never fired (only the timestamp did).

const makeDevice = (Klass, getCloudUserById) => {
  const trigger = jest.fn(() => Promise.resolve());
  const device = Object.create(Klass.prototype);
  device.homey = {
    app: {
      debug: jest.fn(),
      ignoreEventsNfcFingerprint: 0,
      api: { getCloudUserById },
      _fingerPrintIdentifiedTrigger: { trigger },
      _fingerPrintUnknownTrigger: { trigger: jest.fn(() => Promise.resolve()) },
      _nfcCardScannedTrigger: { trigger },
      _nfcUnknownCardScannedTrigger: { trigger: jest.fn(() => Promise.resolve()) },
    },
  };
  device.driver = {
    _deviceFingerprintIdentifiedTrigger: { trigger: jest.fn(() => Promise.resolve()) },
    _deviceNFCCardScannedTrigger: { trigger: jest.fn(() => Promise.resolve()) },
  };
  device.error = jest.fn();
  device.getName = () => 'Doorbell';
  device.getCapabilityValue = () => 0;
  device.setCapabilityValue = jest.fn(() => Promise.resolve());
  return { device, trigger };
};

const fingerprintPayload = { type: 'fingerprintIdentified', start: 1000, metadata: { fingerprint: { ulpId: 'ulp-1' } } };
const nfcPayload = { type: 'nfcCardScanned', start: 1000, metadata: { nfc: { ulpId: 'ulp-1', nfcId: 'card-1' } } };

describe.each([['doorbell', DoorbellDevice], ['camera', CameraDevice]])('%s fingerprint/NFC user lookup', (name, Klass) => {
  test('fingerprint trigger still fires when the V1 lookup rejects', async () => {
    const { device, trigger } = makeDevice(Klass, jest.fn().mockRejectedValue(new Error('401')));
    await expect(device.onFingerprintIdentified(fingerprintPayload)).resolves.toBe(true);
    expect(trigger).toHaveBeenCalledWith(expect.objectContaining({ ufp_fingerprint_identified_user_unique_id: 'ulp-1' }));
    expect(device.error).toHaveBeenCalled();
  });

  test('nfc trigger still fires when the V1 lookup rejects', async () => {
    const { device, trigger } = makeDevice(Klass, jest.fn().mockRejectedValue(new Error('401')));
    await expect(device.onNFCCardScanned(nfcPayload)).resolves.toBe(true);
    expect(trigger).toHaveBeenCalledWith(expect.objectContaining({ ufp_nfc_card_scanned_user_unique_id: 'ulp-1' }));
  });

  test('user details are used when the lookup succeeds', async () => {
    const user = {
      unique_id: 'ulp-1', email: 'a@b.c', username: 'u', first_name: 'A', last_name: 'B',
    };
    const { device, trigger } = makeDevice(Klass, jest.fn().mockResolvedValue(user));
    await device.onFingerprintIdentified(fingerprintPayload);
    expect(trigger).toHaveBeenCalledWith(expect.objectContaining({ ufp_fingerprint_identified_person: 'a@b.c' }));
  });
});

describe('resolveCloudUser', () => {
  test('returns null when the V1 api is missing', async () => {
    const owner = { homey: { app: { debug: jest.fn(), api: null } }, error: jest.fn() };
    await expect(resolveCloudUser(owner, 'x')).resolves.toBeNull();
  });
});
