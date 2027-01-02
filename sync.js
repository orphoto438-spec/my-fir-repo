let baseline,revision,busy=false,paired=false,waiting=false,offline=false
const syncLabel=()=>paired?(offline?'הסנכרון מושהה. השינויים יישלחו כשהחיבור יחזור.':'המידע האישי מסונכרן בין המכשירים שחיברת.'):'ההתקדמות נשמרת בדפדפן הזה בלבד. מחיקת נתוני האתר תמחק אותה.'
function snapshotData(){
 const index=list=>Object.fromEntries(list.map(v=>[v.id,v]))
 return JSON.parse(JSON.stringify({tasks:index(state.tasks),dates:index(state.dates),rounds:state.rounds,flags:state.flags}))
}
function sameRecord(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
 return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k])
}
function delta(before,after){
 const result={}
 for(const group of Object.keys(after)){
  const a=before[group],b=after[group]
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
   if(!sameRecord(a[key],b[key]))(result[group]??={})[key]=b[key]??null
  }
 }
 return Object.keys(result).length?result:undefined
}
async function exchange(body){
 const r=await fetch('/api/pair',{method:'POST',headers:{'X-Zman':'1'},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)})
 if(!r.ok)throw Error(({410:'הקוד שגוי, נוצל או פג תוקפו.',429:'יותר מדי ניסיונות. אפשר לנסות שוב בעוד דקה.',409:'המכשיר מחובר כבר. יש להציג ממנו קוד חדש.'})[r.status]||'לא ניתן להתחבר. יש לבדוק את החיבור לשרת התואר.')
 return r.json()
}
function updateDeviceLabel(){
 $('#devices').textContent=paired?(offline?'סנכרון מושהה':'מכשירים מחוברים'):'חיבור מכשירים'
 if($('footer')&&!volatile)$('footer').textContent=syncLabel()
}
function scheduleSync(){if(paired||waiting)queueMicrotask(pollDevice)}
async function pollDevice(){
 if(busy||volatile||location.protocol==='file:')return
 busy=true
 try{
 const current=snapshotData()
 const changes=baseline?delta(baseline,current):undefined
 const result=await exchange({action:'sync',rev:revision,changes:paired?changes:undefined})
 offline=false
 if(!result.linked){paired=false;revision=undefined;return}
 const first=!paired
 paired=true
 if(result.data){
  const pending=delta(first&&baseline?baseline:current,snapshotData())
  revision=result.rev
  baseline=result.data
  localStorage.setItem('zman.synced',JSON.stringify(baseline))
  const merged=structuredClone(baseline)
  for(const [group,items] of Object.entries(pending||{})){
   for(const [k,v] of Object.entries(items)){
    if(v===null)delete merged[group][k]
    else merged[group][k]=v
   }
  }
  state={...state,flags:merged.flags,rounds:merged.rounds,tasks:Object.values(merged.tasks),dates:Object.values(merged.dates)}
  localStorage.setItem(key,JSON.stringify(state))
  refreshDates()
  if(page)render()
  if(pending)setTimeout(pollDevice,50)
 }
 if(first){
  waiting=false
  if($('#pairForm'))modal.close()
  notify('המכשירים חוברו בהצלחה')
  syncNotes()
 }
 }catch{offline=true}finally{busy=false;updateDeviceLabel()}
}
function startDevices(){
 try{baseline=JSON.parse(localStorage.getItem('zman.synced'));paired=!!baseline}catch{}
 $('#devices').onclick=deviceDialog
 pollDevice()
 setInterval(()=>{if(!document.hidden&&(paired||waiting))pollDevice()},3000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollDevice()})
 window.addEventListener('storage',e=>{if(e.key==='zman.synced'&&e.newValue){baseline=JSON.parse(e.newValue);revision=undefined;paired=true;updateDeviceLabel()}})
}
function deviceDialog(){
 modal.innerHTML=`<form id="pairForm"><div class="row"><h2 id="heading">חיבור מכשירים</h2>${button('סגירה','cancel')}</div>
 <p>${paired?'המכשיר הזה מחובר. כדי לצרף מכשיר נוסף, הציגו כאן קוד.':'פתחו את זמן לתואר בשני המכשירים באותה רשת. הציגו קוד באחד והקלידו אותו בשני.'}</p>
 <p class="sub">החיבור מאחד משימות, מועדים אישיים, התקדמות וגישה לסיכומים פרטיים. המידע נשמר גם במחשב המארח. השתמשו רק במכשירים שלכם וברשת מהימנה. החיבור אינו מוצפן.</p>
 ${invite?'<label>קישור לפתיחת האתר בטלפון<input readonly dir="ltr" id="pairInvite" value="'+esc(invite)+'"></label>':''}
 <button type="button" id="issuePin">הצגת קוד חד־פעמי</button>
 <div id="pinBox" aria-live="polite"></div>
 ${paired?'':'<label>קוד מהמכשיר השני<input name="pin" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{8}" required></label><button class="primary">חיבור מכשירים</button>'}
 <p role="alert" class="warn"></p></form>`
 const form=$('#pairForm'),err=form.querySelector('[role=alert]')
 if($('#pairInvite'))$('#pairInvite').onclick=e=>e.target.select()
 async function perform(issue){
  const controls=form.querySelectorAll('button')
  controls.forEach(b=>b.disabled=true)
  err.textContent='מתחבר…'
  try{
   if(volatile)throw Error('יש לאפשר שמירת נתונים בדפדפן.')
   const changes=snapshotData()
   const result=await exchange({action:issue?'issue':'join',code:form.elements.pin?.value,changes})
   err.textContent=''
   if(!paired)baseline=changes
   waiting=true
   if(issue){
    form.querySelector('#pinBox').innerHTML='<h2 dir="ltr">'+esc(result.pin)+'</h2><p>הקוד תקף לחמש דקות ולשימוש אחד בלבד. אין למסור אותו לאחרים.</p>'
    form.querySelector('#issuePin').textContent='יצירת קוד חדש'
   }else{modal.close();await pollDevice()}
  }catch(e){err.textContent=e instanceof TypeError?'אין חיבור לשרת התואר. יש לבדוק את הרשת.':e.message}
  finally{controls.forEach(b=>b.disabled=false)}
 }
 $('#issuePin').onclick=()=>perform(true)
 form.onsubmit=e=>{e.preventDefault();perform(false)}
 modal.showModal()
}
