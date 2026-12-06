(function(){
const v=vendetta, storage=v.plugin.storage, patches=[];
const find=n=>v.metro.findByStoreName(n);
const guilds=find("GuildStore"), channels=find("ChannelStore"), selected=find("SelectedGuildStore");
const clone=(obj,edit)=>obj&&edit?Object.assign(Object.create(Object.getPrototypeOf(obj)),obj,edit):obj;
const guild=g=>clone(g,storage.guilds?.[g?.id]);
const channel=c=>clone(c,storage.channels?.[c?.guild_id]?.[c?.id]);
function hook(store,key,fn){if(typeof store?.[key]==="function") patches.push(v.patcher.after(key,store,(_,r)=>fn(r)));}
function map(r,fn){if(!r||typeof r!=="object")return r;return Array.isArray(r)?r.map(fn):Object.fromEntries(Object.entries(r).map(([k,x])=>[k,fn(x)]));}
return {
onLoad(){hook(guilds,"getGuild",guild);hook(guilds,"getGuilds",r=>map(r,guild));hook(channels,"getChannel",channel);},
onUnload(){while(patches.length){try{patches.pop()();}catch(e){}} },
settings(){
const R=v.metro.common.React,N=v.metro.common.ReactNative,h=R.createElement;
const [id,setId]=R.useState(selected?.getGuildId?.()||"");
const [cid,setCid]=R.useState("");
const [draft,setDraft]=R.useState({});
const [cd,setCd]=R.useState({});
const [mode,setMode]=R.useState("guild");
R.useEffect(()=>{setDraft({...storage.guilds?.[id]});setCid("");},[id]);
R.useEffect(()=>setCd({...storage.channels?.[id]?.[cid]}),[id,cid]);
const label=t=>h(N.Text,{style:{color:"#ddd",margin:8,fontSize:16}},t);
const field=(obj,set,k,title)=>h(N.View,{key:k},label(title),h(N.TextInput,{value:String(obj[k]??""),onChangeText:x=>set(p=>({...p,[k]:x})),placeholder:"Original value",placeholderTextColor:"#888",style:{color:"#eee",borderWidth:1,borderColor:"#666",padding:10,margin:8}}));
const btn=(title,onPress,disabled=false)=>h(N.View,{style:{margin:5}},h(N.Button,{title,onPress,disabled}));
const save=()=>{
if(!guilds?.getGuild?.(id))return N.Alert.alert("Select a valid server");
if(mode==="channel"&&channels?.getChannel?.(cid)?.guild_id!==id)return N.Alert.alert("Channel does not belong to this server");
const source=mode==="guild"?draft:cd, edit={};
for(const [k,val] of Object.entries(source)){if(val==="")continue;if(["memberCount","premiumSubscriberCount","premiumTier","position"].includes(k)){const n=Number(val);if(!Number.isSafeInteger(n)||n<0||(k==="premiumTier"&&n>3))return N.Alert.alert("Invalid number: "+k);edit[k]=n;}else edit[k]=String(val);}
if(mode==="guild")storage.guilds={...storage.guilds,[id]:edit};
else storage.channels={...storage.channels,[id]:{...storage.channels?.[id],[cid]:edit}};
N.Alert.alert("Saved locally","Reopen the server or restart the app.");
};
const all=Object.values(guilds?.getGuilds?.()||{}).filter(g=>g?.id);
return h(N.ScrollView,{style:{padding:12}},label("ServerEditor Advanced • LOCAL PREVIEW"),label("Choose server"),...all.map(g=>btn((g.id===id?"✓ ":"")+g.name,()=>setId(g.id))),label("Server ID"),h(N.TextInput,{value:id,onChangeText:setId,style:{color:"#eee",padding:10}}),btn("Server settings",()=>setMode("guild")),btn("Channel settings",()=>setMode("channel")),
...(mode==="guild"?[["name","Name"],["description","Description"],["memberCount","Members"],["premiumSubscriberCount","Boosts"],["premiumTier","Boost level (0–3)"]].map(([k,t])=>field(draft,setDraft,k,t)):[label("Channel ID (copy using developer mode)"),h(N.TextInput,{value:cid,onChangeText:setCid,style:{color:"#eee",padding:10}}),... [["name","Channel name"],["topic","Topic"],["position","Position"]].map(([k,t])=>field(cd,setCd,k,t))]),
btn("Save local preview",save,!id),btn("Reset selected server",()=>{const a={...storage.guilds},b={...storage.channels};delete a[id];delete b[id];storage.guilds=a;storage.channels=b;setDraft({});setCd({});},!id));
}
};
})()