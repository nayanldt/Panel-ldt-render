const fs = require('node:fs');
const path = require('node:path');

const storePath = path.resolve(process.env.PANEL_DATA_FILE || path.join(process.cwd(), 'data', 'panel-store.json'));
const maxRecords = 200;

function readStore() {
  if (!fs.existsSync(storePath)) return { sent: [] };
  let value;
  try {
    value = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  } catch (error) {
    throw new Error(`Impossible de lire l’archive du panneau (${storePath}) : ${error.message}`);
  }
  if (!value || !Array.isArray(value.sent)) {
    throw new Error(`Archive du panneau invalide : ${storePath}`);
  }
  return value;
}

function writeStore(data) {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  const temporaryPath = `${storePath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporaryPath, storePath);
  } catch (error) {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
    throw new Error(`Impossible d’enregistrer l’archive du panneau (${storePath}) : ${error.message}`);
  }
}

function listSent() {
  return readStore().sent.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

function getSent(messageId) {
  return readStore().sent.find(record => record.messageId === messageId) || null;
}

function saveSent(record) {
  const store = readStore();
  const index = store.sent.findIndex(item => item.messageId === record.messageId);
  if (index < 0) store.sent.push(record);
  else store.sent[index] = record;
  store.sent.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  store.sent = store.sent.slice(0, maxRecords);
  writeStore(store);
}

module.exports = { listSent, getSent, saveSent };
