const fs = require('fs');
const path = require('path');

exports.default = async ({ appOutDir, electronPlatformName }) => {
  if (electronPlatformName !== 'win32') return;
  // 25 MB for compiling WebGPU shaders. Only PDF.js asks for WebGPU, for one rare kind of
  // colour blend, and draws it without when it's missing.
  fs.rmSync(path.join(appOutDir, 'dxcompiler.dll'));
};
