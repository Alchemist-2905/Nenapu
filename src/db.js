'use strict';
/**
 * Tiny JSON-file store. One file (DATA_DIR/db.json), loaded into memory at
 * start, written atomically (temp file + rename) after every change, so a crash
 * mid-write can never leave a half-written database behind.
 *
 * Shape: { version, parents:[], reports:[], alerts:[], calls:{ [id]: call } }
 */
const fs = require('fs');
const path = require('path');

const SCHEMA_VERSION = 1;

function emptyData() {
  return { version: SCHEMA_VERSION, createdAt: new Date().toISOString(), parents: [], reports: [], alerts: [], calls: {} };
}

class Store {
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir);
    this.file = path.join(this.dataDir, 'db.json');
    this.clipsDir = path.join(this.dataDir, 'clips');
    this.data = null;
  }

  /** Load from disk. Returns true if the file existed (false → caller should seed). */
  load() {
    fs.mkdirSync(this.clipsDir, { recursive: true });
    if (!fs.existsSync(this.file)) { this.data = emptyData(); return false; }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = { ...emptyData(), ...parsed };
      return true;
    } catch (err) {
      // Keep the broken file for inspection and start fresh rather than refusing to boot.
      const backup = `${this.file}.corrupt-${Date.now()}`;
      fs.renameSync(this.file, backup);
      console.warn(`[db] ${this.file} was unreadable (${err.message}); moved to ${backup} and starting fresh`);
      this.data = emptyData();
      return false;
    }
  }

  /** Atomic write: write a temp file in the same directory, then rename over the real one. */
  save() {
    const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
    fs.renameSync(tmp, this.file);
  }

  reset() {
    this.data = emptyData();
  }
}

/**
 * Open (and seed on first start) the store at dataDir.
 * @param {{dataDir?: string, seed?: boolean}} opts
 */
async function openStore({ dataDir = process.env.DATA_DIR || './data', seed = true } = {}) {
  const store = new Store(dataDir);
  const existed = store.load();
  if (!existed && seed) {
    await require('./seed').seed(store);
    console.log(`[db] created and seeded ${store.file}`);
  } else if (!existed) {
    store.save();
  }
  return store;
}

module.exports = { Store, openStore, emptyData };
