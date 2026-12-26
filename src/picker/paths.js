// The paths typed in the Open panel: Windows ones as they are, WSL ones as Linux writes
// them (/home/me) next to the distribution's name. test/picker-paths.test.js checks it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PickerPaths = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // What's typed as a path for Windows, or null if it isn't a path. distro is used for
  // Linux paths; /mnt/c is the C: drive whichever way it's reached. Paperview on Linux takes
  // paths as they are.
  function toWindows(text, distro, linux = false) {
    if (linux) return text.startsWith('/') ? text : null;
    const drive = /^\/mnt\/([a-z])(?:\/(.*))?$/i.exec(text);
    if (drive) return drive[1].toUpperCase() + ':\\' + (drive[2] || '').replace(/\//g, '\\');
    if (text.startsWith('/')) return distro ? `\\\\wsl.localhost\\${distro}` + text.replace(/\//g, '\\') : null;
    if (/^[a-z]:/i.test(text)) return text.replace(/\//g, '\\').replace(/^([a-z]:)$/i, '$1\\');
    if (text.startsWith('\\\\')) return text;
    return null;
  }

  // A Windows path as the panel shows it.
  function fromWindows(p) {
    const wsl = /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(.*)$/i.exec(p);
    return wsl ? { distro: wsl[1], text: wsl[2].replace(/\\/g, '/') || '/' } : { distro: null, text: p };
  }

  // Splits into the folder to list and the start of a name in it.
  function split(text) {
    const cut = Math.max(text.lastIndexOf('/'), text.startsWith('/') ? -1 : text.lastIndexOf('\\')) + 1;
    return [text.slice(0, cut), text.slice(cut)];
  }

  const separator = (text) => (text.startsWith('/') ? '/' : '\\');
  const asFolder = (text) => (/[\\/]$/.test(text) ? text : text + separator(text));
  // The folder above, or null at the top of a drive, share or distribution.
  function parent(text) {
    const bare = text.replace(/[\\/]+$/, '');
    if (!bare || /^[a-z]:$/i.test(bare) || /^\\\\[^\\]+(\\[^\\]+)?$/.test(bare)) return null;
    return split(bare)[0];
  }

  return { toWindows, fromWindows, split, asFolder, parent };
});
