(function(){
const v=vendetta, storage=v.plugin.storage, patches=[];
const find=n=>v.metro.findByStoreName(n);
const guilds=find("GuildStore"), channels=find("ChannelStore"), selected=find("SelectedGuildStore");
const cache=new WeakMap();
const clone=(obj,edit)=>{if(!obj||!edit||typeof obj!=="object")return obj;const key=JSON.stringify(edit),old=cache.get(obj);if(old?.key===key)return old.value;const value=Object.assign(Object.create(Object.getPrototypeOf(obj)),obj,edit);cache.set(obj,{key,value});return value;};
function refresh(){for(const st of [guilds,channels,roles,members,messages,counts])try{st?.emitChange?.();}catch(e){}}
let active=false;
function openInline(gid,kind,target,field,title,channelId){
if(!active||!storage.editMode)return;
const R=v.metro.common.React,N=v.metro.common.ReactNative,alerts=v.ui?.alerts;
if(!alerts?.showConfirmationAlert)return;
const bucket=({guild:"guilds",channel:"channels",member:"members",role:"roles",message:"messages"})[kind];if(!bucket)return;
if(kind==="message"&&(!channelId||channels?.getChannel?.(channelId)?.guild_id!==gid||!messages?.getMessage?.(channelId,target)))return;
const current=kind==="message"?storage.messages?.[gid]?.[channelId]?.[target]:kind==="guild"?storage.guilds?.[gid]:storage[bucket]?.[gid]?.[target];
let value=field==="color"&&typeof current?.color==="number"?current.color.toString(16).padStart(6,"0"):String(current?.[field]??"");
alerts.showConfirmationAlert({title,content:R.createElement(N.TextInput,{defaultValue:value,multiline:kind==="message",placeholder:"Оригінальне значення",placeholderTextColor:"#888",onChangeText:x=>value=x,style:{color:"#ddd",padding:12}}),confirmText:"Зберегти",cancelText:"Скасувати",onConfirm:()=>{
if(!active||!storage.editMode)return;
const edit={...current};const raw=kind==="message"?value:value.trim();
if(!raw)delete edit[field];else if(["memberCount","onlineCount","premiumSubscriberCount","premiumTier","position"].includes(field)){const n=Number(raw);if(!/^\d+$/.test(raw)||!Number.isSafeInteger(n)||(field==="premiumTier"&&n>3))return N.Alert.alert("Некоректне число");edit[field]=n;}else if(field==="color"){if(!/^#?[0-9a-f]{6}$/i.test(raw))return N.Alert.alert("Введіть HEX колір");edit[field]=parseInt(raw.replace("#",""),16);}else if(["iconUrl","bannerUrl"].includes(field)){if(!/^https:\/\//i.test(raw))return N.Alert.alert("Потрібне HTTPS-посилання");edit[field]=raw;}else edit[field]=raw;
if(edit.onlineCount!=null&&edit.memberCount!=null&&edit.onlineCount>edit.memberCount)return N.Alert.alert("Онлайн не може перевищувати кількість учасників");
if(kind==="message")storage.messages={...storage.messages,[gid]:{...storage.messages?.[gid],[channelId]:{...storage.messages?.[gid]?.[channelId],[target]:edit}}};else if(kind==="guild")storage[bucket]={...storage[bucket],[gid]:edit};else storage[bucket]={...storage[bucket],[gid]:{...storage[bucket]?.[gid],[target]:edit}};refresh();
}});
}
function installInline(){
const R=v.metro.common.React,N=v.metro.common.ReactNative;
const sheets=v.metro.findByProps("openLazy","hideActionSheet");
if(!sheets?.openLazy)return;
patches.push(v.patcher.before("openLazy",sheets,args=>{
if(!storage.editMode)return;
const props=args[2]||{},key=String(args[1]||"").toLowerCase();
const c=props.channel||channels?.getChannel?.(props.channelId||props.message?.channel_id||props.message?.channelId);
const gid=props.guild?.id||props.guildId||c?.guild_id;const uid=props.user?.id||props.userId;const rid=props.role?.id||props.roleId;const mid=props.message?.id||props.messageId;
if(!gid||!guilds?.getGuild?.(gid)||!(/guild|channel|member|user|role|message/.test(key))||/settings|permission|delete|invite|report/.test(key))return;
const original=args[0];
if(!original||typeof original.then!=="function")return;
args[0]=Promise.resolve(original).then(mod=>{
const Component=mod?.default;if(!Component)return mod;
return {...mod,default:function LocalEditorSheet(p){
const kind=mid&&c&&/message/.test(key)?"message":rid&&/role/.test(key)?"role":uid&&/member|user/.test(key)?"member":c?"channel":"guild",target=kind==="message"?mid:kind==="role"?rid:kind==="member"?uid:c?.id||gid;
const fields=kind==="message"?[["content","Текст повідомлення (локально)"]]:kind==="role"?[["name","Назва ролі"],["color","Колір ролі (HEX)"]]:kind==="member"?[["nick","Нікнейм учасника"]]:c?[["name","Назва каналу"],["topic","Опис каналу"],["position","Позиція"]]:[["name","Назва сервера"],["description","Опис"],["memberCount","Учасники"],["onlineCount","Онлайн"],["premiumSubscriberCount","Бусти"],["premiumTier","Рівень бустів"],["icon","Хеш аватарки"],["banner","Хеш банера"],["iconUrl","HTTPS URL аватарки"],["bannerUrl","HTTPS URL банера"]];
return R.createElement(R.Fragment,null,R.createElement(Component,p),active&&storage.editMode?R.createElement(N.View,{style:{padding:12,backgroundColor:"#303136"}},R.createElement(N.Text,{style:{color:"#bbb"}},"ServerEditor • локальний перегляд"),...fields.map(([field,title])=>R.createElement(N.Pressable,{key:field,style:{padding:10},onPress:()=>{sheets.hideActionSheet?.();setTimeout(()=>openInline(gid,kind,target,field,title,c?.id),350);}},R.createElement(N.Text,{style:{color:"#aab4ff"}},"✎ "+title)))):null);
}};
});
}));
}

// Optional inline controls: only patch explicitly identified component exports.
function installPencils(){
const R=v.metro.common.React,N=v.metro.common.ReactNative;
const seen=new WeakSet();
function decorate(type,props,result){
if(!active||!storage.editMode||!R.isValidElement(result)||!props)return result;
const c=props.channel||channels?.getChannel?.(props.channelId||props.message?.channel_id);
const g=props.guild||guilds?.getGuild?.(props.guildId);
const name=String(type?.displayName||type?.name||"");
let kind,target,gid,field;
if(c?.id&&c.guild_id&&/channel|category|thread/i.test(name)){kind="channel";target=c.id;gid=c.guild_id;field="name";}
else if(g?.id&&/guild.*header|server.*header/i.test(name)){kind="guild";target=gid=g.id;field="name";}
else if(props.user?.id&&props.guildId&&/member/i.test(name)){kind="member";target=props.user.id;gid=props.guildId;field="nick";}
else return result;
if(seen.has(result))return result;
const out=R.createElement(N.View,{style:{flexDirection:"row",alignItems:"center"}},R.createElement(N.View,{style:{flex:1,minWidth:0}},result),R.createElement(N.Pressable,{accessibilityLabel:"Локально редагувати",onPress:()=>openInline(gid,kind,target,field,"Локальне редагування"),style:{paddingHorizontal:10,paddingVertical:6}},R.createElement(N.Text,{style:{color:"#aab4ff",fontSize:17}},"✎")));
seen.add(out);return out;
}
for(const name of ["GuildHeader","GuildChannelListHeader","GuildChannelHeader","ServerHeader","ChannelListItem","ChannelItem","GuildChannelListItem","ChannelRow","CategoryRow","ThreadRow","MemberListItem","GuildMemberListItem"]){
try{const mod=v.metro.findByName?.(name,false);if(!mod)continue;for(const key of Object.keys(mod)){const fn=mod[key];if(typeof fn==="function"&&(key==="default"||key===name||fn.name===name))patches.push(v.patcher.after(key,mod,(args,result)=>decorate(fn,args[0],result)));else if(fn&&typeof fn.type==="function"&&fn.type.name===name)patches.push(v.patcher.after("type",fn,(args,result)=>decorate({name},args[0],result)));}}catch(e){}
}
const wrappers=new WeakMap();
function wrap(type){if(typeof type!=="function"||type.prototype?.isReactComponent)return type;const name=String(type.displayName||type.name||"");if(!/guild.*header|server.*header|channel.*(?:item|row)|category.*(?:item|row)|thread.*(?:item|row)|member.*(?:item|row)/i.test(name))return type;if(!wrappers.has(type)){const W=function ServerEditorRow(p){return decorate(type,p,R.createElement(type,p));};wrappers.set(type,W);}return wrappers.get(type);}
for(const [mod,keys] of [[R,["createElement"]],[v.metro.findByProps?.("jsx","jsxs"),["jsx","jsxs"]]])if(mod)for(const key of keys)try{if(typeof mod[key]==="function")patches.push(v.patcher.before(key,mod,args=>{if(active&&storage.editMode)args[0]=wrap(args[0]);}));}catch(e){}
}
function installLocalWorkspace(){
const R=v.metro.common.React,N=v.metro.common.ReactNative,h=R.createElement;
const sheets=v.metro.findByProps("openLazy","hideActionSheet");
if(!sheets?.openLazy)return;
let initialGuild="";
function Workspace(){
const [gid,G]=R.useState(initialGuild),[cid,C]=R.useState(""),[author,A]=R.useState(""),[draft,D]=R.useState(""),[rev,B]=R.useState(0);
const servers=storage.sandboxServers||{},cs=storage.sandbox?.[gid]||[],us=storage.sandboxMembers?.[gid]||[];
const button=(t,fn)=>h(N.Pressable,{key:t,onPress:fn,style:{padding:10}},h(N.Text,{style:{color:"#aab4ff"}},t));
const label=t=>h(N.Text,{style:{color:"#ddd",padding:6}},t);
return h(N.ScrollView,{style:{maxHeight:500,backgroundColor:"#242529"},keyboardShouldPersistTaps:"handled"},label("ServerEditor • локальні сервери"),...Object.entries(servers).map(([id,g])=>button((gid===id?"✓ ":"")+g.name,()=>{G(id);C("");A("");})),gid? h(N.View,null,label("Учасники: "+(servers[gid]?.memberCount??us.length)+" • Онлайн: "+(servers[gid]?.onlineCount??us.filter(u=>u.status==="online").length)),label("Ролі"),...(servers[gid]?.localRoles||[]).map(r=>h(N.Text,{key:r.id,style:{color:/^#[0-9a-f]{6}$/i.test(r.color)?r.color:"#ddd",padding:6}},r.name)),label("Канали"),...cs.map(c=>c.type==="category"?label(c.name):button((c.type==="voice"?"🔊 ":"# ")+c.name,()=>C(c.id))),label("Учасники"),...us.map(u=>button((author===u.id?"✓ ":"")+u.name+(u.bot?" [BOT]":"")+" • "+u.status,()=>A(u.id))),cid&&cs.find(c=>c.id===cid)?.type==="voice"?h(N.View,null,label("У голосовому каналі"),...us.filter(u=>u.voice===cid).map(u=>label(u.name)),...us.map(u=>button((u.voice===cid?"Від'єднати ":"Приєднати ")+u.name,()=>{storage.sandboxMembers={...storage.sandboxMembers,[gid]:us.map(x=>x.id===u.id?{...x,voice:x.voice===cid?null:cid}:x)};B(x=>x+1);}))):cid&&["text","thread"].includes(cs.find(c=>c.id===cid)?.type)?h(N.View,null,...(storage.sandboxChat?.[gid]?.[cid]||[]).map(m=>label(m.author+": "+m.text)),h(N.TextInput,{value:draft,onChangeText:D,placeholder:"Локальне повідомлення",placeholderTextColor:"#888",style:{color:"#fff",padding:10}}),button("Надіслати локально",()=>{const u=us.find(x=>x.id===author);if(!u||!draft.trim())return;const a=storage.sandboxChat?.[gid]||{};storage.sandboxChat={...storage.sandboxChat,[gid]:{...a,[cid]:[...(a[cid]||[]),{id:"local-msg-"+Date.now(),author:u.name,text:draft.trim(),time:Date.now()}]}};D("");B(x=>x+1);})):null):null);
}
// Add a local-only launcher to compatible server-list components.
for(const name of ["GuildList","GuildsList","GuildNavigation","ServerList"]){
try{
const mod=v.metro.findByName?.(name,false);
if(!mod||typeof mod.default!=="function")continue;
patches.push(v.patcher.after("default",mod,(_,result)=>{
if(!active||!R.isValidElement(result)||!Object.keys(storage.sandboxServers||{}).length)return result;
return h(R.Fragment,null,result,h(N.View,{style:{alignItems:"center",paddingVertical:4}},...Object.entries(storage.sandboxServers||{}).map(([id,g])=>h(N.Pressable,{key:id,accessibilityLabel:"Локальний сервер "+g.name,onPress:()=>{initialGuild=id;sheets.openLazy(Promise.resolve({default:Workspace}),"servereditor-local-workspace",{});},style:{width:44,height:44,borderRadius:16,backgroundColor:"#42466b",marginVertical:4,alignItems:"center",justifyContent:"center",overflow:"hidden"}},validImage(g.iconUrl)?h(N.Image,{source:{uri:g.iconUrl},style:{width:44,height:44}}):h(N.Text,{style:{color:"#fff",fontWeight:"bold"}},String(g.name||"?").slice(0,2).toUpperCase())))));
}));
}catch(e){v.logger?.warn?.("Local sidebar unavailable: "+name,e);}
}
patches.push(v.patcher.before("openLazy",sheets,args=>{
if(!active||!Object.keys(storage.sandboxServers||{}).length)return;
const key=String(args[1]||"").toLowerCase(),original=args[0];
if(key==="servereditor-local-workspace"||!/guild|server/.test(key)||/delete|report|permission|invite|settings/.test(key)||!original||typeof original.then!=="function")return;
args[0]=Promise.resolve(original).then(mod=>{const Component=mod?.default;if(!Component)return mod;return {...mod,default:function LocalWorkspaceSheet(p){const [open,S]=R.useState(false);return h(R.Fragment,null,h(Component,p),h(N.Pressable,{onPress:()=>S(x=>!x),style:{padding:12}},h(N.Text,{style:{color:"#aab4ff"}},"Локальні сервери")),open?h(Workspace):null);}};});
}));
}
const validImage=x=>typeof x==="string"&&(/^https:\/\//i.test(x)||/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(x)&&x.length<2000000);
function chooseImage(field,done){
const N=v.metro.common.ReactNative;
const picker=N.NativeModules?.ImagePickerManager||N.TurboModuleRegistry?.get?.("ImagePickerManager");
if(typeof picker?.launchImageLibrary!=="function")return N.Alert.alert("Галерея недоступна","Скористайтеся HTTPS-посиланням.");
try{picker.launchImageLibrary({mediaType:"photo",videoQuality:"high",quality:0.75,maxWidth:field==="bannerUrl"?960:384,maxHeight:field==="bannerUrl"?540:384,includeBase64:true,cameraType:"back",selectionLimit:1,saveToPhotos:false,durationLimit:0,includeExtra:false,presentationStyle:"pageSheet"},res=>{
if(!active||res?.didCancel)return;
const a=res?.assets?.[0],url=a?.base64?"data:"+(a.type||"image/jpeg")+";base64,"+a.base64:"";
if(!validImage(url))return N.Alert.alert("Не вдалося прочитати зображення","Виберіть JPEG, PNG або WebP меншого розміру.");
done(url);
});}catch(e){N.Alert.alert("Не вдалося відкрити галерею",String(e));}
}
function installImages(){
const R=v.metro.common.React;

for(const [method,field] of [["getGuildIconURL","iconUrl"],["getGuildBannerURL","bannerUrl"]]){
const mod=v.metro.findByProps(method);if(typeof mod?.[method]!=="function")continue;
patches.push(v.patcher.after(method,mod,(args,result)=>{
const p=args[0],id=typeof p==="object"?(p?.guildId||p?.id||p?.guild?.id):p;
const url=storage.guilds?.[id]?.[field];
return active&&validImage(url)?url:result;
}));
}
}
function exportServerCode(id){
const g=storage.sandboxServers?.[id];if(!g)throw Error("Виберіть вигаданий сервер");
const {localRoles,...server}=g;
return JSON.stringify({server,channels:storage.sandbox?.[id]||[],members:storage.sandboxMembers?.[id]||[],roles:localRoles||[],messages:Object.entries(storage.sandboxChat?.[id]||{}).flatMap(([channelId,list])=>list.map(m=>({...m,channelId})))},null,2);
}
function applyServerCode(gid,raw){
const data=JSON.parse(raw);
if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Потрібен JSON-об'єкт");
const g=data.server||data.guild||data;
const edit={...(storage.sandboxServers?.[gid]||storage.guilds?.[gid])};
for(const k of ["name","description","icon","banner","iconUrl","bannerUrl"])if(k in g){if(typeof g[k]!=="string"||g[k].length>2000000)throw Error("Некоректне поле: "+k);if(k.endsWith("Url")&&g[k]&&!validImage(g[k]))throw Error("Некоректне зображення");edit[k]=g[k];}
for(const k of ["memberCount","onlineCount","premiumSubscriberCount","premiumTier","channelCount","threadCount","roleCount","voiceCount"])if(k in g){const n=g[k];if(!Number.isSafeInteger(n)||n<0||n>10000000||k==="premiumTier"&&n>3)throw Error("Некоректне число: "+k);edit[k]=n;}
if(edit.onlineCount!=null&&edit.memberCount!=null&&edit.onlineCount>edit.memberCount)throw Error("Онлайн перевищує кількість учасників");
const local=!!storage.sandboxServers?.[gid];
if(!local&&!guilds?.getGuild?.(gid))throw Error("Виберіть сервер");
const updates={};
if(local){
const make=(prefix,n)=>prefix+"-"+Date.now()+"-"+n;
if(Array.isArray(data.channels)){if(data.channels.length>500)throw Error("Максимум 500 каналів");updates.sandbox=data.channels.map((c,i)=>{if(!c||typeof c.name!=="string"||!["text","voice","category","thread"].includes(c.type||"text"))throw Error("Некоректний канал");return {id:String(c.id||make("local-channel",i)),name:c.name.slice(0,100),type:c.type||"text",topic:String(c.topic||""),permissions:Array.isArray(c.permissions)?c.permissions:[],parent:c.parent?String(c.parent):null};});}
else if(Number.isInteger(g.channelCount)||Number.isInteger(g.threadCount)||Number.isInteger(g.voiceCount)){const n=g.channelCount||0,t=g.threadCount||0,w=g.voiceCount||0;if(n+t+w>500)throw Error("Максимум 500 локальних каналів");updates.sandbox=[...Array.from({length:n},(_,i)=>({id:make("local-text",i),name:"чат-"+(i+1),type:"text"})),...Array.from({length:t},(_,i)=>({id:make("local-thread",i),name:"гілка-"+(i+1),type:"thread"})),...Array.from({length:w},(_,i)=>({id:make("local-voice",i),name:"Голосовий "+(i+1),type:"voice"}))];}
if(Array.isArray(data.members)){if(data.members.length>2000)throw Error("Максимум 2000 учасників");updates.sandboxMembers=data.members.map((u,i)=>{if(!u||typeof u.name!=="string")throw Error("Некоректний учасник");return {id:String(u.id||make("local-user",i)),name:u.name.slice(0,100),bot:!!u.bot,status:["online","offline","idle","dnd"].includes(u.status)?u.status:"offline",voice:u.voice||null};});}
else if(Number.isInteger(g.memberCount)){const n=Math.min(g.memberCount,2000),online=Math.min(g.onlineCount||0,n);updates.sandboxMembers=Array.from({length:n},(_,i)=>({id:make("local-user",i),name:"Учасник "+(i+1),bot:false,status:i<online?"online":"offline",voice:null}));}
for(const [k,list] of Object.entries(updates)){if(new Set(list.map(x=>x.id)).size!==list.length)throw Error("Повторювані ID");}
if(data.roles!==undefined){if(!Array.isArray(data.roles)||data.roles.length>250)throw Error("Некоректні ролі");edit.localRoles=data.roles.map((r,i)=>{if(!r||typeof r.name!=="string")throw Error("Назва ролі обов'язкова");return {id:String(r.id||make("local-role",i)),name:r.name,color:String(r.color||"#aaaaaa"),permissions:r.permissions||[]};});}
const cc=updates.sandbox||storage.sandbox?.[gid]||[],uu=updates.sandboxMembers||storage.sandboxMembers?.[gid]||[];
if(Array.isArray(data.members))updates.sandboxMembers=uu.map((u,i)=>({...u,roles:Array.isArray(data.members[i].roles)?data.members[i].roles.map(String):[],avatarUrl:validImage(data.members[i].avatarUrl)?data.members[i].avatarUrl:null}));
let chat;
if(data.messages!==undefined){if(!Array.isArray(data.messages)||data.messages.length>10000)throw Error("Некоректні повідомлення");chat=Object.create(null);for(const [i,m] of data.messages.entries()){const c=cc.find(c=>c.id===String(m.channelId));if(!c||!["text","thread"].includes(c.type)||typeof m.text!=="string")throw Error("Некоректне повідомлення "+(i+1));const author=uu.find(u=>u.id===String(m.authorId))?.name||m.author;if(typeof author!=="string")throw Error("Невідомий автор");(chat[c.id]||=[]).push({id:String(m.id||make("local-msg",i)),author,text:m.text.slice(0,4000),time:Number.isFinite(m.time)?m.time:Date.now()});}}
storage.sandboxServers={...storage.sandboxServers,[gid]:{...storage.sandboxServers[gid],...edit}};
if(chat)storage.sandboxChat={...storage.sandboxChat,[gid]:chat};
for(const [k,list] of Object.entries(updates))storage[k]={...storage[k],[gid]:list};
}else storage.guilds={...storage.guilds,[gid]:edit};
refresh();
}
const guild=g=>{const edit=storage.guilds?.[g?.id];if(!edit)return g;const {iconUrl,bannerUrl,...rest}=edit;return clone(g,rest);};
const counts=find("GuildMemberCountStore");
const roles=find("GuildRoleStore")||guilds;
const members=find("GuildMemberStore");
const messages=find("MessageStore");
const role=(r,id)=>clone(r,storage.roles?.[id]?.[r?.id]);
const channel=c=>clone(c,storage.channels?.[c?.guild_id]?.[c?.id]);
function hook(store,key,fn){if(typeof store?.[key]==="function") patches.push(v.patcher.after(key,store,(_,r)=>fn(r)));}
function map(r,fn){if(!r||typeof r!=="object")return r;return Array.isArray(r)?r.map(fn):Object.fromEntries(Object.entries(r).map(([k,x])=>[k,fn(x)]));}
return {
onLoad(){active=true;try{installLocalWorkspace();}catch(e){v.logger?.warn?.('Local workspace unavailable',e);}try{installImages();}catch(e){}try{installPencils();}catch(e){}if(typeof counts?.getMemberCount==="function")patches.push(v.patcher.after("getMemberCount",counts,(args,r)=>storage.guilds?.[args[0]]?.memberCount??r));if(typeof counts?.getOnlineCount==="function")patches.push(v.patcher.after("getOnlineCount",counts,(args,r)=>storage.guilds?.[args[0]]?.onlineCount??r));if(typeof messages?.getMessage==="function")patches.push(v.patcher.after("getMessage",messages,(args,r)=>{const c=channels?.getChannel?.(args[0]);return c?.guild_id?clone(r,storage.messages?.[c.guild_id]?.[args[0]]?.[args[1]]):r;}));if(typeof members?.getMember==="function")patches.push(v.patcher.after("getMember",members,(args,r)=>clone(r,storage.members?.[args[0]]?.[args[1]])));hook(guilds,"getGuild",guild);hook(guilds,"getGuilds",r=>map(r,guild));hook(channels,"getChannel",channel);hook(channels,"getMutableGuildChannelsForGuild",r=>map(r,channel));if(typeof roles?.getRoles==="function")patches.push(v.patcher.after("getRoles",roles,(args,r)=>map(r,x=>role(x,args[0]))));},
onUnload(){active=false;while(patches.length){try{patches.pop()();}catch(e){}}refresh(); },
settings(){
const R=v.metro.common.React,N=v.metro.common.ReactNative,h=R.createElement;
const [id,setId]=R.useState(selected?.getGuildId?.()||"");
const [cid,setCid]=R.useState("");
const [draft,setDraft]=R.useState({});const [serverCode,setServerCode]=R.useState("");const [backup,setBackup]=R.useState("");
const [cd,setCd]=R.useState({});
const [mode,setMode]=R.useState("guild");const [editing,setEditing]=R.useState(storage.editMode===true);
const [serverName,setServerName]=R.useState("");const [localChannel,setLocalChannel]=R.useState("");const [localAuthor,setLocalAuthor]=R.useState("");const [localText,setLocalText]=R.useState("");const [mockUser,setMockUser]=R.useState("");const [mockBot,setMockBot]=R.useState(false);const [mockName,setMockName]=R.useState("");const [mockType,setMockType]=R.useState("text");const [parent,setParent]=R.useState("");R.useEffect(()=>setParent(""),[id]);const [revision,bump]=R.useState(0);
const [mid,setMid]=R.useState("");const [msg,setMsg]=R.useState({});R.useEffect(()=>setMsg({...storage.messages?.[id]?.[cid]?.[mid]}),[id,cid,mid]);
const [uid,setUid]=R.useState("");const [md,setMd]=R.useState({});R.useEffect(()=>setMd({...storage.members?.[id]?.[uid]}),[id,uid]);
const [rid,setRid]=R.useState("");const [rd,setRd]=R.useState({});
R.useEffect(()=>setRd({...storage.roles?.[id]?.[rid]}),[id,rid]);
R.useEffect(()=>{setDraft({...storage.guilds?.[id]});setCid("");},[id]);
R.useEffect(()=>setCd({...storage.channels?.[id]?.[cid]}),[id,cid]);
const label=t=>h(N.Text,{style:{color:"#ddd",margin:8,fontSize:16}},t);
const field=(obj,set,k,title)=>h(N.View,{key:k},label(title),h(N.TextInput,{value:typeof obj[k]==="string"&&obj[k].startsWith("data:image/")?"":String(obj[k]??""),onChangeText:x=>set(p=>({...p,[k]:x})),placeholder:"Оригінальне значення",placeholderTextColor:"#888",style:{color:"#eee",borderWidth:1,borderColor:"#666",padding:10,margin:8}}));
const btn=(title,onPress,disabled=false)=>h(N.Pressable,{onPress,disabled,style:{marginVertical:4,padding:12,borderRadius:8,backgroundColor:disabled?"#35363b":"#45475a",opacity:disabled?0.5:1}},h(N.Text,{style:{color:"#eee",fontSize:15}},title));
const save=()=>{
if(!guilds?.getGuild?.(id))return N.Alert.alert("Виберіть дійсний сервер");
if(mode==="channel"&&channels?.getChannel?.(cid)?.guild_id!==id)return N.Alert.alert("Канал не належить цьому серверу");
if(mode==="role"&&!Object.values(roles?.getRoles?.(id)||{}).some(r=>r?.id===rid))return N.Alert.alert("Виберіть дійсну роль");
if(mode==="member"&&!members?.getMember?.(id,uid))return N.Alert.alert("Учасника немає в локальному кеші");
if(mode==="message"&&(channels?.getChannel?.(cid)?.guild_id!==id||!messages?.getMessage?.(cid,mid)))return N.Alert.alert("Повідомлення немає в кеші сервера");
const source=mode==="guild"?draft:mode==="role"?rd:mode==="member"?md:mode==="message"?msg:cd, edit={};
for(const [k,val] of Object.entries(source)){if(val==="")continue;if(k==="color"){if(typeof val==="number"&&Number.isInteger(val)&&val>=0&&val<=16777215){edit[k]=val;continue;}if(!/^#?[0-9a-f]{6}$/i.test(val))return N.Alert.alert("Введіть шестизначний HEX-колір");edit[k]=parseInt(val.replace("#",""),16);}else if(["memberCount","onlineCount","premiumSubscriberCount","premiumTier","position"].includes(k)){const n=Number(val);if(!Number.isSafeInteger(n)||n<0||(k==="premiumTier"&&n>3))return N.Alert.alert("Invalid number: "+k);edit[k]=n;}else if(["iconUrl","bannerUrl"].includes(k)){if(!validImage(val))return N.Alert.alert("Потрібне HTTPS-посилання");edit[k]=String(val);}else edit[k]=String(val);}
if(mode==="guild"&&edit.onlineCount!==undefined&&edit.memberCount!==undefined&&edit.onlineCount>edit.memberCount)return N.Alert.alert("Online count cannot exceed total members");
if(mode==="guild")storage.guilds={...storage.guilds,[id]:edit};
else if(mode==="message")storage.messages={...storage.messages,[id]:{...storage.messages?.[id],[cid]:{...storage.messages?.[id]?.[cid],[mid]:edit}}};
else if(mode==="member")storage.members={...storage.members,[id]:{...storage.members?.[id],[uid]:edit}};
else if(mode==="role")storage.roles={...storage.roles,[id]:{...storage.roles?.[id],[rid]:edit}};
else storage.channels={...storage.channels,[id]:{...storage.channels?.[id],[cid]:edit}};
refresh();N.Alert.alert("Збережено локально","Відкрийте сервер повторно або перезапустіть застосунок.");
};
const all=Object.values(guilds?.getGuilds?.()||{}).filter(g=>g?.id);
return h(N.ScrollView,{style:{padding:12}},label("ServerEditor Advanced • LOCAL PREVIEW"),btn(editing?"Режим редагування: УВІМКНЕНО":"Режим редагування: ВИМКНЕНО",()=>{storage.editMode=!editing;setEditing(!editing);refresh();}),btn("Очистити всі зміни",()=>N.Alert.alert("Очистити все?","Усі локальні зміни та вигадані сервери буде видалено.",[{text:"Скасувати"},{text:"Очистити",style:"destructive",onPress:()=>{for(const k of ["guilds","channels","roles","members","messages","sandbox","sandboxMembers","sandboxServers","sandboxChat"])storage[k]={};setDraft({});setCd({});setRd({});setMd({});setMsg({});bump(x=>x+1);refresh();}}])),label("Вибрати сервер"),...all.map(g=>btn((g.id===id?"✓ ":"")+g.name,()=>setId(g.id))),label("ID сервера"),h(N.TextInput,{value:id,onChangeText:setId,style:{color:"#eee",padding:10}}),btn("Налаштування сервера",()=>setMode("guild")),btn("Імпорт JSON-коду сервера",()=>setMode("serverCode")),btn("Налаштування каналів",()=>setMode("channel")),btn("Налаштування ролей",()=>setMode("role")),btn("Налаштування учасників",()=>setMode("member")),btn("Налаштування повідомлень",()=>setMode("message")),btn("Локальні канали",()=>setMode("sandbox")),btn("Локальні учасники",()=>setMode("sandboxMembers")),btn("Локальні сервери",()=>setMode("sandboxServers")),btn("Локальний чат",()=>setMode("sandboxChat")),
...(mode==="serverCode"?[label("JSON-код сервера"),h(N.TextInput,{value:serverCode,onChangeText:setServerCode,multiline:true,placeholder:JSON.stringify({name:"Мій сервер",memberCount:100,onlineCount:25,channelCount:10,threadCount:5,voiceCount:2},null,2),placeholderTextColor:"#888",style:{color:"#eee",padding:12,minHeight:180,borderWidth:1,borderColor:"#666"}}),btn("Експортувати вибраний сервер",()=>{try{const code=exportServerCode(id);setServerCode(code);if(N.Share?.share)N.Share.share({message:code});}catch(e){N.Alert.alert("Помилка",String(e.message||e));}}),btn("Імпортувати як новий сервер",()=>{const key="local-server-"+Date.now();try{storage.sandboxServers={...storage.sandboxServers,[key]:{name:"Новий сервер"}};applyServerCode(key,serverCode);setId(key);bump(x=>x+1);N.Alert.alert("Сервер імпортовано");}catch(e){const a={...storage.sandboxServers};delete a[key];storage.sandboxServers=a;N.Alert.alert("Помилка",String(e.message||e));}}),btn("Застосувати код",()=>N.Alert.alert("Застосувати локально?","Задані списки каналів та учасників вигаданого сервера буде замінено.",[{text:"Скасувати"},{text:"Застосувати",onPress:()=>{try{applyServerCode(id,serverCode);setDraft({...storage.guilds?.[id]});bump(x=>x+1);N.Alert.alert("Код застосовано");}catch(e){N.Alert.alert("Помилка",String(e.message||e));}}}]))]:mode==="backup"?[]:mode==="sandboxChat"?[label("Локальний вигаданий чат"),... (storage.sandbox?.[id]||[]).filter(c=>c.type==="text").map(c=>btn((localChannel===c.id?"✓ ":"# ")+c.name,()=>setLocalChannel(c.id))),...(storage.sandboxMembers?.[id]||[]).map(u=>btn((localAuthor===u.id?"✓ ":"")+u.name,()=>setLocalAuthor(u.id))),h(N.TextInput,{value:localText,onChangeText:setLocalText,placeholder:"Повідомлення",placeholderTextColor:"#888",style:{color:"#eee",padding:10}}),btn("Додати локальне повідомлення",()=>{const c=(storage.sandbox?.[id]||[]).find(x=>x.id===localChannel&&x.type==="text"),u=(storage.sandboxMembers?.[id]||[]).find(x=>x.id===localAuthor);if(!c||!u||!localText.trim())return N.Alert.alert("Виберіть текстовий канал та автора");const a=storage.sandboxChat?.[id]||{};storage.sandboxChat={...storage.sandboxChat,[id]:{...a,[c.id]:[...(a[c.id]||[]),{id:"local-msg-"+Date.now()+"-"+Math.random().toString(36).slice(2),author:u.name,text:localText.trim(),time:Date.now()}]}};setLocalText("");bump(x=>x+1);}),...(storage.sandboxChat?.[id]?.[localChannel]||[]).map(m=>h(N.View,{key:m.id},label(m.author+" • "+new Date(m.time).toLocaleString()),label(m.text),btn("Видалити повідомлення",()=>{const a=storage.sandboxChat?.[id]||{};storage.sandboxChat={...storage.sandboxChat,[id]:{...a,[localChannel]:(a[localChannel]||[]).filter(x=>x.id!==m.id)}};bump(x=>x+1);})))]:mode==="sandboxServers"?[label("Локальні вигадані сервери"),h(N.TextInput,{value:serverName,onChangeText:setServerName,placeholder:"Назва сервера",placeholderTextColor:"#888",style:{color:"#eee",padding:10}}),btn("Створити вигаданий сервер",()=>{if(!serverName.trim())return;const key="local-server-"+Date.now()+"-"+Math.random().toString(36).slice(2);storage.sandboxServers={...storage.sandboxServers,[key]:{name:serverName.trim()}};setId(key);setServerName("");bump(x=>x+1);}),...Object.entries(storage.sandboxServers||{}).map(([key,g])=>h(N.View,{key},label((id===key?"✓ ":"")+g.name),btn("Експорт повного сервера",()=>{setId(key);setServerCode(exportServerCode(key));setMode("serverCode");}),btn("Іконка з галереї",()=>chooseImage("iconUrl",url=>{if(!storage.sandboxServers?.[key])return;storage.sandboxServers={...storage.sandboxServers,[key]:{...storage.sandboxServers[key],iconUrl:url}};bump(x=>x+1);refresh();})),btn("Змінити іконку (HTTPS)",()=>{const alerts=v.ui?.alerts;if(!alerts?.showConfirmationAlert)return;let url=g.iconUrl||"";alerts.showConfirmationAlert({title:"Іконка локального сервера",content:h(N.TextInput,{defaultValue:url,onChangeText:x=>url=x,placeholder:"https://...",style:{color:"#ddd",padding:10}}),confirmText:"Зберегти",cancelText:"Скасувати",onConfirm:()=>{if(url&&!/^https:\/\//i.test(url))return N.Alert.alert("Потрібне HTTPS-посилання");storage.sandboxServers={...storage.sandboxServers,[key]:{...storage.sandboxServers[key],iconUrl:url}};bump(x=>x+1);refresh();}});}),btn("Відкрити канали",()=>{setId(key);setMode("sandbox");}),btn("Відкрити учасників",()=>{setId(key);setMode("sandboxMembers");}),btn("Відкрити чат",()=>{setId(key);setMode("sandboxChat");}),btn("Видалити вигаданий сервер",()=>{N.Alert.alert("Видалити локальний сервер?",g.name,[{text:"Скасувати"},{text:"Видалити",onPress:()=>{for(const k of ["sandboxServers","sandbox","sandboxMembers","sandboxChat"]){const a={...storage[k]};delete a[key];storage[k]=a;}if(id===key)setId("");bump(x=>x+1);}}]);})))]:mode==="sandboxMembers"?[label("Локальні вигадані учасники"),h(N.TextInput,{value:mockUser,onChangeText:setMockUser,placeholder:"Ім'я учасника",placeholderTextColor:"#888",style:{color:"#eee",padding:10}}),btn(mockBot?"Тип: бот":"Тип: користувач",()=>setMockBot(x=>!x)),btn("Додати вигаданого учасника",()=>{if(!id||!mockUser.trim())return;storage.sandboxMembers={...storage.sandboxMembers,[id]:[...(storage.sandboxMembers?.[id]||[]),{id:"local-user-"+Date.now()+"-"+Math.random().toString(36).slice(2),name:mockUser.trim(),bot:mockBot,status:"offline",voice:null}]};setMockUser("");bump(x=>x+1);}),...(storage.sandboxMembers?.[id]||[]).map(u=>{const change=edit=>{storage.sandboxMembers={...storage.sandboxMembers,[id]:(storage.sandboxMembers?.[id]||[]).map(x=>x.id===u.id?{...x,...edit}:x)};bump(x=>x+1);};return h(N.View,{key:u.id},label(u.name+(u.bot?" [BOT]":"")+" • "+u.status),btn("Змінити статус",()=>{const a=["offline","online","idle","dnd"];change({status:a[(a.indexOf(u.status)+1)%a.length]});}),label("Голосовий канал: "+((storage.sandbox?.[id]||[]).find(c=>c.id===u.voice)?.name||"Немає")),btn("Від'єднати",()=>change({voice:null})),...(storage.sandbox?.[id]||[]).filter(c=>c.type==="voice").map(c=>btn("Приєднатися: "+c.name,()=>change({voice:c.id}))),btn("Видалити учасника",()=>{storage.sandboxMembers={...storage.sandboxMembers,[id]:(storage.sandboxMembers?.[id]||[]).filter(x=>x.id!==u.id)};bump(x=>x+1);}));})]:mode==="sandbox"?[label("Локальні канали — не підключені до Discord"),h(N.TextInput,{value:mockName,onChangeText:setMockName,placeholder:"Назва каналу",placeholderTextColor:"#888",style:{color:"#eee",padding:10}}),btn("Тип: "+mockType,()=>setMockType(mockType==="text"?"voice":mockType==="voice"?"category":"text")),... (storage.sandbox?.[id]||[]).filter(c=>c.type==="category").map(c=>btn((parent===c.id?"✓ ":"")+c.name,()=>setParent(c.id))),btn("Без категорії",()=>setParent("")),btn("Створити локальний канал",()=>{if(!id||!mockName.trim())return;const list=storage.sandbox?.[id]||[];storage.sandbox={...storage.sandbox,[id]:[...list,{id:"local-"+Date.now()+"-"+Math.random().toString(36).slice(2),name:mockName.trim(),type:mockType,parent:mockType==="category"?null:list.some(c=>c.id===parent&&c.type==="category")?parent:null}]};setMockName("");bump(x=>x+1);}),...(storage.sandbox?.[id]||[]).map(c=>h(N.View,{key:c.id},label((c.parent?"↳ ":"")+(c.type==="voice"?"🔊 ":c.type==="category"?"▾ ":"# ")+c.name),...(c.type==="voice"?(storage.sandboxMembers?.[id]||[]).filter(u=>u.voice===c.id).map(u=>label("  🎙 "+u.name)):[]),btn("Видалити",()=>{storage.sandbox={...storage.sandbox,[id]:(storage.sandbox?.[id]||[]).filter(x=>x.id!==c.id).map(x=>x.parent===c.id?{...x,parent:null}:x)};storage.sandboxMembers={...storage.sandboxMembers,[id]:(storage.sandboxMembers?.[id]||[]).map(u=>u.voice===c.id?{...u,voice:null}:u)};bump(x=>x+1);})))]:mode==="guild"?[["name","Назва"],["description","Опис"],["icon","Хеш аватарки"],["banner","Хеш банера"],["iconUrl","HTTPS URL аватарки"],["bannerUrl","HTTPS URL банера"],["memberCount","Учасники"],["onlineCount","Онлайн"],["premiumSubscriberCount","Бусти"],["premiumTier","Рівень бустів (0–3)"]].map(([k,t])=>field(draft,setDraft,k,t)):mode==="message"?[label("ID каналу"),h(N.TextInput,{value:cid,onChangeText:setCid,style:{color:"#eee",padding:10}}),label("ID повідомлення"),h(N.TextInput,{value:mid,onChangeText:setMid,style:{color:"#eee",padding:10}}),field(msg,setMsg,"content","Локальний текст повідомлення"),btn("Відновити повідомлення",()=>{const a={...storage.messages?.[id]?.[cid]};delete a[mid];storage.messages={...storage.messages,[id]:{...storage.messages?.[id],[cid]:a}};setMsg({});refresh();})]:mode==="member"?[label("ID учасника"),h(N.TextInput,{value:uid,onChangeText:setUid,style:{color:"#eee",padding:10}}),field(md,setMd,"nick","Локальний нікнейм")]:mode==="role"?[label("Вибрати роль"),...Object.values(roles?.getRoles?.(id)||{}).filter(r=>r?.id).map(r=>btn(r.name,()=>setRid(r.id))),label("ID ролі"),h(N.TextInput,{value:rid,onChangeText:setRid,style:{color:"#eee",padding:10}}),field(rd,setRd,"name","Назва ролі"),field({...rd,color:typeof rd.color==="number"?rd.color.toString(16).padStart(6,"0"):rd.color},setRd,"color","Колір ролі (HEX)")]:[label("Вибрати канал"),...Object.values(channels?.getMutableGuildChannelsForGuild?.(id)||{}).filter(c=>c?.id&&c.guild_id===id).map(c=>btn(c.name,()=>setCid(c.id))),label("ID каналу (скопіюйте в режимі розробника)"),h(N.TextInput,{value:cid,onChangeText:setCid,style:{color:"#eee",padding:10}}),... [["name","Назва каналу"],["topic","Опис каналу"],["position","Позиція"]].map(([k,t])=>field(cd,setCd,k,t))]),
...(mode==="guild"?["iconUrl","bannerUrl"].map(k=>btn(k==="iconUrl"?"Аватарка з галереї":"Банер з галереї",()=>{const gid=id;if(!guilds?.getGuild?.(gid))return;chooseImage(k,url=>{storage.guilds={...storage.guilds,[gid]:{...storage.guilds?.[gid],[k]:url}};if(selected?.getGuildId?.()===gid)refresh();setDraft(p=>({...p,[k]:url}));refresh();});})):[]),btn("Зберегти локальні зміни",save,!id||mode.startsWith("sandbox")||mode==="backup"||mode==="serverCode"),btn("Резервна копія — імпорт",()=>setMode("backup")), ...(mode==="backup"?[h(N.TextInput,{value:backup,onChangeText:setBackup,multiline:true,placeholder:"Вставте JSON резервної копії",placeholderTextColor:"#888",style:{color:"#eee",padding:12,borderWidth:1,borderColor:"#666"}}),btn("Відновити резервну копію",()=>{try{const data=JSON.parse(backup);const keys=["guilds","channels","roles","members","messages","sandbox","sandboxMembers","sandboxServers","sandboxChat"];if(!data||typeof data!=="object"||Array.isArray(data)||!keys.some(k=>Object.prototype.hasOwnProperty.call(data,k)))throw Error();for(const k of keys)if(k in data&&(!data[k]||typeof data[k]!=="object"||Array.isArray(data[k])))throw Error();N.Alert.alert("Відновити копію?","Наявні дані у відповідних розділах буде замінено.",[{text:"Скасувати"},{text:"Відновити",onPress:()=>{for(const k of keys)if(k in data)storage[k]=data[k];setBackup("");setMode("guild");bump(x=>x+1);refresh();}}]);}catch(e){N.Alert.alert("Некоректна резервна копія");}})]:[]),btn("Експорт локальних налаштувань",()=>{const data=JSON.stringify({guilds:storage.guilds||{},channels:storage.channels||{},roles:storage.roles||{},members:storage.members||{},messages:storage.messages||{},sandbox:storage.sandbox||{},sandboxMembers:storage.sandboxMembers||{},sandboxServers:storage.sandboxServers||{},sandboxChat:storage.sandboxChat||{}},null,2);if(N.Share?.share)N.Share.share({message:data});else N.Alert.alert("Експорт недоступний");}),btn("Очистити вибраний сервер",()=>N.Alert.alert("Очистити вибраний сервер?","Локальні зміни цього сервера буде видалено.",[{text:"Скасувати"},{text:"Очистити",style:"destructive",onPress:()=>{const a={...storage.guilds},b={...storage.channels};delete a[id];delete b[id];const sb={...storage.sandbox};delete sb[id];storage.sandbox=sb;const sm={...storage.sandboxMembers};delete sm[id];storage.sandboxMembers=sm;const sc={...storage.sandboxChat};delete sc[id];storage.sandboxChat=sc;bump(x=>x+1);const r={...storage.roles};delete r[id];storage.roles=r;setRd({});const m={...storage.members};delete m[id];storage.members=m;setMd({});const q={...storage.messages};delete q[id];storage.messages=q;setMsg({});storage.guilds=a;storage.channels=b;setDraft({});setCd({});refresh();}}]),!id));
}
};
})()