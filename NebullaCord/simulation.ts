// SPDX-License-Identifier: GPL-3.0-or-later
export type Channel = {id:string;name:string;type:"text"|"voice"|"category"|"thread";parent?:string;messageCount?:number};
export type Server = {server:{name:string;memberCount:number;onlineCount:number;iconUrl?:string;bannerUrl?:string};channels:Channel[];members?:unknown[];roles?:unknown[];messages?:unknown[]};
export interface LocalStorage {read():Promise<string|null>;write(value:string):Promise<void>}
export class Simulation {
 private servers:Record<string,Server>={};
 constructor(private storage:LocalStorage){}
 async load(){const raw=await this.storage.read();if(raw)this.servers=JSON.parse(raw);}
 list(){return Object.entries(this.servers).map(([id,value])=>({id,value:JSON.parse(JSON.stringify(value)) as Server}));}
 async import(id:string,raw:string){const d=JSON.parse(raw) as Server;if(!id.startsWith("local-")||!d.server||typeof d.server.name!=="string"||!Array.isArray(d.channels))throw Error("Invalid local server");if(!Number.isSafeInteger(d.server.memberCount)||!Number.isSafeInteger(d.server.onlineCount)||d.server.onlineCount<0||d.server.memberCount<d.server.onlineCount)throw Error("Invalid counts");const ids=new Set<string>();for(const c of d.channels){if(typeof c.id!=="string"||typeof c.name!=="string"||ids.has(c.id)||!["text","voice","category","thread"].includes(c.type))throw Error("Invalid channel");ids.add(c.id)}for(const c of d.channels)if(c.parent&&!ids.has(c.parent))throw Error("Invalid parent");const next={...this.servers,[id]:d};await this.storage.write(JSON.stringify(next));this.servers=next;}
 export(id:string){if(!this.servers[id])throw Error("Unknown server");return JSON.stringify(this.servers[id],null,2);}
 async remove(id:string){const next={...this.servers};delete next[id];await this.storage.write(JSON.stringify(next));this.servers=next;}
}
