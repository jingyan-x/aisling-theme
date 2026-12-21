// This function runs both in the Node exporter and in the offline configurator.
export function createPort(data, zip) {
  const { id, name, base, version, options, colors:c, styles, assets, faces } = data;
  const defaults = Object.fromEntries(options.map(o => [o.id, o.default]));
  const ui = 'system-ui, "Microsoft YaHei UI", sans-serif';
  const mono = 'ui-monospace, "Cascadia Mono", Consolas, monospace';
  const families = {
    system:ui, inter:'Inter, '+ui, "source-serif-4":'"Source Serif 4", Georgia, serif',
    "Plus Jakarta Sans":'"Plus Jakarta Sans", '+ui, Newsreader:'Newsreader, Georgia, serif',
    "jetbrains-mono":'"JetBrains Mono", '+mono, "Geist Mono":'"Geist Mono", '+mono,
  };
  const patch = (key,value) => options.find(o => o.id === key).choices.find(o => o.value === value).patch ?? {};
  const toggle = (key) => options.find(o => o.id === key).whenTrue.tokens;
  const bytes = str => new TextEncoder().encode(str);
  const binary = uri => Uint8Array.from(atob(uri.split(",")[1]), x => x.charCodeAt(0));

  function typography(state) {
    const style = patch("typography",state.typography);
    const t = {...data.tokens, ...style.tokens, ...(state.reading && toggle("reading"))};
    const f = {...style.fonts, ...patch("code-font",state["code-font"]).fonts};
    const code = f.code ?? "jetbrains-mono";
    const fonts = { ui:families[f.ui] ?? ui, content:families[f.prose] ?? ui,
      code:code === "system" ? mono : families[code] };
    const stacks = Object.values(fonts);
    const selected = Object.entries(faces).filter(([family]) =>
      stacks.some(stack => stack.split(",")[0].replaceAll('"',"") === family)).map(([,face]) => face);
    return { fonts, t, selected };
  }

  function share(state) {
    const {fonts} = typography(state);
    return "codex-theme-v1:" + JSON.stringify({
      codeThemeId:data.codeThemeId, variant:"dark",
      theme:{ accent:c["primary-from"], accentSource:"custom", contrast:data.contrast, fonts,
        ink:c["text-primary"], opaqueWindows:true, surface:c["bg-app"],
        semanticColors:{diffAdded:data.add, diffRemoved:data.remove, skill:c["attention-dot"]} }
    });
  }

  function stylesFor(state, inject = false) {
    const {fonts, t, selected} = typography(state);
    const scene = state["night-art"] === "scene";
    const vars = {
      ui:fonts.ui, prose:fonts.content, code:fonts.code, height:t["line-height-prose"],
      spacing:t["letter-spacing-prose"]+"em", "ui-spacing":(t["letter-spacing-ui"] ?? 0)+"em",
      "heading-spacing":(t["letter-spacing-heading"] ?? 0)+"em",
      star:'url("'+assets.sparkle+'")', strength:state["portrait-dark"],
      width:scene ? "min(50vw, (100vh - 100px) * .864)" : "min(36vw, (100vh - 100px) * .584, (50vw - 520px) * 1.5)",
      right:scene ? "min(8px, calc(50vw - 610px - var(--ais-width) * .41))" : "18px",
      filter:scene ? "brightness(1.06) saturate(1.05)" : "brightness(1.08) saturate(1.06) drop-shadow(0 0 9px #64aafa55)"
    };
    if (!inject) {
      vars.signature = 'url("'+assets[state.signature]+'")';
      vars.art = 'url("'+assets[state["night-art"]]+'")';
    }
    const declarations = Object.entries(vars).map(([k,v]) => "--ais-"+k+":"+v+";").join("");
    const compact = state.compact ? styles.compact.replaceAll("{{row}}",toggle("compact")["sidebar-row-height"]+"px") : "";
    const rules = 'html[data-theme="dark"]{'+declarations+'}' + styles.common + compact + (inject ? styles.inject : styles.art);
    // Include upright faces first. Keep the full default italic pair within the CSS allowance.
    let css = selected.map(f=>f.notice+f.normal).join("") + rules;
    const poster = uri => 'html[data-theme="dark"]{--ais-poster:url("'+uri+'")}';
    if (!inject) return css + selected.map(f=>f.italic ?? "").join("") + poster(assets.poster);
    const limit = 256 * 1024;
    const small = poster(assets.smallPoster);
    for (const f of selected) {
      if (f.italic && bytes(css + f.italic + small).length <= limit) css += f.italic;
    }
    const large = poster(assets.largePoster);
    css += bytes(css + large).length <= limit ? large : small;
    if (bytes(css).length > limit) throw Error("自定义 CSS 超出 Theme Inject 256 KiB 限制");
    return css;
  }

  function script(state) {
    return `// ${name} · ${version} · ${data.license}
(() => {
  const id = ${JSON.stringify(id+"-codex-art")};
  const style = document.getElementById(id) ?? document.createElement("style");
  style.id = id;
  style.textContent = ${JSON.stringify(stylesFor(state))};
  document.head.append(style);
})();`;
  }

  function themeFiles(state) {
    const {fonts,t} = typography(state);
    const strength = Number(state["portrait-dark"]);
    const ink = state.signature;
    const picture = state["night-art"];
    const tag = [picture,ink,Math.round(strength*100),state.typography,state["code-font"],
      state.reading && "read", state.compact && "compact"].filter(Boolean).join("-");
    const title = key => options.find(o=>o.id===key).choices.find(x=>x.value===state[key]).label;
    const skin = {
      schemaVersion:2, id:id+"-night-"+tag, version, baseMode:"dark",
      name:name+" · "+title("night-art")+" · "+title("signature")+" "+Math.round(strength*100)+"%",
      compatibility:{engine:">=0.1.0"}, description:title("typography")+" · "+title("code-font")+" · "+data.license,
      customCss:"custom.css", typography:{uiFont:fonts.ui,monoFont:fonts.code,scale:1,lineHeight:t["line-height-prose"]},
      layout:{density:state.compact ? toggle("compact")["spacing-scale"] : 1,sidebarWidth:280,contentMaxWidth:760},
      shape:{radius:t["radius-card"],borderWidth:1},
      tokens:data.skinTokens, terminal:data.terminal, chrome:data.chrome,
      skin:{enabled:true,decorations:[
        {asset:"assets/signature.webp",region:"sidebar",anchor:"bottom-right",width:182,offsetX:49,offsetY:98,opacity:1,layer:0},
        {asset:"assets/art.webp",region:"content",anchor:"bottom-right",width:picture==="scene"?620:470,
          offsetX:8,offsetY:8,hiddenBelow:1321,opacity:strength,layer:0}
      ]}
    };
    return {"theme.json":bytes(JSON.stringify(skin,null,2)), "custom.css":bytes(stylesFor(state,true)),
      "assets/signature.webp":binary(assets[ink]), "assets/art.webp":binary(assets[picture])};
  }
  return { defaults, share, script, stylesFor, themeFiles, archive:state=>zip(themeFiles(state),{level:1}) };
}
