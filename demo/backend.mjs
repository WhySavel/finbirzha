const modes = ['Удалённо', 'В офисе', 'Гибрид'];
const schedules = ['Гибкий', 'Фиксированный'];
const domains = ['Разработка', 'Дизайн', 'Аналитика', 'Маркетинг', 'Управление'];
const examples = [
  ['Фронтенд-разработчик', 'Пиксель', 0, 20, 0, 0, 'Помогай развивать интерфейс веб-продукта на React. Будет наставник, код-ревью и первая задача уже на первой неделе.', 'от 40 000 ₽'],
  ['UX/UI-дизайнер', 'Форма', 0, 24, 0, 1, 'Проектируй пользовательские сценарии, собирай прототипы в Figma и участвуй в тестировании новых интерфейсов.', 'от 32 000 ₽'],
  ['Стажёр-аналитик', 'Спектр', 2, 30, 1, 2, 'Исследуй данные продукта, собирай отчёты и помогай команде проверять гипотезы на SQL и Python.', 'от 45 000 ₽'],
  ['Стажёр в маркетинг', 'Орбита', 1, 25, 1, 3, 'Исследуй аудиторию, помогай запускать кампании и анализируй результаты вместе с командой.', 'от 30 000 ₽'],
  ['Python-разработчик', 'Кванта', 0, 20, 0, 0, 'Разрабатывай небольшие API и автоматизируй внутренние процессы с поддержкой наставника.', 'от 42 000 ₽'],
  ['Ассистент менеджера проектов', 'Точка роста', 2, 30, 0, 4, 'Помогай команде планировать задачи, готовить встречи и следить за прогрессом проектов.', 'от 35 000 ₽']
].map(([title, company, mode, hours, schedule, domain, description, pay], i) => ({
  id: 'demo-' + i, title, company, mode: modes[mode], hours, schedule: schedules[schedule], domain: domains[domain], description, pay, demo:true
}));
const json = (body, status = 200) => Response.json(body, { status, headers: {'cache-control':'no-store'} });
const reject = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const clean = (data, name, max, required = true) => {
  const value = typeof data[name] === 'string' ? data[name].trim() : '';
  if (value.length > max || (!value && required)) reject('Проверьте обязательные поля и длину текста.');
  return value;
};
const get = async (bucket, key) => (await bucket.get(key))?.json() ?? null;
const put = (bucket, key, value, options) => bucket.put(key, JSON.stringify(value), options);
async function list(bucket, prefix) {
  const records = [];
  let cursor;
  do {
    const page = await bucket.list({prefix, cursor, limit: 100});
    records.push(...(await Promise.all(page.objects.map(o => get(bucket, o.key)))).filter(Boolean));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return records;
}
const publicItem = ({ content, ...item }) => item;
const validJobId = /^(demo-[0-5]|[a-f0-9-]{36})$/;
const validId = /^[a-f0-9-]{36}$/;
const validUser = /^[a-f0-9]{64}$/;
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
const hash = async text => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
const random = size => crypto.getRandomValues(new Uint8Array(size));
const sessionAge = 7 * 24 * 60 * 60;
const sessionCookie = '__Host-finbirzha';
function cookie(token, age) {
  return sessionCookie+'='+token+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';
}
function sessionResponse(body, token, age, status = 200) {
  const response = json(body,status);
  response.headers.set('set-cookie',cookie(token,age));
  return response;
}
async function derivePassword(password, salt) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({
    name:'PBKDF2', hash:'SHA-256', salt, iterations:100000
  },key,256));
}
function fromHex(value) {
  return Uint8Array.from(value.match(/../g), pair => parseInt(pair,16));
}
function sameHash(a,b) {
  let diff = a.length ^ b.length;
  for (let i=0;i<a.length;i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function limitAuth(request, bucket) {
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip) return;
  const key = 'auth-limit/' + await hash(ip);
  const now = Date.now();
  const windowSize = 15 * 60 * 1000;
  for (let retry=0;retry<5;retry++) {
    const object = await bucket.get(key);
    const previous = await object?.json();
    const current = previous && previous.until > now ? previous : {count:0,until:now+windowSize};
    if (current.count >= 30) break;
    const saved = await put(bucket,key,{...current,count:current.count+1},{
      onlyIf:object ? {etagMatches:object.etag} : {etagDoesNotMatch:'*'}
    });
    if (saved) return;
  }
  reject('Слишком много попыток. Попробуйте через 15 минут.',429);
}
async function authenticate(request,bucket,signUp,external) {
  if (+request.headers.get('content-length') > 8192) reject('Запрос слишком большой.',413);
  let data;
  try { data = await request.json(); } catch { reject('Проверьте почту и пароль.'); }
  if (!data || typeof data !== 'object') reject('Проверьте почту и пароль.');
  const email = clean(data,'email',254).toLowerCase();
  const password = data.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 1 || password.length > 128) {
    reject('Проверьте почту и пароль.');
  }
  if (signUp && (password.length < 10 || !['student','employer'].includes(data.role))) {
    reject('Выберите роль и задайте пароль длиной от 10 символов.');
  }
  await limitAuth(request,bucket);
  const key = 'email-account/' + await hash(email);
  let account = await get(bucket,key);
  if (signUp) {
    const salt = random(16);
    account = {user:hex(random(32)),role:data.role,salt:hex(salt),passwordHash:hex(await derivePassword(password,salt))};
    const saved = await put(bucket,key,account,{onlyIf:{etagDoesNotMatch:'*'}});
    if (!saved) reject('Аккаунт с этой почтой уже есть. Войдите с паролем.',409);
  } else {
    const actual = await derivePassword(password,account ? fromHex(account.salt) : new Uint8Array(16));
    const expected = account ? fromHex(account.passwordHash) : new Uint8Array(32);
    if (!sameHash(actual,expected) || !account) reject('Неверная почта или пароль.',401);
  }
  const token = hex(random(32));
  await put(bucket,'session/'+await hash(token),{user:account.user,role:account.role,expires:Date.now()+sessionAge*1000});
  const body = {signedIn:true,role:account.role};
  const status = signUp ? 201 : 200;
  return external ? json({...body,token},status) : sessionResponse(body,token,sessionAge,status);
}
async function api(request, env, path, external) {
  const bucket = env.BUCKET;
  const url = new URL(request.url);
  const method = request.method;
  if (method !== 'GET' && !external && request.headers.get('origin') !== url.origin) reject('Запрос отклонён.', 403);
  if (method === 'POST' && (path === 'register' || path === 'login')) return authenticate(request,bucket,path === 'register',external);
  const token = external ? request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] : request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(sessionCookie+'='))?.slice(sessionCookie.length+1);
  const sessionKey = validUser.test(token) ? 'session/'+await hash(token) : null;
  if (path === 'logout' && method === 'POST') {
    if (sessionKey) await bucket.delete(sessionKey);
    const body = {signedIn:false,role:null};
    return external ? json(body) : sessionResponse(body,'',0);
  }
  const session = sessionKey && await get(bucket,sessionKey);
  const account = session && session.expires > Date.now() ? session : null;
  const user = account?.user;
  if (path === 'jobs' && method === 'GET') {
    const real = await list(bucket, 'job/');
    return json(real.sort((a,b) => b.created-a.created).map(({owner, ...j}) => ({...j, mine: !!user && owner === user})));
  }
  if (path === 'account' && method === 'GET') return json({signedIn:!!account,role:account?.role ?? null});
  if (!account) reject('Войдите, чтобы пользоваться биржей.', 401);
  const requireRole = role => {
    if (account.role !== role) reject('Это действие недоступно для вашей роли.', 403);
  };
  const profileKey = 'profile/' + user;
  const appKey = (job, student) => 'application/' + job + '/' + student;
  const jobById = id => examples.find(job => job.id === id) || get(bucket, 'job/' + id);
  const canReview = job => account.role === 'employer' && job?.owner === user;
  const profile = async student => ({
    data: await get(bucket, 'profile/' + student),
    items: (await list(bucket, 'portfolio/' + student + '/')).map(publicItem)
  });
  if (path === 'profile' || path === 'portfolio') requireRole('student');
  if (path === 'profile' && method === 'GET') return json({...await profile(user), user});
  if (path === 'profile' && method === 'PUT') {
    const data = await request.json();
    const result = {name:clean(data,'name',100), school:clean(data,'school',160), year:clean(data,'year',2), major:clean(data,'major',160), bio:clean(data,'bio',1200,false)};
    if (!/^[1-8]$/.test(result.year)) reject('Укажите курс от 1 до 8.');
    await put(bucket, profileKey, result);
    return json(result);
  }
  if (path === 'portfolio' && method === 'POST') {
    if (+request.headers.get('content-length') > 11_000_000) reject('Максимальный размер файла — 10 МБ.', 413);
    const data = Object.fromEntries(await request.formData());
    const item = {id:crypto.randomUUID(), kind:clean(data,'kind',20), title:clean(data,'title',120), description:clean(data,'description',1000,false), link:clean(data,'link',500,false)};
    if (!['Проект','Достижение'].includes(item.kind)) reject('Выберите тип записи.');
    if (item.link && !/^https?:\/\//i.test(item.link)) reject('Укажите ссылку, начинающуюся с https:// или http://.');
    const file = data.file;
    if (file instanceof File && file.size) {
      if (file.size > 10 * 1024 * 1024) reject('Максимальный размер файла — 10 МБ.', 413);
      item.filename = file.name.replace(/[\x00-\x1f]/g, '').slice(0,200) || 'Файл';
      await bucket.put('file/' + user + '/' + item.id, await file.arrayBuffer());
    }
    await put(bucket, 'portfolio/' + user + '/' + item.id, item);
    return json(item, 201);
  }
  if (path === 'jobs' && method === 'POST') {
    requireRole('employer');
    const data = await request.json();
    const job = {id:crypto.randomUUID(), owner:user, created:Date.now(), title:clean(data,'title',120), company:clean(data,'company',100), mode:clean(data,'mode',30), schedule:clean(data,'schedule',30), domain:clean(data,'domain',40), hours:Number(data.hours), description:clean(data,'description',2500), pay:clean(data,'pay',70,false)};
    if (!modes.includes(job.mode) || !schedules.includes(job.schedule) || !domains.includes(job.domain) || !Number.isInteger(job.hours) || job.hours < 1 || job.hours > 168) reject('Проверьте формат работы, график и часы.');
    await put(bucket, 'job/' + job.id, job);
    return json({id:job.id}, 201);
  }
  if (path === 'applications' && method === 'GET') {
    const jobs = [...await list(bucket,'job/'), ...examples];
    const inbox = url.searchParams.get('view') === 'inbox';
    requireRole(inbox ? 'employer' : 'student');
    const rows = await Promise.all(jobs.map(async job => {
      if (!inbox) {
        const application = await get(bucket, appKey(job.id, user));
        return application ? [{...application, title:job.title, company:job.company, demo:!!job.demo}] : [];
      }
      if (job.owner !== user) return [];
      return (await list(bucket, 'application/' + job.id + '/')).map(a => ({...a, title:job.title, company:job.company}));
    }));
    return json(rows.flat().sort((a,b) => b.created-a.created));
  }
  if (path.startsWith('application/')) {
    const [, id, student] = path.split('/');
    if (!validJobId.test(id)) reject('Вакансия не найдена.',404);
    const job = await jobById(id);
    if (!job) reject('Вакансия не найдена.',404);
    if (method === 'POST' && !student) {
      requireRole('student');
      if (job.demo) reject('Это пример вакансии. Отклик доступен на опубликованные работодателями стажировки.', 409);
      const current = await get(bucket, profileKey);
      if (!current) reject('Сначала заполните профиль студента.',409);
      const data = await request.json();
      const entry = {job:id, student:user, name:current.name, message:clean(data,'message',1200,false), status:'На рассмотрении', created:Date.now()};
      const created = await put(bucket, appKey(id,user), entry, {onlyIf:{etagDoesNotMatch:'*'}});
      if (!created) reject('Вы уже откликнулись на эту стажировку.',409);
      return json(entry,201);
    }
    if (!validUser.test(student) || !canReview(job)) reject('Отклик недоступен.',404);
    const key = appKey(id,student);
    const object = await bucket.get(key);
    if (!object) reject('Отклик не найден.',404);
    const entry = await object.json();
    if (method === 'GET') return json({...await profile(student), entry});
    if (method === 'PATCH') {
      const {status} = await request.json();
      if (!['Принят','Отклонён'].includes(status)) reject('Выберите решение.');
      if (entry.status !== 'На рассмотрении') reject('Решение по этому отклику уже принято.',409);
      const saved = await put(bucket,key,{...entry,status},{onlyIf:{etagMatches:object.etag}});
      if (!saved) reject('Отклик уже изменён. Обновите список.',409);
      return json({status});
    }
  }
  if (path.startsWith('file/') && method === 'GET') {
    const [, student, item] = path.split('/');
    if (!validUser.test(student) || !validId.test(item)) reject('Файл недоступен.',404);
    const jobId = url.searchParams.get('job') || '';
    if (student !== user && (!validJobId.test(jobId) || !canReview(await jobById(jobId)) || !await get(bucket, appKey(jobId,student)))) reject('Файл недоступен.',404);
    const record = await get(bucket,'portfolio/' + student + '/' + item);
    const file = record?.filename && await bucket.get(path);
    if (!file) reject('Файл не найден.',404);
    return new Response(file.body, {headers:{'content-type':'application/octet-stream','x-content-type-options':'nosniff','content-disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(record.filename).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)), 'cache-control':'private, no-store'}});
  }
  reject('Страница не найдена.',404);
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) {
      const origin = request.headers.get('origin');
      const external = !!env.FRONTEND_ORIGIN && origin === env.FRONTEND_ORIGIN;
      let response;
      if (request.method === 'OPTIONS') {
        if (!external) return new Response(null,{status:403});
        response = new Response(null,{status:204,headers:{
          'access-control-allow-methods':'GET, POST, PUT, PATCH, OPTIONS',
          'access-control-allow-headers':'Content-Type, Authorization',
          'access-control-max-age':'600'
        }});
      } else {
        try { response = await api(request, env, path.slice(5), external); }
        catch (error) {
          if (!error.status) console.error(error);
          response = json({error: error.status ? error.message : 'Не удалось сохранить или загрузить данные. Попробуйте ещё раз.'}, error.status || 500);
        }
      }
      response.headers.append('vary','Origin');
      if (external) response.headers.set('access-control-allow-origin',origin);
      return response;
    }
    const asset = assets[path];
    if (!asset) return new Response('Страница не найдена', {status:404});
    const body = asset.binary ? Uint8Array.from(atob(asset.body), char => char.charCodeAt(0)) : asset.body;
    return new Response(body,{headers:{'content-type':asset.type + (asset.binary ? '' : '; charset=utf-8'),'x-content-type-options':'nosniff','cache-control':path === '/' ? 'no-store' : 'no-cache','content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"}});
  }
};
