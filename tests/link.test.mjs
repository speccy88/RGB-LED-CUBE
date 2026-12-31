import test from 'node:test';
import assert from 'node:assert/strict';
import { packet, CubeLink } from '../link.js';

const frame = Uint8Array.from({ length: 81 }, (_, i) => i);
const tick = () => new Promise(resolve => setImmediate(resolve));

test('RGB3 header, 81 bytes, little-endian sequence and CCITT-FALSE checksum', () => {
  // Independent checksum from Python binascii.crc_hqx(header + payload, 0xffff).
  assert.deepEqual(packet(frame, 0x11234), Uint8Array.of(82, 71, 66, 51, 52, 18, ...frame, 83, 120));
  assert.throws(() => packet(frame.subarray(1), 0), TypeError);
  assert.throws(() => packet(new Float32Array(81), 0), TypeError);
});

function mockPort(write) {
  const port = new EventTarget();
  port.writable = new WritableStream({ write });
  port.open = async options => {
    assert.deepEqual(options, { baudRate: 115200, dataBits: 8, parity: 'none', stopBits: 1, flowControl: 'none' });
    port.opened = true;
  };
  port.close = async () => { port.lockedOnClose = port.writable.locked; port.opened = false; };
  return port;
}

function mockSerial(t, requestPort) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true, value: { serial: requestPort && { requestPort } },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  });
}

test('Bounded pending data, copied payload, no writes when disconnected', async t => {
  let unblock;
  const writes = [], status = [];
  const port = mockPort(data => {
    writes.push(data);
    if (writes.length === 1) return new Promise(resolve => { unblock = resolve; });
  });
  mockSerial(t, async () => port);
  const link = new CubeLink(state => status.push(state));
  link.send(frame);
  await link.connect();
  const buf = frame.slice();
  for (let i = 0; i < 50; i++) link.send(buf.fill(i));
  buf.fill(255);
  await tick();
  assert.deepEqual(writes, [packet(new Uint8Array(81), 0)]);
  unblock();
  await tick();
  assert.deepEqual(writes[1], packet(new Uint8Array(81).fill(49), 49));
  await link.disconnect();
  link.send(frame);
  await tick();
  assert.equal(writes.length, 2);
  assert.equal(port.lockedOnClose, false);
  assert.equal(port.opened, false);
  assert.deepEqual(status, ['connecting', 'connected', 'disconnected']);
});

test('Cancelled selection, hot unplug, write errors and reconnect', async t => {
  const broken = mockPort(() => { throw Error('write failed'); });
  const port = mockPort(() => {});
  const ports = [null, port, broken, mockPort(() => {})];
  mockSerial(t, async () => {
    const next = ports.shift();
    if (!next) throw new DOMException('Cancelled', 'NotFoundError');
    return next;
  });
  const link = new CubeLink();
  await link.connect();
  assert.equal(link.state, 'disconnected');
  await link.connect();
  port.dispatchEvent(new Event('disconnect'));
  await tick();
  assert.equal(link.state, 'error');
  await link.connect();
  link.send(frame);
  await tick();
  assert.equal(broken.lockedOnClose, false);
  assert.equal(link.state, 'error');
  await link.connect();
  assert.equal(link.state, 'connected');
  await link.disconnect();
});

test('A delayed open cannot replace a new session', async t => {
  let finish;
  const stale = mockPort(() => {}), other = mockPort(() => {});
  stale.open = () => new Promise(resolve => { finish = resolve; });
  const ports = [stale, other];
  mockSerial(t, async () => ports.shift());
  const link = new CubeLink();
  const old = link.connect();
  await tick();
  await link.disconnect();
  await link.connect();
  finish();
  await old;
  assert.equal(stale.opened, false);
  assert.equal(link.state, 'connected');
  await link.disconnect();
});

test('No Web Serial support', async t => {
  mockSerial(t);
  const link = new CubeLink();
  await link.connect();
  assert.equal(link.state, 'error');
});
