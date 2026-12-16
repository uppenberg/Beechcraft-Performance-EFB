import { persistAirportSelection, showAirportSelectionError, updateRunwaySuggestion } from './airport-ui.js';
import { AppState } from './app-state.js';
import { clearAirportMetar } from './results-ui.js';
import { CUSTOM_AIRPORT_ENABLED_KEY, isCustomAirportEnabled, loadAirportDatabase, loadAirportDatabaseRows, loadCustomAirports, populateAirportSelects, restoreSavedMetar, saveCustomAirports } from './workbook-data.js';


// Custom airports, settings, and service worker controls

let activeSettingsTasks = 0;
let offlineIndicatorStatus = { message: '', state: '' };
let appUpdateAvailable = false;
let airportSourceRevision = 0;
function setSettingsTaskActive(active) {
  activeSettingsTasks = Math.max(0, activeSettingsTasks + (active ? 1 : -1));
  document.getElementById('settings-toggle')?.classList.toggle('is-loading', activeSettingsTasks > 0);
}

function setOfflineErrorIndicator(message = '', state = '') {
  offlineIndicatorStatus = { message, state };
  renderOfflineIndicator();
}

function renderOfflineIndicator() {
  const indicator = document.getElementById('offline-error-indicator');
  const tooltip = document.getElementById('offline-error-tooltip');
  if (!indicator || !tooltip) return;
  const { message, state } = offlineIndicatorStatus;
  const shownState = appUpdateAvailable ? 'update' : state;
  const shownMessage = appUpdateAvailable
    ? 'A new app version is ready to install. Open Settings and choose Install app update.'
    : message;
  const hasStatus = Boolean(message);
  indicator.hidden = !(appUpdateAvailable || hasStatus);
  indicator.classList.toggle('is-warning', shownState === 'warning' || shownState === 'update');
  indicator.classList.toggle('is-error', shownState === 'error');
  indicator.classList.toggle('is-ready', shownState === 'ready');
  tooltip.classList.toggle('is-warning', shownState === 'warning' || shownState === 'update');
  tooltip.classList.toggle('is-error', shownState === 'error');
  tooltip.classList.toggle('is-ready', shownState === 'ready');
  indicator.textContent = shownState === 'ready' ? '✓' : shownState === 'update' ? '↑' : '!';
  indicator.setAttribute('aria-label', shownState === 'update' ? 'App update available' : shownState === 'ready' ? 'Offline files ready' : shownState === 'warning' ? 'Offline files missing' : 'Offline file download problem');
  tooltip.textContent = shownState === 'ready'
    ? `${message} Offline files are ready for use.`
    : shownMessage
      ? `${shownState === 'update' ? '' : shownState === 'warning' ? 'Some offline files are missing. ' : 'Offline files could not be checked or downloaded. '}${shownMessage}`
      : '';
  if ((!hasStatus && !appUpdateAvailable) || shownState === 'ready') {
    indicator.setAttribute('aria-expanded', 'false');
    tooltip.hidden = true;
  }
}

export function isLocalDevelopmentHost(location = window.location) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
    location.port === '5500';
}

export function updateCustomAirportIndicator() {
  const enabled = isCustomAirportEnabled();
  const customIcaos = new Set(loadCustomAirports().map((airport) => airport.ICAO));
  ['to', 'ldg'].forEach((prefix) => {
    const input = document.getElementById(`${prefix}-airport-icao`);
    if (!input) return;
    const usesCustomAirport = enabled && customIcaos.has(input.value.trim().toUpperCase());
    input.classList.toggle('custom-airport-active', usesCustomAirport);
    input.title = usesCustomAirport ? 'Runway data comes from your saved custom airport.' : '';
    const badge = input.parentElement.querySelector('.custom-airport-badge');
    if (badge) badge.hidden = !usesCustomAirport;
  });
}

export async function applyAirportSource() {
  const revision = ++airportSourceRevision;
  const previous = Object.fromEntries(['to', 'ldg'].map((prefix) => [prefix, {
    selection: JSON.stringify(AppState.airportSelection[prefix]),
    speed: { ...document.getElementById(`${prefix}-wind-spd`)?.dataset },
    status: document.getElementById(`${prefix}-metar-weather-status`)?.textContent,
    statusKind: document.getElementById(`${prefix}-metar-weather-status`)?.dataset.kind,
  }]));
  document.dispatchEvent(new Event('airport-source-changing'));
  let airports;
  try {
    airports = await loadAirportDatabase();
  } catch (error) {
    if (revision === airportSourceRevision) document.dispatchEvent(new Event('airport-source-failed'));
    throw error;
  }
  if (revision !== airportSourceRevision) return;
  AppState.globalData.airports = airports;
  populateAirportSelects({ preserveCurrent: true });
  let selectionSaveFailed = false;
  ['to', 'ldg'].forEach((prefix) => {
    try { persistAirportSelection(prefix); } catch { selectionSaveFailed = true; }
    if (previous[prefix].selection !== JSON.stringify(AppState.airportSelection[prefix])) {
      clearAirportMetar(prefix);
      restoreSavedMetar(prefix);
    } else {
      const speed = document.getElementById(`${prefix}-wind-spd`);
      if (speed) ['variableWind', 'metarGust'].forEach((key) => {
          if (previous[prefix].speed[key] !== undefined) speed.dataset[key] = previous[prefix].speed[key];
          else delete speed.dataset[key];
      });
      const status = document.getElementById(`${prefix}-metar-weather-status`);
      if (status) { status.textContent = previous[prefix].status || ''; status.hidden = !status.textContent; status.dataset.kind = previous[prefix].statusKind || ''; }
    }
    updateRunwaySuggestion(prefix, '');
  });
  showAirportSelectionError(selectionSaveFailed
    ? 'Airport source changed, but airport selections could not be saved. Allow device storage and select them again.' : '');
  updateCustomAirportIndicator();
  document.dispatchEvent(new Event('airport-source-changed'));
}

export function setupCustomAirportUi() {
  const checkbox = document.getElementById('custom-airport-checkbox');
  const editButton = document.getElementById('edit-custom-airports-button');
  const dialog = document.getElementById('custom-airport-dialog');
  const form = document.getElementById('custom-airport-form');
  const list = document.getElementById('custom-airport-list');
  const errorElement = document.getElementById('custom-airport-error');
  const panel = document.getElementById('settings-panel');
  const toggle = document.getElementById('settings-toggle');
  const confirmDialog = document.getElementById('custom-airport-confirm-dialog');
  const confirmTitle = document.getElementById('custom-airport-confirm-title');
  const confirmDetails = document.getElementById('custom-airport-confirm-details');
  const confirmCancel = document.getElementById('custom-airport-confirm-cancel');
  const confirmAccept = document.getElementById('custom-airport-confirm-accept');
  if (!checkbox || !editButton || !dialog || !form || !list || !confirmDialog ||
      !confirmTitle || !confirmDetails || !confirmCancel || !confirmAccept) return;

  confirmCancel.addEventListener('click', () => confirmDialog.close('cancel'));
  confirmAccept.addEventListener('click', () => confirmDialog.close('confirm'));
  confirmDialog.addEventListener('click', (event) => event.stopPropagation());
  confirmDialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.stopPropagation();
  });

  const dispatchUsesAirport = (icao) => [...document.querySelectorAll('.dispatch-card [data-field="icao"]')]
    .some((input) => input.value.trim().toUpperCase() === icao);
  const flightPagesUsing = (rows) => ['to', 'ldg'].filter((prefix) => {
    const selection = AppState.airportSelection[prefix];
    return rows.some((row) => row.ICAO === selection.icao && row.RWY === selection.runway);
  }).map((prefix) => prefix === 'to' ? 'Take-off' : 'Landing');

  const confirmSourceChange = async (action, rows, recovery = false, editing = false) => {
    const dispatchAffected = rows.some((row) => dispatchUsesAirport(row.ICAO));
    const pages = flightPagesUsing(rows);
    const savedLanding = { rows, affected: false };
    document.dispatchEvent(new CustomEvent('dispatch-saved-landing-query', { detail: savedLanding }));
    if (!dispatchAffected && !pages.length && !savedLanding.affected && !recovery) return true;
    const details = [];
    if (recovery) details.push('Saved custom airport data could not be read. Disable Custom Airport and reload to use the database. The saved data will be kept.');
    if (pages.length) details.push(editing
      ? `${pages.join(' and ')} uses this runway. Its performance data will change; review those pages and recalculate.`
      : `${pages.join(' and ')} uses a selected runway that will no longer be available. Review those pages and select a runway again.`);
    if (dispatchAffected) details.push('Dispatch uses this airport and will no longer be verified. Recalculate and verify the plan again.');
    if (savedLanding.affected) details.push('Saved verified Landing choices will be cleared. Recalculate and verify Dispatch to restore them.');
    if (action === 'Disable Custom Airport?') details.push('Saved custom airports will be kept.');
    confirmTitle.textContent = action;
    confirmDetails.replaceChildren(...details.map((detail) => {
      const paragraph = document.createElement('p');
      paragraph.textContent = detail;
      return paragraph;
    }));
    confirmAccept.textContent = editing ? 'Yes, save' : action === 'Disable Custom Airport?' ? 'Yes, disable' : 'Yes, delete';
    confirmDialog.returnValue = '';
    return new Promise((resolve) => {
      confirmDialog.addEventListener('close', () => resolve(confirmDialog.returnValue === 'confirm'), { once: true });
      confirmDialog.showModal();
    });
  };

  const fields = {
    'ICAO': 'ca-icao',
    'RWY': 'ca-rwy',
    'RWY Elev [ft] (B6)': 'ca-elev',
    'TORA [m] (C6)': 'ca-tora',
    'TODA [m](D6)': 'ca-toda',
    'ASDA [m](E6)': 'ca-asda',
    'LDA [m](F6)': 'ca-lda',
    'Slope [%](G6)': 'ca-slope',
    'RWYHDG [°](H6)': 'ca-hdg',
    'min climb gradient OEI(I6)': 'ca-grad',
  };

  const showError = (message) => {
    errorElement.textContent = message;
    errorElement.hidden = !message;
  };

  const refreshAfterMutation = async () => {
    try {
      if (isCustomAirportEnabled()) await applyAirportSource();
      return true;
    } catch (error) {
      // Storage may fail before applyAirportSource can signal the transition.
      document.dispatchEvent(new Event('airport-source-changing'));
      document.dispatchEvent(new Event('airport-source-failed'));
      console.error('Could not refresh airport source after saving:', error);
      showError('The runway change was saved, but airport data could not be refreshed. Allow device storage and reload the app before using it.');
      return false;
    }
  };

  const renderList = () => {
    let rows;
    try {
      rows = loadCustomAirports({ strict: true });
    } catch {
      showError('Could not read saved runways from device storage. Allow storage and retry.');
      return;
    }
    list.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'custom-airport-empty';
      empty.textContent = 'No custom runways saved yet.';
      list.appendChild(empty);
      return;
    }
    rows.forEach((row) => {
      const item = document.createElement('div');
      item.className = 'custom-airport-item';
      const label = document.createElement('span');
      label.textContent = `${row.ICAO} RWY ${row.RWY} · ${row['Engine out climb path']}`;
      const actions = document.createElement('div');
      actions.className = 'custom-airport-item-actions';
      const editRow = document.createElement('button');
      editRow.type = 'button';
      editRow.textContent = 'Edit';
      editRow.addEventListener('click', () => {
        Object.entries(fields).forEach(([key, id]) => {
          document.getElementById(id).value = row[key] ?? '';
        });
        document.getElementById('ca-turning').checked = row['Engine out climb path'] === 'Turning';
        showError('');
      });
      const deleteRow = document.createElement('button');
      deleteRow.type = 'button';
      deleteRow.textContent = 'Delete';
      deleteRow.addEventListener('click', async () => {
        let current;
        try {
          current = loadCustomAirports({ strict: true });
        } catch {
          showError('Could not read saved runways from device storage. Allow storage and retry.');
          return;
        }
        let index = current.findIndex((item) => item.ICAO === row.ICAO && item.RWY === row.RWY);
        if (index < 0) {
          renderList();
          return;
        }
        if (isCustomAirportEnabled() && !await confirmSourceChange(`Delete ${row.ICAO} runway ${row.RWY}?`, [row])) return;
        try {
          current = loadCustomAirports({ strict: true });
        } catch {
          showError('Could not read saved runways from device storage. Allow storage and retry.');
          return;
        }
        index = current.findIndex((item) => item.ICAO === row.ICAO && item.RWY === row.RWY);
        if (index < 0) {
          renderList();
          return;
        }
        current.splice(index, 1);
        try {
          saveCustomAirports(current);
        } catch {
          showError('Could not delete the runway from device storage. Free space or allow storage, then retry.');
          return;
        }
        if (!await refreshAfterMutation()) return;
        showError('');
        renderList();
      });
      actions.append(editRow, deleteRow);
      item.append(label, actions);
      list.appendChild(item);
    });
  };

  const syncEditButton = () => {
    checkbox.checked = isCustomAirportEnabled();
    editButton.hidden = !checkbox.checked;
  };
  syncEditButton();

  window.addEventListener('storage', (event) => {
    if (![CUSTOM_AIRPORT_ENABLED_KEY, 'custom_airports'].includes(event.key)) return;
    syncEditButton();
    renderList();
    applyAirportSource().catch((error) => {
      showAirportSelectionError(`Could not switch airport source: ${error.message}`);
    });
  });

  checkbox.addEventListener('change', async () => {
    const previous = !checkbox.checked;
    let rows = [];
    let recovery = false;
    try {
      if (!checkbox.checked) rows = loadCustomAirports({ strict: true });
    } catch (error) {
      if (AppState.appInitializationFailed && error.name === 'InvalidCustomAirportDataError') recovery = true;
      else {
        checkbox.checked = previous;
        showAirportSelectionError('Could not read saved custom airports. Allow device storage and retry.');
        return;
      }
    }
    if (!checkbox.checked) {
      checkbox.checked = previous;
      if (!await confirmSourceChange('Disable Custom Airport?', rows, recovery)) return;
      checkbox.checked = false;
    }
    try {
      localStorage.setItem(CUSTOM_AIRPORT_ENABLED_KEY, String(checkbox.checked));
    } catch {
      checkbox.checked = previous;
      syncEditButton();
      showAirportSelectionError('Could not change custom airport setting. Free space or allow device storage, then retry.');
      return;
    }
    syncEditButton();
    if (recovery) { window.location.reload(); return; }
    try {
      await applyAirportSource();
    } catch (error) {
      localStorage.setItem(CUSTOM_AIRPORT_ENABLED_KEY, String(previous));
      syncEditButton();
      document.dispatchEvent(new Event('airport-source-failed'));
      console.error('Could not switch airport source:', error);
      showAirportSelectionError(`Could not switch airport source: ${error.message}`);
    }
  });

  function openDialog() {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    showError('');
    renderList();
    if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
  }

  form.addEventListener('focusin', (event) => {
    if (event.target.matches('input:not([type="checkbox"])')) event.target.select();
  });

  editButton.addEventListener('click', openDialog);
  document.getElementById('custom-airport-close').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const row = {};
    for (const [key, id] of Object.entries(fields)) {
      const value = document.getElementById(id).value.trim();
      if (value === '' || (key !== 'ICAO' && key !== 'RWY' && !Number.isFinite(Number(value)))) {
        showError(`Enter a valid value for ${key.replace(/\s*\(.*\)$/, '')}.`);
        return;
      }
      row[key] = key === 'ICAO' || key === 'RWY' ? value.toUpperCase() : String(Number(value));
    }
    if (!/^[A-Z0-9]{4}$/.test(row.ICAO)) {
      showError('ICAO must be 4 letters or digits.');
      return;
    }
    if (!/^[A-Z0-9][A-Z0-9./-]*$/.test(row.RWY) || /^[1-9][LCR]?$/.test(row.RWY)) {
      showError('Enter a valid runway identifier (for example 09 or 09L).');
      return;
    }
    let databaseAirports;
    try {
      databaseAirports = await loadAirportDatabaseRows();
    } catch (error) {
      showError(`Could not check ICAO against the airport database: ${error.message}`);
      return;
    }
    if (databaseAirports.some((airport) => airport.ICAO === row.ICAO)) {
      showError(`${row.ICAO} already exists in the airport database. Choose a different ICAO for a custom airport.`);
      return;
    }
    row['Engine out climb path'] = document.getElementById('ca-turning').checked ? 'Turning' : 'Straight';

    let rows;
    try {
      rows = loadCustomAirports({ strict: true });
    } catch {
      showError('Could not read saved runways from device storage. Allow storage and retry.');
      return;
    }
    let existing = rows.findIndex((item) => item.ICAO === row.ICAO && item.RWY === row.RWY);
    const sameRow = (left, right) => left && right &&
      [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) => left[key] === right[key]);
    if (existing >= 0 && sameRow(rows[existing], row)) {
      showError('');
      form.reset();
      return;
    }
    if (existing >= 0 && isCustomAirportEnabled()) {
      const previous = rows[existing];
      if (!await confirmSourceChange(`Save changes to ${row.ICAO} runway ${row.RWY}?`, [previous], false, true)) return;
      try { rows = loadCustomAirports({ strict: true }); }
      catch {
        showError('Could not read saved runways from device storage. Allow storage and retry.');
        return;
      }
      existing = rows.findIndex((item) => item.ICAO === row.ICAO && item.RWY === row.RWY);
      if (existing < 0 || !sameRow(rows[existing], previous)) {
        showError('The saved runway changed while the confirmation was open. Review it and retry.');
        renderList();
        return;
      }
    }
    if (existing >= 0) rows[existing] = row;
    else rows.push(row);
    try {
      saveCustomAirports(rows);
    } catch {
      showError('Could not save the runway to device storage. Free space or allow storage, then retry.');
      return;
    }
    if (!await refreshAfterMutation()) return;
    showError('');
    form.reset();
    renderList();
  });
}

export function setupSettingsMenu() {
  const toggle = document.getElementById('settings-toggle');
  const panel = document.getElementById('settings-panel');
  const updateButton = document.getElementById('check-updates-button');
  const updateDialog = document.getElementById('app-update-dialog');
  const installUpdateButton = document.getElementById('app-update-install');
  const laterUpdateButton = document.getElementById('app-update-later');
  const helpDialog = document.getElementById('help-dialog');
  const openHelpButton = document.getElementById('open-help-button');
  const helpCloseBtn = document.getElementById('help-close-btn');
  const helpCloseBtnFooter = document.getElementById('help-close-btn-footer');

  if (!toggle || !panel || !updateButton) return;
  if (isLocalDevelopmentHost()) {
    updateButton.disabled = true;
    updateButton.title = 'App updates are disabled while using Live Server.';
    setUpdateStatus('App updates are disabled while using Live Server.');
    const offlineButton = document.getElementById('offline-data-retry');
    if (offlineButton) {
      offlineButton.disabled = true;
      offlineButton.title = 'Offline file checks are disabled while using Live Server.';
    }
  }
  setupCustomAirportUi();
  setupOfflineReadiness();

  document.getElementById('offline-error-indicator')?.addEventListener('click', () => {
    const indicator = document.getElementById('offline-error-indicator');
    const tooltip = document.getElementById('offline-error-tooltip');
    const open = indicator.getAttribute('aria-expanded') !== 'true';
    indicator.setAttribute('aria-expanded', String(open));
    tooltip.hidden = !open;
  });
  document.addEventListener('click', (event) => {
    const indicator = document.getElementById('offline-error-indicator');
    const tooltip = document.getElementById('offline-error-tooltip');
    if (!tooltip?.hidden && !indicator?.contains(event.target) && !tooltip.contains(event.target)) {
      tooltip.hidden = true;
      indicator?.setAttribute('aria-expanded', 'false');
    }
  });

  toggle.addEventListener('click', () => {
    const isOpen = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!isOpen));
    panel.hidden = isOpen;
  });

  document.addEventListener('click', (event) => {
    if (!panel.hidden && !event.target.closest('.settings-menu')) {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    }
  });

  // Help dialog
  function openHelpDialog() {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (helpDialog && typeof helpDialog.showModal === 'function') {
      helpDialog.showModal();
    }
  }

  function closeHelpDialog() {
    helpDialog?.close();
  }

  openHelpButton?.addEventListener('click', openHelpDialog);
  helpCloseBtn?.addEventListener('click', closeHelpDialog);
  helpCloseBtnFooter?.addEventListener('click', closeHelpDialog);
  helpDialog?.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeHelpDialog();
  });

  // TOC links — scroll within dialog instead of following href anchors
  helpDialog?.querySelectorAll('.help-toc a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const target = helpDialog.querySelector(link.getAttribute('href'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  updateButton.addEventListener('click', () => {
    if (appUpdateAvailable) installPendingAppUpdate();
    else checkForAppUpdate();
  });
  installUpdateButton?.addEventListener('click', () => {
    updateDialog?.close();
    installPendingAppUpdate();
  });
  laterUpdateButton?.addEventListener('click', () => updateDialog?.close());
  updateDialog?.addEventListener('cancel', () => {
    updateDialog.close();
  });
}

export function setUpdateStatus(message) {
  const status = document.getElementById('update-status');
  if (status) status.textContent = message;
}

export function setOfflineDataStatus(message, state = '') {
  const status = document.getElementById('offline-data-status');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('is-ready', state === 'ready');
  status.classList.toggle('is-error', state === 'error');
  setOfflineErrorIndicator(['ready', 'error', 'warning'].includes(state) ? message : '', state);
}

export async function waitForServiceWorkerReady(timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error('Timed out while starting offline support.'));
    }, timeoutMs);
    navigator.serviceWorker.ready.then(
      (registration) => {
        window.clearTimeout(timeout);
        resolve(registration);
      },
      (error) => {
        window.clearTimeout(timeout);
        reject(error);
      }
    );
  });
}

export async function getOfflineDataWorker({ retry = false } = {}) {
  if (isLocalDevelopmentHost()) {
    throw new Error('Offline file checks are unavailable while using Live Server.');
  }
  if (!('serviceWorker' in navigator)) {
    throw new Error('Offline file checks are not supported in this browser.');
  }

  let registration = AppState.appServiceWorkerRegistration || await navigator.serviceWorker.getRegistration();
  if (registration) AppState.appServiceWorkerRegistration = registration;
  let worker = navigator.serviceWorker.controller || registration?.active;
  if (worker) return worker;
  if (!retry) throw new Error('Open the app online once so offline support can start.');

  // A failed first install can leave a stale registration without a usable worker.
  // Registering again restarts that path; register() already starts its update check.
  const hasUsableRegistration = registration && (
    registration.active ||
    registration.waiting ||
    (registration.installing && registration.installing.state !== 'redundant')
  );
  if (!hasUsableRegistration) {
    const workerUrl = `./sw.js?v=${encodeURIComponent(window.APP_VERSION)}`;
    registration = await navigator.serviceWorker.register(workerUrl, {
      updateViaCache: 'none',
    });
    AppState.appServiceWorkerRegistration = registration;
  }

  const installingWorker = registration.installing;
  if (installingWorker) await waitForServiceWorkerInstall(installingWorker);
  if (!registration.active && !registration.waiting) {
    registration = await waitForServiceWorkerReady();
    AppState.appServiceWorkerRegistration = registration;
  }

  worker = navigator.serviceWorker.controller || registration.active || registration.waiting;
  if (!worker) throw new Error('Offline support could not start. Connect to the internet and retry.');
  return worker;
}

export async function requestOfflineDataWorkerMessage(type) {
  const worker = await getOfflineDataWorker({ retry: type === 'RETRY_OFFLINE_DATA' });

  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error('The offline file check timed out.'));
    }, 60000);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timeout);
      channel.port1.close();
      resolve(event.data);
    };
    channel.port1.onmessageerror = () => {
      window.clearTimeout(timeout);
      channel.port1.close();
      reject(new Error('Could not read the offline file check result.'));
    };
    try {
      worker.postMessage({ type }, [channel.port2]);
    } catch (error) {
      window.clearTimeout(timeout);
      channel.port1.close();
      channel.port2.close();
      reject(error);
    }
  });
}

export async function updatePersistentStorageStatus(request = false) {
  const status = document.getElementById('offline-storage-status');
  if (!status) return;
  const storage = navigator.storage;
  if (!storage?.persisted) {
    status.textContent = 'Storage protection is unavailable in this browser.';
    return;
  }

  try {
    let persistent = await storage.persisted();
    if (!persistent && request && storage.persist) persistent = await storage.persist();
    status.textContent = persistent
      ? 'Persistent storage is enabled for this app.'
      : 'Storage is best-effort; the device may clear offline files. Recheck before relying on offline use.';
  } catch (error) {
    status.textContent = 'Could not check storage protection. Recheck offline files before use.';
    console.warn('Could not check persistent storage:', error);
  }
}

export async function checkOfflineData({ retry = false, requestPersistence = false } = {}) {
  const button = document.getElementById('offline-data-retry');
  const reloadButton = document.getElementById('offline-app-reload');
  if (button) button.disabled = true;
  if (reloadButton) reloadButton.hidden = true;
  setSettingsTaskActive(true);
  setOfflineDataStatus(retry ? 'Checking and downloading missing files…' : 'Checking offline files…');
  try {
    if (requestPersistence) await updatePersistentStorageStatus(true);
    const result = await requestOfflineDataWorkerMessage(
      retry ? 'RETRY_OFFLINE_DATA' : 'CHECK_OFFLINE_DATA'
    );
    if (result.ready) {
      setOfflineDataStatus(
        AppState.appInitializationFailed && retry
          ? `✓ All ${result.total} files are available offline. Reload to retry app initialization.`
          : `✓ All ${result.total} app and performance files are available offline.`,
        'ready'
      );
      if (AppState.appInitializationFailed && retry && reloadButton) reloadButton.hidden = false;
    } else if (result.error) {
      setOfflineDataStatus(`Could not check offline files: ${result.error}`, 'error');
    } else if (retry) {
      const storageFailure = result.failed?.some((failure) => failure.reason?.includes('QuotaExceededError'));
      setOfflineDataStatus(
        storageFailure
          ? `${result.missing.length} file(s) could not be saved. Free device storage and retry the offline download.`
          : `${result.missing.length} file(s) could not be downloaded. Connect to the internet and retry.`,
        'error'
      );
    } else {
      setOfflineDataStatus(
        `${result.missing.length} file(s) are missing. Connect to the internet and tap Check / download.`,
        'warning'
      );
    }
  } catch (error) {
    setOfflineDataStatus(`${error.message} Connect to the internet and retry.`, 'error');
  } finally {
    if (button) button.disabled = false;
    setSettingsTaskActive(false);
  }
}

export function setupOfflineReadiness() {
  const button = document.getElementById('offline-data-retry');
  const reloadButton = document.getElementById('offline-app-reload');
  button?.addEventListener('click', () => {
    checkOfflineData({ retry: true, requestPersistence: true });
  });
  reloadButton?.addEventListener('click', () => window.location.reload());
  updatePersistentStorageStatus();
}

export function setUpdateAvailable(isAvailable) {
  const toggle = document.getElementById('settings-toggle');
  const updateButton = document.getElementById('check-updates-button');
  const updateSection = document.getElementById('app-update-section');
  const updateBadge = document.getElementById('app-update-badge');
  if (!toggle || !updateButton) return;

  const newlyAvailable = isAvailable && !appUpdateAvailable;
  appUpdateAvailable = isAvailable;
  renderOfflineIndicator();
  toggle.classList.toggle('update-available', isAvailable);
  toggle.setAttribute('aria-label', isAvailable ? 'Open settings, update available' : 'Open settings');
  updateSection?.classList.toggle('is-update-available', isAvailable);
  if (updateBadge) updateBadge.hidden = !isAvailable;
  updateButton.textContent = isAvailable ? 'Install app update' : 'Check for app updates';
  if (isAvailable) {
    setUpdateStatus('A new app version is ready. Installing it will reload the app.');
    const updateDialog = document.getElementById('app-update-dialog');
    if (newlyAvailable && updateDialog && !updateDialog.open) updateDialog.showModal();
  }
}

export function watchForServiceWorkerUpdate(registration) {
  registration.addEventListener('updatefound', () => {
    const installingWorker = registration.installing;
    if (!installingWorker) return;

    installingWorker.addEventListener('statechange', () => {
      if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
        setUpdateAvailable(true);
      } else if (installingWorker.state === 'redundant') {
        setUpdateStatus('The update could not be installed. Check your connection and try again.');
      }
    });
  });
}

export async function registerAppServiceWorker() {
  if (isLocalDevelopmentHost()) return;

  if (!('serviceWorker' in navigator)) {
    setUpdateStatus('App updates are not supported in this browser.');
    setOfflineDataStatus('Offline file checks are not supported in this browser.', 'error');
    return;
  }

  try {
    setSettingsTaskActive(true);
    const workerUrl = `./sw.js?v=${encodeURIComponent(window.APP_VERSION)}`;
    AppState.appServiceWorkerRegistration = await navigator.serviceWorker.register(workerUrl, {
      updateViaCache: 'none'
    });

    let wasControlled = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Every open app tab must switch its document and modules together.
      // Do not reload when the first worker merely claims a newly installed app.
      if (wasControlled || AppState.reloadAfterServiceWorkerChange) window.location.reload();
      wasControlled = true;
    });

    watchForServiceWorkerUpdate(AppState.appServiceWorkerRegistration);

    if (AppState.appServiceWorkerRegistration.waiting && navigator.serviceWorker.controller) {
      setUpdateAvailable(true);
    } else {
      setUpdateStatus('Checking for app updates…');
    }

    await AppState.appServiceWorkerRegistration.update();
    if (AppState.appServiceWorkerRegistration.waiting && navigator.serviceWorker.controller) {
      setUpdateAvailable(true);
    } else if (!AppState.appServiceWorkerRegistration.installing) {
      setUpdateStatus('The app is up to date.');
    }
    navigator.serviceWorker.ready
      .then(() => checkOfflineData())
      .catch((error) => setOfflineDataStatus(`Could not start offline check: ${error.message}`, 'error'));
  } catch (error) {
    console.error('Could not register or check the app service worker:', error);
    setUpdateStatus('Could not check for updates. Check your connection and try again.');
    navigator.serviceWorker.getRegistration()
      .then((registration) => {
        if (navigator.serviceWorker.controller || registration?.active) {
          checkOfflineData();
        } else {
          setOfflineDataStatus('Open the app online once, then retry the offline download.', 'error');
        }
      })
      .catch((offlineError) => setOfflineDataStatus(
        `Could not check offline files: ${offlineError.message}`,
        'error'
      ));
  } finally {
    setSettingsTaskActive(false);
  }
}

export function waitForServiceWorkerInstall(worker) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      worker.removeEventListener('statechange', onStateChange);
      if (error) reject(error);
      else resolve();
    };
    const onStateChange = () => {
      if (worker.state === 'installed' || worker.state === 'activating' || worker.state === 'activated') {
        finish();
      } else if (worker.state === 'redundant') {
        finish(new Error('The app update worker became redundant before installation.'));
      }
    };
    const timeout = window.setTimeout(
      () => finish(new Error('Timed out while installing the app service worker.')),
      60000
    );
    onStateChange();
    if (!settled) worker.addEventListener('statechange', onStateChange);
  });
}

export function activateAppUpdate(worker) {
  AppState.reloadAfterServiceWorkerChange = true;
  setUpdateStatus('Installing the update and refreshing the app…');
  const updateButton = document.getElementById('check-updates-button');
  if (updateButton) updateButton.disabled = true;
  worker.postMessage({ type: 'SKIP_WAITING' });
}

function installPendingAppUpdate() {
  const worker = AppState.appServiceWorkerRegistration?.waiting;
  if (worker) activateAppUpdate(worker);
  else checkForAppUpdate();
}

async function getPublishedWorkerUrl() {
  const response = await fetch('./version.js', { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not fetch the app release version.');
  const marker = await response.text();
  const version = marker.match(/\bself\.APP_VERSION\s*=\s*(['"])([^'"\s]+)\1/)?.[2];
  if (!version) throw new Error('The app release version is missing.');
  return new URL(`./sw.js?v=${encodeURIComponent(version)}`, document.baseURI).href;
}

export async function checkForAppUpdate() {
  if (isLocalDevelopmentHost()) {
    setUpdateStatus('App updates are disabled while using Live Server.');
    return;
  }
  let registration = AppState.appServiceWorkerRegistration;
  const updateButton = document.getElementById('check-updates-button');
  if (!registration || !updateButton) {
    setUpdateStatus('App updates are not available until the app is connected securely.');
    return;
  }

  updateButton.disabled = true;
  setSettingsTaskActive(true);
  setUpdateStatus('Checking for app updates…');

  try {
    if (!registration.waiting) {
      const workerBeingInstalled = registration.installing;
      // A manual check can discover a release newer than this document. Register
      // the same versioned URL that the new document will use after activation.
      const publishedUrl = await getPublishedWorkerUrl();
      if (registration.active?.scriptURL === publishedUrl) {
        await registration.update();
      } else {
        registration = await navigator.serviceWorker.register(publishedUrl, { updateViaCache: 'none' });
        AppState.appServiceWorkerRegistration = registration;
      }
      const installingWorker = registration.installing || workerBeingInstalled;
      if (!registration.waiting && installingWorker) await waitForServiceWorkerInstall(installingWorker);
    }
    setUpdateAvailable(Boolean(registration.waiting));
    if (!registration.waiting) setUpdateStatus('The app is already up to date.');
  } catch (error) {
    console.error('Could not check for app updates:', error);
    setUpdateStatus('The update check failed. Check your connection and try again.');
  } finally {
    updateButton.disabled = AppState.reloadAfterServiceWorkerChange;
    setSettingsTaskActive(false);
  }
}

// 2. Ladda Excel-filen
