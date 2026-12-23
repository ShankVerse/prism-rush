const { contextBridge } = require('electron');

const portArg = process.argv.find((a) => a.startsWith('--prism-port='));
const port = portArg ? portArg.split('=')[1] : '3000';

contextBridge.exposeInMainWorld('prismElectron', {
  isElectron: true,
  apiBase: `http://127.0.0.1:${port}`,
});
