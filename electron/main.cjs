const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const http = require('node:http');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let server = null;
let dbRef = null;
let serverPort = 0;

async function startLocalServer() {
  const userDataDir = app.getPath('userData');
  process.env.PRISM_DB_PATH = path.join(userDataDir, 'game.db');
  process.env.PRISM_EMBEDDED = '1';
  process.env.NODE_ENV = 'production';
  process.env.VERCEL = '';

  const serverModuleUrl = pathToFileURL(path.join(__dirname, '..', 'server', 'index.js')).href;
  const dbModuleUrl = pathToFileURL(path.join(__dirname, '..', 'server', 'db.js')).href;

  // Dynamic import since backend is ESM
  const [{ default: expressApp }, dbMod] = await Promise.all([
    import(serverModuleUrl),
    import(dbModuleUrl),
  ]);
  dbRef = dbMod.db;

  return new Promise((resolve, reject) => {
    server = http.createServer(expressApp);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      serverPort = addr.port;
      resolve(serverPort);
    });
  });
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 420,
    minHeight: 680,
    backgroundColor: '#060916',
    title: 'PRISM RUSH',
    icon: path.join(__dirname, '..', 'public', 'icons', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      additionalArguments: [`--prism-port=${port}`],
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    const port = await startLocalServer();
    createWindow(port);
  } catch (err) {
    console.error('Failed to launch Prism Rush desktop server:', err);
    app.quit();
  }
});

function cleanup() {
  if (server) {
    try {
      server.close();
    } catch {
      // ignore
    }
    server = null;
  }
  if (dbRef && typeof dbRef.close === 'function') {
    try {
      dbRef.close();
    } catch {
      // ignore
    }
    dbRef = null;
  }
}

app.on('before-quit', cleanup);
app.on('window-all-closed', () => {
  cleanup();
  if (process.platform !== 'darwin') app.quit();
});
