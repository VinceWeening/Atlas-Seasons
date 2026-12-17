// Atlas Seasons als widget, zonder Mac of Apple-ontwikkelaarsaccount.
// Werkt in de gratis app Scriptable. Tailscale moet aanstaan op je iPhone.
// Eerste keer: start dit script in Scriptable en vul je adres in. Het blijft in de sleutelhanger van dit toestel.
const store='atlas-seasons-adres';
const pair=(light,dark)=>Color.dynamic(new Color(light),new Color(dark));
const tone={ground:pair('#FFFFFF','#121419'),text:pair('#12151B','#F5F7FA'),quiet:pair('#5A6270','#A3A9B4'),accent:pair('#0A6AA1','#83D4FF'),good:pair('#0B6B4A','#7FE6C0'),track:pair('#DDE1E8','#2A2E37')};
const skill={Strength:['#BE3030','#FF7A7A','dumbbell.fill'],Endurance:['#AD4A12','#FF9F6B','figure.run'],Engineering:['#2A5FC4','#6FA8FF','chevron.left.forwardslash.chevron.right'],
  Knowledge:['#6447CF','#A08CFF','book.fill'],Social:['#B52C6C','#FF85B8','person.2.fill'],Exploration:['#0A7068','#5FD3C6','safari.fill'],Finance:['#0B6E4B','#7FE6C0','eurosign.circle.fill'],
  Discipline:['#835800','#F2C14E','bolt.fill'],Creativity:['#9131BE','#D88BFF','camera.fill'],Lifestyle:['#0A6AA1','#83D4FF','heart.fill']};
const look=name=>{const [light,dark,symbol]=skill[name]??skill.Lifestyle;return {color:pair(light,dark),symbol};};
const num=n=>String(n).replace(/\B(?=(\d{3})+$)/g,'.');
const clock=iso=>{const d=new Date(iso);return String(d.getHours()).padStart(2,'0')+'.'+String(d.getMinutes()).padStart(2,'0');};
const family=config.widgetFamily??'medium',lock=family.startsWith('accessory');

async function address(){
  if(Keychain.contains(store)&&config.runsInWidget)return Keychain.get(store);
  if(config.runsInWidget)return null;
  const ask=new Alert();
  ask.title='Adres van je Atlas';
  ask.message='Het https-adres waarmee je Atlas in Safari opent.';
  ask.addTextField('https://…',Keychain.contains(store)?Keychain.get(store):'');
  ask.addAction('Opslaan');ask.addCancelAction('Annuleer');
  if(await ask.presentAlert()===0){
    const m=ask.textFieldValue(0).trim().match(/^https:\/\/[a-z0-9.-]+(?::\d+)?/i);
    if(m)Keychain.set(store,m[0]);
  }
  return Keychain.contains(store)?Keychain.get(store):null;
}
async function load(base){
  const ask=async(path,body,id)=>{
    const r=new Request(base+path);r.timeoutInterval=12;
    r.headers={'content-type':'application/json',...(id?{authorization:'Bearer '+id}:{})};
    if(body){r.method='POST';r.body=JSON.stringify(body);}
    const data=await r.loadJSON();
    if(r.response.statusCode!==200)throw Error(data.error||'Atlas is niet bereikbaar');
    return data;
  };
  const {id}=await ask('/ui/tailscale',{});
  const feed=await ask('/v1/widget',null,id);
  // Laat geen open sessies achter.
  await ask('/ui/logout',{},id).catch(()=>{});
  return feed;
}
function say(parent,text,font,color=tone.text,lines=1){
  const t=parent.addText(String(text));t.font=font;if(!lock)t.textColor=color;t.lineLimit=lines;t.minimumScaleFactor=.85;return t;
}
function symbol(parent,name,size,color){
  const i=parent.addImage(SFSymbol.named(name).image);i.imageSize=new Size(size,size);if(!lock)i.tintColor=color;return i;
}
function bar(parent,share,width){
  const d=new DrawContext();d.size=new Size(width,6);d.opaque=false;d.respectScreenScale=true;
  const fill=(w,c)=>{const p=new Path();p.addRoundedRect(new Rect(0,0,w,6),3,3);d.addPath(p);d.setFillColor(c);d.fillPath();};
  fill(width,lock?new Color('#FFFFFF',.3):tone.track);if(share>0)fill(Math.max(6,width*Math.min(1,share)),lock?Color.white():tone.accent);
  parent.addImage(d.getImage()).imageSize=new Size(width,6);
}
function next(parent,feed){
  const item=feed.items.find(x=>x.id===feed.next);
  if(!item){
    symbol(parent,'checkmark.circle.fill',24,tone.good);parent.addSpacer(6);
    say(parent,feed.done?'Klaar voor vandaag':'Niets gepland',Font.headline(),tone.text,2);parent.addSpacer();
    say(parent,num(feed.xp)+' XP vandaag',Font.caption1(),tone.quiet);return;
  }
  const s=look(item.skill),top=parent.addStack();top.centerAlignContent();
  symbol(top,s.symbol,18,s.color);top.addSpacer();say(top,'+'+item.xp+' XP',Font.caption1(),tone.quiet);
  parent.addSpacer(8);say(parent,item.label,Font.headline(),tone.text,2);parent.addSpacer(2);
  say(parent,item.start?'Om '+clock(item.start):item.minutes+' min',Font.caption1(),tone.quiet);
  parent.addSpacer();say(parent,'Level '+feed.level+' · '+feed.done+'/'+feed.total,Font.caption1(),tone.quiet);
}
function list(parent,feed,count){
  const head=parent.addStack();say(head,'Challenges',Font.semiboldSystemFont(12));head.addSpacer();say(head,feed.done+'/'+feed.total,Font.caption1(),tone.quiet);
  for(const item of feed.items.filter(x=>x.id!==feed.next).slice(0,count)){
    parent.addSpacer(8);const row=parent.addStack();row.centerAlignContent();
    const done=item.state==='done',open=['open','planned'].includes(item.state);
    symbol(row,done?'checkmark.circle.fill':open?'circle':'minus.circle',14,done?tone.good:look(item.skill).color);row.addSpacer(8);
    say(row,item.label,Font.caption1(),open?tone.text:tone.quiet);row.addSpacer();
  }
}
function build(feed,problem,base){
  const w=new ListWidget();
  if(!lock){w.backgroundColor=tone.ground;w.setPadding(16,16,16,16);}
  if(base)w.url=base+'/';
  w.refreshAfterDate=new Date(Date.now()+(feed?30:15)*60000);
  if(!feed){say(w,'Geen gegevens',Font.headline());w.addSpacer(4);say(w,problem,Font.caption1(),tone.quiet,4);return w;}
  const item=feed.items.find(x=>x.id===feed.next);
  if(family==='accessoryInline')say(w,'Level '+feed.level+' · '+feed.done+'/'+feed.total,Font.body());
  else if(family==='accessoryCircular'){w.addAccessoryWidgetBackground=true;const n=say(w,feed.level,Font.boldSystemFont(22));n.centerAlignText();const l=say(w,'level',Font.systemFont(11));l.centerAlignText();}
  else if(family==='accessoryRectangular'){say(w,item?.label??'Klaar voor vandaag',Font.headline());say(w,item?(item.start?'Om '+clock(item.start):item.minutes+' min · +'+item.xp+' XP'):feed.xp+' XP',Font.body());w.addSpacer(3);bar(w,feed.total?feed.done/feed.total:0,140);}
  else if(family==='small')next(w,feed);
  else if(family==='medium'){
    const row=w.addStack(),left=row.addStack();left.layoutVertically();left.size=new Size(138,0);next(left,feed);
    row.addSpacer(16);const right=row.addStack();right.layoutVertically();list(right,feed,3);right.addSpacer();
  }else{
    const head=w.addStack();say(head,'Level '+feed.level+' · '+feed.rank,Font.headline());head.addSpacer();say(head,num(feed.into)+' / '+num(feed.need)+' XP',Font.caption1(),tone.quiet);
    w.addSpacer(8);bar(w,feed.into/feed.need,300);w.addSpacer(16);
    const box=w.addStack();box.layoutVertically();box.size=new Size(0,104);next(box,feed);
    w.addSpacer(16);list(w,feed,5);w.addSpacer();
  }
  return w;
}
let feed=null,problem='Start dit script in Scriptable en vul je adres in.';
const base=await address();
if(base)try{feed=await load(base);}catch(e){problem=e.message;}
const result=build(feed,problem,base);
if(config.runsInWidget)Script.setWidget(result);
else await result.presentMedium();
Script.complete();
