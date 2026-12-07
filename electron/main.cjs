// Electron Desktop Shell for Windows (.exe) & macOS (.dmg / .zip) — Safqa Hub Pro v2.0
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('node:path');

const APP_BG = '#090b10';
const APP_ICON = path.join(__dirname, '..', 'assets', 'logo-3d-secondary.jpg');
const SAFE_EXTERNAL_RE = /^https:\/\//i;

let mainWindow = null;

function openSafeExternal(url) {
  if (typeof url === 'string' && SAFE_EXTERNAL_RE.test(url)) {
    shell.openExternal(url);
  }
}

function dispatchShortcut(win, action) {
  if (!win || win.isDestroyed()) return;
  const payload = JSON.stringify(action);
  win.webContents
    .executeJavaScript(`window.dispatchEvent(new CustomEvent('safqa:shortcut', { detail: ${payload} }));`, true)
    .catch(() => {});
}

function buildAppMenu(win) {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'Command',
      submenu: [
        {
          label: 'Command Palette',
          accelerator: 'CmdOrCtrl+K',
          click: () => dispatchShortcut(win, { type: 'palette' }),
        },
        {
          label: 'Live Sync Now',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => dispatchShortcut(win, { type: 'sync' }),
        },
        { type: 'separator' },
        { label: 'Cockpit', accelerator: 'CmdOrCtrl+1', click: () => dispatchShortcut(win, { type: 'tab', tab: 'cockpit' }) },
        { label: 'Agents & Room', accelerator: 'CmdOrCtrl+2', click: () => dispatchShortcut(win, { type: 'tab', tab: 'agents' }) },
        { label: 'Live Catalog', accelerator: 'CmdOrCtrl+3', click: () => dispatchShortcut(win, { type: 'tab', tab: 'catalog' }) },
        { label: '90 Features', accelerator: 'CmdOrCtrl+4', click: () => dispatchShortcut(win, { type: 'tab', tab: 'features' }) },
        { label: 'System & Sync', accelerator: 'CmdOrCtrl+5', click: () => dispatchShortcut(win, { type: 'tab', tab: 'system' }) },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Safqa',
      submenu: [
        { label: 'Open Safqa Hub (Web)', click: () => openSafeExternal('https://safqa-admin.pages.dev/#/hub') },
        { label: 'Open Safqa Site', click: () => openSafeExternal('https://safqaeg.pages.dev/') },
        { label: 'GitHub Releases', click: () => openSafeExternal('https://github.com/Omar08263/safqa-hub-pro/releases') },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 420,
    minHeight: 640,
    backgroundColor: APP_BG,
    title: 'Safqa Hub Pro v2.0',
    icon: APP_ICON,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '..', 'index.html'));

  win.webContents.setWindowOpenHandler(({ url }) => {
    openSafeExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      openSafeExternal(url);
    }
  });

  buildAppMenu(win);
  mainWindow = win;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  return win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
