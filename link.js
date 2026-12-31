// RGB3 sends complete images, so the receiver can recover after any dropped frame.
const MAGIC = [0x52, 0x47, 0x42, 0x33];
const FRAME_BYTES = 27 * 3;

function crc16(data) {
  let crc = 0xffff;
  for (const byte of data) {
    crc ^= byte << 8;
    for (let n = 0; n < 8; n++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc;
}

export function packet(frame, sequence) {
  if (!(frame instanceof Uint8Array) || frame.length !== FRAME_BYTES) {
    throw new TypeError('Une trame doit contenir 81 octets RVB.');
  }
  const data = new Uint8Array(FRAME_BYTES + 8);
  const view = new DataView(data.buffer);
  data.set(MAGIC);
  view.setUint16(4, sequence, true);
  data.set(frame, 6);
  view.setUint16(87, crc16(data.subarray(0, 87)), true);
  return data;
}

export class CubeLink {
  #session = null;
  #onStatus;
  #state = 'disconnected';

  constructor(onStatus = () => {}) {
    this.#onStatus = onStatus;
    globalThis.addEventListener?.('pagehide', () => this.disconnect());
  }

  get state() { return this.#state; }

  #report(state, message = '') {
    this.#state = state;
    this.#onStatus(state, message);
  }

  // Must be called directly from the user's Connect action.
  async connect() {
    if (this.#session) return;
    const serial = globalThis.navigator?.serial;
    if (!serial?.requestPort) {
      this.#report('error', 'Web Serial est indisponible dans ce navigateur.');
      return;
    }

    const s = this.#session = { sequence: 0, pending: null, writing: false };
    const fail = () => this.#close(s, 'La liaison série a été interrompue.');
    this.#report('connecting');
    try {
      const port = await serial.requestPort();
      if (s !== this.#session) return;
      await port.open({ baudRate: 115200, dataBits: 8, parity: 'none', stopBits: 1, flowControl: 'none' });
      if (s !== this.#session) {
        await port.close();
        return;
      }
      s.port = port;
      s.unplug = fail;
      port.addEventListener('disconnect', fail);
      s.writer = port.writable.getWriter();
      s.writer.closed.catch(fail);
    } catch (error) {
      const cancelled = error.name === 'NotFoundError' || error.name === 'AbortError';
      await this.#close(s, cancelled ? '' : 'Impossible d’ouvrir le port série. Vérifiez son accès.');
      return;
    }
    this.#report('connected');
  }

  send(frame) {
    const s = this.#session;
    if (!s?.writer) return;
    // Snapshot the reusable simulation buffer. At most one frame waits behind a write.
    s.pending = packet(frame, s.sequence++);
    if (!s.writing) void this.#drain(s);
  }

  async #drain(s) {
    s.writing = true;
    try {
      while (s.pending && s === this.#session) {
        const data = s.pending;
        s.pending = null;
        await s.writer.write(data);
      }
    } catch {
      await this.#close(s, 'Échec de la transmission série.');
    } finally {
      s.writing = false;
    }
  }

  async disconnect() {
    if (this.#session) await this.#close(this.#session);
    else if (this.#state === 'error') this.#report('disconnected');
  }

  async #close(s, error = '') {
    if (s !== this.#session) return;
    this.#session = null; // Ignore delayed events and rejections from this session.
    if (s.port) {
      s.port.removeEventListener('disconnect', s.unplug);
      s.writer?.releaseLock();
      try { await s.port.close(); } catch { /* Already unplugged. */ }
    }
    if (!this.#session) this.#report(error ? 'error' : 'disconnected', error);
  }
}
