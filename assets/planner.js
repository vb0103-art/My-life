import {schedulePrompt,githubSchedulePrompt,githubRepo} from './schedule-import.js';
const categories = {
  personal: '개인',
  work: '업무',
  wedding: '결혼',
  travel: '여행',
};
const weekdayNames = ['월', '화', '수', '목', '금', '토', '일'];
const fullDate = new Intl.DateTimeFormat('ko-KR', {
  month: 'long', day: 'numeric', weekday: 'long',
});
const monthTitle = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long' });

export function plannerIcon(name) {
  const shapes = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18M8 15h2m4 0h2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    previous: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  };
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + shapes[name] + '</svg>';
}

function dateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0'))
    .join('-');
}

function localDate(key) {
  return new Date(key + 'T12:00:00');
}

function offsetDate(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function weekStart(date) {
  return offsetDate(date, -((date.getDay() + 6) % 7));
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function button(label, action, className = '', icon = '', iconOnly = false) {
  const node = element('button', className);
  node.type = 'button';
  if (icon) node.innerHTML = plannerIcon(icon);
  if (iconOnly) node.setAttribute('aria-label', label);
  else node.append(element('span', '', label));
  node.addEventListener('click', action);
  return node;
}

// Upcoming events use the shared Korea calendar date even when a device is abroad.
const koreaClock = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function koreaNow(now) {
  const parts = Object.fromEntries(koreaClock.formatToParts(now).map(p => [p.type,p.value]));
  return {date:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
}
export function upcomingEvents(items, now = new Date()) {
  const today = koreaNow(now);
  return items.filter(item => {
    if (typeof item?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !item.title) return false;
    if (item.date !== today.date) return item.date > today.date;
    return !/^\d{2}:\d{2}$/.test(item.time || '') || item.time >= today.time;
  }).sort((a,b) => a.date.localeCompare(b.date) || (a.time||'').localeCompare(b.time||'') || a.title.localeCompare(b.title,'ko'));
}
function upcomingDayLabel(date, today) {
  const days = Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
  return days === 0 ? '오늘' : days === 1 ? '내일' : 'D-'+days;
}

export function createPlanner({ getState, save, trips, navigate, openTrip, syncGithub }) {
  let selected = dateKey(new Date());
  let month = selected.slice(0, 7);
  let category = 'all';
  let upcomingSelection = null;

  function events() {
    const state = getState();
    const personal = Array.isArray(state.schedule) ? state.schedule : [];
    const combined = [...personal];
    for (const trip of trips()) {
      (trip.days ?? []).forEach((day, index) => {
        combined.push({
          date: day.date,
          title: trip.name,
          note: day.items?.[0] ?? '',
          category: 'travel',
          tripId: trip.id,
          tripDay: index,
        });
      });
    }
    return combined.sort((a, b) => a.date.localeCompare(b.date) ||
      (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title, 'ko'));
  }

  function eventRow(item, redraw) {
    const row = button('', () => {
      if (item.tripId) openTrip(item.tripId, item.tripDay);
      else editEvent(item, item.date, redraw);
    }, 'schedule-event');
    row.replaceChildren();
    row.dataset.color = item.category;
    row.append(element('span', 'event-mark'));
    const content = element('span', 'event-content');
    content.append(element('strong', '', item.title));
    if (item.note) content.append(element('span', 'event-note', item.note));
    row.append(content, element('span', 'event-meta', item.time || '종일'));
    return row;
  }

  function upcomingCard(items, todayKey) {
    const card = element('section', 'upcoming-card');
    const head = element('div', 'upcoming-heading');
    const title = element('h3', '', '다가오는 일정');
    const count = element('span', 'upcoming-count', items.length ? items.length+'개 예정' : '');
    head.append(title, count);
    card.append(head);
    if (!items.length) {
      const empty = element('div', 'upcoming-empty');
      empty.innerHTML = plannerIcon('calendar');
      empty.append(element('strong', '', '다가오는 일정이 없어요.'), element('p', '', '일정을 등록하면 여기에 표시돼요.'));
      empty.append(button('일정 추가', () => editEvent(null, todayKey, () => openDate(todayKey)), 'schedule-secondary', 'plus'));
      card.append(empty);
      return card;
    }
    const eventKey = item => item.id || [item.tripId,item.tripDay,item.date,item.time,item.title].join('|');
    let index = Math.max(0,items.findIndex(item => eventKey(item) === upcomingSelection));
    const content = element('div', 'upcoming-content');
    content.setAttribute('aria-live','polite');
    const controls = element('div','upcoming-controls');
    const prev = button('이전', () => shift(-1), 'upcoming-nav', 'previous');
    const next = button('다음', () => shift(1), 'upcoming-nav');
    next.append(document.createRange().createContextualFragment(plannerIcon('next')));
    const position = element('span','upcoming-position');
    controls.append(prev,position,next);
    function shift(delta) {
      index = Math.min(items.length-1, Math.max(0,index+delta));
      upcomingSelection = index === 0 ? null : eventKey(items[index]);
      paint();
    }
    function paint() {
      const item = items[index];
      const date = localDate(item.date);
      const panel = element('div','upcoming-event');
      panel.dataset.color = item.category || 'personal';
      const metadata = element('div','upcoming-meta');
      metadata.append(element('span','upcoming-category',categories[item.category]||'일정'),element('span','upcoming-dday',upcomingDayLabel(item.date,todayKey)));
      const eventTitle = element('h4','upcoming-title',item.title);
      const when = element('p','upcoming-date');
      when.innerHTML = plannerIcon('calendar');
      when.append(element('span','',new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'short'}).format(date)));
      const time = element('p','upcoming-time');
      time.innerHTML = plannerIcon('clock');
      time.append(element('span','',item.time||'종일'));
      panel.append(metadata,eventTitle,when,time);
      if (item.note) panel.append(element('p','upcoming-note',item.note));
      panel.append(button('일정 보기',()=>openDate(item.date),'upcoming-detail'));
      content.replaceChildren(panel);
      position.textContent = (index+1)+' / '+items.length;
      prev.disabled = index===0;
      next.disabled = index===items.length-1;
    }
    card.append(content,controls);
    paint();
    return card;
  }

  function home(target) {
    const today = new Date();
    const todayKey = dateKey(today);
    const monday = weekStart(today);
    const sunday = dateKey(offsetDate(monday, 6));
    const items = events();
    const daily = items.filter(item => item.date === todayKey);
    const weekly = items.filter(item => item.date >= dateKey(monday) && item.date <= sunday);
    const wrapper = element('section', 'schedule-home');
    const lead = element('div', 'schedule-lead');
    lead.append(element('p', 'schedule-eyebrow', fullDate.format(today)), element('h2', '', '오늘의 일정'));
    lead.append(element('p', 'lead-summary', daily.length ? '오늘 예정된 일정 ' + daily.length + '개' : '오늘 예정된 일정이 없어요.'));
    const actions = element('div', 'schedule-actions');
    actions.append(button('일정 추가', () => editEvent(null, todayKey, () => {
      wrapper.remove();
      home(target);
    }), 'schedule-primary', 'plus'));
    actions.append(button('달력 보기', () => openDate(todayKey), 'schedule-secondary', 'calendar'));
    lead.append(actions);
    const week = element('section', 'week-card');
    const head = element('div', 'week-heading');
    head.append(element('h3', '', '이번 주'), element('span', '', weekly.length + '개 일정'));
    const strip = element('div', 'week-strip');
    weekdayNames.forEach((name, index) => {
      const date = offsetDate(monday, index);
      const key = dateKey(date);
      const count = weekly.filter(item => item.date === key).length;
      const day = button('', () => openDate(key), 'week-day');
      day.replaceChildren(element('span', '', name), element('strong', '', date.getDate()), element('span', count ? 'week-dot' : 'week-dot is-empty'));
      day.setAttribute('aria-label', fullDate.format(date) + ', 일정 ' + count + '개');
      if (key === todayKey) day.setAttribute('aria-current', 'date');
      strip.append(day);
    });
    week.append(head, strip);
    if (daily.length) {
      const list = element('div', 'home-agenda');
      const refresh = () => { wrapper.remove(); home(target); };
      daily.slice(0, 3).forEach(item => list.append(eventRow(item, refresh)));
      if (daily.length > 3) list.append(button('오늘 일정 모두 보기', () => openDate(todayKey), 'schedule-secondary'));
      week.append(list);
    }
    wrapper.append(lead, week);
    target.prepend(wrapper);
  }

  function openDate(key) {
    selected = key;
    month = key.slice(0, 7);
    category = 'all';
    navigate();
  }

  function render(target) {
    const today = dateKey(new Date());
    const first = localDate(month + '-01');
    const redraw = (focusSelector) => {
      render(target);
      if (focusSelector) target.querySelector(focusSelector)?.focus({ preventScroll: true });
    };
    const shiftMonth = (delta, focusSelector) => {
      first.setMonth(first.getMonth() + delta);
      month = dateKey(first).slice(0, 7);
      selected = month === today.slice(0, 7) ? today : month + '-01';
      redraw(focusSelector);
    };
    const items = events().filter(item => category === 'all' || item.category === category);
    const byDate = new Map();
    for (const item of items) {
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date).push(item);
    }
    const head = element('header', 'planner-heading');
    const title = element('div');
    title.append(element('h2', '', '일정 관리'), element('p', '', '개인 일정과 여행 계획을 한눈에 확인하세요.'));
    head.append(title, button('일정 추가', () => editEvent(null, selected, () => redraw('#planner-add')), 'schedule-primary', 'plus'));
    head.lastElementChild.id = 'planner-add';

    const filters = element('div', 'schedule-filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', '일정 분류');
    for (const [key, label] of [['all', '전체'], ...Object.entries(categories)]) {
      const filter = button(label, () => {
        category = key;
        redraw('#filter-' + key);
      }, 'schedule-filter');
      filter.id = 'filter-' + key;
      filter.dataset.color = key;
      filter.setAttribute('aria-pressed', key === category);
      filters.append(filter);
    }

    const layout = element('div', 'planner-layout');
    const panel = element('section', 'planner-card calendar-card');
    const toolbar = element('div', 'calendar-toolbar');
    const controls = element('div', 'calendar-controls');
    controls.append(
      button('이전 달', () => shiftMonth(-1, '#month-prev'), 'calendar-control', 'previous', true),
      button('오늘', () => { selected = today; month = today.slice(0, 7); redraw('#month-today'); }, 'calendar-control calendar-today'),
      button('다음 달', () => shiftMonth(1, '#month-next'), 'calendar-control', 'next', true),
    );
    ['month-prev', 'month-today', 'month-next'].forEach((id, index) => { controls.children[index].id = id; });
    const monthHeading = element('h3', '', monthTitle.format(first));
    monthHeading.setAttribute('aria-live', 'polite');
    toolbar.append(monthHeading, controls);
    const grid = element('div', 'month-grid');
    weekdayNames.forEach((name) => grid.append(element('span', 'weekday', name)));
    const start = weekStart(first);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12);
    const end = offsetDate(weekStart(last), 6);
    for (let date = start; date <= end; date = offsetDate(date, 1)) {
      const key = dateKey(date);
      const dayItems = byDate.get(key) ?? [];
      const day = button('', () => {
        selected = key;
        month = key.slice(0, 7);
        redraw('#day-' + key);
      }, 'calendar-day');
      day.id = 'day-' + key;
      day.replaceChildren(element('span', 'day-number', date.getDate()));
      day.setAttribute('aria-label', fullDate.format(date) + ', 일정 ' + dayItems.length + '개');
      day.setAttribute('aria-pressed', key === selected);
      if (key === today) day.setAttribute('aria-current', 'date');
      if (!key.startsWith(month)) day.classList.add('outside-month');
      for (const item of dayItems.slice(0, 2)) {
        const chip = element('span', 'day-chip', item.title);
        chip.dataset.color = item.category;
        day.append(chip);
      }
      if (dayItems.length > 2) day.append(element('span', 'extra-events', '+' + (dayItems.length - 2)));
      grid.append(day);
    }
    panel.append(toolbar, grid);

    const agenda = element('section', 'planner-card agenda-card');
    const agendaDay = byDate.get(selected) ?? [];
    agenda.append(element('h3', '', fullDate.format(localDate(selected))), element('p', 'agenda-count', '일정 ' + agendaDay.length + '개'));
    const list = element('div', 'agenda-list');
    if (!agendaDay.length) {
      const empty = element('div', 'schedule-empty');
      const icon = element('div', 'empty-icon');
      icon.innerHTML = plannerIcon('calendar');
      empty.append(icon, element('strong', '', '이 날의 일정이 없어요'), element('p', '', category === 'all' ? '새 일정을 추가해 보세요.' : '선택한 분류의 일정이 없어요.'));
      if (category === 'all') empty.append(button('일정 추가', () => editEvent(null, selected, () => redraw('#planner-add')), 'schedule-secondary', 'plus'));
      list.append(empty);
    }
    agendaDay.forEach(item => list.append(eventRow(item, () => redraw('#day-' + selected))));
    agenda.append(list);
    layout.append(panel, agenda);
    const view = element('section', 'planner-view');
    const assist=element('details','planner-card schedule-assist');
    assist.append(element('summary','','ChatGPT에서 일정 가져오기'));
    assist.append(element('p','','무료 ChatGPT에도 아래 연결 문구를 한 번 붙여넣어 두세요. 이후 일정을 말하고 생성된 링크를 누르면, 앱에서 확인 후 저장할 수 있어요.'));
    const prompt=element('textarea','schedule-copy-text');prompt.readOnly=true;prompt.rows=3;prompt.value=schedulePrompt(location.origin);prompt.setAttribute('aria-label','ChatGPT 일정 연결 문구');
    const copy=button('연결 문구 복사',async()=>{try{await navigator.clipboard.writeText(prompt.value);copy.textContent='복사 완료';}catch{prompt.focus();prompt.select();alert('선택한 문구를 복사해 주세요.')}},'schedule-secondary');
    assist.append(prompt,copy);
    const git=element('details','planner-card schedule-assist');
    git.append(element('summary','','GitHub 공동 일정 관리'));
    git.append(element('p','','두 사람의 ChatGPT에서 GitHub 이슈를 생성하면 앱을 열 때 일정을 가져와요. 공개 저장소이므로 개인정보와 민감한 일정은 올리지 마세요.'));
    const gitPrompt=element('textarea','schedule-copy-text');gitPrompt.readOnly=true;gitPrompt.rows=3;gitPrompt.value=githubSchedulePrompt();gitPrompt.setAttribute('aria-label','GitHub 연결 문구');
    const gitCopy=button('GitHub 연결 문구 복사',async()=>{try{await navigator.clipboard.writeText(gitPrompt.value);gitCopy.textContent='복사 완료'}catch{gitPrompt.focus();gitPrompt.select();alert('선택한 문구를 복사해 주세요.')}},'schedule-secondary');
    const status=element('p','agenda-count','공개 일정 요청만 가져옵니다.');
    const refresh=button('지금 가져오기',async()=>{refresh.disabled=true;status.textContent='가져오는 중…';try{const n=await syncGithub(true);status.textContent=n===null?'이전 작업 저장 중 · 잠시 후 재시도':n?'새 일정 '+n+'건 등록됨':'새 일정이 없습니다.';}catch(e){status.textContent='가져오지 못했습니다. '+e.message}finally{refresh.disabled=false}},'schedule-secondary');
    const repoLink=element('a','', 'GitHub 이슈 열기');repoLink.href='https://github.com/'+githubRepo+'/issues';repoLink.target='_blank';repoLink.rel='noopener';
    const gitActions=element('div','schedule-actions');gitActions.append(gitCopy,refresh,repoLink);
    git.append(gitPrompt,gitActions,status);
    const upcoming = upcomingEvents(items, new Date());
    view.append(head, filters, layout, upcomingCard(upcoming, koreaNow(new Date()).date), assist, git);
    target.replaceChildren(view);
  }

  function editEvent(item, date, redraw, initialCategory = category === 'all' ? 'personal' : category, draft = null) {
    const initial=item||draft;
    const dialog = element('dialog', 'schedule-dialog');
    const form = element('form');
    const head = element('div', 'dialog-heading');
    const title = element('h2', '', item ? '일정 수정' : draft ? 'ChatGPT 일정 확인' : '새 일정');
    title.id = 'schedule-dialog-title';
    dialog.setAttribute('aria-labelledby', title.id);
    head.append(title, button('닫기', () => dialog.close(), 'calendar-control', 'close', true));
    form.append(head);
    if(draft)form.append(element('p','agenda-count','내용을 확인한 다음 저장하면 두 사람의 앱에 반영돼요.'));
    const fields = [
      ['제목', 'title', 'text', initial?.title ?? ''],
      ['날짜', 'date', 'date', date],
      ['시간 (선택)', 'time', 'time', initial?.time ?? ''],
      ['분류', 'category', 'select', initial?.category ?? initialCategory],
      ['메모 (선택)', 'note', 'textarea', initial?.note ?? ''],
    ];
    const grid = element('div', 'dialog-fields');
    for (const [label, key, type, value] of fields) {
      const field = element('label', 'dialog-field field-' + key, label);
      const input = document.createElement(type === 'select' || type === 'textarea' ? type : 'input');
      input.name = key;
      if (type === 'select') {
        for (const [id, name] of Object.entries(categories)) input.add(new Option(name, id));
      } else if (type === 'textarea') {
        input.rows = 3;
        input.maxLength = 1000;
      } else {
        input.type = type;
      }
      if (key === 'title') {
        input.required = true;
        input.maxLength = 100;
        input.autofocus = true;
      }
      if (key === 'date') input.required = true;
      input.value = value;
      field.append(input);
      grid.append(field);
    }
    form.append(grid);
    const actions = element('div', 'dialog-actions');
    if (item) actions.append(button('삭제', () => {
      if (!confirm('이 일정을 삭제할까요?')) return;
      const state = getState();
      const previous = state.schedule;
      state.schedule = previous.filter(event => event.id !== item.id);
      if (!save()) {
        state.schedule = previous;
        return;
      }
      dialog.close();
      redraw();
    }, 'schedule-delete'));
    actions.append(button('취소', () => dialog.close(), 'schedule-secondary'));
    const submit = element('button', 'schedule-primary', '저장');
    submit.type = 'submit';
    actions.append(submit);
    form.append(actions);
    form.elements.title.addEventListener('input', () => form.elements.title.setCustomValidity(''));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      values.title = values.title.trim();
      if (!values.title) {
        form.elements.title.setCustomValidity('일정 제목을 입력해 주세요.');
        form.elements.title.reportValidity();
        return;
      }
      const state = getState();
      const saved = { ...values, note: values.note.trim(), id: item?.id ?? crypto.randomUUID() };
      const entries = Array.isArray(state.schedule) ? state.schedule : [];
      if(draft&&entries.some(e=>e.date===saved.date&&e.title===saved.title&&(e.time||'')===saved.time&&e.category===saved.category&&(e.note||'')===saved.note)){
        alert('이미 동일한 일정이 등록되어 있어요.');dialog.close();redraw();return;
      }
      state.schedule = item ? entries.map(event => event.id === item.id ? saved : event) : [...entries, saved];
      if (!save()) {
        if (entries.length) state.schedule = entries;
        else delete state.schedule;
        return;
      }
      selected = saved.date;
      month = selected.slice(0, 7);
      if (category !== 'all') category = saved.category;
      dialog.close();
      redraw();
    });
    dialog.append(form);
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
  }

  function importDraft(draft){
    openDate(draft.date);
    editEvent(null,draft.date,()=>navigate(),draft.category,draft);
  }
  return { home, render, importDraft };
}

