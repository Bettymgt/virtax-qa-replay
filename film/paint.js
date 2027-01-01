// 1280 × 720, 24 frames/s. Screens are captured by Playwright, diagrams use run metadata.
const screenCanvas = document.querySelector('canvas'), ctx = screenCanvas.getContext('2d')
const pictures = {}
let run, french
window.prepare = async (pics, data, lang) => {
  run = data
  french = lang === 'fr'
  for (const [k,v] of Object.entries(pics)) {
    const im = new Image()
    im.src = 'data:image/png;base64,' + v
    await im.decode()
    pictures[k] = im
  }
}
const tr = (fr,en) => french ? fr : en
const mint='#5af0be', ink='#101e32', pale='#afc4db', white='#f4fbff', coral='#ff989f'
const cap = v => Math.min(1,Math.max(0,v))
const ease = v => 1-(1-cap(v))**3
function rect(x,y,w,h,r,c) {
  ctx.fillStyle=c
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
}
function text(s,x,y,size,c=white,bold=600,max=1170,align='left',mono=false) {
  ctx.textAlign=align
  ctx.fillStyle=c
  ctx.font=bold+' '+size+'px '+(mono?'monospace':'Arial, sans-serif')
  ctx.fillText(s,x,y,max)
}
function lines(arr,x,y,size,max,c=white,weight=700) {
  arr.forEach((s,i)=>text(s,x,y+size*1.1*i,size,c,weight,max))
}
function image(name,x,y,w,r=18) {
  const im=pictures[name], h=w*im.height/im.width
  ctx.save()
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.clip()
  ctx.drawImage(im,x,y,w,h);ctx.restore()
}
function pill(s,x,y,w,col=mint) {
  rect(x,y,w,40,20,col+'18')
  text(s,x+w/2,y+26,17,col,600,w-18,'center',true)
}
function line(points,c,width=2) {
  ctx.beginPath()
  for (const p of points) ctx.lineTo(...p)
  ctx.strokeStyle=c;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke()
}
function dot(x,y,r,c) {
  ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
}
function touch(x,y,t) {
  if (t<0||t>1) return
  ctx.save();ctx.globalAlpha*=1-cap((t-.52)*2.1)
  dot(x,y,13,'#143b47');dot(x,y,9,mint)
  ctx.lineWidth=3;ctx.strokeStyle='#20c49a'
  ctx.beginPath();ctx.arc(x,y,14+ease(t)*25,0,2*Math.PI);ctx.stroke();ctx.restore()
}
function background(t,idx) {
  rect(0,0,1280,720,0,'#0c182b')
  const g=ctx.createRadialGradient(1030,210,25,1030,210,740)
  g.addColorStop(0,'#184b51');g.addColorStop(1,'#0c182b')
  rect(0,0,1280,700,0,g)
  for(let i=0;i<1280;i+=22)for(let j=0;j<710;j+=22)rect(i,j,1.4,1.4,0,'#ffffff14')
  ctx.save();ctx.translate(78,56);ctx.rotate(-.43)
  ctx.beginPath();ctx.arc(4,0,12,-Math.PI/2,Math.PI/2);ctx.strokeStyle=mint;ctx.lineWidth=3;ctx.stroke()
  for(const y of [-12,12])line([[4,y],[-13,y],[-6,y-6],[-13,y],[-6,y+6]],mint,3)
  ctx.restore()
  text('QA Replay',112,65,27)
  text('/    VIRTAX HOLIDAY HACKATHON',276,63,15,pale,600,350,'left',true)
  pill(run.mode==='local'?tr('LOCAL · ÉTAT SIMULÉ','LOCAL · SIMULATED STATE'):run.mode==='sdk-test'?tr('SDK VIRTAX · VM SIMULÉE','VIRTAX SDK · SIMULATED VM'):tr('VIRTAX · MACHINES RÉELLES','VIRTAX · REAL VM RUN'),918,35,304)
  line([[58,100],[1222,100]],'#ffffff21')
  const labels = tr(['LE DÉFAUT','LE TEST','REPLAY COMPLET','REPRISE CIBLÉE','RAPPORT','SOUS LE CAPOT','BILAN'],
    ['THE BUG','TEST CASE','FULL REPLAY','RESUME AT RETRY','REPORT','UNDER THE HOOD','RESULT'])
  text('0'+(idx+1)+'   /   '+labels[idx],58,674,17,pale,600,400,'left',true)
  text(String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')+'   /   01:04',1222,674,17,pale,500,200,'right',true)
  rect(58,636,1164,4,2,'#30475e')
  rect(58,636,1164*t/64,4,2,mint)
}
const euro = n => n/100+' €'
window.draw = t => {
  const starts=[0,6,14,24,36,47,57,64]
  const idx=starts.findLastIndex(v=>v<=t), time=t-starts[idx]
  const [a,b,c]=run.runs,[d,e]=run.checkpoint.runs
  background(t,idx)
  ctx.save()
  ctx.globalAlpha=Math.min(ease(time*2.7+.3),cap((starts[idx+1]-t)*4))
  ctx.translate(0,(1-ease(time*2.1))*22)
  if (idx===0) {
    lines(tr(['Un coupon.','Deux remises.'],['One coupon.','Two discounts.']),60,252,78,610)
    lines(tr(['Peut-on isoler le clic qui','fait perdre 20 € ?'],['Can we isolate the click','that costs the shop €20?']),63,445,34,550,pale,400)
    rect(739,156,445,408,26,'#f8fffe')
    text(tr('PANIER','SHOPPING CART'),778,213,18,'#456277',600,335,'left',true)
    text('HIVER20',778,266,32,ink)
    line([[778,297],[1146,297]],'#d6e5e9')
    text(tr('Attendu','Expected'),779,350,24,'#52677f',400)
    text(euro(c.evidence.ui),1145,351,35,'#0c7658',700,160,'right')
    text(tr('Observé','Actual'),779,429,24,'#52677f',400)
    text(euro(a.evidence.ui),1145,436,62,'#be2d50',700,185,'right')
    rect(779,474,365*ease((time-.5)/1.6),9,5,'#c73b56')
    text('−20 €',1145,532,26,'#b52f45',700,100,'right')
  } else if (idx===1) {
    const clicked=time>=4
    pill('API   +   PLAYWRIGHT',59,158,236)
    lines(clicked?tr(['Le second clic','retire encore 20 €.'],['A retry takes','another €20 off.']):tr(['Un premier envoi','par API.'],['Apply the coupon','by API.']),58,278,54,562)
    lines(clicked?tr(['Le navigateur et l’API indiquent 80 €.','Une seule remise est autorisée.'],['The browser and API both show €80.','Only one discount is allowed.']):tr(['Le panier passe de 120 € à 100 €.','On renvoie le code dans Chromium.'],['The cart drops from €120 to €100.','Now retry in Chromium.']),60,446,26,555,pale,400)
    image(clicked?'A':'A-before',659,147,550)
    touch(659+550*.777,147+550*.424,time-3.63)
  } else if (idx===2) {
    const k=time<3?'A':time<6.45?'B':'C'
    text(tr('Trois branches depuis le panier initial','Three branches from the same cart'),58,174,43)
    image('tree'+k,113,216,1054,29)
    if (k==='A')text(tr('A déclenche le défaut après une première remise de 20 €.','A triggers the bug after the first €20 discount.'),640,559,27,pale,500,1110,'center')
    if (k==='B')text(tr('A et B ont la même empreinte sur les sept mesures.','A and B match across all seven observations.'),640,559,27,mint,500,1100,'center')
    if (k==='C')text(tr('C bloque la remise en double. Le total reste à 100 €.','C blocks duplicate redemptions. The total stays at €100.'),640,559,27,mint,500,1100,'center')
    text('P0   /   '+run.point+'    ·    A '+a.fingerprint.slice(0,10)+'    B '+b.fingerprint.slice(0,10),640,602,17,pale,500,1080,'center',true)
  } else if (idx===3) {
    const applied=time>=5.6
    text(applied?tr('Même clic, deux résultats','Same click, two outcomes'):tr('Reprendre juste avant le second envoi','Resume just before the retry'),58,166,43)
    text(tr('P1 hérite du panier à 100 € et du reçu de A.','P1 inherits the €100 cart and the original receipt from A.'),59,210,24,pale,400,810)
    pill(tr('Visite ','Visit ')+a.visit.slice(-7),968,177,247)
    for (const [i,r] of [d,e].entries()) {
      const x=58+i*596
      rect(x,248,564,342,20,'#20364c')
      image(r.name+(applied?'':'-before'),x+16,265,380,12)
      text(i?tr('E · Corrigé','E · Fixed'):tr('D · Défaut','D · Bug'),x+418,364,21,pale,600,134)
      text(applied?euro(r.evidence.ui):'100 €',x+418,430,39,applied?(i?mint:coral):white,700,128)
      text(tr('Reçu ','Receipt ')+r.receipt.slice(0,8),x+418,479,15,pale,400,132,'left',true)
      text(tr('Visite ','Visit ')+r.visit.slice(-7),x+418,506,15,mint,400,132,'left',true)
      touch(x+16+380*.777,265+380*.424,time-5.22)
    }
  } else if (idx===4) {
    const k=time<3.5?'A':time<7?'B':'C'
    pill('HTML    /    '+k,60,159,165)
    lines(tr(['Conserver','les preuves.'],['Keep the','evidence.']),60,287,54,378)
    lines(tr(['Requêtes API, captures,','traces Playwright et','résultats par branche.'],['API calls, screenshots,','Playwright traces and','branch results.']),61,441,25,383,pale,400)
    image('detail'+k,455,139,760)
  } else if (idx===5) {
    text(run.mode==='sdk-test'?tr('Appels mesurés par virtax/testing','Calls recorded by virtax/testing'):tr('Le rôle de Virtax','Where Virtax fits'),58,176,47)
    const blocks=[
      ['machine.capture',tr('Capturer P0 puis P1 après la remise.','Capture P0, then P1 after the discount.')],
      ['disk.copy + image.point',tr('Reprendre chaque branche sur une copie de disque.','Resume each branch on a new disk copy.')],
      ['machine.tunnel',tr('Relier Playwright à la VM par un tunnel privé.','Connect Playwright through a private tunnel.')]]
    if(run.mode==='sdk-test'){
      const m = run.rpc
      blocks[0][1] = tr(m['Machine.Capture']+' points sur '+m['Machine.Create']+' machines simulées.',m['Machine.Capture']+' checkpoints across '+m['Machine.Create']+' simulated machines.')
      blocks[1][1] = tr(m['Disk.Copy']+' copies du disque de démarrage.',m['Disk.Copy']+' copies of the frozen boot disks.')
      blocks[2][1] = tr(m['Inside.Tunnel']+' flux privés entre le test et la boutique.',m['Inside.Tunnel']+' private streams between the test and the store.')
    }
    if(run.mode==='virtax'){
      const [p0,p1]=run.audit.captures
      blocks[0][1] = 'P0   '+p0.ms+' ms     /     P1   '+p1.ms+' ms'
      blocks[1][1] = tr('5 disques, 5 machines. Les copies D et E héritent de A.','5 disks, 5 machines. D and E inherit A’s visit.')
      blocks[2][1] = tr('Prêtes après copie et réponse HTTP','Disk copy to HTTP response')+'   ·   '+run.audit.restores.map(r=>r.ms).join(' / ')+' ms'
    }
    blocks.forEach(([fn,label],i)=>{
      const y=219+i*98
      ctx.save();ctx.globalAlpha*=ease((time-i*.85)*2)
      rect(58,y,1163,79,16,'#20354b');dot(92,y+40,7,mint)
      text(fn,123,y+48,22,mint,600,356,'left',true)
      text(label,504,y+48,24,white,400,690)
      ctx.restore()
    })
    text(run.mode==='local'?tr('Validation sur KVM encore nécessaire.','A real KVM run is still required.'):run.mode==='sdk-test'?tr('Après nettoyage, le simulateur ne conserve aucune machine, aucun point, aucun disque.','After cleanup, the simulator has zero machines, points or disks left.'):'Virtax '+run.audit.build+'   ·   '+tr('Après nettoyage, aucun objet de ce test.','No run-labelled machines, points or disks left.'),60,575,25,pale,400)
  } else {
    text('QA Replay',60,245,80)
    lines(tr(['2 points de reprise.','5 exécutions isolées.'],['2 checkpoints.','5 isolated runs.']),60,351,54,590,mint)
    lines(tr(['Le même défaut à 80 €.','Le même correctif à 100 €.'],['Same failure at €80.','Same fix at €100.']),61,505,30,550,pale,400)
    for(const [i,r] of [...run.runs,d,e].entries()) {
      const y=154+i*87
      rect(708,y,480,72,16,'#23384d')
      text(r.name,738,y+46,27)
      text(i<3?'P0':'P1',817,y+45,21,pale,500,60,'left',true)
      text(r.fingerprint.slice(0,9),904,y+45,17,pale,400,120,'left',true)
      text(euro(r.evidence.ui),1156,y+46,28,r.evidence.ui===10000?mint:coral,700,120,'right')
    }
  }
  ctx.restore()
  return screenCanvas.toDataURL('image/jpeg',.945).split(',')[1]
}
