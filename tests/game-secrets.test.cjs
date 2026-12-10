// Codes online: devices see tags, the artifact asks the server, the Controle restores real values.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 // ---- AirsoftSecrets (shared by every screen) ----
 const shared=vm.createContext({localStorage:{getItem(){return '{}'},setItem(){}},window:{dispatchEvent(){},addEventListener(){}},CustomEvent:class{},BroadcastChannel:undefined,Date});
 vm.runInContext(fs.readFileSync('outputs/airsoft-shared.js','utf8')+';globalThis.S=AirsoftSecrets;',shared);
 const S=shared.S;
 assert.equal(await S.check('armCode','4072',{armCode:'4072'}),true,'offline keeps plain comparison');
 assert.equal(await S.check('armCode','1111',{armCode:'4072'}),false);
 await assert.rejects(S.check('armCode','4072',{armCode:'§armCode'}),/conexão/,'a tag is never compared locally');
 const asked=[];S.setRemote({check:async(name,attempt)=>{asked.push([name,attempt]);return attempt==='4072';},teamCode:async()=>'7294'});
 assert.equal(await S.check('armCode','4072',{armCode:'§armCode'}),true);assert.deepEqual(asked,[['armCode','4072']]);
 assert.equal(S.display('----','ct'),'----');assert.equal(S.display('5555','ct'),'5555','offline shows the plain code');
 let shown;assert.equal(S.display('§defuseCode','ct',v=>shown=v),'••••');await new Promise(r=>setTimeout(r,10));
 assert.equal(shown,'7294');assert.equal(S.display('§defuseCode','ct'),'7294','team code is cached briefly');

 // ---- Controle restores the real codes ----
 let state={running:true,finished:false,mode:'Bomba clássica',resetId:1,qrStageNonce:1,armCode:'4072',defuseCode:'7294',terroristKnownCode:'----',
  players:[{id:'P-bia',status:'approved',team:'terrorist'}],bombDevices:[],bombSequence:[{id:'b1',armCode:'4072',defuseCode:'7294'}],bombSequenceIndex:0,pending:null};
 const ctx=vm.createContext({window:{},location:{pathname:'/controle.html'},localStorage:{getItem(){return null}},addEventListener(){},structuredClone,
  AirsoftBus:{read:()=>structuredClone(state),write:s=>{state=structuredClone(s)}}});
 const source=fs.readFileSync('outputs/airsoft-cloud.js','utf8').replace("  addEventListener('DOMContentLoaded', init);","  publishControllerState=async s=>{rememberSecrets(s);};globalThis.receive=consumeEvent;globalThis.session=consumeSession;globalThis.remember=rememberSecrets;globalThis.cache=()=>secretCache;");
 vm.runInContext(source,ctx);
 ctx.remember(state);assert.equal(ctx.cache()['b:b1:defuseCode'],'7294');
 // Server echo carries only tags; the Controle screen still gets the codes.
 await ctx.session({new:{status:'running',state_version:2,state:{...state,armCode:'§armCode',defuseCode:'§defuseCode',bombSequence:[{id:'b1',armCode:'§b:b1:armCode',defuseCode:'§b:b1:defuseCode'}]}}});
 assert.equal(state.armCode,'4072');assert.equal(state.bombSequence[0].defuseCode,'7294');
 // A player decodes: their phone copies the tag; the Controle turns it into the real code before publishing.
 await ctx.receive({new:{user_id:'bia',device_id:'player-bia',payload:{changes:{terroristKnownCode:'§armCode',terroristHasCode:true}}}});
 assert.equal(state.terroristKnownCode,'4072');assert.equal(state.terroristHasCode,true);
 // Bomba page uses AirsoftSecrets for every code it validates.
 const bomba=fs.readFileSync('outputs/bomba.html','utf8');
 assert.ok(bomba.includes('await AirsoftSecrets.check('),'artifact validates through AirsoftSecrets');
 assert.ok(!/entry === expected/.test(bomba),'no direct comparison with codes from the state');
 console.log('PASS: senhas como etiquetas nos aparelhos, conferência pelo servidor e valores reais só no Controle.');
})().catch(e=>{console.error(e);process.exitCode=1});
