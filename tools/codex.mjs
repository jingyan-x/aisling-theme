// node tools/codex.mjs characters/aisling <Kettu theme> <new output directory>
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import { createPort } from "./codex-port.mjs";

const [source,built,output] = process.argv.slice(2);
if (!output) throw new Error("Usage: node tools/codex.mjs <character-dir> <Kettu theme> <new output>");
const read = file => fs.readFileSync(path.join(source,file),"utf8");
const asset = file => fs.readFileSync(path.join(built,file));
const local = file => fileURLToPath(new URL(file,import.meta.url));
const {dark, version} = JSON.parse(read("codex.json"));
const theme = JSON.parse(asset("theme.json"));
const {name, license, dark:{colors:c}} = theme;
const id = path.basename(source);
const uri = (type,data) => "data:image/"+type+";base64,"+data.toString("base64");
const image = file => uri(file.endsWith(".svg") ? "svg+xml" : "webp", asset(file));
const poster = async width => uri("webp",await sharp(asset(dark.poster)).resize(width).webp({quality:58,effort:5}).toBuffer());

// Precompose the night outfit and its two orbits so both renderers have the same geometry.
const photo = sharp(asset(dark.standee));
const {width,height} = await photo.metadata();
const layers = [];
for (const [file,scale] of [[dark.eclipse,.74],[dark.rings,1]]) {
  const diameter = Math.round(width*scale);
  const left = Math.round(width*.53 - diameter/2);
  const top = Math.round(height*.19 - diameter/2);
  const input = await sharp(asset(file),{density:220}).resize(diameter)
    .extract({left:0,top:-top,width:Math.min(diameter,width-left),height:diameter+top}).png().toBuffer();
  layers.push({input,left,top:0});
}
const portrait = await sharp({create:{width,height,channels:4,background:"#00000000"}})
  .composite([...layers,{input:asset(dark.standee)}]).webp({quality:92,alphaQuality:98}).toBuffer();
const assets = {
  standee:uri("webp",portrait), scene:image(dark.scene), sparkle:image(dark.sparkle),
  poster:image(dark.poster), smallPoster:await poster(275), largePoster:await poster(432),
  ...Object.fromEntries(Object.entries(dark.inks).map(([key,file])=>[key,image(file)]))
};

const options=theme.options.filter(o=>o.id!=="portrait").map(o=>({
  ...o, label:o.label["zh-CN"], description:undefined,
  choices:o.choices?.map(({value,label,patch})=>({value,label:label["zh-CN"],patch}))
}));
const styles = { common:read("codex.css"), art:read("codex-art.css"),
  inject:read("codex-inject.css"), compact:read("codex-compact.css") };
const faces = JSON.parse(execFileSync("python",[local("embed-fonts.py"),source,path.join(built,"assets/fonts")],
  {maxBuffer:4*1024*1024}));

// Theme Inject takes hex colours, including alpha for border and selection tokens.
function hex(key,alpha=true) {
  const value=c[key];
  if (value.startsWith("#")) return value;
  const [r,g,b,pct]=value.match(/[\d.]+/g).map(Number);
  const channels=[r,g,b];
  if (alpha && pct!=null) channels.push(Math.round(pct*255/100));
  return "#"+channels.map(n=>n.toString(16).padStart(2,"0")).join("");
}
const skinTokens = {
  appBackground:c["bg-app"],sidebarBackground:c["bg-sidebar"],contentBackground:c["bg-app"],
  elevatedBackground:c["bg-raised"],inputBackground:c["composer-bg"],hoverBackground:c["bg-hover"],
  activeBackground:c["bg-selected"],foreground:c["text-primary"],mutedForeground:c["text-secondary"],
  subtleForeground:c["text-tertiary"],border:hex("border-default"),accent:c["primary-from"],
  accentForeground:c["primary-foreground"],selection:hex("selection"),link:c.link,
  success:c.success,warning:c.warning,danger:c.danger,codeBackground:c["bg-code-block"],codeForeground:c["text-primary"]
};
const ansi=["black","red","green","yellow","blue","magenta","cyan","white"];
const terminal={ background:c["terminal-background"],foreground:c["terminal-foreground"],
  cursor:c["terminal-cursor"],selection:hex("terminal-selection"),
  ansi:["","bright-"].flatMap(prefix=>ansi.map(k=>c["ansi-"+prefix+k])) };
const chrome={titlebarBackground:c["bg-app"],titlebarForeground:c["text-primary"],
  sidebarForeground:c["sidebar-item-fg"],sidebarActive:c["sidebar-item-active-bg"],
  sidebarActiveForeground:c["sidebar-item-active-fg"],sidebarHover:c["sidebar-item-hover-bg"],
  rightSidebarBackground:c["bg-surface"],rightSidebarForeground:c["text-primary"]};
const data={id,name,license,version,base:theme.version,options,tokens:theme.tokens,colors:c,styles,
  assets,faces,skinTokens,terminal,chrome,codeThemeId:dark.codeThemeId,contrast:dark.contrast,
  add:hex("diff-add-word",false),remove:hex("diff-del-word",false)};
const port=createPort(data,zipSync);
const state=port.defaults;
const zipLib = path.resolve(path.dirname(fileURLToPath(import.meta.resolve("fflate"))),"../umd/index.js");
const zipLicense = fs.readFileSync(path.resolve(path.dirname(zipLib),"../LICENSE"),"utf8");
const html=fs.readFileSync(local("codex-preview.html"),"utf8")
  .replace("{{icon}}",uri("png",asset(dark.icon)))
  .replace("{{fflate}}",()=> "/* "+zipLicense+" */\n"+fs.readFileSync(zipLib,"utf8"))
  .replace("{{factory}}",()=>createPort.toString())
  .replace("{{data}}",()=>JSON.stringify(data).replaceAll("<","\\u003c"));

fs.mkdirSync(output);
const write=(file,content)=>fs.writeFileSync(path.join(output,file),content);
write("dark.txt",port.share(state));
write(id+"-art.js",port.script(state));
write("index.html",html);
write("theme-inject.zip",port.archive(state));
write("使用说明.txt",read("codex-guide.txt").replaceAll("{{base}}",theme.version));
write("fflate-LICENSE.txt",zipLicense);
fs.cpSync(path.join(source,"modern-fonts"),path.join(output,"fonts"),{recursive:true});
console.log("Kettu",theme.version,"→ Codex",version,"·",output);

