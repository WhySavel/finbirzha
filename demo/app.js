const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const modes = ['Удалённо','В офисе','Гибрид'];
const schedules = ['Гибкий','Фиксированный'];
const domains = ['Разработка','Дизайн','Аналитика','Маркетинг','Управление'];
let account = {signedIn:false, role:null};
let role = null;
let currentPage = '';
let jobs = [];
let toastTimer;
const modal = $('#modal');
const root = $('#root');

const demo = !!$('meta[name="browser-demo"]');
const demoApi = demo ? import('./demo-api.mjs') : null;
const apiOrigin = demo ? location.origin : $('meta[name="api-origin"]')?.content || '';
const sessionKey = demo ? 'finbirzha-demo-session' : 'finbirzha-session';
function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers);
  const token = apiOrigin && sessionStorage.getItem(sessionKey);
  if (token) headers.set('authorization','Bearer '+token);
  if (demo) return demoApi.then(module => module.request(path,{...options,headers}));
  return fetch(apiOrigin+'/api/'+path,{...options,headers,credentials:apiOrigin?'omit':'same-origin'});
}
async function api(path, method = 'GET', data) {
  const options = {method};
  if (data instanceof FormData) options.body = data;
  else if (data !== undefined) {
    options.headers = {'content-type':'application/json'};
    options.body = JSON.stringify(data);
  }
  const response = await apiFetch(path,options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Попробуйте ещё раз.');
  if (apiOrigin && result.token) {
    sessionStorage.setItem(sessionKey,result.token);
    delete result.token;
  }
  if (apiOrigin && result.signedIn === false) sessionStorage.removeItem(sessionKey);
  return result;
}
const options = choices => choices.map(value => '<option>' + esc(value) + '</option>').join('');
const select = (name,label,choices) => '<label>'+label+'<select name="'+name+'" required>'+options(choices)+'</select></label>';
const input = (name,label,limit,value='',type='text',required=true) => '<label>'+label+'<input type="'+type+'" name="'+name+'" maxlength="'+limit+'" value="'+esc(value)+'" '+(required?'required':'')+(type==='number'?' min="1" max="'+limit+'"':'')+'></label>';
const area = (name,label,limit,value='',required=false) => '<label class="wide">'+label+'<textarea name="'+name+'" maxlength="'+limit+'" '+(required?'required':'')+'>'+esc(value)+'</textarea></label>';
const btn = (label,extra='') => '<button class="btn '+extra+'">'+label+'</button>';
const empty = text => '<p class="empty">'+esc(text)+'</p>';
const heading = (title,action='') => '<div class="section-head"><h1>'+title+'</h1>'+action+'</div>';
const tags = job => '<div class="meta">'+[job.mode,job.hours+' ч/нед.',job.schedule+' график'].map(s=>'<span class="tag">'+esc(s)+'</span>').join('')+'</div>';
const error = '<p class="form-error" role="alert"></p>';
const status = value => '<span class="status '+(value==='Принят'?'accepted':value==='Отклонён'?'declined':'')+'">'+esc(value)+'</span>';
function notify(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').hidden = true; },4000);
}
function show(title, html) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = html;
  if (!modal.open) modal.showModal();
}
function bindForm(form, fn) {
  form.addEventListener('submit',async event => {
    event.preventDefault();
    const submit = event.submitter || form.querySelector('button');
    if (submit.disabled) return;
    const data = new FormData(form,event.submitter || undefined);
    submit.disabled = true;
    const failure = form.querySelector('.form-error');
    failure.textContent = '';
    try { await fn(data); }
    catch (e) { failure.textContent = e.message; }
    finally { submit.disabled = false; }
  });
}
function nav() {
  const pages = !role ? [['jobs','Стажировки']] : role==='student' ? [['jobs','Стажировки'],['applications','Мои отклики'],['profile','Мой профиль']] : [['jobs','Стажировки'],['vacancies','Мои вакансии'],['inbox','Отклики']];
  $('#nav').innerHTML = pages.map(([route,label]) => '<button data-page="'+route+'" '+(route===currentPage?'class="active" aria-current="page"':'')+'>'+label+'</button>').join('');
  $('#sign-out').hidden = !account.signedIn;
  $('#role-name').textContent = role==='student'?'Студент':role==='employer'?'Работодатель':'Войти';
}
function cards(records) {
  return records.map(job => '<article class="card"><div class="company"><span class="company-logo color'+Math.max(0,domains.indexOf(job.domain))+'">'+esc(job.company[0])+'</span>'+esc(job.company)+'</div><h3>'+esc(job.title)+'</h3>'+tags(job)+'<p class="salary">'+esc(job.pay || 'Оплата по договорённости')+'</p><div class="card-end"><small>'+esc(job.demo?'Демо · '+job.domain:job.domain)+'</small><button class="btn" data-job="'+esc(job.id)+'">Подробнее</button></div></article>').join('');
}
function catalog() {
  root.innerHTML = '<section class="hero"><div><h1>Найди свою<br><span>первую стажировку.</span></h1><p>Выбери работу, которую можно совмещать с учёбой, и покажи работодателю свои проекты.</p><button id="hero-action" class="btn primary">'+(role==='employer'?'Разместить вакансию':role==='student'?'Смотреть стажировки':'Зарегистрироваться')+'</button></div><div class="art" aria-hidden="true"><div class="tile">⌘</div><div class="tile">✳</div><div class="tile">✦</div></div></section><section id="catalog"><div class="section-head"><h2>Все стажировки</h2><span id="count" class="count"></span></div><div class="filters"><div class="search"><span aria-hidden="true">⌕</span><input id="query" type="search" aria-label="Поиск стажировок" placeholder="Должность или компания"></div><select id="domain" aria-label="Направление"><option value="">Все направления</option>'+options(domains)+'</select><select id="mode" aria-label="Формат работы"><option value="">Любой формат</option>'+options(modes)+'</select><select id="schedule" aria-label="График"><option value="">Любой график</option>'+options(schedules)+'</select></div><div id="results" class="grid"></div></section>';
  function filter() {
    const query = $('#query').value.trim().toLowerCase();
    const visible = jobs.filter(j => [j.title,j.company,j.domain].join(' ').toLowerCase().includes(query) && ['domain','mode','schedule'].every(key => !$('#'+key).value || $('#'+key).value===j[key]));
    $('#count').textContent = 'Найдено: '+visible.length;
    $('#results').innerHTML = cards(visible) || empty(jobs.length ? 'Стажировки по этим фильтрам не найдены.' : 'Пока нет опубликованных стажировок.');
  }
  $('#hero-action').onclick = () => role==='employer' ? vacancyForm() : role==='student' ? $('#catalog').scrollIntoView({behavior:'smooth'}) : accountDialog(true);
  root.querySelector('.filters').addEventListener('input',filter);
  filter();
}
function jobDetails(job) {
  const apply = job.demo ? '<p class="dim">Пример вакансии</p>' : !role ? '<button class="btn primary" data-registration>Войти, чтобы откликнуться</button>' : role==='student' ? '<form id="apply">'+area('message','Сообщение работодателю (необязательно)',1200)+error+btn('Откликнуться','primary')+'</form>' : '';
  show(job.title,'<p class="dim">'+esc(job.company)+(job.demo?' · Демо-вакансия':'')+'</p>'+tags(job)+'<p class="salary">'+esc(job.pay||'Оплата по договорённости')+'</p><p class="copy" style="margin:14px 0">'+esc(job.description)+'</p>'+apply);
  if ($('#apply')) bindForm($('#apply'),async data => {
    try { await api('application/'+job.id,'POST',Object.fromEntries(data)); }
    catch(e) {
      if (e.message.startsWith('Сначала')) {
        const failure = $('#apply .form-error');
        failure.innerHTML = esc(e.message)+' <button type="button" class="btn" data-page="profile">Заполнить профиль</button>';
        return;
      }
      throw e;
    }
    modal.close();
    notify('Отклик отправлен');
  });
}
function portfolio(items,user,job='') {
  return items.length ? '<div class="portfolio">'+items.map(item => '<article><small class="dim">'+esc(item.kind)+'</small><h3>'+esc(item.title)+'</h3><p class="copy">'+esc(item.description)+'</p>'+(item.link?'<a href="'+esc(item.link)+'" rel="noopener noreferrer" target="_blank">Открыть ссылку</a>':'')+(item.filename?'<a data-download href="'+esc(apiOrigin)+'/api/file/'+esc(user)+'/'+esc(item.id)+(job?'?job='+esc(job):'')+'" download="'+esc(item.filename)+'">Скачать '+esc(item.filename)+'</a>':'')+'</article>').join('')+'</div>' : empty('Портфолио пока пустое.');
}
function studentProfile(profile) {
  const p = profile.data || {};
  root.innerHTML = heading('Мой профиль')+'<p class="intro">Эти данные увидят работодатели, которым ты отправишь отклик.</p><section class="panel"><h2>О себе</h2><form id="profile-form"><div class="fields">'+input('name','Имя и фамилия',100,p.name)+input('school','Учебное заведение',160,p.school)+input('year','Курс',8,p.year,'number')+input('major','Специальность',160,p.major)+area('bio','О себе (необязательно)',1200,p.bio)+'</div>'+error+btn('Сохранить профиль','primary')+'</form></section><section class="panel"><div class="section-head"><h2>Проекты и достижения</h2></div><div class="actions"><button class="btn primary" data-portfolio="Достижение">Добавить достижение</button><button class="btn" data-portfolio="Проект">Добавить проект</button></div>'+portfolio(profile.items,profile.user)+'</section>';
  bindForm($('#profile-form'),async data => {
    await api('profile','PUT',Object.fromEntries(data));
    notify('Профиль сохранён');
  });
  root.querySelectorAll('[data-portfolio]').forEach(button => button.onclick = () => {
    const kind = button.dataset.portfolio;
    show(kind === 'Достижение' ? 'Добавить достижение' : 'Добавить проект','<form id="item-form"><input type="hidden" name="kind" value="'+esc(kind)+'"><div class="fields">'+input('title','Название',120)+area('description','Описание',1000)+'<div class="wide">'+input('link','Ссылка (необязательно)',500,'','url',false)+'</div><label class="wide">Файл до 10 МБ (необязательно)<input type="file" name="file"></label></div>'+error+btn('Добавить','primary')+'</form>');
    bindForm($('#item-form'),async data => {
      if (data.get('file')?.size > 10 * 1024 * 1024) throw new Error('Максимальный размер файла — 10 МБ.');
      await api('portfolio','POST',data);
      modal.close();
      notify('Запись добавлена');
      await go('profile');
    });
  });
}
function vacancyForm() {
  show('Новая вакансия','<form id="new-job"><div class="fields">'+input('title','Должность',120)+input('company','Компания',100)+select('domain','Направление',domains)+select('mode','Формат работы',modes)+select('schedule','График',schedules)+input('hours','Часов в неделю',168,'','number')+input('pay','Оплата (необязательно)',70,'','text',false)+area('description','Описание стажировки',2500,'',true)+'</div>'+error+btn('Опубликовать','primary')+'</form>');
  bindForm($('#new-job'),async data => {
    await api('jobs','POST',Object.fromEntries(data));
    modal.close();
    notify('Вакансия опубликована');
    await go('vacancies');
  });
}
function applicationList(rows,inbox) {
  root.innerHTML = heading(inbox?'Отклики на вакансии':'Мои отклики')+
    (inbox?'<p class="intro">Открой отклик, чтобы посмотреть профиль студента и принять решение.</p>':'<p class="intro">Здесь можно следить за решениями работодателей.</p>')+
    (rows.length?'<div class="rows">'+rows.map(row=>'<article class="row"><div><strong>'+esc(inbox?row.name:row.title)+'</strong><p>'+esc(inbox?row.title:row.company)+(row.demo?' · Демо':'')+'</p></div><div class="actions">'+status(row.status)+(inbox?'<button class="btn" data-review="'+esc(row.job)+'/'+esc(row.student)+'">Открыть отклик</button>':'')+'</div></article>').join('')+'</div>':empty(inbox?'Пока нет входящих откликов.':'Ты ещё не откликался на стажировки.'));
}
async function review(key) {
  const {data:p,items,entry} = await api('application/'+key);
  show(p.name,'<p class="dim">'+esc(p.school)+' · '+esc(p.year)+' курс · '+esc(p.major)+'</p><p class="copy" style="margin:12px 0">'+esc(p.bio)+'</p><h3>Проекты и достижения</h3>'+portfolio(items,entry.student,entry.job)+(entry.message?'<h3>Сообщение студента</h3><p class="copy">'+esc(entry.message)+'</p>':'')+'<div class="actions">'+status(entry.status)+(entry.status==='На рассмотрении'?'<button class="btn primary" data-decision="Принят">Принять на стажировку</button><button class="btn" data-decision="Отклонён">Отклонить</button>':'')+'</div>'+error);
  $('#modal-body').querySelectorAll('[data-decision]').forEach(button => button.onclick = async () => {
    const buttons = $('#modal-body').querySelectorAll('[data-decision]');
    buttons.forEach(b => b.disabled = true);
    try {
      await api('application/'+key,'PATCH',{status:button.dataset.decision});
      modal.close();
      notify('Решение сохранено');
      await go('inbox');
    } catch(e) {
      $('#modal-body .form-error').textContent = e.message;
      buttons.forEach(b => b.disabled = false);
    }
  });
}
let renderVersion = 0;
async function go(page) {
  const version = ++renderVersion;
  currentPage = page;
  root.classList.toggle('inside',page!=='jobs');
  root.innerHTML = empty('Загрузка…');
  nav();
  window.scrollTo(0,0);
  try {
    if (page==='jobs' || page==='vacancies') {
      const result = await api('jobs');
      if (version!==renderVersion) return;
      jobs = result;
      if (page==='jobs') catalog();
      else {
        const mine = jobs.filter(j=>j.mine);
        root.innerHTML = heading('Мои вакансии','<button class="btn primary" id="new-vacancy">Разместить вакансию</button>')+(mine.length?'<div class="grid">'+cards(mine)+'</div>':empty('У тебя пока нет опубликованных вакансий.'));
        $('#new-vacancy').onclick = vacancyForm;
      }
    } else if (page==='profile') {
      const result = await api('profile');
      if (version===renderVersion) studentProfile(result);
    } else {
      const result = await api('applications?view='+page);
      if (version===renderVersion) applicationList(result,page==='inbox');
    }
  } catch(e) {
    if (version===renderVersion) root.innerHTML = empty(e.message);
  }
}
$('#close').onclick = () => modal.close();
function accountDialog(register = false) {
  if (account.signedIn) {
    show('Личный кабинет','<div class="actions"><button class="btn primary" data-page="'+(role==='student'?'profile':'vacancies')+'">Открыть кабинет</button></div>');
    return;
  }
  if (demo) {
    show('Выбери роль','<p class="intro">Демоверсия. Можно попробовать обе роли без почты и пароля.</p><form id="auth-form">'+error+'<div class="actions"><button class="btn primary" name="role" value="student">Студент</button><button class="btn" name="role" value="employer">Работодатель</button></div></form>');
    bindForm($('#auth-form'), async data => {
      account = await api('demo-login','POST',{role:data.get('role')});
      role = account.role;
      modal.close();
      await go(role==='student'?'profile':'vacancies');
    });
    return;
  }
  const roleField = register ? '<label>Роль<select name="role" required><option value="" selected disabled>Выберите роль</option><option value="student">Студент</option><option value="employer">Работодатель</option></select></label>' : '';
  const password = '<label>Пароль<input type="password" name="password" required maxlength="128" '+(register?'minlength="10" autocomplete="new-password" placeholder="От 10 символов"':'autocomplete="current-password"')+'></label>';
  show(register?'Регистрация':'Войти','<form id="auth-form"><div class="fields">'+roleField+'<label>Почта<input type="email" name="email" required maxlength="254" autocomplete="username"></label>'+password+'</div>'+error+'<div class="actions">'+btn(register?'Зарегистрироваться':'Войти','primary')+'<button type="button" class="btn" data-auth-mode="'+(register?'login':'register')+'">'+(register?'Уже есть аккаунт':'Создать аккаунт')+'</button></div></form>');
  bindForm($('#auth-form'),async data => {
    account = await api(register?'register':'login','POST',Object.fromEntries(data));
    role = account.role;
    modal.close();
    await go(role==='student'?'profile':'vacancies');
  });
}
$('#role').onclick = () => accountDialog();
$('#sign-out').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    account = await api('logout','POST');
    role = null;
    if (modal.open) modal.close();
    await go('jobs');
  } catch (e) {
    notify(e.message);
  } finally {
    button.disabled = false;
  }
};
document.addEventListener('click', async event => {
  const download = event.target.closest('[data-download]');
  if (apiOrigin && download) {
    event.preventDefault();
    try {
      const response = await apiFetch(new URL(download.href).pathname.slice(5)+new URL(download.href).search);
      if (!response.ok) throw new Error('Не удалось скачать файл.');
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = download.download;
      link.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl),1000);
    } catch (e) { notify(e.message); }
    return;
  }
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.page) {
    if (modal.open) modal.close();
    await go(button.dataset.page);
  }
  if (button.hasAttribute('data-registration')) accountDialog();
  if (button.dataset.authMode) accountDialog(button.dataset.authMode==='register');
  if (button.dataset.job) jobDetails(jobs.find(j=>j.id===button.dataset.job));
  if (button.dataset.review) {
    try { await review(button.dataset.review); }
    catch(e) { notify(e.message); }
  }
});
async function start() {
  try {
    account = await api('account');
    role = account.role;
  } catch (e) {
    notify(e.message);
  }
  await go('jobs');
}
start();
