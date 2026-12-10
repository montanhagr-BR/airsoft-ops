/* Storage and cloud adapters only for the local test page and its srcdoc frames. */
(function(){
  const nativeStorage=window.localStorage,NativeChannel=window.BroadcastChannel;
  const prefix='montanha-local-test-v1:';
  const storage={getItem:key=>nativeStorage.getItem(prefix+key),setItem:(key,value)=>nativeStorage.setItem(prefix+key,String(value)),removeItem:key=>nativeStorage.removeItem(prefix+key),key:index=>Object.keys(nativeStorage).filter(k=>k.startsWith(prefix))[index]?.slice(prefix.length)||null,clear:()=>Object.keys(nativeStorage).filter(k=>k.startsWith(prefix)).forEach(k=>nativeStorage.removeItem(k)),get length(){return Object.keys(nativeStorage).filter(k=>k.startsWith(prefix)).length;}};
  Object.defineProperty(window,'localStorage',{value:storage,configurable:true});
  if(NativeChannel)window.BroadcastChannel=class extends NativeChannel{constructor(name){super(prefix+name)}};
  storage.setItem('airsoft-bomb-demo-v1','1');
  if(storage.getItem('airsoft-audio-enabled')===null)storage.setItem('airsoft-audio-enabled','0');
  storage.setItem('airsoft-player-registration-state-v1','approved');
  if(!storage.getItem('airsoft-player-id-v1'))storage.setItem('airsoft-player-id-v1','P-test-bravo');
  window.AIRSOFT_MAPS_CONFIG={};
  window.AirsoftCloud={isConnected:()=>false,isDeviceOwner:()=>false,flushControllerState:async()=>{},touchBombDevice:async()=>{},importPreRegistrations:async()=>0,
    openRegistration:()=>parent.postMessage({type:'local-test-registration'},new URL(document.baseURI).origin),
    registerBombDevice:async()=>{throw new Error('O artefato de demonstração já está liberado nesta página.');},
    assignPlayer:async()=>{throw new Error('Use o seletor de equipe na página de teste.');}};
})();
