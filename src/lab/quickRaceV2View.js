import { prepareQuickRaceV2 } from './quickRaceV2.js';
import { selectQuickRaceEngine } from './quickRaceRelease.js';

const byId = id => document.getElementById(id);

export function mountQuickRaceV2Settings() {
  const field = document.createElement('div');
  field.className = 'form-group v2-quick-race-field';
  field.innerHTML = '<label for="quick-race-physics">FÍSICA DA CORRIDA</label>'
    + '<select id="quick-race-physics" aria-describedby="quick-race-physics-help">'
    + '<option value="v1">Physics V1 · padrão</option><option value="v2">Physics V2 · candidata local</option></select>'
    + '<p id="quick-race-physics-help" class="start-status" role="status" hidden></p>';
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
    if (soloDetail) soloDetail.textContent = candidate ? 'Voltas sem ghost ou recordes' : 'Supere seu melhor tempo';
    help.hidden = !candidate;
    if (!candidate) { help.textContent = ''; return; }
    try {
      read();
      help.textContent = 'Sessão offline. Resultados V2 disponíveis para exportação local.';
    } catch (error) { help.textContent = error.message; }
  }
  select.addEventListener('change', describe);
  for (const id of ['trackSelect', 'gameMode', 'transMode']) byId(id).addEventListener('change', describe);
  describe();
  return {
    selected: () => selectQuickRaceEngine({ requested: select.value }) === 'v2',
    read,
    restoreV1() { select.value = 'v1'; describe(); select.focus({ preventScroll: true }); }
  };
}

export function createQuickRaceResults({ signal, names, restart, exit, exportResult }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'quick-race-v2-results';
  dialog.className = 'v2-lab-dialog';
  dialog.setAttribute('aria-labelledby', 'quick-race-v2-results-title');
  dialog.innerHTML = '<h2 id="quick-race-v2-results-title">Resultado · Physics V2</h2>'
    + '<p id="quick-race-v2-result-summary"></p><ol></ol><p role="status"></p><div class="v2-actions">'
    + '<button type="button" data-action="restart">Reiniciar</button>'
    + '<button type="button" data-action="export">Exportar JSON</button>'
    + '<button type="button" data-action="exit">Voltar à V1</button></div>';
  const button = action => dialog.querySelector(`[data-action="${action}"]`);
  dialog.addEventListener('cancel', event => { event.preventDefault(); exit(); }, { signal });
  button('restart').addEventListener('click', restart, { signal });
  button('exit').addEventListener('click', exit, { signal });
  button('export').addEventListener('click', async () => {
    button('export').disabled = true;
    const status = dialog.querySelector('[role=status]');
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
    } catch { status.textContent = 'Não foi possível exportar o resultado.'; }
    finally { button('export').disabled = false; }
  }, { signal });
  document.body.append(dialog);
  return {
    show(snapshot) {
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
    },
    dispose() { dialog.remove(); }
  };
}
