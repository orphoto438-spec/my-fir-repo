function landscape(canvas){
 const c=canvas.getContext('2d'), dark=document.documentElement.dataset.mode==='dark'
 canvas.width=1800;canvas.height=800
 let seed=88
 function random(){seed=seed*16807%2147483647;return seed/2147483647}
 const ink=dark?'177,208,193':'34,77,69'
 function wash(a){return 'rgba('+ink+','+a+')'}
 c.fillStyle=dark?'#d47b61':'#dc7253'
 c.beginPath();c.arc(500,275,125,0,7);c.fill()
 for(let j=0;j<5;j++){
  let y=0
  c.beginPath();c.moveTo(0,800)
  for(let x=0;x<=1800;x++){
   y=.93*y+random()*5-2.5
   const peak=Math.abs(x-840)*.55+180+12*Math.sin(x/35)
   const h=360+j*86+78*Math.sin(x/220+j*2)+17*Math.sin(x/52+j)+y
   c.lineTo(x,j===0?Math.min(peak,h):h)
  }
  c.lineTo(1800,800);c.closePath()
  const g=c.createLinearGradient(0,160+j*95,0,620+j*65)
  g.addColorStop(0,wash(.28+j*.11));g.addColorStop(1,wash(.015));c.fillStyle=g;c.fill()
 }
 for(let n=0;n<135;n++){
  let x=random()*1800,base=850-50*Math.cos(x/305),h=(38+random()*145)*(1-x/2900)
  c.fillStyle=wash(.24+random()*.55)
  c.fillRect(x,base-h,2,h)
  for(let k=0;k<55;k++){
   const b=k*h/55,w=(k+3)*random()*.64
   c.beginPath();c.moveTo(x,base-h+b-10);c.lineTo(x-w,base-h+b+8);c.lineTo(x+w,base-h+b+6);c.fill()
  }
 }
 for(let n=0;n<8;n++){
  const x=1060+random()*310,y=150+random()*120
  c.strokeStyle=wash(.77);c.lineWidth=2;c.beginPath();c.moveTo(x-13,y-5);c.quadraticCurveTo(x-3,y-5,x,y);c.quadraticCurveTo(x+6,y-7,x+13,y-7);c.stroke()
 }
 for(let i=0;i<90000;i++){c.fillStyle=wash(random()*.13);c.fillRect(random()*1800,random()*800,2,2)}
}
