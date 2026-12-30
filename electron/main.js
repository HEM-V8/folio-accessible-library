import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  session,
  Tray,
} from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_NAME = 'Folio Accessible Library'

app.setName(APP_NAME)
app.setAppUserModelId('com.folio.accessible-ebook-library')

if (process.platform === 'linux') {
  app.setDesktopName('folio-accessible-library.desktop')
}

let mainWindow = null
let tray = null
let stopBackend = null
let cleanupPromise = null
let windowCreationPromise = null
let isQuitting = false
let scanInProgress = false
let hasShownTrayHint = false

function configureMediaPermissions(appUrl) {
  const appOrigin = new URL(appUrl).origin
  const defaultSession = session.defaultSession

  const isTrustedOrigin = (origin) => {
    if (!origin) return false
    try {
      return new URL(origin).origin === appOrigin
    } catch {
      return false
    }
  }

  defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback, details) => {
      if (permission !== 'media') {
        callback(false)
        return
      }
      const origin =
        details?.securityOrigin ||
        details?.requestingUrl ||
        webContents?.getURL()
      const mediaTypes = details?.mediaTypes
      const wantsMicrophone =
        !mediaTypes?.length ||
        (mediaTypes.includes('audio') && !mediaTypes.includes('video'))
      callback(isTrustedOrigin(origin) && wantsMicrophone)
    },
  )

  defaultSession.setPermissionCheckHandler(
    (webContents, permission, requestingOrigin, details) => {
      if (permission !== 'media' || details?.mediaType === 'video') return false
      const origin =
        details?.securityOrigin ||
        requestingOrigin ||
        details?.requestingUrl ||
        webContents?.getURL()
      return isTrustedOrigin(origin)
    },
  )
}

function getIconPath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'icon.png')
  }
  return path.join(__dirname, '..', 'build', 'icon.png')
}

function notify(title, body) {
  if (!Notification.isSupported()) return
  try {
    new Notification({ title, body, icon: getIconPath() }).show()
  } catch (error) {
    console.error('[electron] Notification failed:', error)
  }
}

ipcMain.handle('dialog:openDirectory', async (event) => {
  const parentWindow = BrowserWindow.fromWebContents(event.sender)
  const options = {
    title: 'اختيار مجلدات الكتب',
    buttonLabel: 'اختيار المجلد',
    defaultPath: app.getPath('documents'),
    properties: ['openDirectory', 'multiSelections'],
  }
  const result = parentWindow
    ? await dialog.showOpenDialog(parentWindow, options)
    : await dialog.showOpenDialog(options)
  return result.canceled ? [] : result.filePaths
})

function cleanup() {
  if (!cleanupPromise) {
    cleanupPromise = (async () => {
      if (!stopBackend) return
      try {
        await stopBackend()
      } catch (error) {
        console.error('[electron] Failed to stop backend:', error)
      }
    })()
  }
  return cleanupPromise
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow().catch((error) => {
      console.error('[electron] Failed to recreate window:', error)
    })
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.setSkipTaskbar(false)
  mainWindow.show()
  mainWindow.focus()
}

function hideMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.hide()
  mainWindow.setSkipTaskbar(true)
}

function quitApp() {
  if (isQuitting) return
  isQuitting = true
  cleanup().finally(() => {
    if (tray) {
      tray.destroy()
      tray = null
    }
    app.quit()
  })
}

async function scanWatchedFolders() {
  if (scanInProgress) {
    notify(
      'الفحص قيد التنفيذ / Scan in progress',
      'يرجى الانتظار حتى ينتهي الفحص الحالي. / Please wait for the current scan to finish.',
    )
    return
  }

  scanInProgress = true
  try {
    const { db } = await import('../backend/db/database.js')
    const folders = db
      .prepare('SELECT folder_path FROM watched_folders ORDER BY id')
      .all()
      .map((row) => row.folder_path)

    if (folders.length === 0) {
      notify(
        'لا توجد مجلدات مراقبة / No folders configured',
        'افتح المكتبة وأضف مجلدات أولاً. / Open the library and add folders first.',
      )
      showMainWindow()
      return
    }

    notify(
      'جارٍ فحص المجلدات / Scanning folders',
      `يتم فحص ${folders.length} مجلدًا. / Scanning ${folders.length} folder(s).`,
    )

    const { scanFolders } = await import('../backend/services/scanner.js')
    const summary = await scanFolders(folders)

    const markScanned = db.prepare(
      "UPDATE watched_folders SET last_scanned = datetime('now') WHERE folder_path = ?",
    )
    db.transaction(() => {
      for (const folder of folders) markScanned.run(folder)
    })()

    const { refreshWatcher } = await import('../backend/services/watcher.js')
    refreshWatcher()

    const errorNote =
      summary.errors.length > 0
        ? `\n${summary.errors.length} ملفًا تعذّر فهرسته. / ${summary.errors.length} file(s) failed.`
        : ''
    notify(
      'اكتمل الفحص / Scan complete',
      `تم فحص ${summary.scanned} ملفًا وأُضيف ${summary.added} كتابًا. / Scanned ${summary.scanned} file(s), added ${summary.added} book(s).${errorNote}`,
    )
  } catch (error) {
    console.error('[electron] Tray scan failed:', error)
    notify(
      'تعذّر فحص المجلدات / Scan failed',
      error?.message || String(error),
    )
  } finally {
    scanInProgress = false
  }
}

function showAboutDialog() {
  const options = {
    type: 'info',
    title: 'حول فوليو / About Folio',
    message: APP_NAME,
    detail: `مدير كتب إلكترونية محلي وسهل الوصول\nLocal-first accessible e-book manager\n\nVersion ${app.getVersion()}`,
    buttons: ['حسناً / OK'],
    defaultId: 0,
    noLink: true,
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    dialog.showMessageBox(mainWindow, options)
  } else {
    dialog.showMessageBox(options)
  }
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    {
      label: 'فتح مكتبة فوليو / Open Library',
      click: () => showMainWindow(),
    },
    {
      label: 'فحص المجلدات الآن / Scan Folders',
      click: () => scanWatchedFolders(),
    },
    { type: 'separator' },
    {
      label: 'إنهاء البرنامج / Quit',
      click: () => quitApp(),
    },
  ])
}

function createTray() {
  if (tray) return
  try {
    const source = nativeImage.createFromPath(getIconPath())
    if (source.isEmpty()) {
      throw new Error(`Tray icon not found at ${getIconPath()}`)
    }
    const size = process.platform === 'darwin' ? 18 : 32
    tray = new Tray(source.resize({ width: size, height: size, quality: 'best' }))
    tray.setToolTip(APP_NAME)
    tray.setContextMenu(buildTrayMenu())
    tray.on('click', () => showMainWindow())
    tray.on('double-click', () => showMainWindow())
  } catch (error) {
    tray = null
    console.error('[electron] System tray unavailable:', error)
  }
}

function createApplicationMenu() {
  const template = [
    {
      label: 'ملف / File',
      submenu: [
        {
          label: 'فتح المكتبة / Open Library',
          click: () => showMainWindow(),
        },
        {
          label: 'فحص المجلدات الآن / Scan Folders',
          click: () => scanWatchedFolders(),
        },
        { type: 'separator' },
        {
          label: 'إخفاء إلى شريط النظام / Hide to Tray',
          accelerator: 'CmdOrCtrl+Shift+H',
          click: () => hideMainWindow(),
        },
        { type: 'separator' },
        {
          label: 'إنهاء البرنامج / Quit',
          accelerator: 'CmdOrCtrl+Q',
          click: () => quitApp(),
        },
      ],
    },
    {
      label: 'عرض / View',
      submenu: [
        { role: 'zoomIn', label: 'تكبير / Zoom In' },
        { role: 'zoomOut', label: 'تصغير / Zoom Out' },
        { role: 'resetZoom', label: 'الحجم الأصلي / Actual Size' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'ملء الشاشة / Fullscreen' },
      ],
    },
    {
      label: 'مساعدة / Help',
      submenu: [
        {
          label: 'حول فوليو / About Folio',
          click: () => showAboutDialog(),
        },
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

async function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) return mainWindow
  if (windowCreationPromise) return windowCreationPromise

  windowCreationPromise = (async () => {
    process.env.USER_DATA_PATH = app.getPath('userData')

    const backend = await import('../backend/server.js')
    const started = await backend.startServer(0)
    stopBackend = backend.stopServer
    configureMediaPermissions(started.url)

    mainWindow = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 1024,
      minHeight: 700,
      show: false,
      backgroundColor: '#FAF9F6',
      title: APP_NAME,
      icon: getIconPath(),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    })

    mainWindow.setMenuBarVisibility(false)

    mainWindow.once('ready-to-show', () => {
      if (!mainWindow) return
      mainWindow.maximize()
      mainWindow.show()
    })

    mainWindow.on('close', (event) => {
      if (isQuitting) return

      if (!tray) {
        isQuitting = true
        cleanup().finally(() => app.quit())
        return
      }

      event.preventDefault()
      hideMainWindow()
      if (!hasShownTrayHint) {
        hasShownTrayHint = true
        notify(
          'فوليو يعمل في الخلفية / Folio is still running',
          'يبقى فوليو في شريط النظام لمواصلة فهرسة الكتب. افتحه من أيقونة شريط النظام أو أنهِ البرنامج من هناك.\nFolio stays in the system tray to keep indexing books. Open it from the tray icon or quit from there.',
        )
      }
    })

    mainWindow.on('closed', () => {
      mainWindow = null
    })

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

    await mainWindow.loadURL(started.url)
    return mainWindow
  })()

  try {
    return await windowCreationPromise
  } finally {
    windowCreationPromise = null
  }
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.on('activate', () => {
    showMainWindow()
  })

  app
    .whenReady()
    .then(async () => {
      process.env.USER_DATA_PATH = app.getPath('userData')
      createApplicationMenu()
      await createWindow()
      createTray()
    })
    .catch((error) => {
      console.error('[electron] Failed to start:', error)
      dialog.showErrorBox(
        'تعذّر تشغيل المكتبة',
        error?.message || String(error),
      )
      quitApp()
    })
}

app.on('before-quit', (event) => {
  if (isQuitting) return
  event.preventDefault()
  isQuitting = true
  cleanup().finally(() => {
    if (tray) {
      tray.destroy()
      tray = null
    }
    app.quit()
  })
})

app.on('will-quit', () => {
  if (tray) {
    tray.destroy()
    tray = null
  }
})
