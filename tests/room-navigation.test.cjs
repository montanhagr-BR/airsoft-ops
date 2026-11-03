const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

(async () => {
  for (const [page, role] of [['controle.html','controller'], ['bomba.html','artifact'], ['jogador.html','player']]) {
    for (const search of ['', '?android=1']) {
      const key = 'airsoft-cloud-session-v1-' + role;
      const storage = new Map([[key, JSON.stringify({ sessionId: 'room', role })], ['account-session', 'preserved']]);
      let destination;
      const context = vm.createContext({ URL, URLSearchParams,
        window: {}, location: { pathname: '/' + page, search,
          href: 'https://example.com/' + page + search, replace(url) { destination = url; } },
        localStorage: { getItem(key) { return storage.get(key); }, removeItem(key) { storage.delete(key); } },
        clearTimeout() {}, clearInterval() {}, addEventListener() {} });
      vm.runInContext(fs.readFileSync(path.join(__dirname, '../outputs/airsoft-cloud.js'), 'utf8') + '\nglobalThis.api = AirsoftCloud;', context);
      await context.api.leaveRoom();
      const url = new URL(destination);
      assert.equal(url.pathname, '/index.html');
      assert.equal(url.searchParams.get('flow'), 'dashboard');
      assert.equal(url.searchParams.has('android'), Boolean(search));
      assert.equal(storage.has(key), false);
      assert.equal(storage.get('account-session'), 'preserved');
    }
  }
  for (const role of ['controller','artifact','player']) {
    const key='airsoft-cloud-session-v1-'+role,storage=new Map([[key,JSON.stringify({sessionId:'deleted-room',role})]]);let destination;
    const context=vm.createContext({URL,URLSearchParams,window:{},location:{pathname:'/'+({controller:'controle',artifact:'bomba',player:'jogador'}[role])+'.html',search:'?android=1',href:'https://example.com/index.html?android=1',replace(v){destination=v;}},localStorage:{getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)},clearTimeout(){},clearInterval(){},addEventListener(){},alert(){}});
    const source=fs.readFileSync(path.join(__dirname,'../outputs/airsoft-cloud.js'),'utf8').replace('return { createRoom, joinRoom, leaveRoom,','return { consumeSession, createRoom, joinRoom, leaveRoom,');
    vm.runInContext(source+'\nglobalThis.api=AirsoftCloud;',context);
    await context.api.consumeSession({eventType:'DELETE',old:{id:'unrelated-room'}});assert.equal(destination,undefined);
    await context.api.consumeSession({eventType:'DELETE',old:{id:'deleted-room'}});assert.equal(new URL(destination).pathname,'/index.html');assert.equal(storage.has(key),false);
  }
  console.log('PASS: saida de Controle, Bomba e Jogador retorna ao painel e preserva a conta e contexto Android.');
})().catch(error => { console.error(error); process.exitCode = 1; });
