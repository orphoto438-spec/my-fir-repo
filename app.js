const $=s=>document.querySelector(s)
const main=$('main'), modal=$('dialog'), nav=$('nav')
const key='zman.v1'
const pages={tasks:'משימות ודחיפות',lessons:'השלמות',events:'מועדים'}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const button=(label,action,id='',css='')=>`<button type="button" class="${css}" data-do="${action}" data-id="${esc(id)}">${esc(label)}</button>`
const link=(page,id,label)=>`<a href="#${page}/${encodeURIComponent(id)}">${esc(label)}</a>`
const empty=(title,msg)=>`<div class="empty"><span aria-hidden="true">◎</span><b>${title}</b><p class="sub">${msg}</p></div>`
let volatile=false, timer
function notify(message){
 clearTimeout(timer)
 $('#toast').textContent=message
 timer=setTimeout(()=>$('#toast').textContent='',3300)
}
function read(){
 try{
  const data=JSON.parse(localStorage.getItem(key)||'{"tasks":[],"flags":{},"rounds":{}}')
  if(!Array.isArray(data.tasks)||!data.flags||!data.rounds)throw Error()
  return data
 }catch{
  volatile=true
  return {tasks:[],flags:{},rounds:{}}
 }
}
const degreeDates=events.slice()
// Keep legacy records intact so a display change never triggers a cloud write.
function dateView(d){
 if(!d)return d
 const title=d.title===d.course?courseName(d.course):d.title
 return normalizeCourse({...d,title})
}
function refreshDates(){
 if(!Array.isArray(state.dates))state.dates=[]
 events.splice(0,events.length,...degreeDates,...state.dates.map(dateView))
}
let state=read()
refreshDates()
function save(msg){
 scheduleSync()
 try{if(!volatile)localStorage.setItem(key,JSON.stringify(state))}catch{volatile=true}
 render()
 notify(volatile?'השינויים זמניים בלבד':msg)
}
function theme(){
 const dark=state.dark??matchMedia('(prefers-color-scheme:dark)').matches
 document.documentElement.dataset.mode=dark?'dark':'light'
 $('#theme').textContent=dark?'☀':'☾'
 $('#theme').ariaLabel=dark?'מעבר למצב בהיר':'מעבר למצב כהה'
}
$('#theme').onclick=()=>{state.dark=document.documentElement.dataset.mode!=='dark';save('התצוגה עודכנה')}
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem',dateStyle:'short',timeStyle:'short',hourCycle:'h23'})
const now=()=>clock.format(new Date()).replace(' ','T')
const date=d=>d?esc(d.split('-').reverse().join('.')):''
function urgency(item){
 if(!item.date)return [5,'ללא יעד']
 const current=now(), days=Math.round((Date.parse(item.date)-Date.parse(current.slice(0,10)))/86400000)
 if(item.date+'T'+(item.time||'23:59')<current)return [1,'באיחור']
 return [days<=3?2:days<=7?3:4,days===0?'היום':days===1?'מחר':'בעוד '+days+' ימים']
}
function when(item){
 const [rank,label]=urgency(item)
 return `<span class="tag ${rank<=2?'warn':''}">${label}</span> <bdi>${date(item.date)} ${esc(item.time)}</bdi>`
}
const sortDate=(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'23:59').localeCompare(b.time||'23:59')
const filters={tasks:'',lessons:'',events:''}
let minutes='',onlyGaps=false,page='',anchor='',snapshot
function migrateNotes(){
 for(const n of window.notes||[]){
  if(!n.alias)continue
  const old='materialnotes/'+n.alias,key='materialnotes/'+n.title
  if(old in state.flags && !(key in state.flags))state.flags[key]=state.flags[old]
 }
}
migrateNotes()
const flags=()=>state.flags
const gap=l=>flags()['miss'+l.id]&&!flags()['done'+l.id]
function source(t){
 // The selected round is only persisted after the first successful save.
 const id=t.exam&&t.id?(state.rounds[t.exam]||t.event):t.event
 return events.find(e=>e.id===id)
}
function resolved(t){
 const e=source(t)
 return normalizeCourse(e?{...t,title:t.title===t.autoTitle?'הכנה · '+e.title:t.title,date:e.date,time:e.time,course:e.course}:{...t})
}
const courses=()=>[...new Set([...events,...lessons,...state.tasks.map(resolved)].map(x=>x.course).filter(Boolean))]
const degreeCourses=()=>[...new Set([...degreeDates,...lessons].map(e=>e.course))].sort((a,b)=>a.localeCompare(b,'he'))
function taskCourseField(t,fixed){
 const list=degreeCourses()
 const chosen=t.course??(list.includes(filters.tasks)?filters.tasks:'')
 if(fixed)list.splice(0,list.length,chosen)
 else if(chosen&&!list.includes(chosen))list.unshift(chosen)
 return `<label>קורס<select name="course">${fixed?'':'<option value="">ללא קורס</option>'}
 ${list.map(c=>`<option value="${esc(c)}" ${c===chosen?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`
}
function courseFilter(options=degreeCourses()){
 return `<label>קורס<select id="course"><option value="">כל הקורסים</option>${options.map(c=>`<option ${filters[page]===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`
}
const matches=x=>!filters[page]||courseName(x.course)===courseName(filters[page])
function taskCard(t){
 const e=source(t),l=lessons.find(x=>x.id===t.lesson)
 return `<article tabindex="-1" id="item-${esc(t.id)}"><h3>${esc(t.title)}</h3>
 <p class="sub">${esc(t.course)} ${t.course?"·":""} ${t.duration?esc(t.duration)+' דקות':'משך לא ידוע'}</p>
 ${t.done?'הושלמה':when(t)}
 <p>${esc(t.note)}</p>
 ${e?link('events',e.id,'למועד המקושר'):l?link('lessons',l.id,'לשיעור ולחומרים'):t.event||t.exam||t.lesson?'המקור אינו זמין. אפשר לערוך את המשימה ולבחור יעד אישי.':''}
 <div class="actions">${button(t.done?'פתיחה מחדש':'סיום משימה','finish',t.id)}${button('עריכה','edit',t.id)}${button('מחיקה','delete',t.id,'warn')}</div></article>`
}
function taskList(){
 const all=state.tasks.map(resolved).filter(matches).sort(sortDate)
 const open=all.filter(t=>!t.done),done=all.filter(t=>t.done)
 const shown=open.filter(t=>!minutes||t.duration&&+t.duration<=+minutes)
 const unknown=open.filter(t=>minutes&&!t.duration)
 const hidden=open.length-shown.length-unknown.length
 return (hidden?`<p>${hidden} משימות ארוכות יותר הוסתרו</p>`:'')+
 (shown.map(taskCard).join('')||empty(open.length?'אין התאמות למסנן':'אין משימות פתוחות',open.length?'אפשר לנקות את הסינון או לשנות את מספר הדקות.':'אפשר להוסיף משימה אישית או ליצור משימה מתוך שיעור או מועד.'))+
 (unknown.length?'<h3>ללא הערכת משך</h3>'+unknown.map(taskCard).join(''):'')+
 (done.length?`<details><summary>הושלמו (${done.length})</summary>${done.map(taskCard).join('')}</details>`:'')
}
function tasksView(){
 const gaps=lessons.filter(gap)
 return `<div class="grid"><div><section><div class="filter"><label>כמה דקות פנויות יש לי?<input id="minutes" inputmode="numeric" placeholder="ללא הגבלה" value="${esc(minutes)}"></label>${button('ניקוי מסנן','clear')}</div>
 <div id="error" role="alert"></div>${courses().length?courseFilter():''}</section><div id="list">${taskList()}</div></div>
 <aside><h2>פערים להשלמה · ${gaps.length}</h2>${gaps.map(l=>link('lessons',l.id,l.title)).join('')||'<p>אין פערים פתוחים</p>'}<a href="#lessons">לכל השיעורים</a></aside></div>`
}
function linked(item,isLesson){
 const t=state.tasks.find(t=>isLesson?t.lesson===item.id:item.exam?t.exam===item.exam:t.event===item.id)
 return t?link('tasks',t.id,'פתיחת המשימה'):button(isLesson?'יצירת משימת השלמה':'יצירת משימת הכנה',isLesson?'lesson':'event',item.id)
}
function material(m,l){
 const k='material'+l.id+'/'+m.id
 return `<div class="actions">${/^(https?:\/\/|\.\/|materials\/)/.test(m.url)?`<a target="_blank" rel="noopener" href="${esc(m.url)}">${esc(m.title)}</a>`:esc(m.title)}${button(flags()[k]?'ביטול השלמה':'סימון חומר כהושלם','flag',k)}</div>`
}
const shiftDay=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const sunday=day=>shiftDay(day,-new Date(day).getUTCDay())
const meetings=[...lessons].sort((a,b)=>a.id.localeCompare(b.id))
const numberOf=new Map()
const byCourse=new Map()
for(const l of meetings){
 if(!byCourse.has(l.course))byCourse.set(l.course,[])
 const group=byCourse.get(l.course)
 group.push(l)
 numberOf.set(l.id,group.length)
}
let week=sunday(now().slice(0,10)), selected=''
function noteCard(n){
 if(n.id)return sharedCard(n)
 if(!n.mobile)return material({...n,url:'./'+n.url,id:n.title},{id:'notes'})
 const key='materialnotes/'+n.title
 return `<div class="pdfNote"><strong>${esc(n.title)}</strong><div class="actions">
 <a class="btn" target="_blank" rel="noopener" href="./${esc(n.url)}">למחשב</a>
 <a class="btn" target="_blank" rel="noopener" href="./${esc(n.mobile)}">לנייד</a>
 ${n.extraMobile?`<a class="btn" target="_blank" rel="noopener" href="./${esc(n.extraMobile)}">גרסה נוספת לנייד</a>`:''}
 ${button(flags()[key]?'ביטול השלמה':'סימון חומר כהושלם','flag',key)}</div></div>`
}
function lessonNotes(l){
 return library().filter(n=>n.course===l.course&&n.lessonIds?.includes(l.id))
}
function groupedNotes(items){
 const groups=new Map()
 for(const n of items){
  const refs=(n.lessonIds||[]).map(id=>lessons.find(l=>l.id===id)).filter(Boolean)
  const key=refs.map(l=>l.id).join(',')||'unlinked'
  if(!groups.has(key))groups.set(key,{refs,notes:[]})
  groups.get(key).notes.push(n)
 }
 return [...groups.values()].sort((a,b)=>(a.refs[0]?.id||'z').localeCompare(b.refs[0]?.id||'z')||a.notes[0].title.localeCompare(b.notes[0].title,'he',{numeric:true})).map(({refs,notes})=>{
  const heading=refs.length?refs.map(l=>link('lessons',l.id,'מפגש '+numberOf.get(l.id)+' · '+date(l.date))).join(' / '):'ללא שיוך במערכת השבועית'
  return `<div class="note"><h3>${heading}</h3>${notes.map(noteCard).join('')}</div>`
 }).join('')
}
function notesView(){
 const notes=library()
 const groups=[...new Set(notes.map(n=>n.course))]
 return '<section><h2>סיכומי קורסים · '+notes.length+'</h2>'+groups.map(c=>{
 const items=notes.filter(n=>n.course===c).sort((a,b)=>a.title.localeCompare(b.title,'he',{numeric:true}))
 return '<details data-course="'+esc(c)+'"><summary>'+esc(c)+' ('+items.length+')</summary>'+groupedNotes(items)+'</details>'
 }).join('')+'</section>'
}
function lessonPanel(l){
 const notes=lessonNotes(l)
 const content=notes.map(noteCard).join('')+(l.materials||[]).map(m=>material(m,l)).join('')
 return `<article tabindex="-1" id="item-${esc(l.id)}">
 <div class="row"><h2>${esc(l.course)}</h2>${button('סגירה','hideLesson')}</div>
 <p>מפגש ${numberOf.get(l.id)} · ${date(l.date)} · ${esc(l.title)}</p>
 <div class="actions">${button(flags()['miss'+l.id]?'ביטול סימון החמצה':'החמצתי את השיעור','flag','miss'+l.id)}
 ${flags()['miss'+l.id]?button(gap(l)?'השלמתי את השיעור':'פתיחת הפער מחדש','closeGap',l.id):''}${linked(l,true)}</div>
 <h3 style="margin-top:20px">סיכומי השיעור</h3>${button('＋ העלאת סיכום לשיעור','upload',l.id)}${content||'<p class="sub">עדיין אין סיכום מקושר למפגש הזה.</p>'}</article>`
}
function lessonsView(){
 const all=meetings.filter(matches),miss=all.filter(l=>flags()['miss'+l.id]),closed=miss.filter(l=>!gap(l)).length
 const visible=all.filter(l=>!onlyGaps||gap(l))
 const dates=Array.from({length:7},(_,i)=>shiftDay(week,i))
 const current=visible.filter(l=>dates.includes(l.date))
 const days=dates.filter(d=>current.some(l=>l.date===d))
 const slots=[...new Set(current.map(l=>l.id.slice(11)))].sort()
 const chosen=current.find(l=>l.id===selected)
 const table=slots.map(time=>'<tr><th scope="row">'+esc(time)+'</th>'+days.map(d=>{
 const l=current.find(x=>x.id===d+'-'+time)
 if(!l)return '<td></td>'
 const count=lessonNotes(l).length
 return `<td><button class="meeting" data-do="meeting" data-id="${esc(l.id)}" aria-expanded="${chosen===l}">${esc(l.course)}<small>מפגש ${numberOf.get(l.id)}${count?' · סיכומים ('+count+')':''}</small>${gap(l)?'<span class="warn">פער פתוח</span>':flags()['done'+l.id]?'✓ הושלם':''}</button></td>`
 }).join('')+'</tr>').join('')
 return `<section class="schedule"><div class="row"><h2>מערכת שבועית</h2><bdi>${date(week)} – ${date(dates[6])}</bdi></div>
 <div class="actions">${button('שבוע קודם','week','-7')}${button('השבוע','week','0')}${button('שבוע הבא','week','7')}<label>מעבר לתאריך<input id="weekDate" type="date" value="${week}"></label></div>
 <div class="filter">${courseFilter([...byCourse.keys()])}<label class="actions"><input style="width:24px" type="checkbox" id="gaps" ${onlyGaps?'checked':''}>רק פערים פתוחים</label></div>
 ${table?`<table><thead><tr><th>שעה</th>${days.map(d=>'<th scope="col">יום '+'אבגדהוש'[dates.indexOf(d)]+'׳<br>'+date(d).slice(0,5)+'</th>').join('')}</tr></thead><tbody>${table}</tbody></table>`:empty('אין מפגשים להצגה בשבוע הזה','אפשר לבחור שבוע או קורס אחר.')}
 ${chosen?lessonPanel(chosen):''}
 <p class="sub">${miss.length?`הושלמו ${closed} מתוך ${miss.length} פערים (${Math.round(100*closed/miss.length)}%)`:'אין פערים שסומנו'} · ${esc(filters.lessons||'כל הקורסים')} · כל השבועות</p></section>`+notesView()
}
function eventsView(){
 const list=events.filter(matches).sort(sortDate)
 function group(past){
  const cards=list.filter(e=>(urgency(e)[0]===1)===past).map(e=>`<article tabindex="-1" id="item-${esc(e.id)}"><p>${e.course===e.title?'':esc(e.course)+' · '}${e.round?'מבחן · מועד '+esc(e.round):esc(e.kind||'הגשה')}${e.mine?' · אישי':' · לוח התואר'}</p><h3>${esc(e.title)}</h3>
 ${past?date(e.date)+' '+esc(e.time):when(e)}
 <div class="actions">${e.exam?button(state.rounds[e.exam]===e.id?'✓ נבחר להכנה':'בחירה להכנה','round',e.id):e.kind==='בוחן'||e.kind==='מבחן'?'':button(flags()['sent'+e.id]?'הוגשה · ביטול הגשה':'סימון כהוגשה','flag','sent'+e.id)}${linked(e,false)}${e.mine?button('עריכת מועד','editDate',e.id)+button('מחיקת מועד','removeDate',e.id,'warn'):''}</div></article>`).join('')
  return cards?'<h2>'+(past?'מועדים שחלפו':'מועדים קרובים')+'</h2>'+cards:''
 }
 return courseFilter([...new Set(events.map(e=>e.course))])+(list.length?group(false)+group(true):empty('אין מועדים להצגה','כאן יופיעו מבחנים והגשות לפי תאריך.'))
}
function render(){
 const focus=document.activeElement
 const scroll=scrollY, expanded=Array.from(main.querySelectorAll('details[open]'),el=>el.dataset.course||'tasks')
 theme()
 nav.hidden=!page
 nav.innerHTML=Object.entries(pages).map(([id,name])=>`<a href="#${id}" ${id===page?'aria-current="page"':''}>${name}</a>`).join('')
 if(!courses().includes(filters[page]))filters[page]=''
 main.innerHTML=(page?`<div class="row top"><h1>${pages[page]}</h1>${page==='tasks'?button('＋ הוספת משימה','add','','primary'):page==='lessons'?sharingTools():button('＋ הוספת מועד','newDate','','primary')}</div>`+
 ({tasks:tasksView,events:eventsView,lessons:lessonsView}[page])():
 `<div class="hero"><canvas aria-hidden="true"></canvas><div class="intro"><p>צופן · ניהול וסייבר · בר־אילן</p><h1>זמן לתואר</h1><p>מה דחוף, מה נשאר להשלים ומה אפשר להספיק בזמן הפנוי שלך?</p><a class="btn primary" href="#tasks">כניסה לתואר</a></div></div>`)+
 `<footer>${volatile?'השמירה בדפדפן אינה זמינה. השינויים זמניים בלבד.':syncLabel()}</footer>`
 main.querySelectorAll('details').forEach(el=>el.open=expanded.includes(el.dataset.course||'tasks'))
 if(!page)landscape($('canvas'))
 if(focus?.id)document.getElementById(focus.id)?.focus({preventScroll:true})
 if(focus?.dataset.do)Array.from(main.querySelectorAll('button')).find(b=>b.dataset.do===focus.dataset.do&&b.dataset.id===focus.dataset.id)?.focus({preventScroll:true})
 scrollTo(0,scroll)
}
history.scrollRestoration='manual'
function navigate(){
 const [dest,id]=location.hash.slice(1).split('/')
 page=Object.hasOwn(pages,dest)?dest:''
 try{anchor=id?decodeURIComponent(id):''}catch{anchor=''}
 if(history.state?.filters)for(const p of Object.keys(filters))filters[p]=courseName(history.state.filters[p]||'')
 if(history.state){minutes=history.state.minutes;onlyGaps=history.state.onlyGaps}
 else if(anchor){filters[page]='';minutes='';onlyGaps=false}
 if(page==='lessons'){
  const target=lessons.find(l=>l.id===anchor)
  selected=history.state?.selected??target?.id??''
  week=history.state?.week||sunday(target?.date||now().slice(0,10))
 }
 render()
 const item=document.getElementById('item-'+anchor)
 if(item?.closest('details'))item.closest('details').open=true
 if(history.state)scrollTo(0,history.state.y)
 else if(item){item.focus();item.scrollIntoView({block:'center'})}
 else scrollTo(0,0)
}
function remember(){history.replaceState({filters,minutes,onlyGaps,week,selected,y:scrollY},'')}
window.addEventListener('hashchange',navigate)
window.addEventListener('scroll',remember)
document.addEventListener('click',e=>{
 const a=e.target.closest('a')
 if(!a)return
 remember()
 if(a.hash.startsWith('#lessons/')&&a.hash===location.hash){
  e.preventDefault()
  history.replaceState(null,'',location.href)
  navigate()
 }
})
main.onchange=e=>{
 if(e.target.id==='weekDate'&&e.target.value)week=sunday(e.target.value)
 else if(e.target.id==='course')filters[page]=e.target.value
 else if(e.target.id==='gaps')onlyGaps=e.target.checked
 else return
 render();remember()
}
main.oninput=e=>{
 if(e.target.id!=='minutes')return
 const value=e.target.value.trim()
 const bad=value&&(!/^\d+$/.test(value)||Number(value)<1||!Number.isSafeInteger(Number(value)))
 $('#error').textContent=bad?'יש להזין מספר דקות שלם וחיובי':''
 minutes=bad?'':value;$('#list').innerHTML=taskList();remember()
}
function editor(t){
 snapshot=JSON.stringify(state.tasks.find(x=>x.id===t.id))
 const fixed=!!source(t)
 modal.innerHTML=`<form><div class="row"><h2 id="heading">${t.id?'עריכת משימה':'משימה חדשה'}</h2>${button('סגירה','cancel')}</div>
 <label>כותרת<input autofocus required name="title" pattern=".*\\S.*" value="${esc(t.title)}"></label>
 ${taskCourseField(t,fixed||!!t.lesson)}
 <label>משך משוער בדקות<input name="duration" type="number" min="1" step="1" value="${esc(t.duration)}"></label>
 ${fixed?'<p>היעד נקבע לפי לוח המועדים</p>':`<label>תאריך יעד<input type="date" name="date" value="${esc(t.date)}"></label><label>שעת יעד<input type="time" name="time" value="${esc(t.time)}"></label>`}
 <label>הערה<textarea name="note">${esc(t.note)}</textarea></label>
 <p role="alert" class="warn"></p><div class="actions"><button class="primary">שמירה</button>${button('ביטול','cancel')}</div></form>`
 modal.showModal()
 modal.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.target))
  const err=modal.querySelector('[role=alert]')
  if(data.time&&!data.date){err.textContent='יש לבחור תאריך לשעת היעד';return}
  if(snapshot!==JSON.stringify(state.tasks.find(x=>x.id===t.id))){err.textContent='המשימה השתנתה בלשונית אחרת. יש להעתיק את השינויים ולפתוח אותה מחדש.';return}
  if(t.event&&!source(t)&&!fixed){delete t.event;delete t.exam}
  const task={...t,...data,id:t.id||(crypto.randomUUID?.()||crypto.getRandomValues(new Uint32Array(4)).join('-'))}
  normalizeCourse(task)
  if(t.autoTitle&&data.title===t.title&&data.title==='הכנה · '+source(t)?.title)task.autoTitle=data.title
  if(t.exam&&!t.id)state.rounds[t.exam]=t.event
  if(t.id)state.tasks[state.tasks.findIndex(x=>x.id===t.id)]=task
  else state.tasks.push(task)
  
  modal.close()
  const filtered=page==='tasks'&&(!matches(task)||minutes&&+task.duration>+minutes)
  save(filtered?'המשימה נשמרה מחוץ לסינון הנוכחי':'המשימה נשמרה')
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(!b)return
 const {do:action,id}=b.dataset
 const t=state.tasks.find(x=>x.id===id)
 const event=events.find(x=>x.id===id)
 const lesson=lessons.find(x=>x.id===id)
 switch(action){
 case 'newDate':return deadlineForm()
 case 'editDate':return deadlineForm(event)
 case 'removeDate':return removeDate(event)
 case 'upload':return uploadForm(lesson)
 case 'manage':return uploadForm(null,uploads.find(n=>n.id===id))
 case 'removeNote':return removeNote(uploads.find(n=>n.id===id),b)
 case 'invite':return inviteDialog()
 case 'week':
  week=id==='0'?sunday(now().slice(0,10)):shiftDay(week,Number(id))
  selected='';render();remember();return
 case 'meeting':
 case 'hideLesson':{
  const previous=selected
  selected=selected===id?'':id
  render()
  const target=selected?document.getElementById('item-'+selected):main.querySelector('[data-id="'+previous+'"]')
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'nearest'})
  remember();return
 }
 case 'cancel':modal.close();return
 case 'add':editor({});return
 case 'edit':editor({...resolved(t)});return
 case 'lesson':editor({lesson:id,title:'השלמה · '+lesson.title,course:lesson.course});return
 case 'event':
  if(event.exam&&state.rounds[event.exam]&&state.rounds[event.exam]!==id&&!confirm('להחליף את מועד ההכנה למועד הזה?'))return
  editor({event:id,exam:event.exam,autoTitle:'הכנה · '+event.title,title:'הכנה · '+event.title,course:event.course});return
 case 'round':state.rounds[event.exam]=id;break
 case 'flag':
  flags()[id]=!flags()[id]
  if(id.startsWith('miss')&&!flags()[id])flags()['done'+id.slice(4)]=false
  break
 case 'closeGap':
  flags()['done'+id]=!flags()['done'+id]
  state.tasks.filter(x=>x.lesson===id).forEach(x=>x.done=flags()['done'+id])
  break
 case 'finish':
  t.done=!t.done
  if(t.lesson&&flags()['miss'+t.lesson]&&confirm(t.done?'לסמן גם את השיעור כהושלם?':'לפתוח גם את הפער מחדש?'))flags()['done'+t.lesson]=t.done
  break
 case 'delete':
  if(!confirm('למחוק את המשימה ״'+t.title+'״?'))return
  state.tasks=state.tasks.filter(x=>x.id!==id)
  save('המשימה נמחקה')
  $('#toast').append(' ',Object.assign(document.createElement('button'),{textContent:'ביטול מחיקה',onclick:()=>{state.tasks.push(t);save('המשימה שוחזרה')}}))
  return
 case 'clear':minutes='';filters.tasks='';render();remember();return
 default:return
 }
 save('עודכן')
})
window.addEventListener('storage',e=>{
 if(e.key===key&&!volatile){state=read();refreshDates();migrateNotes();if(paired&&typeof dbCloud!=='undefined')baseline=snapshotData();render();notify('הנתונים עודכנו בלשונית אחרת')}
})
let last=now()
function tick(){
 if(last!==now()){last=now();render()}
}
setInterval(tick,10000)
document.addEventListener('visibilitychange',tick)
navigate()

startSharing()
startDevices()

function deadlineForm(item={}){
 const original=JSON.stringify(item)
 const options=(values,current)=>values.map(v=>`<option ${current===v?'selected':''}>${esc(v)}</option>`).join('')
 modal.innerHTML=`<form><div class="row"><h2 id="heading">${item.id?'עריכת מועד אישי':'הוספת מועד אישי'}</h2>${button('סגירה','cancel')}</div>
 <p class="sub">המועד יישמר רק בדפדפן הזה ולא יופיע אצל סטודנטים אחרים.</p>
 <label>סוג המועד<select name="kind">${options(['מבחן','בוחן','עבודה'],item.kind)}</select></label>
 <label>מועד הבחינה<select name="round">${options(['א׳','ב׳','מיוחד'],item.round)}</select></label>
 <label>קורס<select name="course" required><option value="">בחירת קורס</option>${options(degreeCourses(),item.course||filters.events)}</select></label>
 <label>שם המועד (אופציונלי)<input name="title" maxlength="100" placeholder="ברירת המחדל היא שם הקורס" value="${esc(item.title===item.course?'':item.title)}"></label>
 <label>תאריך<input required type="date" name="date" max="9999-12-31" value="${esc(item.date)}"></label>
 <label>שעה (אופציונלי)<input type="time" name="time" value="${esc(item.time)}"></label>
 <p role="alert" class="warn"></p><div class="actions"><button class="primary">שמירה</button>${button('ביטול','cancel')}</div></form>`
 const form=modal.querySelector('form'),f=form.elements
 f.kind.onchange=()=>{f.round.parentElement.hidden=f.kind.value!=='מבחן'}
 f.kind.onchange()
 modal.showModal()
 form.onsubmit=e=>{
  e.preventDefault()
  const fail=msg=>form.querySelector('[role=alert]').textContent=msg
  const index=state.dates.findIndex(d=>d.id===item.id)
  if(item.id&&JSON.stringify(dateView(state.dates[index]))!==original)return fail('המועד השתנה בלשונית אחרת. יש לפתוח אותו מחדש.')
  const data=Object.fromEntries(new FormData(form))
  data.title=data.title.trim()||data.course
  if(data.kind!=='מבחן')data.round=''
  if(state.dates.some(d=>d.id!==item.id&&Object.keys(data).every(k=>dateView(d)[k]===data[k])))return fail('המועד האישי הזה כבר קיים.')
  const entry={...data,mine:true,id:item.id||'personal-'+crypto.getRandomValues(new Uint32Array(4)).join('-')}
  normalizeCourse(entry)
  if(item.id)state.dates[index]=entry
  else state.dates.push(entry)
  if(entry.kind!=='עבודה')delete flags()['sent'+entry.id]
  refreshDates()
  if(filters.events)filters.events=entry.course
  modal.close()
  save('המועד האישי נשמר')
  document.getElementById('item-'+entry.id)?.focus()
  remember()
 }
}
function removeDate(item){
 if(!item?.mine)return
 const tasks=state.tasks.filter(t=>t.event===item.id)
 if(!confirm('למחוק את המועד האישי ״'+item.title+'״?'+(tasks.length?' משימת ההכנה תישאר כמשימה עצמאית עם התאריך האחרון.':'')))return
 for(const t of tasks){
  Object.assign(t,resolved(t))
  delete t.event
  delete t.autoTitle
 }
 state.dates=state.dates.filter(d=>d.id!==item.id)
 delete flags()['sent'+item.id]
 refreshDates()
 if(!events.some(e=>e.course===filters.events))filters.events=''
 save('המועד האישי נמחק')
 remember()
}
