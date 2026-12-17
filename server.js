const express=require('express'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const DIR=process.env.DATA_DIR||path.join(__dirname,'data'),F=path.join(DIR,'db.json');
fs.mkdirSync(DIR,{recursive:true});
let db={users:{},sessions:{},levels:[],upcoming:[],subs:[],wrs:[],rules:[],lists:[],socials:[],history:[],rate:{},
 settings:{colors:{bg:'#14151a',a:'#3b82f6',b:'#8b5cf6',t:'#ffffff'},font:'Inter',transitions:true}};
try{db=Object.assign(db,JSON.parse(fs.readFileSync(F,'utf8')))}catch(e){}
let tm;const save=()=>{clearTimeout(tm);tm=setTimeout(()=>{fs.writeFileSync(F+'.tmp',JSON.stringify(db));fs.renameSync(F+'.tmp',F)},300)};
const uid=()=>crypto.randomBytes(6).toString('hex'),hash=(p,s)=>crypto.scryptSync(p,s,32).toString('hex');
const s=(v,n=200)=>String(v==null?'':v).trim().slice(0,n),E=(res,m)=>res.status(400).json({error:m});
const pub=u=>({username:u.username,display:u.display,pfp:u.pfp,role:u.role,private:u.private});
const me=u=>({...pub(u),bio:u.bio,prefs:u.prefs});
const commit=()=>{db.levels.forEach((l,i)=>l.placement=i+1);db.history.push({t:Date.now(),levels:JSON.parse(JSON.stringify(db.levels))});if(db.history.length>300)db.history.shift();save()};
const app=express();app.use(express.json({limit:'1mb'}));app.use(express.static(path.join(__dirname,'public')));
app.use('/api',(req,res,next)=>{const u=db.users[db.sessions[(req.headers.authorization||'').slice(7)]];if(u&&!u.banned)req.u=u;next()});
const need=r=>(req,res,next)=>{const u=req.u;if(!u)return res.status(401).json({error:'Log in first'});
 if((r==='mod'&&!['mod','owner'].includes(u.role))||(r==='owner'&&u.role!=='owner'))return res.status(403).json({error:'No permission'});next()};
const login=(un,res)=>{const t=uid()+uid()+uid();db.sessions[t]=un;save();res.json({token:t})};
const limit=u=>{const n=Date.now(),r=(db.rate[u.username]||[]).filter(t=>n-t<1500000);db.rate[u.username]=r;if(r.length>=2)return false;r.push(n);save();return true};
const wrFix=v=>{v=s(v,20).replace(',','.');if(!v||/^(n\/?a|na)$/i.test(v))return'N/A';if(/^(none|no|nobody|-)$/i.test(v))return'none';const m=v.match(/^(\d+(?:\.\d+)?|\.\d+)\s*%?$/);if(m){const n=parseFloat(m[1]);if(n>=0.01&&n<=100)return n+'%'}return v};
const noWR=w=>w==='N/A'||w==='none';
const lvl=b=>{const wr=wrFix(b.wr),o={name:s(b.name,60),gdid:s(b.gdid,20),creators:s(b.creators,100),tps:s(b.tps,20),wr,wrHolder:noWR(wr)?'':s(b.wrHolder,30),version:s(b.version,10),video:s(b.video,300),extra:s(b.extra,500)};
 return o.name?o:'Give the level a name (that is the only required box)'};

app.get('/api/state',(req,res)=>{let lv=db.levels;if(req.query.at){const h=db.history.filter(x=>x.t<=+req.query.at).pop();lv=h?h.levels:[]}
 const o={settings:db.settings,rules:db.rules,levels:lv,mods:Object.values(db.users).filter(u=>u.role!=='user'&&!u.banned).map(pub)};
 if(req.u){o.lists=db.lists;o.socials=db.socials;o.me=me(req.u)}res.json(o)});
app.post('/api/register',(req,res)=>{const b=req.body,un=s(b.username,20).toLowerCase(),dn=s(b.display,30),pw=s(b.password,100);
 if(!/^[a-z0-9_]{3,20}$/.test(un))return E(res,'Username: 3-20 letters, numbers or _');
 if(!dn||pw.length<6)return E(res,'Need a display name and a 6+ character password');
 if(db.users[un])return E(res,'Username taken');
 const salt=uid();db.users[un]={username:un,display:dn,salt,pass:hash(pw,salt),pfp:s(b.pfp,300000),bio:'',private:false,prefs:{},role:un==='hcv'?'owner':'user'};login(un,res)});
app.post('/api/login',(req,res)=>{const u=db.users[s(req.body.username).toLowerCase()];
 if(!u||u.pass!==hash(s(req.body.password,100),u.salt))return E(res,'Wrong username or password');if(u.banned)return E(res,'This account is banned');login(u.username,res)});
app.put('/api/me',need(),(req,res)=>{const u=req.u,b=req.body;if(b.display!=null)u.display=s(b.display,30)||u.display;if(b.bio!=null)u.bio=s(b.bio,300);
 if(b.pfp)u.pfp=s(b.pfp,300000);if(b.private!=null)u.private=!!b.private;if(b.prefs)u.prefs=Object.assign(u.prefs,b.prefs);save();res.json(me(u))});
app.get('/api/users',need(),(req,res)=>{const q=s(req.query.q).toLowerCase();
 res.json(Object.values(db.users).filter(u=>!u.banned&&q&&(u.username.includes(q)||u.display.toLowerCase().includes(q))).slice(0,10).map(u=>({username:u.username,display:u.display,pfp:u.pfp,private:u.private&&u.username!==req.u.username})))});
app.get('/api/user/:n',need(),(req,res)=>{const u=db.users[req.params.n];if(!u||u.banned)return res.status(404).json({error:'Account not found'});
 if(u.private&&u.username!==req.u.username)return E(res,'This account is private');
 res.json({...pub(u),bio:u.bio,wrs:db.levels.filter(l=>l.wrBy===u.username).map(l=>({name:l.name,wr:l.wr})),subs:db.levels.filter(l=>l.submittedBy===u.username).map(l=>l.name)})});

app.post('/api/submit',need(),(req,res)=>{const b=req.body,o=lvl(b);if(typeof o==='string')return E(res,o);
 const why=s(b.why,500);
 if(!limit(req.u))return E(res,'You can submit twice every 25 minutes');db.subs.push({id:uid(),...o,est:s(b.est,5),why,by:req.u.username});save();res.json({ok:1})});
app.post('/api/wrsubmit',need(),(req,res)=>{const b=req.body,lv=db.levels.find(l=>l.id===b.levelId),p=wrFix(b.percent);
 if(!lv||noWR(p)||!s(b.video))return E(res,'Pick a level, enter the percent you got, and add a video link');if(!limit(req.u))return E(res,'You can submit twice every 25 minutes');
 db.wrs.push({id:uid(),levelId:lv.id,name:lv.name,percent:p,video:s(b.video,300),holder:s(b.holder,30)||req.u.display,by:req.u.username});save();res.json({ok:1})});

app.get('/api/mod',need('mod'),(req,res)=>res.json({subs:db.subs,upcoming:db.upcoming,wrs:db.wrs}));
app.post('/api/mod/sub/:id/:act',need('mod'),(req,res)=>{const i=db.subs.findIndex(x=>x.id===req.params.id);if(i<0)return E(res,'Already handled');
 const[x]=db.subs.splice(i,1);if(req.params.act==='approve')db.upcoming.push(x);save();res.json({ok:1})});
app.delete('/api/mod/up/:id',need('mod'),(req,res)=>{db.upcoming=db.upcoming.filter(x=>x.id!==req.params.id);save();res.json({ok:1})});
app.post('/api/mod/wr/:id/:act',need('mod'),(req,res)=>{const i=db.wrs.findIndex(x=>x.id===req.params.id);if(i<0)return E(res,'Already handled');
 const[x]=db.wrs.splice(i,1),l=db.levels.find(l=>l.id===x.levelId);
 if(req.params.act==='approve'&&l){Object.assign(l,{wr:x.percent,wrHolder:x.holder,wrVideo:x.video,wrBy:x.by});commit()}else save();res.json({ok:1})});
app.post('/api/mod/level',need('mod'),(req,res)=>{const b=req.body,o=lvl(b);if(typeof o==='string')return E(res,o);
 o.origPlacement=s(b.origPlacement,6);o.submittedBy=s(b.submittedBy,20);
 let l=db.levels.find(x=>x.id===b.id);
 if(l){db.levels.splice(db.levels.indexOf(l),1);if(o.wr!==l.wr||o.wrHolder!==l.wrHolder){l.wrVideo='';l.wrBy=''}Object.assign(l,o)}else l={id:uid(),...o,wrBy:'',wrVideo:''};
 if(noWR(l.wr)){l.wrVideo='';l.wrBy=''}
 const p=Math.max(1,Math.min(db.levels.length+1,parseInt(b.placement)||db.levels.length+1));db.levels.splice(p-1,0,l);commit();res.json({ok:1})});
app.put('/api/mod/order',need('mod'),(req,res)=>{const ids=req.body.ids||[];const m=Object.fromEntries(db.levels.map(l=>[l.id,l]));
 if(ids.length!==db.levels.length||ids.some(i=>!m[i]))return E(res,'Out of date, refresh');db.levels=ids.map(i=>m[i]);commit();res.json({ok:1})});
app.delete('/api/mod/level/:id',need('mod'),(req,res)=>{db.levels=db.levels.filter(l=>l.id!==req.params.id);commit();res.json({ok:1})});

app.get('/api/owner/users',need('owner'),(req,res)=>res.json(Object.values(db.users).map(u=>({username:u.username,display:u.display,role:u.role,banned:!!u.banned}))));
app.post('/api/owner/user/:n/:act',need('owner'),(req,res)=>{const u=db.users[req.params.n],a=req.params.act;if(!u||u.role==='owner')return E(res,'Invalid user');
 if(a==='promote'&&!u.banned)u.role='mod';if(a==='demote')u.role='user';if(a==='ban'){u.banned=true;u.role='user'}if(a==='unban')u.banned=false;save();res.json({ok:1})});
const K=['rules','lists','socials'];
app.post('/api/owner/c/:k',need('owner'),(req,res)=>{const k=req.params.k,b=req.body;if(!K.includes(k))return E(res,'Bad type');if(!s(b.title)&&!s(b.text))return E(res,'Type something first');
 db[k].push({id:uid(),title:s(b.title,80),text:s(b.text,600),url:s(b.url,300),img:s(b.img,400000)});save();res.json({ok:1})});
app.delete('/api/owner/c/:k/:id',need('owner'),(req,res)=>{const k=req.params.k;if(!K.includes(k))return E(res,'Bad type');db[k]=db[k].filter(x=>x.id!==req.params.id);save();res.json({ok:1})});
app.put('/api/owner/c/:k/:id',need('owner'),(req,res)=>{const k=req.params.k;if(!K.includes(k))return E(res,'Bad type');const x=db[k].find(i=>i.id===req.params.id),b=req.body;if(!x)return E(res,'Not found');
 if(!s(b.title)&&!s(b.text))return E(res,'Type something first');for(const f of['title','text','url'])if(b[f]!=null)x[f]=s(b[f],f==='text'?600:f==='url'?300:80);if(b.img)x.img=s(b.img,400000);save();res.json({ok:1})});
app.post('/api/owner/c/:k/:id/move/:d',need('owner'),(req,res)=>{const k=req.params.k;if(!K.includes(k))return E(res,'Bad type');const L=db[k],i=L.findIndex(x=>x.id===req.params.id),j=i+(+req.params.d>0?1:-1);
 if(i<0||j<0||j>=L.length)return res.json({ok:1});[L[i],L[j]]=[L[j],L[i]];save();res.json({ok:1})});
app.put('/api/owner/settings',need('owner'),(req,res)=>{const b=req.body,hex=/^#[0-9a-f]{6}$/i;const c=b.colors||{};
 for(const k of['bg','a','b','t'])if(hex.test(c[k]))db.settings.colors[k]=c[k];if(b.font)db.settings.font=s(b.font,40);if(b.transitions!=null)db.settings.transitions=!!b.transitions;save();res.json({ok:1})});

app.listen(process.env.PORT||3000,()=>console.log('Evil Levels List running'));
