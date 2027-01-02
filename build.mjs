import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
const dir='public-build/'
mkdirSync(dir,{recursive:true})
for(const name of ['index.html','app.js','style.css','data.js','art.js','sharing.js','sync.js','cloud.js']){
 let s=read(name,'utf8')
 if(name==='index.html')s=s.replace(/<script>if.*?<\/script>/,'').replace('<script src="app.js">',['app','auth','firestore'].map(n=>'<script src="/__/firebase/10.12.2/firebase-'+n+'-compat.js"></script>').join('')+'<script src="cloud.js"></script><script src="app.js">').replaceAll('/__/firebase/10.12.2/','https://www.gstatic.com/firebasejs/10.12.2/')
 if(name==='sync.js')s=s.replace('באותה רשת','בכתובת האתר').replace('המידע נשמר גם במחשב המארח. השתמשו רק במכשירים שלכם וברשת מהימנה. החיבור אינו מוצפן.','המידע נשמר בענן. חברו רק מכשירים שלכם. מכשיר שמצטרף יוכל לראות ולשנות את המידע האישי.').replace('inputmode="numeric"','autocapitalize="characters"').replace('maxlength="8" pattern="[0-9]{8}"','maxlength="12" pattern="[A-Za-z0-9]{12}"').replace("await pollDevice()","await pollDevice()")
 if(name==='sharing.js')s=s.replace(/<label>שם המסכם.*\n.*\n.*\n/,'<input type="hidden" name="author"><input type="hidden" name="kind" value="link"><label hidden id="fileBox"><input type="file" name="pdf" disabled></label>\n').replace('קישור לסיכום','קישור לסיכום ב־Google Drive').replace(/הסיכום נשמר במחשב המארח.*?הרשאות/,'שתפו רק סיכומים המותרים לפרסום ללא פרטים אישיים. הרשאות').replaceAll('העלאת סיכום','הוספת קישור לסיכום').replace('רק אני בדפדפן הזה','רק אני').replace('שרת השיתוף אינו זמין. יש לפתוח דרך שרת התואר.','אין חיבור לשירות השיתוף. נסו שוב בהמשך.')
 write(dir+name,s)
}
write(dir+'drive-links.js',read('drive-links.js'))
write(dir+'index.html',read(dir+'index.html','utf8').replace('<script src="cloud.js">','<script src="drive-links.js"></script><script src="cloud.js">'))
write(dir+'app.js',read(dir+'app.js','utf8').replaceAll('href="./${esc(n.', 'href="${esc(n.').replaceAll('העלאת סיכום לשיעור','הוספת קישור לשיעור'))
write(dir+'index.html',read(dir+'index.html','utf8').replace('<title>','<link rel="icon" href="data:,"><title>'))
const syncFile=dir+'sync.js'
write(syncFile,read(syncFile,'utf8')
 .replace("err.textContent='מתחבר…'", "err.textContent=issue?'מפיק קוד…':'מתחבר…';const slow=setTimeout(()=>{err.textContent='עדיין ממתינים לשרת. בדקו שהאינטרנט פעיל. אם אין תגובה, רעננו את הדף.'},12000)")
 .replace('finally{controls','finally{clearTimeout(slow);controls')
 .replace('הקוד תקף לחמש דקות','הקוד תקף לחמש דקות')
 .replace("form.querySelector('#issuePin').textContent",`const output=form.querySelector('#pinBox h2')
    output.style.cssText='font: bold 20px monospace;letter-spacing:1px;text-align:center;white-space:nowrap'
    const copy=document.createElement('button')
    copy.type='button';copy.textContent='העתקת הקוד'
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(result.pin);copy.textContent='הקוד הועתק'}catch{copy.textContent='לחצו לחיצה ארוכה על הקוד להעתקה'}}
    output.after(copy)
    form.querySelector('#issuePin').textContent`))
