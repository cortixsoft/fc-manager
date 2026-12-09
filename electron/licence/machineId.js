// This PC's id for licence activation: SHA-256 of the Windows MachineGuid (it changes when Windows is reinstalled,
// which is why the panel has «Reset activation» for a replaced PC). The raw guid never leaves the PC.
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const readGuid = () =>
  execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });

function machineId({ exec = readGuid } = {}) {
  let guid;
  try {
    guid = /MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]{8,})/.exec(String(exec()))?.[1];
  } catch {}
  if (!guid) throw new Error('NO_MACHINE_ID');
  return crypto.createHash('sha256').update(`fcmanager:${guid.toLowerCase()}`).digest('hex');
}

module.exports = { machineId };
