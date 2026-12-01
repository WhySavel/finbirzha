import backend from './backend.mjs';

const database = new Promise((resolve,reject) => {
  const request = indexedDB.open('finbirzha-browser-demo',1);
  request.onupgradeneeded = () => request.result.createObjectStore('records');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function operation(mode,callback) {
  const db = await database;
  return new Promise((resolve,reject) => {
    const tx = db.transaction('records',mode);
    const store = tx.objectStore('records');
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error || new Error('Не удалось сохранить данные.'));
    callback(store,value => { result = value; });
  });
}
const bucket = {
  async get(key) {
    const record = await operation('readonly',(store,done) => {
      const result = store.get(key);
      result.onsuccess = () => done(result.result);
    });
    return record ? {...record,json:async () => JSON.parse(record.body)} : null;
  },
  list({prefix, cursor, limit}) {
    return operation('readonly',(store,done) => {
      const range = cursor ? IDBKeyRange.bound(cursor,prefix+'\uffff',true) : IDBKeyRange.bound(prefix,prefix+'\uffff');
      const result = store.getAllKeys(range,limit+1);
      result.onsuccess = () => {
        const keys = result.result.slice(0,limit);
        done({objects:keys.map(key=>({key})),truncated:result.result.length>limit,cursor:keys.at(-1)});
      };
    });
  },
  put(key,body,options) {
    return operation('readwrite',(store,done) => {
      const result = store.get(key);
      result.onsuccess = () => {
        const previous = result.result;
        if ((options?.onlyIf?.etagDoesNotMatch === '*' && previous) ||
            (options?.onlyIf?.etagMatches && previous?.etag !== options.onlyIf.etag)) {
          done(null);
          return;
        }
        const record = {body,etag:crypto.randomUUID()};
        store.put(record,key);
        done(record);
      };
    });
  },
  delete(key) {
    return operation('readwrite',store => { store.delete(key); });
  }
};
const origin = location.origin;
function call(path,options) {
  const headers = new Headers(options.headers);
  headers.set('origin',origin);
  const request = new Request('https://finbirzha-demo.invalid/api/'+path,{...options,headers});
  for (const [name,value] of request.headers) headers.set(name,value);
  return backend.fetch({
    url:request.url,
    method:request.method,
    headers,
    json:() => request.json(),
    formData:() => request.formData()
  },{FRONTEND_ORIGIN:origin,BUCKET:bucket});
}
export async function request(path,options) {
  if (path !== 'demo-login') return call(path,options);
  const {role} = JSON.parse(options.body);
  if (!['student','employer'].includes(role)) return Response.json({error:'Выберите роль.'},{status:400});
  const payload = {
    method:'POST',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({role,email:role+'@demo.invalid',password:'finbirzha local demo account'})
  };
  const existing = await call('login',payload);
  return existing.status === 401 ? call('register',payload) : existing;
}
