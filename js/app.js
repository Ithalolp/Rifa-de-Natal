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

  const pad = n => String(n).padStart(2, '0');
  const fmtNum = w => '+' + w.slice(0, 2) + ' ' + w.slice(2, 4) + ' ' +
    (w.length > 12 ? w.slice(4, 9) + '-' + w.slice(9) : w.slice(4, 8) + '-' + w.slice(8));

  // Remove caracteres de controle que podem quebrar a URL
  function sanitizeMsg(s) {
    return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  }

  // Codifica string em UTF-8 percent-encoding tratando surrogate pairs corretamente.
  // Evita o bug do wa.me que corrompe emojis (> U+FFFF) em "�" no WhatsApp.
  // Diferença crítica do encodeURIComponent: aqui TODO byte vira %XX, deixando
  // a URL 100% ASCII — o WhatsApp não tem o que re-decodificar errado.
  function encodeForWhatsApp(str) {
    const bytes = [];
    for (const ch of Array.from(str)) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) {
        bytes.push(cp);
      } else if (cp < 0x800) {
        bytes.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
      } else if (cp < 0x10000) {
        bytes.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
      } else {
        // Fora do BMP (emojis modernos) — surrogate pair fundido corretamente em 4 bytes
        bytes.push(
          0xF0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3F),
          0x80 | ((cp >> 6) & 0x3F),
          0x80 | (cp & 0x3F)
        );
      }
    }
    return bytes.map(b => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join('');
  }

  function buildMsg() {
    const nums = sortedSel();
    const nome = $('#nm').value.trim() || '(seu nome)';
    const tel = $('#tl').value.trim() || '(seu WhatsApp)';
    const listaNums = nums.map(pad).join(' • ');
    const plural = nums.length > 1 ? 'Números' : 'Número';

    return [
      '🎄 *RIFA DE NATAL* 🎄',
      '━━━━━━━━━━━━━━━━',
      '',
      'Olá! Já fiz o pagamento via Pix e estou enviando meu comprovante.',
      '',
      '🎁 *' + plural + ':* ' + listaNums,
      '💰 *Total:* ' + brl(total()) + ' (' + nums.length + ' × ' + brl(CFG.preco) + ')',
      '👤 *Nome:* ' + nome,
      '📱 *WhatsApp:* ' + tel,
      '',
      '━━━━━━━━━━━━━━━━',
      '✅ O comprovante segue em anexo.',
      '',
      '_Obrigado e Feliz Natal!_ 🎉'
    ].join('\n');
  }

  // A mensagem só aparece dentro do WhatsApp: aqui apenas montamos o link de envio.
  function updateMsg() {
    const msg = sanitizeMsg(buildMsg());
    $('#gp').href = 'https://wa.me/' + CFG.whats + '?text=' + encodeForWhatsApp(msg);
  }
  const clearFields = () => { $('#nm').value = ''; $('#tl').value = ''; };

  function openPay() {
    $('#pn').textContent = sortedSel().map(n => pad(n) + ' (' + brl(CFG.preco) + ')').join(', ');
    $('#pt').textContent = brl(total());
    $('#cp').value = CFG.pixChave;
    clearFields();                       // nada de dados anteriores: a pessoa digita de novo
    $('#cb').textContent = 'Copiar chave Pix';
    $('#pe').textContent = '';
    updateMsg();
    show('pay');
  }
  async function copyText(text, btn, label) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {}
    if (!ok) {
      try {
        const t = document.createElement('textarea');
        t.value = text; t.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove();
      } catch (e) {}
    }
    btn.focus();
    btn.textContent = ok ? 'Copiado ✓' : 'Não consegui copiar';
    setTimeout(() => { btn.textContent = label; }, 2500);
  }
  // O botão é um link real (<a>): o navegador não bloqueia como pop-up.
  function onSend(e) {
    const nome = $('#nm').value.trim(), tel = $('#tl').value.trim(), nums = sortedSel();
    if (!nome || tel.replace(/\D/g, '').length < 10) {
      e.preventDefault();
      $('#pe').textContent = 'Preencha seu nome e o WhatsApp com DDD para enviar.';
      (nome ? $('#tl') : $('#nm')).focus();
      return;
    }
    $('#pe').textContent = '';
    updateMsg();
    setTimeout(() => {                   // depois que o link abriu
      nums.forEach(n => { if (!state.mine.includes(n)) state.mine.push(n); });
      saveMine(); state.sel.clear(); paint(); clearFields();
      $('#mn').textContent = state.mine.slice().sort((a, b) => a - b).join(', ');
      show('ticket');
    }, 0);
  }

  $('#cta').onclick = () => $('#g').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  $('#go').onclick = openPay;
  $('#vl').onclick = () => show('pick');
  $('#again').onclick = () => show('pick');
  $('#cb').onclick = () => { $('#cp').select(); copyText(CFG.pixChave, $('#cb'), 'Copiar chave Pix'); };
  $('#gp').onclick = onSend;
  $('#nm').oninput = updateMsg;
  $('#tl').oninput = e => { e.target.value = maskTel(e.target.value); updateMsg(); };

  $('#tkNum').textContent = fmtNum(CFG.whats);
  renderHero(); buildGrid(); paint();
  $('#mn').textContent = state.mine.slice().sort((a, b) => a - b).join(', ');
  show(state.mine.length ? 'ticket' : 'pick', false);
})();
