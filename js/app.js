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

  const GIFT = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M12 8c-2-4-6-4-6-1.5S10 8 12 8zm0 0c2-4 6-4 6-1.5S14 8 12 8z"/></svg>';
  function renderHero() {
    const p = [...CFG.premios].sort((a, b) => b - a);
    $('#lede').textContent = CFG.lede;
    $('#kPreco').textContent = brl(CFG.preco);
    $('#pTop').textContent = 'R$ ' + p[0];
    const rest = $('#pRest'); rest.textContent = '';
    p.slice(1).forEach(v => {
      const li = document.createElement('li'); li.className = 'gift';
      li.insertAdjacentHTML('afterbegin', GIFT);
      const sp = document.createElement('span'); sp.textContent = 'R$ ' + v;
      li.appendChild(sp); rest.appendChild(li);
    });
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
      paintBall(b); updateBar();
      if (state.sel.has(n)) { // confirmação visual discreta
        b.classList.remove('is-pop'); void b.offsetWidth; b.classList.add('is-pop');
        b.addEventListener('animationend', () => b.classList.remove('is-pop'), { once: true });
      }
    });
  }
  function paintBall(b) {
    const n = +b.dataset.n, isSold = sold.has(n), on = state.sel.has(n), mine = state.mine.includes(n), vis = on || mine;
    b.classList.toggle('is-selected', on);
    b.classList.toggle('is-mine', mine);
    b.classList.toggle('is-sold', isSold);
    b.disabled = isSold || mine;
    b.textContent = vis ? String(n).padStart(2, '0') : '';
    b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', (vis ? 'Número ' + n : 'Bolinha escondida') +
      (isSold ? ', vendido' : mine ? ', seu número' : on ? ', escolhido' : ''));
  }
  function paint() { document.querySelectorAll('.ball').forEach(paintBall); }
  function updateBar() {
    // A barra aparece na tela de escolha; vazia fica discreta e o botão desativado
    const n = state.sel.size;
    $('#bar').hidden = state.view !== 'pick';
    $('#bar').classList.toggle('is-empty', !n);
    $('#go').disabled = !n;
    $('#cnt').textContent = n ? n + ' número(s)' : 'Nenhum número escolhido';
    $('#bnums').textContent = n ? sortedSel().map(pad).join(', ') : 'Toque em uma bolinha para revelar seu número';
    $('#unit').textContent = brl(CFG.preco) + ' por número';
    $('#tot').textContent = brl(total());
  }

  // Troca de tela e leva o foco para a tela nova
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

  function sanitizeMsg(s) {
    return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  }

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

      // VERSÃO ULTRA-SAFE (Se os emojis coloridos continuarem virando "�")
  function buildMsg() {
    const nums = sortedSel();
    const nome = $('#nm').value.trim() || '(seu nome)';
    const tel = $('#tl').value.trim() || '(seu WhatsApp)';
    const listaNums = nums.map(pad).join('  •  ');
    const plural = nums.length > 1 ? 'Números' : 'Número';

    return [
      '★  R I F A   D E   N A T A L  ★',
      '╭──────────────────────╮',
      '   ✦ COMPROVANTE DE RESERVA ✦',
      '╰──────────────────────╯',
      '',
      'Olá! Já fiz o pagamento via Pix e estou enviando o comprovante em anexo.',
      '',
      '  › Total: ' + brl(total()) + ' (' + nums.length + ' × ' + brl(CFG.preco) + ')',
      '  › ' + plural + ': ' + listaNums,
      '',
      '┏━━━━━━━━━━━━━━━━━━━━━━',
      '┃ › Nome: ' + nome,
      '┃ › WhatsApp: ' + tel,
      '┗━━━━━━━━━━━━━━━━━━━━━━',
      '',
      'Desejo muita sorte a nós dois!',
      '_Obrigado e Feliz Natal!_ ✧'
    ].join('\n');
  }

  function updateMsg() {
    const msg = sanitizeMsg(buildMsg());
    $('#gp').href = 'https://wa.me/' + CFG.whats + '?text=' + encodeForWhatsApp(msg);
  }
  
  const clearFields = () => { $('#nm').value = ''; $('#tl').value = ''; };

  function openPay() {
    $('#pn').textContent = sortedSel().map(n => pad(n) + ' (' + brl(CFG.preco) + ')').join(', ');
    $('#pt').textContent = brl(total());
    $('#cp').value = CFG.pixChave;
    clearFields();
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
    setTimeout(() => {
      nums.forEach(n => { if (!state.mine.includes(n)) state.mine.push(n); });
      saveMine(); state.sel.clear(); paint(); clearFields();
      $('#mn').textContent = state.mine.slice().sort((a, b) => a - b).join(', ');
      show('ticket');
    }, 0);
  }

  // ==========================================
  // CORREÇÃO DO BOTÃO "ESCOLHER MEU NÚMERO"
  // ==========================================
  $('#cta').onclick = () => {
    if (state.view !== 'pick') {
      // Se estiver no pagamento ou na tela de sucesso, volta para a escolha
      show('pick');
    } else {
      // Se já estiver na escolha, apenas rola até as bolinhas
      $('#g').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    }
  };
  // ==========================================

  $('#go').onclick = openPay;
  $('#vl').onclick = () => show('pick');
  $('#again').onclick = () => show('pick');
  $('#cb').onclick = () => { $('#cp').select(); copyText(CFG.pixChave, $('#cb'), 'Copiar chave Pix'); };
  $('#gp').onclick = onSend;
  $('#nm').oninput = updateMsg;
  $('#tl').oninput = e => { e.target.value = maskTel(e.target.value); updateMsg(); };

  renderHero(); buildGrid(); paint();
  $('#mn').textContent = state.mine.slice().sort((a, b) => a - b).join(', ');
  show(state.mine.length ? 'ticket' : 'pick', false);
})();
