/* =========================================================
   CLASSEMENT — rang dans la promo (onglet Scolaire)
   ========================================================= */
const Ranking = (() => {
  let sem = 0;            // 0 = année, 1 ou 2 = semestre
  let subjectId = 'all';  // 'all' = général
  let chart = null;

  const $ = (id) => document.getElementById(id);
  const ranked = (g) => g.rank > 0 && g.rankTotal >= g.rank;
  const position = (g) => g.rank / g.rankTotal; // 0 = tête de promo

  // Moyennes pondérées par le coefficient de chaque note.
  function summary(list){
    let w = 0, p = 0, total = 0, note = 0;
    list.forEach(g => {
      w += g.coefficient;
      p += position(g) * g.coefficient;
      total += g.rankTotal * g.coefficient;
      note += (g.value / g.maxPoints) * 20 * g.coefficient;
    });
    p /= w; total = Math.round(total / w);
    return { p, total, rank: Math.max(1, Math.round(p * total)), note: note / w };
  }

  const ordinal = (n) => n === 1 ? '1er' : `${n}e`;
  const top = (p) => `Top ${Math.max(1, Math.round(p * 100))} %`;
  const card = (label, value, sub, cls = '') =>
    `<div class="stat-card"><span class="stat-label">${label}</span><span class="stat-value ${cls}">${value}</span><span class="stat-sub">${sub}</span></div>`;

  function render(){
    const inSem = Store.getGrades().filter(g => !sem || semesterOfDate(g.date) === sem);
    const all = inSem.filter(ranked).sort((a, b) => a.date.localeCompare(b.date));
    const subjects = Store.getSubjects().filter(s => all.some(g => g.subjectId === s.id));
    if(!subjects.some(s => s.id === subjectId)) subjectId = 'all';
    const list = subjectId === 'all' ? all : all.filter(g => g.subjectId === subjectId);

    document.querySelectorAll('[data-rsem]').forEach(b => b.classList.toggle('is-active', Number(b.dataset.rsem) === sem));
    $('rankSubjectChips').innerHTML = [{ id: 'all', name: 'Général' }, ...subjects].map(s =>
      `<button type="button" class="chip-toggle ${s.id === subjectId ? 'is-active' : ''}" data-id="${s.id}">${s.color ? `<span class="chip-dot" style="background:${s.color}"></span>` : ''}${UI.escapeHtml(s.name)}</button>`
    ).join('');

    $('rankEmpty').classList.toggle('hidden', list.length > 0);
    $('rankContent').classList.toggle('hidden', !list.length);
    $('rankCoverage').textContent = inSem.length ? `${all.length} note(s) sur ${inSem.length} avec un classement. Les moyennes tiennent compte des coefficients des notes.` : '';
    if(!list.length) return;

    const avg = summary(list);
    const best = list.reduce((a, b) => position(b) < position(a) ? b : a);
    const last = list[list.length - 1];
    const delta = list.length > 1 ? Math.round((summary(list.slice(0, -1)).p - position(last)) * 100) : null;
    $('rankStats').innerHTML =
      card('Classement moyen', `≈ ${ordinal(avg.rank)}`, `sur ${avg.total} · ${top(avg.p)}`) +
      card('Meilleur rang', ordinal(best.rank), `sur ${best.rankTotal} · ${UI.escapeHtml(best.title || 'Note')}`) +
      card('Dernière note', ordinal(last.rank), `sur ${last.rankTotal} · ${top(position(last))}`) +
      card('Tendance', delta === null ? '–' : `${delta > 0 ? '+' : ''}${delta} pts`,
        'dernière note par rapport aux précédentes', delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : '');

    drawChart(list);

    $('rankSubjects').innerHTML = subjects
      .map(s => ({ s, grades: all.filter(g => g.subjectId === s.id) }))
      .map(x => ({ ...x, r: summary(x.grades) }))
      .sort((a, b) => a.r.p - b.r.p)
      .map(({ s, grades, r }) => `
        <div class="grade-row">
          <span class="subject-dot" style="background:${s.color}"></span>
          <div class="grade-row-body">
            <p class="grade-row-title">${UI.escapeHtml(s.name)}</p>
            <p class="grade-row-meta">${grades.length} note(s) classée(s) · moyenne ${r.note.toFixed(2)}/20</p>
          </div>
          <div class="grade-row-value-wrap">
            <div class="grade-row-value">≈ ${ordinal(r.rank)} / ${r.total}</div>
            <div class="grade-row-value-conv">${top(r.p)}</div>
          </div>
        </div>`).join('');
  }

  function drawChart(list){
    if(chart){ chart.destroy(); chart = null; }
    if(typeof Chart === 'undefined') return;
    const css = getComputedStyle(document.documentElement);
    const color = (n) => css.getPropertyValue(`--color-${n}`).trim();
    const pct = (p) => Math.round(p * 1000) / 10;

    chart = new Chart($('rankChart'), {
      type: 'line',
      data: {
        labels: list.map(g => UI.formatDateShort(g.date)),
        datasets: [
          { label: 'Classement moyen', data: list.map((g, i) => pct(summary(list.slice(0, i + 1)).p)),
            borderColor: color('primary'), backgroundColor: color('primary'), borderWidth: 2.5, tension: 0.3, pointRadius: 2 },
          { label: 'Rang à chaque note', data: list.map(g => pct(position(g))),
            borderColor: color('text-faint'), backgroundColor: color('text-faint'), showLine: false, pointRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: color('text-soft'), usePointStyle: true } },
          tooltip: { callbacks: {
            title: (items) => `${list[items[0].dataIndex].title || 'Note'} · ${items[0].label}`,
            label: (c) => c.datasetIndex ? `Rang : ${list[c.dataIndex].rank}/${list[c.dataIndex].rankTotal}` : `Moyenne : top ${c.raw} %`,
          } },
        },
        scales: {
          y: { reverse: true, min: 0, max: 100, ticks: { stepSize: 25, color: color('text-soft'), callback: (v) => `Top ${v} %` }, grid: { color: color('border') } },
          x: { ticks: { color: color('text-soft') }, grid: { display: false } },
        },
      },
    });
  }

  // Champs affichés sous chaque note (onglet Notes).
  function fields(g){
    const input = (key, label) => `<input type="number" min="1" step="1" inputmode="numeric" data-rank="${key}" value="${g[key] || ''}" aria-label="${label}">`;
    return `<div class="rank-fields">Classement ${input('rank', 'Ton rang')} sur ${input('rankTotal', 'Effectif de la promo')}</div>`;
  }

  $('subjectGradesList').addEventListener('change', (e) => {
    const el = e.target.closest('[data-rank]');
    if(!el) return;
    const row = el.closest('.grade-row');
    const g = Store.getGrade(row.dataset.gradeId);
    const next = { rank: g.rank || null, rankTotal: g.rankTotal || null };
    const n = Number(el.value);
    next[el.dataset.rank] = el.value === '' ? null : n;
    // Rang saisi sans effectif : on reprend le dernier effectif utilisé.
    if(el.dataset.rank === 'rank' && next.rank && !next.rankTotal){
      const prev = Store.getGrades().filter(x => x.rankTotal).sort((a, b) => b.date.localeCompare(a.date))[0];
      if(prev) next.rankTotal = prev.rankTotal;
    }
    const invalid = (el.value !== '' && (!Number.isInteger(n) || n < 1)) || (next.rank && next.rankTotal && next.rank > next.rankTotal);
    if(invalid) UI.showToast('Le rang doit être compris entre 1 et l’effectif de la promo');
    else Store.setGradeRank(g.id, next.rank, next.rankTotal);
    row.querySelectorAll('[data-rank]').forEach(i => { i.value = g[i.dataset.rank] || ''; });
  });

  $('rankSemTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rsem]');
    if(b){ sem = Number(b.dataset.rsem); render(); }
  });
  $('rankSubjectChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if(b){ subjectId = b.dataset.id; render(); }
  });
  $('scolaireSubtabs').addEventListener('click', (e) => {
    if(e.target.closest('[data-subview="classement"]')) render();
  });

  return { render, fields };
})();
