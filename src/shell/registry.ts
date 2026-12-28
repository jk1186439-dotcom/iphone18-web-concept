export interface AppMeta{id:string;name:string;icon:string;hue:number;page:number;dock?:boolean;tags:string[]}
export const APPS:AppMeta[]=[
 {id:'camera',name:'相机',icon:'📷',hue:210,page:0,tags:['core']},{id:'gallery',name:'相册',icon:'🌼',hue:45,page:0,tags:['core']},
 {id:'music',name:'音乐',icon:'🎵',hue:340,page:0,tags:['core']},{id:'weather',name:'天气',icon:'⛅',hue:200,page:0,tags:['core']},
 {id:'calendar',name:'日历',icon:'📅',hue:0,page:0,tags:['core']},{id:'notes',name:'备忘录',icon:'📝',hue:48,page:0,tags:['core']},
 {id:'calculator',name:'计算器',icon:'🧮',hue:28,page:0,tags:['core']},{id:'settings',name:'设置',icon:'⚙️',hue:220,page:0,tags:['core']},
 {id:'browser',name:'浏览器',icon:'🧭',hue:190,page:0,dock:true,tags:['core']},{id:'messages',name:'信息',icon:'💬',hue:130,page:0,dock:true,tags:['core']},
 {id:'clock',name:'时钟',icon:'🕐',hue:250,page:1,tags:['core']},{id:'maps',name:'地图',icon:'🗺️',hue:150,page:1,tags:['mock']},
 {id:'files',name:'文件',icon:'🗂️',hue:205,page:1,tags:['mock']},{id:'health',name:'健康',icon:'❤️',hue:355,page:1,tags:['mock']},
 {id:'wallet',name:'钱包',icon:'👛',hue:265,page:1,tags:['mock']},{id:'store',name:'商店',icon:'🛍️',hue:215,page:1,tags:['mock']},
 {id:'phone',name:'电话',icon:'📞',hue:125,page:1,dock:true,tags:['core']},{id:'mail',name:'邮件',icon:'✉️',hue:205,page:1,dock:true,tags:['mock']},
];
export const appById=(id:string)=>APPS.find(a=>a.id===id);
