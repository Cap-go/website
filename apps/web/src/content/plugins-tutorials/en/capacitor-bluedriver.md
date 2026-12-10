---
locale: en
---
# Using @capgo/capacitor-bluedriver

Connect **BlueDriver Pro OBD-II Bluetooth Low Energy (BLE) scan tools** directly from your Capacitor iOS, Android, and Web apps. Read and clear Check Engine Light DTCs, verify smog / emissions readiness, detect recently cleared fault codes, inspect Mode `02` freeze frames and Mode `06` misfire tests, decode VINs and ECU calibration verification numbers (CVN), test battery & alternator voltage, and stream high-speed live vehicle telemetry.

For complete setup guides and platform configuration, see the [BlueDriver plugin documentation](/docs/plugins/bluedriver/).

## Install

```bash
bun add @capgo/capacitor-bluedriver
bunx cap sync
```

`bunx cap sync` copies the plugin's native CoreBluetooth (iOS) and BluetoothGatt (Android) code into your native projects. Run it again after every plugin upgrade.

## Import

```typescript
import { BlueDriver } from '@capgo/capacitor-bluedriver';
```

## Quick Start

```typescript
import { BlueDriver } from '@capgo/capacitor-bluedriver';

await BlueDriver.requestPermissions();
const adapter = await BlueDriver.connect({ timingMode: 'fast' });
console.log(`Connected to ${adapter.name} — ${adapter.protocolName}`);

// One-shot vehicle health & pre-purchase inspection report
const report = await BlueDriver.runFullScan({
  freezeFrame: 'auto',
  includeBatteryCheck: true,
  includeCalibration: true,
});

console.log(`Health Score: ${report.healthScore}/100 — ${report.summary}`);
console.log('VIN:', report.vehicle.vin, 'Model Year:', report.vehicle.vinDetails?.modelYear);
console.log('Smog Ready:', report.readiness.smogReady, 'Recently Cleared?', report.readiness.recentlyClearedSuspected);
console.log('DTCs:', report.dtcs);
```

## Live Telemetry Streaming

```typescript
const sub = await BlueDriver.addListener('telemetry', (event) => {
  console.log(
    `RPM ${event.readings['010C']?.formatted} | Speed ${event.readings['010D']?.formatted} | Coolant ${event.readings['0105']?.formatted} (${event.cycleMs} ms)`,
  );
});

await BlueDriver.startPolling({
  pids: ['010C', '010D', '0105', '0104', '0111', '010B'],
  intervalMs: 100,
  combined: true,
});

// Stop polling and disconnect when finished
await BlueDriver.stopPolling();
await sub.remove();
await BlueDriver.disconnect();
```

## API at a glance

| Method | Description |
| --- | --- |
| `isAvailable()` | Check whether Bluetooth Low Energy is available and enabled on the device. |
| `checkPermissions()` | Check Bluetooth permission status without prompting the user. |
| `requestPermissions()` | Request required Bluetooth permissions on iOS and Android. |
| `scan(options?)` | Scan for nearby BlueDriver adapters (`BlueDriv*` / `LSB2-*`). |
| `stopScan()` | Stop an active BLE scan. |
| `connect(options?)` | Connect to a BlueDriver adapter, trigger SMP bonding, open DATA credits, and run the `LM` init dance. |
| `disconnect()` | Stop telemetry polling and disconnect from the BlueDriver adapter. |
| `getConnectionState()` | Return the current connection state and active device metadata. |
| `setTimingMode(options)` | Switch between `'fast'` (`LMX0`) and `'exhaustive'` (`LMX1`) response timing modes. |
| `getProtocol()` | Query the auto-detected OBD-II protocol via `LMDP`. |
| `readPid(options)` | Read and decode a single OBD-II PID. |
| `readPids(options)` | Read multiple Mode `01` PIDs with optional combined multi-PID CAN framing and serial fallback. |
| `getSupportedPids()` | Query Mode `01` supported PID bitmaps (`0100`, `0120`, ...). |
| `readVehicleInfo()` | Read VIN (`0902`), ISO 3779 decode, voltage (`0142`), odometer (`01A6`), OBD standard (`011C`), fuel type (`0151`), and protocol (`LMDP`). |
| `readCalibrationInfo()` | Read Mode `09` Calibration ID (`0904`), CVN (`0906`), and ECU name (`090A`). |
| `readReadiness(options?)` | Read I/M emissions readiness monitors (`0101`, `0141`), MIL status, and cleared-code tamper counters. |
| `readFreezeFrame(options?)` | Read Mode `02` triggering DTC and engine snapshot captured at fault time. |
| `readOnBoardMonitors(options?)` | Read CAN Mode `06` on-board diagnostic monitoring tests and pass/fail limits. |
| `runBatteryCheck(options?)` | Sample ECU voltage (`0142`) and RPM (`010C`) to classify battery and alternator health. |
| `runFullScan(options?)` | Run a comprehensive one-shot vehicle diagnostic report with health score and summary. |
| `readDtcs(options?)` | Read stored (`03`), pending (`07`), and permanent (`0A`) DTCs with built-in SAE J2012 descriptions. |
| `clearDtcs(options)` | Clear DTCs and reset readiness monitors via Mode `04` (requires `{ confirm: true }`). |
| `sendRawCommand(options)` | Transmit a raw ASCII OBD-II or `LM*` command over the XOR/credit BLE transport. |
| `startPolling(options)` | Stream continuous live OBD-II telemetry via `telemetry` events. |
| `stopPolling()` | Stop continuous live telemetry polling. |
| `getPluginVersion()` | Return the native Capacitor plugin version string. |
