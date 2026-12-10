// Player and artifact proposals: only approved members, only their own fields, no lost updates.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 const base={running:true,finished:false,mode:'Bomba clássica',team1Name:'Azul',team2Name:'Vermelho',resetId:1,qrStageNonce:1,
  players:[{id:'P-ana',status:'approved',team:'ct',lat:null,lng:null},{id:'P-bia',status:'approved',team:'terrorist',lat:null,lng:null},{id:'P-caio',status:'pending',team:'ct'}],
  bombDevices:[],bombSequence:[{id:'b1',armCode:'1234',defuseCode:'5678',resultSeconds:90}],bombSequenceIndex:0,
  terminalOwner:null,ctHasCode:false,terroristHasCode:false,pending:null,notice:null,noticeId:0,winner:null};
 let state=structuredClone(base);
 const ctx=vm.createContext({window:{},location:{pathname:'/controle.html'},localStorage:{getItem(){return null}},addEventListener(){},structuredClone,
  AirsoftBus:{read:()=>structuredClone(state),write:s=>{state=structuredClone(s)}}});
 const source=fs.readFileSync('outputs/airsoft-cloud.js','utf8').replace("  addEventListener('DOMContentLoaded', init);","  publishControllerState=async()=>{};globalThis.receive=consumeEvent;globalThis.diff=changedFields;");
 vm.runInContext(source,ctx);
 const event=(user,changes,device='player-'+user)=>({new:{user_id:user,device_id:device,payload:{changes,basePending:null,baseNonce:1,baseReset:1}}});

 // Approved player: allowed fields apply, controller-owned fields are ignored.
 await ctx.receive(event('ana',{ctHasCode:true,terminalOwner:'ct',winner:'Azul venceu',armCode:'0000',bombDevices:[{id:'x'}]}));
 assert.equal(state.ctHasCode,true);assert.equal(state.terminalOwner,null,'Player cannot capture the terminal directly');
 assert.equal(state.winner,null);assert.equal(state.armCode,undefined);assert.equal(state.bombDevices.length,0);

 // Pending player is ignored entirely.
 await ctx.receive(event('caio',{terroristHasCode:true}));assert.equal(state.terroristHasCode,false,'Pending players cannot act');
 // Unknown account is ignored.
 await ctx.receive(event('zed',{terroristHasCode:true}));assert.equal(state.terroristHasCode,false);

 // Two players acting from the same stale snapshot do not erase each other.
 await ctx.receive(event('bia',{terroristHasCode:true}));
 await ctx.receive(event('ana',{notice:{text:'ok'},noticeId:5}));
 assert.equal(state.terroristHasCode,true,'Earlier change survives a later proposal');assert.equal(state.ctHasCode,true);assert.equal(state.noticeId,5);

 // A player only moves their own marker.
 await ctx.receive(event('ana',{players:[{id:'P-ana',status:'approved',team:'ct',lat:-15.6,lng:-56.1},{id:'P-bia',status:'removed',team:'ct',lat:1,lng:1}]}));
 assert.equal(state.players[0].lat,-15.6);assert.equal(state.players[1].lat,null);assert.equal(state.players[1].status,'approved');

 // Legacy full-state proposals keep working but cannot add unknown controller keys.
 await ctx.receive({new:{user_id:'bia',device_id:'player-bia',payload:{state:{...structuredClone(state),qrArm:1,gameObjectives:'hack'}}}});
 assert.equal(state.qrArm,1);assert.equal(state.gameObjectives,undefined);

 // Unapproved artifact devices are rejected.
 await ctx.receive(event('ana',{phase:'Hack'},'artifact-x'));assert.notEqual(state.phase,'Hack');

 // changedFields reports only real differences.
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.diff({a:1,b:{c:2},d:3},{a:1,b:{c:2},d:4,e:5}))),{d:3,e:null});
 assert.equal(ctx.diff({a:1},null),null);
 console.log('PASS: jogadores aprovados alteram apenas seus campos, pendentes são ignorados e ações simultâneas não se apagam.');
})().catch(e=>{console.error(e);process.exitCode=1});
