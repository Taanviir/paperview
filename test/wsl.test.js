// The WSL distributions are read from the registry, by Windows' own program.
const assert = require('assert');
const path = require('path');

(async () => {
  Object.defineProperty(process, 'platform', { value: 'win32' });
  const ran = [];
  require('child_process').execFile = (file, _args, _options, done) => {
    ran.push(file);
    const one = (id, name, uid) => `HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\\{${id}}\r\n    DistributionName    REG_SZ    ${name}\r\n    DefaultUid    REG_DWORD    ${uid}\r\n\r\n`;
    done(null, Buffer.from(`\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss\r\n    DefaultDistribution    REG_SZ    {b}\r\n\r\n${one('a', 'Debian', '0x0')}${one('b', 'Ubuntu 24.04', '0x3e8')}${one('c', 'docker-desktop', '0x0')}`));
  };
  const { wslDistros } = require('../src/wsl.js');
  assert.deepStrictEqual((await wslDistros()).map(({ name, uid }) => [name, uid]), [['Ubuntu 24.04', 1000], ['Debian', 0]], 'the default one first');
  // Windows looks for a bare name in the current folder first, which can be the one a document is in.
  assert(ran.length && ran.every((file) => path.win32.isAbsolute(file)), String(ran));
  console.log('ok - WSL distributions are listed, by the program Windows has for it');
})();
