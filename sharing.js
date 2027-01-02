let uploads=[],invite='',online=false,requestNo=0
const library=()=>[...(window.notes||[]),...uploads].map(n=>normalizeCourse({...n}))
async function syncNotes(){
 const seq=++requestNo
 try{
  const r=await fetch('/api/')
  if(!r.ok)throw Error()
  const data=await r.json()
  if(seq!==requestNo)return
  const changed=!online||JSON.stringify(data.notes)!==JSON.stringify(uploads)||data.invite!==invite
  online=true;uploads=data.notes;invite=data.invite
  if(changed&&page==='lessons')render()
 }catch{
  if(seq===requestNo&&online){online=false;if(page==='lessons')render()}
 }
}
function startSharing(){
 if(location.protocol==='file:')return
 syncNotes()
 setInterval(()=>{if(!document.hidden&&page==='lessons')syncNotes()},5000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncNotes()})
}
function sharingTools(){
 return '<div class="actions">'+button('＋ העלאת סיכום','upload','','primary')+(invite?button('הזמנה לתואר','invite'):'')+'</div>'
}
function inviteDialog(){
 modal.innerHTML=`<h2 id="heading">הזמנה לתואר</h2><p>לשליחה לסטודנטים באותה רשת בלבד. כל מי שמחזיק בקישור יכול לצפות בסיכומים המשותפים ולהעלות סיכומים כשהמחשב הזה פועל. החיבור ברשת המקומית אינו מוצפן.</p>
 <input aria-label="קישור הזמנה" readonly dir="ltr" value="${esc(invite)}"><div class="actions"><button id="copyInvite">העתקת קישור</button>${button('סגירה','cancel')}</div>`
 modal.showModal()
 $('#copyInvite').onclick=async e=>{
 const b=e.currentTarget
 modal.querySelector('input').select()
 try{await navigator.clipboard.writeText(invite);b.textContent='הועתק'}catch{b.textContent='הקישור מסומן להעתקה ידנית'}
 }
}
function sharedCard(n){
 const key='upload/'+n.id
 return `<div class="pdfNote"><strong>${esc(n.title)}</strong>
 <p class="sub">${esc(n.author||'ללא שם')} · ${n.shared?'משותף לתואר':'פרטי'}${n.mine?' · העלאה שלי':''}</p>
 <div class="actions"><a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(n.url||'/api/'+n.id)}">${n.url?'פתיחת קישור ↗':'הורדת PDF'}</a>
 ${button(flags()[key]?'ביטול השלמה':'סימון חומר כהושלם','flag',key)}
 ${n.mine?button('עריכה','manage',n.id)+button('מחיקה','removeNote',n.id):''}</div></div>`
}
async function writeNote(method,n,body){
 const r=await fetch('/api/'+(n.id||''),{method,headers:{'X-Zman':'1','X-Version':String(n.version||0)},body})
 if(!r.ok)throw Error(({409:'הסיכום השתנה. יש לפתוח אותו מחדש.',422:'הקובץ או הקישור כבר קיימים בספרייה.',507:'אין מספיק מקום בשרת.',403:'אין הרשאת עריכה בדפדפן זה.'})[r.status]||'יש לבדוק את הקובץ או הקישור ולנסות שוב.')
 await syncNotes()
}
async function removeNote(n,b){
 if(!n?.mine||!confirm('למחוק את הסיכום ״'+n.title+'״'+(n.shared?' עבור כל התואר':'')+'?'))return
 b.disabled=true
 try{await writeNote('DELETE',n);notify('הסיכום נמחק')}catch(e){notify(e.message)}finally{b.disabled=false}
}
function uploadForm(l,n={}){
 if(!online){notify('שרת השיתוף אינו זמין. יש לפתוח דרך שרת התואר.');syncNotes();return}
 const initial=l?.course||courseName(n.course)||filters.lessons
 const option=(v,t,sel)=>`<option value="${esc(v)}" ${sel===v?'selected':''}>${esc(t)}</option>`
 modal.innerHTML=`<form><div class="row"><h2 id="heading">${n.id?'עריכת סיכום':'העלאת סיכום'}</h2>${button('סגירה','cancel')}</div>
 <label>קורס<select name="course" required><option value="">בחירת קורס</option>${[...byCourse.keys()].sort((a,b)=>a.localeCompare(b,'he')).map(c=>option(c,c,initial)).join('')}</select></label>
 <label>שיעור (אופציונלי)<select name="lesson"></select></label>
 <label>שם הסיכום<input required name="title" maxlength="120" pattern=".*\\S.*" value="${esc(n.title)}"></label>
 <label>שם המסכם (אופציונלי)<input name="author" maxlength="60" value="${esc(n.author)}"></label>
 <label>מקור<select name="kind"><option value="pdf">קובץ PDF עד 10 מ״ב</option><option value="link" ${n.url?'selected':''}>קישור</option></select></label>
 <label id="fileBox">${n.id&&!n.url?'החלפת הקובץ (אופציונלי)':'בחירת קובץ'}<input type="file" name="pdf" accept=".pdf,application/pdf"></label>
 <label id="urlBox">קישור לסיכום<input name="url" type="url" dir="ltr" maxlength="2048" pattern="https?://.+" value="${esc(n.url)}"></label>
 <label>מי יראה את הסיכום?<select name="scope"><option value="private">רק אני בדפדפן הזה</option><option value="group" ${n.shared?'selected':''}>כל מי שנכנס לתואר</option></select></label>
 <p class="sub">הסיכום נשמר במחשב המארח. רק מהדפדפן הזה ניתן לערוך או למחוק אותו כל עוד נתוני האתר נשמרים. יש להעלות רק סיכומים המותרים לשיתוף, ללא מידע רגיש. הרשאות של קישור חיצוני נקבעות באתר המקור.</p>
 <p role="alert" class="warn"></p><div class="actions"><button class="primary">שמירה</button>${button('ביטול','cancel')}</div></form>`
 const form=modal.querySelector('form'),f=form.elements
 function choices(id){
 f.lesson.innerHTML=option('','סיכום כללי לקורס','')+(byCourse.get(f.course.value)||[]).map(m=>option(m.id,'מפגש '+numberOf.get(m.id)+' · '+date(m.date),id)).join('')
 }
 choices(l?.id||n.lessonIds?.[0])
 f.course.onchange=()=>choices('')
 f.kind.onchange=()=>{
 const pdf=f.kind.value==='pdf'
 $('#fileBox').hidden=!pdf;$('#urlBox').hidden=pdf
 f.pdf.required=pdf&&(!n.id||!!n.url);f.url.required=!pdf;f.url.disabled=pdf
 }
 f.kind.onchange()
 modal.showModal()
 form.onsubmit=async e=>{
 e.preventDefault()
 const err=form.querySelector('[role=alert]'),file=f.kind.value==='pdf'?f.pdf.files[0]:null
 if(file?.size>10485760||file?.size===0){err.textContent='יש לבחור קובץ תקין עד 10 מ״ב';return}
 const info={course:f.course.value,lesson:f.lesson.value,title:f.title.value.trim(),author:f.author.value.trim(),shared:f.scope.value==='group',url:f.url.disabled?'':f.url.value.trim()}
 const lock=v=>{for(const el of f)el.disabled=v}
 lock(true);err.textContent='שומר…';modal.oncancel=e=>e.preventDefault()
 try{
 if(file&&await file.slice(0,5).text()!=='%PDF-')throw Error('יש לבחור קובץ PDF תקין')
 await writeNote(n.id?'PUT':'POST',n,new Blob([JSON.stringify(info)+'\n',file||'']))
 modal.close()
 const group=[...main.querySelectorAll('details')].find(d=>d.dataset.course===info.course)
 if(group)group.open=true
 notify(info.shared?'הסיכום משותף לתואר':'הסיכום נשמר באופן פרטי')
 }catch(e){err.textContent=e instanceof TypeError?'החיבור לשרת נכשל. נסו שוב.':e.message}
 finally{lock(false);modal.oncancel=null}
 }
}
