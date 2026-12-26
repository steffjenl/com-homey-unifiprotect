'use strict';

module.exports.PLATFORM_UVC_NVR = 'UniFi Video';
module.exports.PLATFORM_UVC_G3 = 'UVC G3';
module.exports.PLATFORM_UVC_G3_DOME = 'UVC G3 Dome';
module.exports.PLATFORM_UVC_G3_FLEX = 'UVC G3 Flex';
module.exports.PLATFORM_UVC_G3_MICRO = 'UVC G3 Micro';
module.exports.PLATFORM_UVC_G3_PRO = 'UVC G3 Pro';
module.exports.PLATFORM_UVC_G4_PRO = 'UVC G4 Pro';
module.exports.PLATFORM_UVC_G4_BULLET = 'UVC G4 Bullet';
module.exports.PLATFORM_UVC_G4_DOORBELL = 'UVC G4 Doorbell';

module.exports.DEVICE_ANY = 'ufv_device_any';
module.exports.DEVICE_NVR = 'ufv_device_nvr';
module.exports.DEVICE_CAMERA = 'ufv_device_camera';

module.exports.ACTION_TAKE_SNAPSHOT = 'ufv_take_snapshot';
module.exports.ACTION_SET_RECORDING_MODE = 'ufv_set_recording_mode';
module.exports.ACTION_TAKE_SNAPSHOT_V2 = 'ufv_take_snapshot_v2';
module.exports.ACTION_TAKE_PACKAGE_SNAPSHOT = 'ufv_take_package_snapshot';
module.exports.ACTION_SET_RECORDING_MODE_V2 = 'ufv_set_recording_mode_v2';
module.exports.ACTION_SET_CHIME_ONOFF = 'ufv_set_chime_turnonoff';
module.exports.ACTION_SET_NIGHT_VISION_MODE = 'ufv_set_nightvision_mode';
module.exports.ACTION_SET_LCD_MESSAGE = 'ufv_set_lcd_message';
module.exports.ACTION_SET_CAMERA_STATUS_LED = 'ufv_set_camera_status_led';
module.exports.ACTION_SET_DOORBELL_STATUS_LED = 'ufv_set_doorbell_status_led';
module.exports.ACTION_SET_DOORBELL_STATUS_SOUND = 'ufv_set_doorbell_status_sound';
module.exports.ACTION_SET_DEVICE_CAMERA_STATUS_LED = 'ufv_set_device_camera_status_led';
module.exports.ACTION_SET_DEVICE_DOORBELL_STATUS_LED = 'ufv_set_device_doorbell_status_led';
module.exports.ACTION_SET_DEVICE_DOORBELL_STATUS_SOUND = 'ufv_set_device_doorbell_status_sound';
module.exports.ACTION_SET_DEVICE_CAMERA_BLACKOUT = 'ufv_set_device_camera_blackout';
module.exports.ACTION_SET_DEVICE_DOORBELL_BLACKOUT = 'ufv_set_device_doorbell_blackout';
module.exports.ACTION_SET_DEVICE_PATROL_STOP = 'ufv_set_device_camera_patrol_stop';
module.exports.ACTION_SET_DEVICE_PATROL_START = 'ufv_set_device_camera_patrol_start';
module.exports.ACTION_SET_DEVICE_PTZ_HOME = 'ufv_set_device_camera_ptz_home';
module.exports.ACTION_SET_DEVICE_PTZ_PRESET = 'ufv_set_device_camera_ptz_preset';
module.exports.ACTION_SET_DEVICE_SET_COLOR_NIGHT_VISION = 'ufv_set_device_camera_set_color_night_vision';
module.exports.ACTION_SET_DEVICE_SET_AUTO_TRACKING = 'ufv_set_device_camera_set_auto_tracking';
module.exports.ACTION_SET_DEVICE_CAMERA_FACE_DETECTION = 'ufv_set_device_camera_face_detection';
module.exports.ACTION_SET_DEVICE_DOORBELL_FACE_DETECTION = 'ufv_set_device_doorbell_face_detection';
module.exports.ACTION_GET_DEVICE_DOORBELL_CAMERA_IMAGE = 'ufp_get_device_doorbell_camera_image';
module.exports.ACTION_SET_DEVICE_TEST_RINGTONE = 'ufv_set_device_doorbell_test_ringtone';
module.exports.ACTION_SET_DEVICE_TEST_SIREN = 'ufv_set_device_doorbell_test_siren';
module.exports.ACTION_SET_DEVICE_TEST_CHIME_TONE = 'ufv_set_device_chime_test_tone';
module.exports.ACTION_SET_DEVICE_DOORBELL_RING_VOLUME = 'ufp_set_device_doorbell_ring_volume';
module.exports.ACTION_SET_DEVICE_DOORBELL_SPEAKER_VOLUME = 'ufp_set_device_doorbell_speaker_volume';
module.exports.ACTION_SET_DEVICE_DOORBELL_CHIME_VOLUME = 'ufp_set_device_doorbell_chime_volume';
module.exports.ACTION_PULSE_DEVICE_RELAY = 'ufp_pulse_device_relay';
module.exports.ACTION_START_DEVICE_SIREN = 'ufp_start_device_siren';
module.exports.ACTION_STOP_DEVICE_SIREN = 'ufp_stop_device_siren';
module.exports.ACTION_ARM_NVR_ALARM = 'ufp_nvr_alarm_arm';
module.exports.ACTION_DISARM_NVR_ALARM = 'ufp_nvr_alarm_disarm';
module.exports.CONDITION_DEVICE_RELAY_IS_OPEN = 'ufp_device_relay_is_open';
module.exports.CONDITION_DEVICE_RELAY_IS_CLOSED = 'ufp_device_relay_is_closed';
module.exports.CONDITION_DEVICE_GARAGE_IS_OPEN = 'ufp_device_garage_is_open';
module.exports.CONDITION_DEVICE_GARAGE_IS_CLOSED = 'ufp_device_garage_is_closed';
module.exports.CONDITION_FOB_BUTTON_IS = 'ufp_fob_button_is';
module.exports.CONDITION_FOB_PRESS_TYPE_IS = 'ufp_fob_press_type_is';
module.exports.CONDITION_VAPE_DETECTED = 'ufp_vape_detected';
module.exports.DEVICE_TYPE_AIR_QUALITY = 'UP-AirQuality';

module.exports.EVENT_CONNECTION_KEEPALIVE = 'ufv_event_connection_keepalive';
module.exports.EVENT_CONNECTION_ERROR = 'ufv_event_connection_error';
module.exports.EVENT_CONNECTION_CLOSED = 'ufv_event_connection_closed';

module.exports.EVENT_NVR_CAMERA = 'ufv_event_nvr_camera';
module.exports.EVENT_NVR_HEALTH = 'ufv_event_nvr_health';
module.exports.EVENT_NVR_MOTION = 'ufv_event_nvr_motion';
module.exports.EVENT_NVR_RECORDING = 'ufv_event_nvr_recording';
module.exports.EVENT_NVR_SERVER = 'ufv_event_nvr_server';
module.exports.EVENT_NVR_OTHER = 'ufv_event_nvr_other';

module.exports.EVENT_PAIR_API_HOST = 'ufv_pair_apihost';
module.exports.EVENT_PAIR_API_KEY = 'ufv_pair_apikey';
module.exports.EVENT_SNAPSHOT_CREATED = 'ufv_snapshot_created';
module.exports.EVENT_PACKAGE_SNAPSHOT_CREATED = 'ufv_package_snapshot_created';
module.exports.EVENT_CONNECTION_CHANGED = 'ufp_connection_changed';
module.exports.EVENT_DOORBELL_RINGING = 'ufp_doorbell_ringing';
module.exports.EVENT_SMART_DETECTION = 'ufp_smart_detection';
module.exports.EVENT_SMART_DETECTION_PERSON = 'ufp_smart_detection_person';
module.exports.EVENT_SMART_DETECTION_VEHICLE = 'ufp_smart_detection_vehicle';
module.exports.EVENT_SMART_DETECTION_ANIMAL = 'ufp_smart_detection_animal';
module.exports.EVENT_SMART_DETECTION_PACKAGE = 'ufp_smart_detection_package';
module.exports.EVENT_SMART_DETECTION_LICENSEPLATE = 'ufp_smart_detection_licenseplate';
module.exports.EVENT_SMART_DETECTION_FACE = 'ufp_smart_detection_face';
module.exports.EVENT_SMART_DETECTION_ENDED = 'ufp_smart_detection_ended';
module.exports.EVENT_AUDIO_DETECTION = 'ufp_audio_detection';
module.exports.EVENT_DEVICE_DOORBELL_PRESET = 'ufp_device_doorbell_ringing';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION = 'ufp_device_camera_smart_detection';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION_PERSON = 'ufp_device_camera_smart_detection_person';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION_VEHICLE = 'ufp_device_camera_smart_detection_vehicle';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION_ANIMAL = 'ufp_device_camera_smart_detection_animal';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION_PACKAGE = 'ufp_device_camera_smart_detection_package';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION_LICENSEPLATE = 'ufp_device_camera_smart_detection_licenseplate';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION_FACE = 'ufp_device_camera_smart_detection_face';
module.exports.EVENT_DEVICE_CAMERA_SMART_DETECTION_ENDED = 'ufp_device_camera_smart_detection_ended';
module.exports.EVENT_DEVICE_CAMERA_AUDIO_DETECTION = 'ufp_device_camera_audio_detection';
module.exports.EVENT_DEVICE_DOORBELL_AUDIO_DETECTION = 'ufp_device_doorbell_audio_detection';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION = 'ufp_device_doorbell_smart_detection';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION_PERSON = 'ufp_device_doorbell_smart_detection_person';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION_VEHICLE = 'ufp_device_doorbell_smart_detection_vehicle';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION_ANIMAL = 'ufp_device_doorbell_smart_detection_animal';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION_PACKAGE = 'ufp_device_doorbell_smart_detection_package';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION_LICENSEPLATE = 'ufp_device_doorbell_smart_detection_licenseplate';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION_FACE = 'ufp_device_doorbell_smart_detection_face';
module.exports.EVENT_DEVICE_DOORBELL_SMART_DETECTION_ENDED = 'ufp_device_doorbell_smart_detection_ended';
module.exports.EVENT_FINGERPRINT_IDENTIFIED = 'ufp_fingerprint_identified';
module.exports.EVENT_DEVICE_FINGERPRINT_IDENTIFIED = 'ufp_device_fingerprint_identified';
module.exports.EVENT_FINGERPRINT_UNKNOWN = 'ufp_fingerprint_unknown';
module.exports.EVENT_DEVICE_FINGERPRINT_UNKNOWN = 'ufp_device_fingerprint_unknown';
module.exports.EVENT_DOOR_ACCESS = 'ufp_door_access';
module.exports.EVENT_DEVICE_DOOR_ACCESS = 'ufp_device_door_access';
module.exports.EVENT_NFC_CARD_SCANNED = 'ufp_nfc_card_scanned';
module.exports.EVENT_DEVICE_NFC_CARD_SCANNED = 'ufp_device_nfc_card_scanned';
module.exports.EVENT_NFC_UNKNOWN_CARD_SCANNED = 'ufp_nfc_unknown_card_scanned';
module.exports.EVENT_DEVICE_NFC_UNKNOWN_CARD_SCANNED = 'ufp_device_nfc_unknown_card_scanned';
module.exports.EVENT_DEVICE_RELAY_STATE_CHANGED = 'ufp_device_relay_state_changed';
module.exports.EVENT_DEVICE_RELAY_TURNED_ON = 'ufp_device_relay_turned_on';
module.exports.EVENT_DEVICE_RELAY_TURNED_OFF = 'ufp_device_relay_turned_off';

// FOB button events (internal routing)
module.exports.EVENT_FOB_BUTTON = 'ufp_fob_button';
module.exports.EVENT_FOB_BUTTON_DEVICE = 'ufp_fob_button_device';
module.exports.EVENT_DEVICE_FOB_BUTTON = 'ufp_device_fob_button';
module.exports.EVENT_DEVICE_FOB_BUTTON_PRESS = 'ufp_device_fob_button_press';
module.exports.EVENT_DEVICE_FOB_BUTTON_LONG_PRESS = 'ufp_device_fob_button_long_press';
module.exports.EVENT_DEVICE_FOB_BUTTON_DOUBLE_PRESS = 'ufp_device_fob_button_double_press';
// Per-button device trigger cards
module.exports.EVENT_DEVICE_FOB_BUTTON_ARM = 'ufp_device_fob_button_arm';
module.exports.EVENT_DEVICE_FOB_BUTTON_DISARM = 'ufp_device_fob_button_disarm';
module.exports.EVENT_DEVICE_FOB_BUTTON_PANIC = 'ufp_device_fob_button_panic';
module.exports.EVENT_DEVICE_FOB_BUTTON_NIGHT = 'ufp_device_fob_button_night';
module.exports.EVENT_DEVICE_FOB_BUTTON_LEFT = 'ufp_device_fob_button_left';
module.exports.EVENT_DEVICE_FOB_BUTTON_RIGHT = 'ufp_device_fob_button_right';
module.exports.EVENT_NVR_ACCESS = 'ufp_nvr_access';
module.exports.FOB_EVENT_TYPE = 'fob.button';
module.exports.FOB_BUTTONS = ['arm', 'disarm', 'panic', 'night', 'left', 'right'];
module.exports.FOB_PRESS_TYPES = ['press', 'longPress', 'doublePress'];

// UniFi Access — keypad / PIN access
module.exports.EVENT_ACCESS_KEYPAD_USED = 'ufv_access_keypad_used';
module.exports.EVENT_DEVICE_ACCESS_KEYPAD_USED = 'ufv_device_access_keypad_used';
module.exports.EVENT_DEVICE_ACCESS_GARAGEDOOR_KEYPAD_USED = 'ufv_device_access_garagedoor_keypad_used';
module.exports.EVENT_DEVICE_ACCESS_KEYPAD_GRANTED = 'ufv_device_access_keypad_granted';
module.exports.EVENT_DEVICE_ACCESS_KEYPAD_DENIED = 'ufv_device_access_keypad_denied';
module.exports.EVENT_DEVICE_ACCESS_GARAGEDOOR_KEYPAD_GRANTED = 'ufv_device_access_garagedoor_keypad_granted';
module.exports.EVENT_DEVICE_ACCESS_GARAGEDOOR_KEYPAD_DENIED = 'ufv_device_access_garagedoor_keypad_denied';
// Known credential_provider values that indicate keypad/PIN usage (discovered via live hardware logging)
// Comparison is done case-insensitively (events emit 'PIN_CODE' uppercase)
module.exports.ACCESS_KEYPAD_CREDENTIAL_PROVIDERS = ['pin_code', 'keypad', 'pin'];

// UniFi Access — door position (dps) triggers and conditions.
// Separate from the lock/unlock relay: Gate/Access Hubs toggle a relay to lock/unlock,
// but the actual open/closed state comes from a reed switch reported via `state.dps`.
module.exports.EVENT_ACCESS_DOOR_OPENED = 'ufv_reader_door_opened';
module.exports.EVENT_ACCESS_DOOR_CLOSED = 'ufv_reader_door_closed';
module.exports.CONDITION_ACCESS_DOOR_IS_OPEN = 'ufv_reader_door_is_open';
module.exports.CONDITION_ACCESS_DOOR_IS_CLOSED = 'ufv_reader_door_is_closed';
module.exports.CONDITION_ACCESS_GARAGEDOOR_IS_OPEN = 'ufv_reader_garagedoor_is_open';
module.exports.CONDITION_ACCESS_GARAGEDOOR_IS_CLOSED = 'ufv_reader_garagedoor_is_closed';
// How often, in milliseconds, to poll the door position for Access doors/garage doors/intercoms.
// Gate/garage motors take time to move, so the dps websocket event can lag behind the toggle action.
module.exports.ACCESS_DOOR_POLL_INTERVAL_MS = 30000;
module.exports.ACTION_ACCESS_GARAGEDOOR_OPEN_IN = 'ufv_garagedoor_open_in';
module.exports.ACTION_ACCESS_GARAGEDOOR_OPEN_OUT = 'ufv_garagedoor_open_out';
module.exports.ACCESS_ENTRY_METHOD_IN = 'in';
module.exports.ACCESS_ENTRY_METHOD_OUT = 'out';
// UA Hub Gate in two/three-button gate control mode: control_cmd picks the gate operator output
module.exports.ACTION_ACCESS_GARAGEDOOR_GATE_OPEN = 'ufv_garagedoor_gate_open';
module.exports.ACTION_ACCESS_GARAGEDOOR_GATE_CLOSE = 'ufv_garagedoor_gate_close';
module.exports.ACTION_ACCESS_GARAGEDOOR_GATE_STOP = 'ufv_garagedoor_gate_stop';
module.exports.ACCESS_CONTROL_CMD_OPEN = 'open';
module.exports.ACCESS_CONTROL_CMD_CLOSE = 'close';
module.exports.ACCESS_CONTROL_CMD_STOP = 'stop';
// Per-device setting (Access Garage door): opt in to two/three-button gate control
module.exports.SETTING_GATE_CONTROL_MODE = 'ufp:gate_control_mode';
module.exports.GATE_MODE_SINGLE = 'single';
module.exports.GATE_MODE_TWO_BUTTON = 'two_button';
module.exports.GATE_MODE_THREE_BUTTON = 'three_button';
// Device-view buttons shown in two-button (open/close) and three-button (+ stop) mode
module.exports.CAPABILITY_GATE_OPEN_BUTTON = 'gate_open_button';
module.exports.CAPABILITY_GATE_CLOSE_BUTTON = 'gate_close_button';
module.exports.CAPABILITY_GATE_STOP_BUTTON = 'gate_stop_button';

// NVR Alarm Manager
module.exports.EVENT_NVR_ALARM_STATE_CHANGED = 'ufp_nvr_alarm_state_changed';
module.exports.EVENT_NVR_ALARM_ARMED = 'ufp_nvr_alarm_armed';
module.exports.EVENT_NVR_ALARM_DISARMED = 'ufp_nvr_alarm_disarmed';
module.exports.EVENT_NVR_ALARM_BREACH = 'ufp_nvr_alarm_breach';
module.exports.EVENT_NVR_ALARM_ZONE_EVENT = 'ufp_nvr_alarm_zone_event';

// Weather
module.exports.EVENT_WEATHER_UPDATED = 'ufp_weather_updated';
module.exports.WEATHER_POLL_INTERVAL_DEFAULT = 15;

// Weather Channel icon code → locale key (used as weather.conditions.<key>)
module.exports.WEATHER_ICON_CODES = {
  1: 'tornado',
  2: 'tropical_storm',
  3: 'hurricane',
  4: 'thunderstorms',
  5: 'rain_snow_mix',
  6: 'rain_sleet_mix',
  7: 'snow_sleet_mix',
  8: 'freezing_drizzle',
  9: 'drizzle',
  10: 'freezing_rain',
  11: 'showers',
  12: 'showers',
  13: 'snow_flurries',
  14: 'light_snow',
  15: 'blowing_snow',
  16: 'snow',
  17: 'hail',
  18: 'sleet',
  19: 'dust',
  20: 'fog',
  21: 'haze',
  22: 'smoke',
  23: 'windy',
  24: 'windy',
  25: 'frigid',
  26: 'cloudy',
  27: 'mostly_cloudy',
  28: 'mostly_cloudy',
  29: 'partly_cloudy',
  30: 'partly_cloudy',
  31: 'clear',
  32: 'sunny',
  33: 'fair',
  34: 'fair',
  35: 'rain_hail_mix',
  36: 'hot',
  37: 'isolated_thunderstorms',
  38: 'scattered_thunderstorms',
  39: 'scattered_showers',
  40: 'heavy_rain',
  41: 'scattered_snow',
  42: 'heavy_snow',
  43: 'blizzard',
  44: 'not_available',
  45: 'scattered_showers',
  46: 'scattered_snow',
  47: 'scattered_thunderstorms',
};

module.exports.EVENT_SETTINGS_DEBUG = 'com.ubnt.unifiprotect.debug';
module.exports.EVENT_SETTINGS_STATUS = 'com.ubnt.unifiprotect.status';
module.exports.EVENT_SETTINGS_WEBSOCKET_STATUS = 'com.ubnt.unifiprotect.websocket.status';
module.exports.EVENT_SETTINGS_WEBSOCKET_LASTPONG = 'com.ubnt.unifiprotect.websocket.lastpong';
module.exports.EVENT_SETTINGS_WEBSOCKET_LASTMESSAGE = 'com.ubnt.unifiprotect.websocket.lastmessage';

module.exports.UPDATE_PACKET_HEADER_SIZE = 8;

// Heartbeat interval, in seconds, for the realtime Protect API on UniFI OS devices.
// UniFi OS expects to hear from us every 15 seconds.
module.exports.PROTECT_EVENTS_HEARTBEAT_INTERVAL = 10;

// How often, in seconds, should we refresh our Protect login credentials.
module.exports.PROTECT_LOGIN_REFRESH_INTERVAL = 1800;
// Default duration, in seconds, of motion events. Setting this too low will potentially cause a lot of notification spam.
module.exports.PROTECT_MOTION_DURATION = 10;
// How often, in seconds, should we try to reconnect with an MQTT broker, if we have one configured.
module.exports.PROTECT_MQTT_RECONNECT_INTERVAL = 60;
// Default MQTT topic to use when publishing events. This is in the form of: unifi/protect/camera/event
module.exports.PROTECT_MQTT_TOPIC = 'unifi/protect';
// How often, in seconds, should we check Protect controllers for new or removed devices.
// This will NOT impact motion or doorbell event detection on UniFi OS devices.
module.exports.PROTECT_NVR_UNIFIOS_REFRESH_INTERVAL = 10;

module.exports.PROTECT_SENSOR_MOTION_TIMER_WAIT_IN_SEC = 10 * 1000;
// Lifetime of a "Get the current camera image" tag when the card's minutes field is left empty, and the field's maximum
module.exports.CAMERA_IMAGE_TOKEN_DEFAULT_MINUTES = 30;
module.exports.CAMERA_IMAGE_TOKEN_MAX_MINUTES = 999;

module.exports.PROTECT_V2_API_BASE_PATH = '/proxy/protect/integration';
module.exports.PROTECT_V2_API_VERSION = 'v1';

module.exports.SETTING_STREAM_QUALITY = 'ufp:stream_quality';
module.exports.SETTING_VIDEO_CODEC = 'ufp:video_codec';
module.exports.VIDEO_CODEC_AUTO = 'auto';
module.exports.STREAM_QUALITY_AUTO = 'auto';
module.exports.STREAM_QUALITIES = ['high', 'medium', 'low'];

// Debug recording ("Save Debug Info" on the settings page)
module.exports.SETTING_DEBUG_RECORDING = 'ufp:debugRecording';
module.exports.DEBUG_RECORDING_FILE = '/userdata/debug-ws.jsonl';
module.exports.DEBUG_RECORDING_MAX_BYTES = 10 * 1024 * 1024;
module.exports.DEBUG_RECORDING_CHUNK_BYTES = 512 * 1024;
module.exports.DEBUG_RECORDING_DURATIONS = [1, 6, 24];
module.exports.DEBUG_BOOTSTRAP_MAX_EVENTS = 100;
module.exports.DEBUG_DOWNLOAD_TOKEN_TTL_MS = 15 * 60 * 1000;
module.exports.DEBUG_DOWNLOAD_TOKEN_MAX_USES = 5;
