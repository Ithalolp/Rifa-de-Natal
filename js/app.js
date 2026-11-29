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

  const sold = new Set(CFG.vendidos);
  const state = { sel: new Set(), mine: [], view: 'pick' };
  try { state.mine = JSON.parse(localStorage.getItem('rifa_meus') || '[]'); } catch (e) {}
  const saveMine = () => { try { localStorage.setItem('rifa_meus', JSON.stringify(state.mine)); } catch (e) {} };
  const total = () => state.sel.size * CFG.preco;
  const sortedSel = () => [...state.sel].sort((a, b) => a - b);

  function renderHero() {
    const p = [...CFG.premios].sort((a, b) => b - a);
    $('#lede').textContent = CFG.lede;
    $('#kPreco').textContent = brl(CFG.preco);
    $('#pTop').textContent = 'R$ ' + p[0];
    $('#pRest').textContent = p.slice(1).map(v => 'R$ ' + v).join(', ').replace(/, ([^,]*)$/, ' e $1');
    $('#lgSold').hidden = !sold.size;
  }

  // Bolinhas criadas uma única vez; depois só mudam de estado (o foco do teclado não se perde).
  function buildGrid() {
    const g = $('#g'), f = document.createDocumentFragment();
    // Embaralha a cada carregamento: a posição da bolinha não revela o número.
    const order = Array.from({ length: CFG.total }, (_, i) => i + 1);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.forEach(n => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ball'; b.dataset.n = n;
      f.appendChild(b);
    });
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
      const n = +b.dataset.n, isSold = sold.has(n), on = state.sel.has(n), mine = state.mine.includes(n), vis = on || mine;
      b.classList.toggle('is-selected', on);
      b.classList.toggle('is-mine', mine);
      b.classList.toggle('is-sold', isSold);
      b.disabled = isSold || mine;
      b.textContent = vis ? String(n).padStart(2, '0') : '';
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', (vis ? 'Número ' + n : 'Bolinha escondida') +
        (isSold ? ', vendido' : mine ? ', seu número' : on ? ', escolhido' : ''));
    });
  }
  function updateBar() {
    $('#bar').hidden = !state.sel.size || state.view !== 'pick';
    $('#cnt').textContent = state.sel.size + ' número(s)';
    $('#tot').textContent = brl(total());
  }

  // Troca de tela e leva o foco para a tela nova (senão ele ficaria num botão escondido).
  const focusTarget = { pick: '#v-pick', pay: '#payT', ticket: '#tkT' };
  function show(view, focus = true) {
    state.view = view;
    ['pick', 'pay', 'ticket'].forEach(v => { $('#v-' + v).hidden = v !== view; });
    updateBar();
    if (focus) {
      const t = $(focusTarget[view]);
      t.focus({ preventScroll: true });
      t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function openPay() {
    $('#pn').textContent = sortedSel().map(n => n + ' (' + brl(CFG.preco) + ')').join(', ');
    $('#pt').textContent = brl(total());
    $('#cp').value = CFG.pixChave;
    $('#cb').textContent = 'Copiar chave Pix';
    $('#pe').textContent = '';
    show('pay');
  }
  async function copyPix() {
    $('#cp').select();
    try { await navigator.clipboard.writeText(CFG.pixChave); $('#cb').textContent = 'Copiado ✓'; }
    catch (e) {
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {}
      $('#cb').textContent = ok ? 'Copiado ✓' : 'Selecione a chave e copie';
    }
  }
  function sendWhats() {
    const nome = $('#nm').value.trim(), tel = $('#tl').value.trim(), nums = sortedSel();
    if (!nome || tel.replace(/\D/g, '').length < 10) { $('#pe').textContent = 'Preencha seu nome e o WhatsApp com DDD.'; return; }
    $('#pe').textContent = '';
    const msg = ['*RIFA DE NATAL*', '', 'Olá! Já fiz o pagamento via Pix e estou enviando meu comprovante.', '',
      '*' + (nums.length > 1 ? 'Números' : 'Número') + ':* ' + nums.map(n => n + ' (' + brl(CFG.preco) + ')').join(', '),
      '*Total:* ' + brl(total()), '*Nome:* ' + nome, '*WhatsApp:* ' + tel, '',
      'O comprovante segue em anexo.', 'Obrigado e Feliz Natal!'].join('\n');
    const url = 'https://wa.me/' + CFG.whats + '?text=' + encodeURIComponent(msg);
    const w = window.open(url, '_blank');
    if (w) w.opener = null; else location.href = url;
    nums.forEach(n => { if (!state.mine.includes(n)) state.mine.push(n); });
    saveMine(); state.sel.clear(); paint();
    $('#mn').textContent = state.mine.slice().sort((a, b) => a - b).join(', ');
    show('ticket');
  }

  $('#cta').onclick = () => $('#g').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  $('#go').onclick = openPay;
  $('#vl').onclick = () => show('pick');
  $('#again').onclick = () => show('pick');
  $('#cb').onclick = copyPix;
  $('#gp').onclick = sendWhats;
  $('#tl').oninput = e => { e.target.value = maskTel(e.target.value); };

  renderHero(); buildGrid(); paint();
  $('#mn').textContent = state.mine.slice().sort((a, b) => a - b).join(', ');
  show(state.mine.length ? 'ticket' : 'pick', false);
})();
