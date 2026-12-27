// Only the game frame runs this, including when the outer page came from the phone cache.
(()=>{
  const frame=window.frameElement;
  if(frame?.id!=='sideways')return;
  const host=parent,rotated=()=>frame.style.transform.includes('rotate');
  function lock(){
    if(document.hidden)return;
    try{host.screen.orientation?.lock?.('landscape').catch(()=>{});}catch{}
  }
  lock();
  document.addEventListener('visibilitychange',lock);
  host.addEventListener('pageshow',lock);
  host.document.addEventListener('fullscreenchange',lock);
  host.document.addEventListener('webkitfullscreenchange',lock);
  document.addEventListener('pointerup',lock,{once:true,passive:true});
  // Automatic entry can run after the sign-in gesture has expired.
  // Retry fullscreen once on the first in-game tap, respecting Full Screen OFF.
  host.addEventListener('island-playable',()=>{
    const page=host.document,root=page.documentElement;
    if(page.fullscreenElement||page.webkitFullscreenElement||host.matchMedia('(display-mode: standalone)').matches)return;
    document.addEventListener('pointerup',()=>{
      if(document.hidden||page.fullscreenElement||page.webkitFullscreenElement)return;
      try{if(localStorage.getItem('blockcraft.full')==='0')return;}catch{}
      try{
        if(root.requestFullscreen)root.requestFullscreen({navigationUI:'hide'}).catch(()=>{});
        else root.webkitRequestFullscreen?.();
      }catch{}
    },{once:true,passive:true});
  },{once:true});

  // A CSS rotation cannot turn the OS keyboard. In the rotated frame, edit
  // the actual focused field so selection, validation and masking still work.
  const field=el=>el?.matches?.('textarea,input:is([type=text],[type=password],[type=search],:not([type]))');
  const modes=new WeakMap();
  let panel,target,shift=false,symbols=false;
  function prepare(el){
    if(!field(el))return;
    if(rotated()){
      if(!modes.has(el))modes.set(el,el.getAttribute('inputmode'));
      el.inputMode='none';
    }else if(modes.has(el)){
      const mode=modes.get(el);
      if(mode===null)el.removeAttribute('inputmode');else el.inputMode=mode;
      modes.delete(el);
    }
  }
  function close(){
    if(!target)return;
    target=null;panel.hidden=true;
    document.body.style.removeProperty('--kb');
  }
  function key(label,action=label,weight=1){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.dataset.key=action;b.style.flexGrow=weight;
    if(weight>1)b.className='wide';
    if(action==='enter')b.className='enter';
    if(action==='erase')b.ariaLabel='Backspace';
    if(action==='hide')b.ariaLabel='Hide keyboard';
    if(action==='shift'){b.ariaLabel='Shift';b.setAttribute('aria-pressed',String(shift));}
    return b;
  }
  function draw(){
    const numeric=modes.get(target)==='numeric';
    const enter=key(({next:'Next',send:'Send',go:'Go',search:'Search'})[target.enterKeyHint]||
      (target.tagName==='TEXTAREA'?'Return':target.closest('#signed')?'Next':'Done'),'enter',1.8);
    const row=(...buttons)=>{
      const r=document.createElement('div');r.append(...buttons);panel.append(r);
    };
    const chars=s=>[...s].map(c=>key(shift&&!symbols?c.toUpperCase():c));
    const hide=key('⌄','hide',1.25),erase=key('⌫','erase',1.45);
    panel.replaceChildren();panel.classList.toggle('numeric',numeric);
    if(numeric){
      row(...chars('123'));
      row(...chars('456'));
      row(...chars('789'));
      row(hide,key('0'),erase,enter);
    }else{
      row(...chars(symbols?'1234567890':'qwertyuiop'));
      row(...chars(symbols?'@#$_&-+()':'asdfghjkl'));
      row(symbols?key('='):key('⇧','shift',1.45),...chars(symbols?'*!?:"\'~^':'zxcvbnm'),erase);
      row(key(symbols?'ABC':'123','symbols',1.4),key('/'),key(','),key('Space',' ',4),key('.'),hide,enter);
    }
    document.body.style.setProperty('--kb',panel.offsetHeight+'px');
  }
  function press(action){
    const el=target;
    if(!el||el!==document.activeElement||el.readOnly||el.disabled)return close();
    if(action==='hide')return el.blur();
    if(action==='shift'){shift=!shift;return draw();}
    if(action==='symbols'){symbols=!symbols;shift=false;return draw();}
    if(action==='enter'){
      if(el.enterKeyHint==='next'&&el.form){
        const inputs=[...el.form.querySelectorAll('input')].filter(e=>!e.disabled&&e.offsetWidth);
        const next=inputs[inputs.indexOf(el)+1];
        if(next)return next.focus();
      }
      if(el.tagName==='TEXTAREA')action='\n';
      else if(el.form){const form=el.form;el.blur();form.requestSubmit();return;}
      else{
        if(el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true})))el.blur();
        return;
      }
    }
    let start=el.selectionStart,end=el.selectionEnd;
    const erase=action==='erase';
    if(erase&&start===end){
      if(!start)return;
      start-=[...el.value.slice(0,start)].at(-1).length;
    }
    if(!erase&&el.maxLength>=0&&el.value.length-(end-start)+action.length>el.maxLength)return;
    el.setRangeText(erase?'':action,start,end,'end');
    if(el.selectionEnd===el.value.length){
      if(el.tagName==='TEXTAREA')el.scrollTop=el.scrollHeight;
      else el.scrollLeft=el.scrollWidth;
    }
    el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:erase?'deleteContentBackward':'insertText',data:erase?null:action}));
    if(shift&&!erase&&target===el){shift=false;draw();}
  }
  function create(){
    const css=document.createElement('style');
    css.textContent=`
      #landscapeKeys{position:fixed;inset:auto 0 0;z-index:10000;display:grid;grid-auto-rows:1fr;gap:4px;
        height:clamp(148px,51vh,224px);box-sizing:border-box;background:#0a1928;border-top:2px solid #547789;
        padding:5px max(8px,var(--sr,0px)) max(6px,var(--sb,0px)) max(8px,var(--sl,0px));touch-action:none;user-select:none}
      #landscapeKeys[hidden]{display:none}
      #landscapeKeys div{display:flex;gap:4px;min-height:0}
      #landscapeKeys.numeric div{width:min(100%,480px);margin:auto;height:100%}
      #landscapeKeys.numeric div:last-child button{flex-grow:1!important}
      #landscapeKeys button{flex:1 1 0;min-width:0;min-height:0;padding:0;background:#31536a;color:#fff;
        border:0;border-radius:3px;box-shadow:inset 0 2px #ffffff24,inset 0 -3px #0005;font:600 clamp(14px,4.6vh,21px) system-ui}
      #landscapeKeys .wide{background:#203d54;font-size:15px}
      #landscapeKeys .enter,#landscapeKeys button[aria-pressed=true]{background:#98e09a;color:#102c2a;font-size:15px}
      #landscapeKeys button:active{background:#eec875;color:#142837}
      body:has(#landscapeKeys:not([hidden])) :is(#signed,#bookP){height:calc((100vh - var(--kb))/var(--g));overflow:auto}
    `;
    document.head.append(css);
    panel=document.createElement('div');panel.id='landscapeKeys';panel.setAttribute('role','group');panel.ariaLabel='Keyboard';
    document.body.append(panel);
    // Keep touches inside the keyboard out of the game's tap-to-dismiss handler.
    window.addEventListener('touchstart',e=>{if(panel.contains(e.target))e.stopPropagation();},{capture:true,passive:true});
    panel.addEventListener('pointerdown',e=>e.preventDefault());
    panel.addEventListener('mousedown',e=>e.preventDefault());
    panel.addEventListener('click',e=>{if(e.target.dataset.key)press(e.target.dataset.key);});
  }
  function open(el){
    prepare(el);
    if(!rotated()||!field(el)||el.disabled||el.readOnly)return close();
    if(!panel)create();
    target=el;shift=symbols=false;panel.hidden=false;draw();
    requestAnimationFrame(()=>{if(target===el)el.scrollIntoView({block:'nearest'});});
  }
  // The sign-in form may have focused its first field before the rest of
  // the page arrived. A tap there won't produce a second focus event.
  document.addEventListener('pointerdown',e=>{
    if(e.target===document.activeElement&&e.target!==target&&field(e.target))open(e.target);
    else prepare(e.target);
  },true);
  document.addEventListener('focus',e=>open(e.target),true);
  document.addEventListener('blur',e=>{if(e.target===target)close();},true);
  let wasRotated=rotated();
  document.querySelectorAll('input,textarea').forEach(prepare);
  function resize(){
    const el=document.activeElement;
    if(wasRotated!==rotated()){
      wasRotated=rotated();
      document.querySelectorAll('input,textarea').forEach(prepare);
      if(field(el)){
        if(wasRotated){el.blur();el.focus({preventScroll:true});}
        else {close();el.blur();}
      }
    }else if(target)draw();
  }
  new MutationObserver(resize).observe(frame,{attributes:true,attributeFilter:['style']});
  addEventListener('resize',resize);
})();
