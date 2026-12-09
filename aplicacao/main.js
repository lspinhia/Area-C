// Envoltório Electron da versão autónoma: abre o HTML único numa janela própria.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('node:path');

const FICHEIRO = path.join(__dirname, 'app', 'Actividades-Formativas-e-Cientificas.html');

function criarJanela() {
  const janela = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 480,
    title: 'Actividades Formativas e Científicas',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#ffffff',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  janela.loadFile(FICHEIRO);
  // Ligações externas (por exemplo GitHub) abrem no navegador, não na aplicação
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  janela.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith('file:')) {
      ev.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
}

const bloqueio = app.requestSingleInstanceLock();
if (!bloqueio) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [j] = BrowserWindow.getAllWindows();
    if (j) { if (j.isMinimized()) j.restore(); j.focus(); }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Ficheiro', submenu: [{ role: 'quit', label: 'Sair' }] },
      { label: 'Ver', submenu: [
        { role: 'reload', label: 'Recarregar' },
        { role: 'togglefullscreen', label: 'Ecrã inteiro' },
        { type: 'separator' },
        { role: 'zoomIn', label: 'Aumentar' }, { role: 'zoomOut', label: 'Diminuir' }, { role: 'resetZoom', label: 'Tamanho normal' },
      ] },
    ]));
    criarJanela();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) criarJanela(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
