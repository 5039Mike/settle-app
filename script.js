    // 数字のフォーマット（千区切り）と先頭に半角の「¥」を付ける
    const numberFmt = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 0 });
    function formatCurrency(n){
      // 引数が NaN の場合は空文字
      if (typeof n !== 'number' || Number.isNaN(n)) return '';
      return '¥' + numberFmt.format(Math.round(n));
    }

    const STORAGE_KEY = 'settle-app/js/state/v1';

    // 状態
    let people = [];
    let rounding = 'none';

    // 初期化
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { const s = JSON.parse(saved); people = s.people || []; rounding = s.rounding || 'none'; } catch {}
    }
    if (!people.length) {
      people = [
        { id: rid(), name: '三池耕', paid: 0 },
        { id: rid(), name: '三池ま', paid: 0 }
      ];
    }

    document.getElementById('rounding').value = rounding;

    // DOM
    const tbody = document.getElementById('tbody');
    const statTotal = document.getElementById('stat-total');
    const statCount = document.getElementById('stat-count');
    const statAvg = document.getElementById('stat-avg');
    const sumSettleEl = document.getElementById('sum-settle');

    document.getElementById('btn-add').onclick = () => { addRow(); render(); };
    document.getElementById('btn-csv').onclick = () => exportCSV();
    document.getElementById('rounding').onchange = (e) => { rounding = e.target.value; save(); render(); };

    function rid(){ return Math.random().toString(36).slice(2,9); }

    function addRow(){ people.push({ id: rid(), name: '', paid: 0 }); save(); }
    function removeRow(id){ people = people.filter(p => p.id !== id); save(); render(); }

    function update(id, patch){
      people = people.map(p => p.id === id ? { ...p, ...patch } : p);
      save();
    }

    function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify({ people, rounding })); }

    function compute(){
      const amounts = people.map(p => Number(p.paid)||0);
      const total = amounts.reduce((a,b)=>a+b,0);
      const count = people.length;
      let avg = count>0 ? total/count : 0;
      if (rounding==='round') avg = Math.round(avg);
      if (rounding==='floor') avg = Math.floor(avg);
      if (rounding==='ceil') avg = Math.ceil(avg);
      const rows = people.map(p => ({...p, paid:Number(p.paid)||0, settle: avg - (Number(p.paid)||0)}));
      const sumSettle = rows.reduce((a,r)=>a+r.settle,0);
      return { total, count, avg, rows, sumSettle };
    }

    function render(){
      const { total, count, avg, rows, sumSettle } = compute();
      statTotal.textContent = formatCurrency(total);
      statCount.textContent = count + ' 名';
      statAvg.textContent = formatCurrency(avg);
      sumSettleEl.textContent = formatCurrency(sumSettle);

      tbody.innerHTML = '';
      for (const r of rows){
        const tr = document.createElement('tr');

        const tdName = document.createElement('td');
        const inpName = document.createElement('input');
        inpName.type = 'text'; inpName.placeholder = '参加者'; inpName.value = r.name || '';
        inpName.oninput = (e)=>{ update(r.id, { name: e.target.value }); };
        tdName.appendChild(inpName);

        const tdPaid = document.createElement('td');
        tdPaid.className = 'amount-right'; // 右寄せ
        // 入力欄はテキストにして、表示を「¥1,234」の形式にする
        const wrap = document.createElement('div');
        wrap.className = 'input-with-unit';

        const inpPaid = document.createElement('input');
        inpPaid.type = 'text';
        inpPaid.inputMode = 'numeric';
        // デフォルト表示を常に ¥0 にする（リクエストに基づく）
        inpPaid.value = formatCurrency(Number(r.paid) || 0);
        // 右寄せのレイアウトを維持
        inpPaid.style.textAlign = 'right';

        // 入力時はフォーカスを維持しつつ内部状態を更新し、他の表示は再計算して更新する
        inpPaid.oninput = (e)=>{
          const input = e.target;
          // caret を保存
          const prevCaret = input.selectionStart;
          const prevVal = input.value;

          // 生の数字だけ取り出す（桁区切り・通貨記号を除去）
          const digits = prevVal.replace(/\D/g, '');

          // 状態を数値で更新（空なら 0）
          const newNum = digits === '' ? 0 : Number(digits);
          update(r.id, { paid: newNum });

          // 常にフォーマット表示（空でも「¥0」）
          const formatted = formatCurrency(newNum);
          // caret を右端基準で復元する（単純な方法）
          const caretFromEnd = prevVal.length - prevCaret;
          input.value = formatted;
          const newCaret = Math.max(0, formatted.length - caretFromEnd);
          try { input.setSelectionRange(newCaret, newCaret); } catch(e){}

          // 状態を再計算して表示だけ更新（DOM の再構築は行わない）
          const { total, avg, rows, sumSettle } = compute();
          statTotal.textContent = formatCurrency(total);
          statAvg.textContent = formatCurrency(avg);
          sumSettleEl.textContent = formatCurrency(sumSettle);

          // 各行の精算額表示を更新
          for (const row of rows){
            const s = document.querySelector(`span[data-settle-id="${row.id}"]`);
            if (s){
              s.textContent = formatCurrency(row.settle);
              s.className = row.settle>0 ? 'red' : row.settle<0 ? 'blue' : '';
            }
          }
        };

        wrap.appendChild(inpPaid);
        tdPaid.appendChild(wrap);

        const tdSettle = document.createElement('td');
        tdSettle.className = 'amount-right'; // 右寄せ
        const span = document.createElement('span');
        span.textContent = formatCurrency(r.settle);
        span.className = r.settle>0 ? 'red' : r.settle<0 ? 'blue' : '';
        // 後で検索できるように id を埋めておく
        span.setAttribute('data-settle-id', r.id);
        tdSettle.appendChild(span);

        const tdDel = document.createElement('td'); tdDel.className = 'amount-right';
        const btn = document.createElement('button');
        // ボタンを赤背景の白文字にし、テキストを「×」に変更
        btn.className = 'btn danger';
        btn.textContent = '×';
        btn.disabled = people.length<=1; btn.onclick = ()=>removeRow(r.id);
        tdDel.appendChild(btn);

        tr.appendChild(tdName); tr.appendChild(tdPaid); tr.appendChild(tdSettle); tr.appendChild(tdDel);
        tbody.appendChild(tr);
      }
    }

    function exportCSV(){
      const { rows } = compute();
      const head = ['名前','支払金額','精算額'];
      const lines = rows.map(r => [r.name||'', String(r.paid), String(Math.round(r.settle))]);
      const csv = [head, ...lines].map(a => a.map(v => '"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
      const blob = new Blob(['\ufeff'+csv], { type:'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = '清算結果.csv'; a.click();
      URL.revokeObjectURL(url);
    }

    render();

    (function () {
      const tbody = document.getElementById('tbody');

      function ensureCheckboxInRow(tr) {
        if (!tr || tr.querySelector('.settle-checkbox')) return;
        // 最後のtd（アクション欄）を取得。存在しなければ行の末尾にtdを作る
        let lastTd = tr.querySelector('td:last-child');
        if (!lastTd) {
          lastTd = document.createElement('td');
          tr.appendChild(lastTd);
        }
        // チェックボックス用セル（最後から2番目の列位置に置きたい場合は調整）
        const chkTd = document.createElement('td');
        chkTd.style.textAlign = 'center';
        const label = document.createElement('label');
        label.style.display = 'inline-flex';
        label.style.alignItems = 'center';
        label.style.gap = '6px';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'settle-checkbox';
        cb.title = '済';
        label.appendChild(cb);
        const span = document.createElement('span');
        span.style.fontSize = '12px';
        span.style.color = '#6b7280';
        span.textContent = '';
        label.appendChild(span);
        chkTd.appendChild(label);

        // 挿入位置：最後のtdの右隣に追加（既に列構成が合っていればtd:nth-childで調整されます）
        tr.appendChild(chkTd);
      }

      function setRowSettled(tr, settled) {
        if (settled) tr.classList.add('settled'); else tr.classList.remove('settled');
        // 行内のコントロールを無効化。ただしチェックボックス自身は除外しておく
        const controls = tr.querySelectorAll('input, select, textarea, button');
        controls.forEach(el => {
          if (el.classList && el.classList.contains('settle-checkbox')) return;
          // hidden は触らない
          if (el.type === 'hidden') return;
          el.disabled = settled;
        });
      }

      // 初期処理：既存行にチェックを差し込む
      function initializeExistingRows() {
        Array.from(tbody.querySelectorAll('tr')).forEach(tr => ensureCheckboxInRow(tr));
      }

      // 変化監視：新しい行が追加されたらチェックを差し込む
      const mo = new MutationObserver(mutations => {
        for (const m of mutations) {
          if (m.type === 'childList' && m.addedNodes.length) {
            m.addedNodes.forEach(node => {
              if (node.nodeType === 1 && node.tagName.toLowerCase() === 'tr') {
                ensureCheckboxInRow(node);
              }
            });
          }
        }
      });
      mo.observe(tbody, { childList: true, subtree: false });

      // イベントデリゲーションでチェックの切替を処理
      document.addEventListener('change', e => {
        const target = e.target;
        if (!target.classList || !target.classList.contains('settle-checkbox')) return;
        const tr = target.closest('tr');
        if (!tr) return;
        setRowSettled(tr, target.checked);
      });

      // DOM読み込み後に初期化
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeExistingRows);
      } else {
        initializeExistingRows();
      }
    })();
