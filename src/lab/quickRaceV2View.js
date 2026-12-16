import { prepareQuickRaceV2 } from './quickRaceV2.js';
import { selectQuickRaceEngine } from './quickRaceRelease.js';
import { LAB_TRACKS } from './session.js';
import { listV2LocalData } from './quickRaceStorage.js';

const byId = id => document.getElementById(id);

export function mountQuickRaceV2Settings(playReplay) {
  const field = document.createElement('div');
  field.className = 'form-group v2-quick-race-field';
  field.innerHTML = '<label for="quick-race-physics">FÍSICA DA CORRIDA</label>'
    + '<select id="quick-race-physics" aria-describedby="quick-race-physics-help">'
    + '<option value="v1">Physics V1 · padrão</option><option value="v2">Physics V2 · candidata local</option></select>'
    + '<p id="quick-race-physics-help" class="start-status" role="status" hidden></p>'
    + '<div id="quick-race-v2-options" hidden>'
    + '<label class="v2-check"><input id="quick-race-v2-record-replay" type="checkbox"> Gravar replay local</label>'
    + '<label class="v2-check"><input id="quick-race-v2-telemetry" type="checkbox"> Telemetria local (C1, C3 e C6 em Interlagos)</label>'
    + '<div class="v2-actions"><button type="button" id="quick-race-v2-library-open">Recordes e replays V2</button></div></div>';
  byId('session-brief').before(field);
  const select = byId('quick-race-physics');
  select.value = selectQuickRaceEngine();
  const help = byId('quick-race-physics-help');
  const soloLabel = byId('gameMode-option-1')?.querySelector('strong');
  const soloDetail = byId('gameMode-option-1')?.querySelector('small');
  const value = id => byId(id).value;
  const read = () => prepareQuickRaceV2({
    trackId: Number(value('trackSelect')), condition: value('trackCondition'), mode: value('gameMode'),
    transmission: value('transMode'), laps: Number(value('lapCount')),
    opponents: Number(value('botCount')), difficulty: value('botDifficulty')
  });
  function describe() {
    const candidate = select.value === 'v2';
    if (soloLabel) soloLabel.textContent = candidate ? 'Treino solo' : 'Contrarrelógio';
    if (soloDetail) soloDetail.textContent = candidate ? 'Melhor volta válida na Physics V2' : 'Supere seu melhor tempo';
    help.hidden = !candidate;
    byId('quick-race-v2-options').hidden = !candidate;
    if (!candidate) { help.textContent = ''; return; }
    try {
      read();
      help.textContent = 'Sessão offline. Resultados V2 disponíveis para exportação local.';
    } catch (error) { help.textContent = error.message; }
  }
  select.addEventListener('change', describe);
  for (const id of ['trackSelect', 'gameMode', 'transMode']) byId(id).addEventListener('change', describe);
  describe();
  mountV2Library(playReplay);
  return {
    selected: () => selectQuickRaceEngine({ requested: select.value }) === 'v2',
    read,
    options: () => ({ telemetry: byId('quick-race-v2-telemetry').checked,
      recordReplay: byId('quick-race-v2-record-replay').checked }),
    restoreV1() { select.value = 'v1'; describe(); select.focus({ preventScroll: true }); }
  };
}

const trackNames = new Map(Object.entries(LAB_TRACKS).map(([name, id]) => [id, name === 'Monaco' ? 'Mônaco' : name]));
const formatTime = seconds => {
  const ms = Math.round(seconds * 1000);
  return `${Math.floor(ms / 60000)}:${(ms % 60000 / 1000).toFixed(3).padStart(6, '0')}`;
};

function mountV2Library(playReplay) {
  const dialog = document.createElement('dialog');
  dialog.className = 'v2-lab-dialog';
  dialog.setAttribute('aria-labelledby', 'quick-race-v2-library-title');
  dialog.innerHTML = '<h2 id="quick-race-v2-library-title">Recordes e replays V2</h2>'
    + '<p role="status"></p><h3>Melhores voltas válidas</h3><ul></ul>'
    + '<label for="quick-race-v2-replays">Replays salvos</label><select id="quick-race-v2-replays"></select>'
    + '<form method="dialog" class="v2-actions"><button type="button" id="quick-race-v2-play">Reproduzir</button>'
    + '<button autofocus>Fechar</button></form>';
  document.body.append(dialog);
  const open = byId('quick-race-v2-library-open'), play = byId('quick-race-v2-play');
  const select = byId('quick-race-v2-replays'), list = dialog.querySelector('ul'), status = dialog.querySelector('[role=status]');
  let visit = 0;
  dialog.addEventListener('close', () => { visit++; if (open.offsetParent) open.focus(); });
  open.addEventListener('click', async () => {
    const current = ++visit;
    play.disabled = true;
    list.replaceChildren();
    select.replaceChildren();
    status.textContent = 'Lendo dados locais…';
    dialog.showModal();
    try {
      const { records, replays } = await listV2LocalData();
      if (visit !== current) return;
      list.replaceChildren(...records.map(row => {
        const li = document.createElement('li');
        const track = trackNames.get(Number(row.trackId.split('-').at(-1))) ?? row.trackId;
        li.textContent = `${track} · ${row.condition === 'wet' ? 'molhado' : 'seco'} · ${row.mode === 'solo' ? 'solo' : 'corrida'} · ${formatTime(row.lapSeconds)}`;
        li.title = `${row.physics.version} / ${row.calibrationSha256.slice(0, 12)} / ${row.geometryVersion}`;
        return li;
      }));
      select.replaceChildren(...replays.map(row => new Option(
        `${trackNames.get(row.trackId)} · ${row.wet ? 'molhado' : 'seco'} · ${row.count} carro(s) · ${new Date(row.savedAt).toLocaleString('pt-BR')}`, row.id)));
      if (!replays.length) select.add(new Option('Nenhum replay salvo', ''));
      play.disabled = !replays.length;
      status.textContent = records.length ? '' : 'Nenhuma volta válida registrada.';
    } catch {
      if (visit === current) status.textContent = 'Dados locais indisponíveis.';
    }
  });
  play.addEventListener('click', async () => {
    const current = visit;
    play.disabled = true;
    status.textContent = 'Verificando replay…';
    try {
      const start = await playReplay(select.value);
      if (visit !== current) return;
      start();
      dialog.close();
      byId('gameCanvas').focus({ preventScroll: true });
    } catch (error) {
      if (visit !== current) return;
      status.textContent = error.message || 'Não foi possível abrir o replay.';
    } finally { if (visit === current) play.disabled = false; }
  });
}

export function createQuickRaceResults({ signal, names, restart, exit, exportResult, persistReplay, playback }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'quick-race-v2-results';
  dialog.className = 'v2-lab-dialog';
  dialog.setAttribute('aria-labelledby', 'quick-race-v2-results-title');
  dialog.innerHTML = `<h2 id="quick-race-v2-results-title">${playback ? 'Replay · Physics V2' : 'Resultado · Physics V2'}</h2>`
    + '<p id="quick-race-v2-result-summary"></p><ol></ol><p role="status"></p><div class="v2-actions">'
    + '<button type="button" data-action="restart">Reiniciar</button>'
    + '<button type="button" data-action="export">Exportar JSON</button>'
    + (persistReplay ? '<button type="button" data-action="save-replay">Salvar replay local</button>' : '')
    + '<button type="button" data-action="exit">Voltar à V1</button></div>';
  const button = action => dialog.querySelector(`[data-action="${action}"]`);
  const status = dialog.querySelector('[role=status]');
  dialog.addEventListener('cancel', event => { event.preventDefault(); exit(); }, { signal });
  button('restart').addEventListener('click', restart, { signal });
  button('exit').addEventListener('click', exit, { signal });
  button('export').addEventListener('click', async () => {
    button('export').disabled = true;
    try {
      const result = await exportResult();
      if (signal.aborted) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `quick-grid-v2-result-${result.finalStateSha256.slice(0, 12)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'Resultado exportado.';
    } catch { if (!signal.aborted) status.textContent = 'Não foi possível exportar o resultado.'; }
    finally { button('export').disabled = false; }
  }, { signal });
  button('save-replay')?.addEventListener('click', async event => {
    const save = event.currentTarget;
    save.disabled = true;
    status.textContent = 'Salvando replay…';
    try {
      await persistReplay();
      if (!signal.aborted) status.textContent = 'Replay salvo neste navegador.';
    } catch {
      if (!signal.aborted) {
        status.textContent = 'Não foi possível gravar o replay local.';
        save.disabled = false;
      }
    }
  }, { signal });
  document.body.append(dialog);
  return {
    show(snapshot, verification) {
      if (dialog.open) return;
      dialog.querySelector('#quick-race-v2-result-summary').textContent =
        snapshot.ending === 'completed' ? 'Bandeirada final' : 'Tempo encerrado · DNF para pilotos não classificados';
      dialog.querySelector('ol').replaceChildren(...snapshot.results.map(driver => {
        const item = document.createElement('li');
        const time = driver.finished ? `${driver.finishSeconds.toFixed(2)} s` : 'DNF';
        item.textContent = `${names.get(driver.id)} · ${time} · ${driver.laps.length} voltas`;
        return item;
      }));
      dialog.showModal();
      if (verification) {
        status.textContent = 'Verificando resultado e checkpoints…';
        button('export').disabled = true;
        verification().then(() => {
          if (signal.aborted) return;
          status.textContent = 'Replay verificado.';
          button('export').disabled = false;
        }, error => { if (!signal.aborted) status.textContent = error.message; });
      }
    },
    dispose() { dialog.remove(); }
  };
}
