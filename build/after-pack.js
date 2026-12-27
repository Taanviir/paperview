// electron-builder needs Wine to put the icon and version into the exe from Linux, so it
// leaves the exe alone and this runs Windows' own rcedit.exe on it through WSL interop,
// before the installer and zip are made from it.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

exports.default = async ({ appOutDir, packager, electronPlatformName }) => {
  if (electronPlatformName !== 'win32') return;
  // 25 MB for compiling WebGPU shaders. Only PDF.js asks for WebGPU, for one rare kind of
  // colour blend, and draws it without when it's missing.
  fs.rmSync(path.join(appOutDir, 'dxcompiler.dll'));

  const { productName, version, copyright } = packager.appInfo;
  const win = (p) => process.platform === 'win32' ? p : execFileSync('wslpath', ['-w', p]).toString().trim();
  execFileSync(path.join(__dirname, '..', 'node_modules/.cache/rcedit/rcedit-x64.exe'), [
    win(path.join(appOutDir, productName + '.exe')),
    '--set-icon', win(path.join(__dirname, 'icon.ico')),
    '--set-file-version', version,
    '--set-product-version', version,
    '--set-version-string', 'ProductName', productName,
    '--set-version-string', 'FileDescription', productName,
    '--set-version-string', 'CompanyName', productName,
    '--set-version-string', 'LegalCopyright', copyright,
    '--set-version-string', 'OriginalFilename', productName + '.exe',
    '--set-version-string', 'InternalName', productName,
  ]);
};
