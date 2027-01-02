// Public Hosting build only. No server credentials are shipped.
let dbCloud,roomCloud,userCloud,unwatch=[],stopRoom,activePin
const profileDoc=()=>dbCloud.collection('rooms').doc(roomCloud)
const cloudReady=async()=>{
 const cfg=await (await fetch('/__/firebase/init.json')).json()
 if(cfg.projectId!=='zman-latoar')throw Error()
 if(!firebase.apps.length)firebase.initializeApp(cfg)
 const auth=firebase.auth()
 await new Promise((ok,fail)=>{const stop=auth.onAuthStateChanged(()=>{stop();ok()},fail)})
 userCloud=(auth.currentUser|| (await auth.signInAnonymously()).user).uid
 dbCloud=firebase.firestore()
 dbCloud.settings({experimentalAutoDetectLongPolling:true})
 roomCloud=localStorage.getItem('zman.room.'+userCloud)||userCloud
}
const roomKey=()=>'zman.room.'+userCloud
function watchLinks(){
 unwatch.forEach(fn=>fn())
 const groups=[[],[]],links=dbCloud.collection('links')
 unwatch=[links.where('shared','==',true),links.where('room','==',roomCloud)].map((query,i)=>query.onSnapshot(s=>{
  groups[i]=s.docs.map(d=>{
   const n=d.data()
   return {...n,id:d.id,mine:n.room===roomCloud,lessonIds:n.lesson?[n.lesson]:[]}
  }).filter(n=>/^https:\/\/(docs|drive)\.google\.com\//.test(n.url))
  uploads=[...new Map(groups.flat().map(n=>[n.id,n])).values()]
  online=true
  if(page==='lessons')render()
 },()=>{online=false;notify('אין גישה לקישורים כרגע')}))
}
startSharing=()=>{}
syncNotes=async()=>{}
writeNote=async(method,n,blob)=>{
 const ref=n.id?dbCloud.collection('links').doc(n.id):dbCloud.collection('links').doc()
 if(method==='DELETE')return ref.delete()
 const {title,course,url,lesson,shared}=JSON.parse(await blob.text())
 if(!/^https:\/\/(docs|drive)\.google\.com\//.test(url))throw Error('יש להדביק קישור שיתוף מ־Google Drive או Docs')
 if(uploads.some(x=>x.url===url&&x.id!==n.id))throw Error('הקישור כבר קיים')
 await ref.set({title,course,url,lesson,shared,room:roomCloud,version:(n.version||0)+1})
}
let sending=0
function showSync(){
 updateDeviceLabel()
 if(paired&&sending&&!offline){
  $('#devices').textContent='מסנכרן…'
  if($('footer'))$('footer').textContent='ממתין לאישור השינויים מהענן'
 }
}
function bindRoom(){
 if(stopRoom)stopRoom()
 stopRoom=profileDoc().onSnapshot({includeMetadataChanges:true},snap=>{
  offline=snap.metadata.fromCache
  if(snap.exists&&!snap.metadata.hasPendingWrites&&!offline){
   const data=snap.data()
   const pending=delta(baseline,snapshotData())
   if(pending){scheduleSync();return}
   if(delta(baseline,data)){
    baseline=structuredClone(data)
    state={...state,flags:data.flags,rounds:data.rounds,tasks:Object.values(data.tasks),dates:Object.values(data.dates)}
    refreshDates()
    localStorage.setItem(key,JSON.stringify(state))
    localStorage.setItem('zman.base',JSON.stringify(data))
    if(page)render()
   }
  }
  showSync()
 },()=>{offline=true;updateDeviceLabel()})
}
function cloudWrite(){
 if(!paired||!dbCloud||!baseline)return
 const current=snapshotData(),changes=delta(baseline,current)
 if(!changes)return
 const fields=[]
 for(const [group,list] of Object.entries(changes))for(const [k,v] of Object.entries(list)){
  fields.push(new firebase.firestore.FieldPath(group,k),v===null?firebase.firestore.FieldValue.delete():v)
 }
 baseline=current
 sending++
 showSync()
 profileDoc().update(...fields).then(()=>{
  if(baseline===current)localStorage.setItem('zman.base',JSON.stringify(current))
 }).catch(()=>{offline=true;notify('עדכון לא נשמר בענן. יש לרענן לחיבור חוזר')})
 .finally(()=>{sending--;showSync()})
}
scheduleSync=cloudWrite
pollDevice=async()=>{}
function connectedCloud(){
 paired=true;waiting=false
 localStorage.setItem(roomKey(),roomCloud)
 localStorage.setItem('zman.base',JSON.stringify(baseline))
 bindRoom();watchLinks();updateDeviceLabel()
 if($('#pairForm')&&modal.open)modal.close()
 notify('המכשירים חוברו')
}
startDevices=async()=>{
 $('#devices').onclick=()=>notify('ממתין לחיבור לשירות הסנכרון')
 try{
 await cloudReady()
 baseline=snapshotData()
 paired=!!localStorage.getItem(roomKey())
 if(paired){
  baseline=JSON.parse(localStorage.getItem('zman.base'))||baseline
  cloudWrite();bindRoom()
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden&&paired&&!sending)bindRoom()
  })
 }
 watchLinks();updateDeviceLabel()
 $('#devices').onclick=()=>{
  deviceDialog()
  const field=document.querySelector('#pairForm [name=pin]')
  if(field){
   field.removeAttribute('maxlength')
   field.autocomplete='off'
   field.spellcheck=false
   field.autocorrect='off'
   field.placeholder='XXXXXXXXXXXX'
   field.style.fontSize='18px'
   field.oninput=()=>{field.value=field.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12)}
   field.oninvalid=()=>{document.querySelector('#pairForm .warn').textContent='הקוד כולל 12 אותיות באנגלית וספרות.'}
  }
 }
 }catch(e){
  $('#devices').onclick=()=>{notify('מנסה להתחבר מחדש…');startDevices()}
  notify('החיבור לענן נכשל. לחצו על חיבור מכשירים כדי לנסות שוב. '+(e.code||''))
 }
}
exchange=async({action,code,changes})=>{
 const pins=dbCloud.collection('pins')
 if(action==='issue'){
  if(activePin){activePin.stop();await activePin.ref.delete().catch(()=>{})}
  const pin=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('')
  const ref=pins.doc(pin)
  if(!paired){baseline=changes;await profileDoc().set(changes)}
  await ref.set({room:roomCloud,created:firebase.firestore.FieldValue.serverTimestamp()})
  const stop=ref.onSnapshot(s=>{
   if(!s.exists&&activePin?.pin===pin){
    stop();activePin=null
    if(!paired){
     paired=true;cloudWrite();connectedCloud()
    }else{if(modal.open&&$('#pairForm'))modal.close();notify('המכשיר הנוסף חובר')}
   }
  },()=>{})
  activePin={pin,ref,stop}
  return {pin}
 }
 const ref=pins.doc(code.trim().toUpperCase())
 let target
 try{
 await dbCloud.runTransaction(async tx=>{
  const snap=await tx.get(ref)
  if(!snap.exists)throw Error("missing")
  target=snap.data().room
  if(target===userCloud)throw Error('same')
  tx.set(dbCloud.doc('rooms/'+target+'/members/'+userCloud),{pin:ref.id})
  tx.delete(ref)
 })
 }catch(e){
  if(e.message==='same')throw Error('יש להזין את הקוד במכשיר השני.')
  if(e.message==='missing')throw Error('הקוד לא נמצא או שכבר נוצל. יש להפיק קוד חדש.')
  if(e.code==='permission-denied')throw Error('השרת דחה את החיבור. בדקו שהקוד עדיין בתוקף וששני המכשירים באתר הציבורי.')
  throw Error('לא התקבלה תשובה תקינה מהשרת. בדקו את החיבור לאינטרנט ונסו שוב. '+(e.code||''))
 }
 localStorage.setItem(roomKey(),target)
 localStorage.setItem('zman.base',JSON.stringify({tasks:{},dates:{},flags:{},rounds:{}}))
 const own=await dbCloud.collection('links').where('room','==',userCloud).get()
 roomCloud=target
 await dbCloud.runTransaction(async tx=>{
  const d=(await tx.get(profileDoc())).data()
  for(const g of Object.keys(changes))d[g]={...changes[g],...d[g]}
  tx.set(profileDoc(),d)
 })
 for(const doc of own.docs){
  await dbCloud.collection('links').add({...doc.data(),room:target})
  await doc.ref.delete()
 }
 baseline=changes;connectedCloud()
 return {linked:true}
}
