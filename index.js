(function () {
const v = vendetta;
const store = v.metro.findByStoreName("GuildStore");
const selected = v.metro.findByStoreName("SelectedGuildStore");
const storage = v.plugin.storage;
const patches = [];
function apply(guild) {
  if (!guild) return guild;
  const edit = storage.guilds?.[guild.id];
  if (!edit) return guild;
  return Object.assign(Object.create(Object.getPrototypeOf(guild)), guild, edit);
}
return {
 onLoad() {
  if (!store || !selected) throw new Error("Guild stores unavailable");
  patches.push(v.patcher.after("getGuild", store, (_, result) => apply(result)));
 },
 onUnload() { while (patches.length) patches.pop()(); },
 settings() {
  const React = v.metro.common.React;
  const RN = v.metro.common.ReactNative;
  const id = selected?.getGuildId?.();
  const [name, setName] = React.useState(storage.guilds?.[id]?.name || "");
  const [description, setDescription] = React.useState(storage.guilds?.[id]?.description || "");
  const [count, setCount] = React.useState(String(storage.guilds?.[id]?.memberCount ?? ""));
  const input = (value, onChangeText, placeholder) => React.createElement(RN.TextInput,{value,onChangeText,placeholder,placeholderTextColor:"#999",style:{color:"#ddd",padding:12,borderWidth:1,borderColor:"#777",margin:8}});
  return React.createElement(RN.ScrollView,{style:{padding:16}},
   React.createElement(RN.Text,{style:{color:"#aaa"}},"LOCAL PREVIEW • "+(id || "Select a server first")),
   input(name,setName,"Server name"),input(description,setDescription,"Description"),input(count,setCount,"Member count"),
   React.createElement(RN.Button,{title:"Save local preview",disabled:!id,onPress:()=>{
    const edit = {};
    if(name.trim()) edit.name=name.trim();
    if(description.trim()) edit.description=description.trim();
    if(/^\\d+$/.test(count) && Number.isSafeInteger(Number(count))) edit.memberCount=Number(count);
    storage.guilds={...storage.guilds,[id]:edit};
    RN.Alert.alert("Saved","Reopen the server or restart the client.");
   }}),
   React.createElement(RN.Button,{title:"Reset server",disabled:!id,onPress:()=>{const edits={...storage.guilds};delete edits[id];storage.guilds=edits;setName("");setDescription("");setCount("");}}));
 }
};
})()