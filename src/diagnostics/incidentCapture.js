import { browserReplayEnvironment } from '../lab/quickRaceReplayEnvironment.js';
import { incidentConfig, replayIncident, sealIncident } from './incidentReplay.js';
import { FINITE_TIMING_GATES } from '../lab/timingGates.js';

const byId = id => document.getElementById(id);
const MAX_FILE_BYTES = 64 * 1024 * 1024;

export function mountIncidentCapture(lab) {
  if (!lab || byId('v2-incident-actions')) return;
  const row = document.createElement('div');
  row.id = 'v2-incident-actions';
  row.innerHTML = '<p>Diagnóstico solo com o circuito e o clima selecionados. A tentativa pode ser exportada sem volta válida. A captura fica neste navegador até você baixar o arquivo.</p>'
    + '<label class="v2-check"><input type="checkbox" id="v2-incident-finite-timing" checked> Cronometragem 3.9.6 · passagem dentro dos limites</label>'
    + '<div class="v2-actions"><button type="button" id="v2-incident-start">Iniciar solo com captura</button></div>'
    + '<label for="v2-incident-file">Verificar arquivo de incidente</label>'
    + '<input id="v2-incident-file" type="file" accept=".json,application/json">'
    + '<p id="v2-incident-status" role="status"></p>';
  byId('v2-lab-error').before(row);
  const status = byId('v2-incident-status');
  const fileInput = byId('v2-incident-file');
  fileInput.addEventListener('change', async () => {
    const [file] = fileInput.files;
    if (!file) return;
    fileInput.disabled = true;
    status.textContent = 'Reproduzindo os comandos no simulador…';
    try {
      if (file.size > MAX_FILE_BYTES) throw Error('Arquivo de incidente excede 64 MiB.');
      const result = await replayIncident(JSON.parse(await file.text()));
      status.textContent = `Incidente verificado · tick ${result.tick} · ${result.samples} amostras físicas idênticas.`;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      fileInput.value = '';
      fileInput.disabled = false;
    }
  });

  const launch = byId('v2-incident-start');
  const start = async config => {
    launch.disabled = true;
    status.textContent = 'Verificando o ambiente de replay…';
    try {
      const environment = await browserReplayEnvironment();
      if (!byId('v2-lab-dialog').open && !lab.current) return;
      const current = lab.start({ ...config, telemetry: true });
      const initial = current.hash();
      byId('v2-lab-dialog').close();
      status.textContent = '';
      const actions = byId('v2-lab-toolbar').querySelector('.v2-actions');
      byId('v2-lab-export').remove();
      // Restart through the capture entry point so the new attempt has its own initial state.
      const restart = byId('v2-lab-restart');
      const replaceRestart = restart.cloneNode(true);
      restart.replaceWith(replaceRestart);
      replaceRestart.addEventListener('click', () => start(config));
      const toolbar = byId('v2-lab-toolbar');
      const keys = new AbortController();
      const lifecycle = new MutationObserver(() => {
        if (!toolbar.isConnected) { keys.abort(); lifecycle.disconnect(); }
      });
      lifecycle.observe(document.body, { childList: true });
      window.addEventListener('keydown', event => {
        if (event.code !== 'KeyR' || event.target.closest?.('input,select,textarea,dialog')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) start(config);
      }, { capture: true, signal: keys.signal });
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'v2-incident-export';
      button.textContent = 'Pausar e exportar incidente';
      actions.append(button);
      button.addEventListener('click', async () => {
        if (current.tick < 1) {
          byId('v2-lab-status').textContent = 'Aguarde a largada para gravar comandos.';
          return;
        }
        button.disabled = true;
        current.pause();
        try {
          const tick = current.tick;
          const snapshot = current.snapshot();
          const humanCommands = current.inputTape();
          const telemetry = current.handlingTelemetry();
          const final = current.hash();
          const data = await sealIncident({ config, environment, tick, snapshot, humanCommands, telemetry,
            initialStateSha256: await initial, finalStateSha256: await final });
          const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = `quick-grid-v2-incidente-${Date.now()}.json`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
          if (lab.current === current) byId('v2-lab-status').textContent = error.message;
        } finally {
          button.disabled = false;
        }
      });
    } catch (error) {
      status.textContent = error.message;
      if (lab.current) byId('v2-lab-status').textContent = error.message;
    } finally {
      launch.disabled = false;
    }
  };
  launch.addEventListener('click', () => start(incidentConfig(Number(byId('v2-lab-track').value),
    byId('v2-lab-condition').value === 'wet', byId('v2-incident-finite-timing').checked ? FINITE_TIMING_GATES : undefined)));
}
