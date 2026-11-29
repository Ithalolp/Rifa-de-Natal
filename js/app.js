(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const maskTel = v => {
    const d = v.replace(/\D/g, '').slice(0, 11), c = d.length > 10 ? 7 : 6;
    return d.length > 6 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, c) + '-' + d.slice(c)
         : d.length > 2 ? '(' + d.slice(0, 2) + ') ' + d.slice(2) : d;
  };

  const state = { sel: new Set(), sold: {}, mine: [], shared: false, owner: false, view: 'pick' };
  try { state.mine = JSON.parse(localStorage.getItem('rifa_meus') || '[]'); } catch (e) {}
  const saveMine = () => { try { localStorage.setItem('rifa_meus', JSON.stringify(state.mine)); } catch (e) {} };
  const total = () => state.sel.size * CFG.preco;
  const sortedSel = () => [...state.sel].sort((a, b) => a - b);

  // ----- topo -----
  function renderHero() {
    const p = [...CFG.premios].sort((a, b) => b - a);
    $('#lede').textContent = CFG.lede;
    $('#kPreco').textContent = brl(CFG.preco);
    $('#pTop').textContent = 'R$ ' + p[0];
    $('#pRest').textContent = p.slice(1).map(v => 'R$ ' + v).join(', ').replace(/, ([^,]*)$/, ' e $1');
  }
  function stats() {
    $('#kLivresBox').hidden = !state.shared;
    if (state.shared) $('#kLivres').textContent = (CFG.total - Object.keys(state.sold).length) + ' de ' + CFG.total;
  }

  // ----- bolinhas (criadas uma vez; só mudam de estado) -----
  function buildGrid() {
    const g = $('#g'), f = document.createDocumentFragment();
    for (let n = 1; n <= CFG.total; n++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ball'; b.dataset.n = n;
      f.appendChild(b);
    }
    g.appendChild(f);
    g.addEventListener('click', e => {
      const b = e.target.closest('.ball');
      if (!b || b.disabled) return;
      const n = +b.dataset.n;
      state.sel.has(n) ? state.sel.delete(n) : state.sel.add(n);
      paint(); updateBar();
    });
  }
  function paint() {
    document.querySelectorAll('.ball').forEach(b => {
      const n = +b.dataset.n, d = state.sold[n], on = state.sel.has(n), vis = on || state.mine.includes(n);
      b.classList.toggle('is-selected', on);
      b.classList.toggle('is-pending', !!d && d.status !== 'pago');
      b.classList.toggle('is-sold', !!d && d.status === 'pago');
      b.disabled = !!d;
      b.textContent = vis ? String(n).padStart(2, '0') : '';
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', (vis ? 'Número ' + n : 'Bolinha escondida') +
        (d ? (d.status === 'pago' ? ', vendido' : ', aguardando Pix') : on ? ', escolhido' : ''));
    });
  }
  function updateBar() {
    $('#bar').hidden = !state.sel.size || state.view !== 'pick';
    $('#cnt').textContent = state.sel.size + ' número(s)';
    $('#tot').textContent = brl(total());
  }

  // ----- navegação entre telas -----
  function show(view) {
    state.view = view;
    ['pick', 'pay', 'ticket', 'admin'].forEach(v => { $('#v-' + v).hidden = v !== view; });
    $('#b1').setAttribute('aria-selected', view !== 'admin');
    $('#b3').setAttribute('aria-selected', view === 'admin');
    updateBar();
  }

  // ----- pagamento -----
  function openPay() {
    $('#pn').textContent = sortedSel().map(n => n + ' (' + brl(CFG.preco) + ')').join(', ');
    $('#pt').textContent = brl(total());
    $('#cp').value = CFG.pixChave;
    $('#cb').textContent = 'Copiar chave Pix';
    $('#pe').textContent = '';
    show('pay');
    $('#v-pay').scrollIntoView({ block: 'start' });
  }
  async function copyPix() {
    const i = $('#cp'); i.select();
    try { await navigator.clipboard.writeText(CFG.pixChave); $('#cb').textContent = 'Copiado ✓'; }
    catch (e) {
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {}
      $('#cb').textContent = ok ? 'Copiado ✓' : 'Selecione a chave e copie';
    }
  }
  async function sendWhats() {
    const nome = $('#nm').value.trim(), tel = $('#tl').value.trim(), nums = sortedSel(), err = $('#pe');
    if (!nome || tel.replace(/\D/g, '').length < 10) { err.textContent = 'Preencha seu nome e o WhatsApp com DDD.'; return; }
    const taken = nums.find(n => state.sold[n]);
    if (taken) { err.textContent = 'O número ' + taken + ' acabou de ser reservado. Volte e escolha outro.'; return; }
    err.textContent = '';
    const w = window.open('', '_blank');
    try { await RifaDB.reserve(nums, nome, tel); }
    catch (e) { if (w) w.close(); err.textContent = 'Não consegui reservar. Tente de novo.'; return; }
    nums.forEach(n => { if (!state.mine.includes(n)) state.mine.push(n); });
    saveMine();
    const v = total();
    state.sel.clear();
    const msg = ['*RIFA DE NATAL*', '', 'Olá! Já fiz o pagamento via Pix e estou enviando meu comprovante.', '',
      '*' + (nums.length > 1 ? 'Números' : 'Número') + ':* ' + nums.map(n => n + ' (' + brl(CFG.preco) + ')').join(', '),
      '*Total:* ' + brl(v), '*Nome:* ' + nome, '*WhatsApp:* ' + tel, '',
      'O comprovante segue em anexo.', 'Obrigado e Feliz Natal!'].join('\n');
    const url = 'https://wa.me/' + CFG.whats + '?text=' + encodeURIComponent(msg);
    if (w) w.location.href = url; else location.href = url;
    paint(); renderTicket(); show('ticket');
  }

  // ----- comprovante e admin -----
  function renderTicket() { $('#mn').textContent = state.mine.slice().sort((a, b) => a - b).join(', '); }
  function renderAdmin() {
    const arr = Object.values(state.sold).sort((a, b) => a.n - b.n), list = $('#adList');
    list.textContent = '';
    const pagos = arr.filter(d => d.status === 'pago');
    $('#adSum').textContent = arr.length
      ? 'Recebido (confirmado): ' + brl(pagos.length * CFG.preco) + ' · ' + pagos.length + ' pagos · ' + (arr.length - pagos.length) + ' aguardando'
      : 'Nenhuma reserva ainda.';
    arr.forEach(d => {
      const r = document.createElement('div'); r.className = 'row';
      const s = document.createElement('span'); s.textContent = d.n + ' · ' + d.nome + ' · ' + d.tel; r.appendChild(s);
      const paid = d.status === 'pago';
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'btn' + (paid ? ' btn--ghost' : ''); b.textContent = paid ? 'Desfazer' : 'Confirmar';
      b.onclick = () => (paid ? RifaDB.undo(d.n) : RifaDB.confirm(d.n)).catch(() => alert('Não consegui atualizar.'));
      const x = document.createElement('button'); x.type = 'button';
      x.className = 'btn btn--ghost'; x.textContent = 'Liberar'; x.setAttribute('aria-label', 'Liberar o número ' + d.n);
      x.onclick = () => confirm('Liberar o número ' + d.n + '?') && RifaDB.release(d.n).catch(() => alert('Não consegui liberar.'));
      r.append(b, x); list.appendChild(r);
    });
  }

  // ----- eventos -----
  $('#cta').onclick = () => { show('pick'); $('#g').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); };
  $('#b1').onclick = () => show('pick');
  $('#b3').onclick = () => show('admin');
  $('#again').onclick = () => show('pick');
  $('#go').onclick = openPay;
  $('#vl').onclick = () => show('pick');
  $('#cb').onclick = copyPix;
  $('#gp').onclick = sendWhats;
  $('#tl').oninput = e => { e.target.value = maskTel(e.target.value); };

  // ----- início -----
  renderHero(); buildGrid(); paint(); stats(); renderTicket();
  show(state.mine.length ? 'ticket' : 'pick');

  RifaDB.init().then(({ shared, owner }) => {
    state.shared = shared; state.owner = owner;
    $('#b3').hidden = !owner;
    stats();
    if (owner) renderAdmin();
    RifaDB.subscribe(docs => {
      state.sold = {};
      docs.forEach(x => { if (x && x.n) state.sold[x.n] = x; });
      state.sel.forEach(n => { if (state.sold[n]) state.sel.delete(n); });
      paint(); stats(); renderTicket(); updateBar();
      if (state.owner) renderAdmin();
    });
  });
})();
