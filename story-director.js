(() => {
  'use strict';

  const roles = ['MAIN','SECOND','THIRD','FOURTH','FIFTH','SIXTH','SEVENTH','EIGHTH','CROWD'];
  const actions = ['walk','run','turn','look','bend','stand','reach','take','put','give','roll','slide','pull','push','open','close','pack','hide','reveal','show','face','leave','enter','pose','hang','light','extinguish','mount','dismount','carry','release','flight'];
  const slug = /^[a-z][a-z0-9_-]{0,39}$/;
  const clamp = (n, low, high, fallback) => Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
  const text = (value, max) => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ').slice(0,max) : '';
  const mix = (a,b,t) => a + (b-a)*t;

  const girl = /cô bé|bé gái|em gái|little girl|younger sister/iu;
  const boy = /cậu bé|bé trai|little boy/iu;
  const actionAfterGirl = /(?:cô bé|bé gái|em gái)(?:\s+(?:vừa|bỗng|liền|đang))?\s+(?:bật cười|cười|bước|đi vào|đẩy cửa|nhìn|vẫy|mở|reo|chạy|ngồi|đứng)/iu;
  const laughingGirl = /(?:cô bé|bé gái|em gái)(?:\s+(?:vừa|bỗng|liền))?\s+(?:bật cười|cười)/iu;
  const propTerms = {
    key: /chìa khóa|\bkey\b/iu, marble: /viên bi|\bmarble\b/iu,
    bench: /ghế|\bbench\b/iu, counter: /quầy|ngăn kéo|\bcounter\b/iu,
    cabinet: /tủ|\bcabinet\b/iu, blocks: /khối gỗ|xếp hình|\bblocks\b/iu,
    gift: /quà|chiếc nơ|\bgift\b/iu, bread: /bánh mì|ổ bánh|\bbread\b/iu,
    bag: /cái túi|chiếc túi|\bbag\b/iu
  };

  function roleEntries(characters) {
    return String(characters || '').split(/[;\n]/u).map(entry => {
      const role = /^\s*(MAIN|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH)\s*=/u.exec(entry)?.[1];
      return { role, entry: entry.trim() };
    }).filter(entry => entry.role);
  }

  function girlRole(characters) {
    return roleEntries(characters).find(({ entry }) => {
      const identity = entry.split('=')[1].split(/[:(]/u)[0];
      return girl.test(identity) || !boy.test(identity) && /little girl|young girl|younger sister|girl with|child girl/iu.test(entry);
    })?.role || '';
  }

  function completeCast(characters, scenes) {
    if (girlRole(characters) || !scenes.some(scene => actionAfterGirl.test(scene.text || ''))) return characters || '';
    const used = new Set(roleEntries(characters).map(r => r.role));
    const role = roles.slice(0, 8).find(role => !used.has(role));
    if (!role) return characters;
    const entry = role + ' = Cô bé: little girl with long dark hair and a yellow sweater';
    return [characters, entry].filter(Boolean).join('; ');
  }

  function completeActions(narration, steps, current, place, cast, characters) {
    const result = steps.map(step => {
      if (step?.do !== 'pull' || !/hai người|cả hai|two people|both/iu.test(narration) || cast.includes(step.target)) return step;
      const actor = cast.includes(step.actor) ? step.actor : cast[0];
      return { ...step, actor, target: cast.find(role => role !== actor) };
    });
    const inPlace = [...current.values()].filter(item => item.place === place);
    const listed = type => inPlace.find(item => item.type === type);
    const roleFor = pattern => roleEntries(characters).find(({entry,role}) => cast.includes(role) && pattern.test(entry))?.role;
    const child = roleFor(/cậu bé|bé trai|little boy|young boy/iu) || cast.find(role => role !== girlRole(characters)) || '';
    const actor = result.find(step => cast.includes(step?.actor))?.actor || child;
    const has = (verb, item) => result.some(step => step?.do === verb && step.object === item?.id);
    const lamp = listed('lantern');
    if (lamp && actor && /(?:treo|móc)[^.!?]{0,24}đèn/iu.test(narration) && !/chưa|không|định|muốn/iu.test(narration) && !has('hang',lamp)) {
      const put = result.find(s=>s?.do==='put' && s.object===lamp.id);
      if (put) put.do='hang';
      else result.push({do:'hang',actor,object:lamp.id});
    }
    const denied = /(?:chưa|không|đừng)\s+(?:nhặt|giấu|kéo|mở|lấy|nhấc)/iu.test(narration);
    if (denied) return result;
    const key = listed('key'), cabinet = listed(/ngăn kéo/iu.test(narration) ? 'drawer' : 'cabinet'), gift = listed('gift');
    if (key && !key.visible && !/chưa|không/iu.test(narration)) {
      if (/chìa khóa/iu.test(narration) && /lộ ra|hiện ra|nằm lẫn|kéo ghế/iu.test(narration) && !has('reveal',key)) {
        result.push({do:'reveal',object:key.id,cue:'chìa khóa'});
      } else if (/nhặt(?:\s+(?:chiếc|được|lấy))?\s+chìa khóa/iu.test(narration) && !has('reveal',key)) {
        const beforeTake = result.findIndex(step => step?.do==='take' && step.object===key.id);
        result.splice(Math.max(0,beforeTake),0,{do:'reveal',object:key.id});
      }
    }
    if (key && child && /nhặt(?:\s+(?:chiếc|được|lấy))?\s+chìa khóa/iu.test(narration) && !has('take',key) && !key.holder) {
      const afterReveal = result.findIndex(step => step?.do==='reveal' && step.object===key.id);
      result.splice(afterReveal+1,0,{do:'take',actor:child,object:key.id,cue:'nhặt'});
    }
    if (cabinet && actor && /mở (?:cửa )?tủ|kéo ngăn/iu.test(narration) && !has('open',cabinet)) {
      result.push({do:'open',actor:child || actor,object:cabinet.id,cue:'mở'});
    }
    if (gift && child && /(?:lấy|nhấc)(?:\s+(?:chiếc|cái))?\s+hộp quà/iu.test(narration) && !gift.holder && !has('take',gift)) {
      const afterOpen = result.findIndex(step => step?.do==='open' && step.object===gift.container);
      result.splice(afterOpen+1,0,{do:'take',actor:child,object:gift.id,cue:'lấy'});
    }
    if (gift && /giấu[^.!?]{0,40}sau (?:lưng|hông)/iu.test(narration) && !has('hide',gift)) {
      const holder = gift.holder || result.find(step=>step?.do==='take' && step.object===gift.id)?.actor;
      if (cast.includes(holder)) result.push({do:'hide',actor:holder,object:gift.id,face:'worried',cue:'giấu'});
    }
    return result;
  }

  function compile(raw, scenes, acceptsProp, characters = '') {
    if (![raw?.places, raw?.objects, raw?.shots].every(Array.isArray) || raw.shots.length !== scenes.length) return null;
    const places = new Map();
    for (const place of raw.places.slice(0, 240)) {
      if (!slug.test(place?.id || '') || !text(place.background, 300)) continue;
      if (!places.has(place.id)) places.set(place.id, {
        id: place.id, background: text(place.background, 300),
        light: ['day','evening','night'].includes(place.light) ? place.light : 'day'
      });
    }
    if (!places.size) return null;
    // Adjacent zones share one coordinate system and one background.
    const zones=new Map(raw.places.filter(p=>p&&places.has(p.stage)&&p.stage!==p.id).map(p=>[p.id,p.stage]));
    function stage(id){
      const seen=new Set();
      while(zones.has(id)&&!seen.has(id)){
        seen.add(id);
        id=zones.get(id);
      }
      return id;
    }
    // A continuous path between two fixed landmarks places them on the same set.
    const byId=new Map(raw.objects.filter(Boolean).map(p=>[p.id,p]));
    for(const shot of raw.shots){
      for(const step of Array.isArray(shot?.steps)?shot.steps:[]){
        if(step?.do!=='flight') continue;
        const from=byId.get(step.from),to=byId.get(step.object);
        if(!from||!to||from.holder||to.holder) continue;
        const src=stage(from.place),dst=stage(to.place);
        if(src!==dst&&places.has(src)&&places.has(dst)) zones.set(dst,src);
      }
    }
    const initial = new Map();
    for (const entry of raw.objects.slice(0, 400)) {
      const item={...entry,place:stage(entry?.place)};
      if (!slug.test(item?.id || '') || initial.has(item.id) || !places.has(item.place) || !slug.test(item.type || '') || (!acceptsProp(item.type) && !item.embedded && !Array.isArray(item.paths))) continue;
      initial.set(item.id, {
        foreheadKiss:item.foreheadKiss===true,on:text(item.on,40),dx:clamp(item.dx,-45,45,0),rise:clamp(item.rise,-15,55,0),
        landmark:item.landmark===true,
        embedded:item.embedded===true, paths: Array.isArray(item.paths) ? item.paths.slice(0,24).filter(p=>typeof p?.d==='string' && /^[MmLlHhVvCcSsQqTtAaZz0-9 .,\-]{1,600}$/.test(p.d) && /^#[0-9a-f]{6}$/i.test(p.fill)).map(({d,fill})=>({d,fill})) : [],
        grab: [clamp(item.grab?.[0],-120,120,0),clamp(item.grab?.[1],-220,80,0)],
        hung: item.hung===true, lit:item.lit===true,
        id: item.id, type: item.type, place: item.place, home:item.place, baseX:clamp(item.x,7,93,50),baseFloor:clamp(item.floor,45,97,88),
        x: clamp(item.x, 7, 93, 50), floor: clamp(item.floor, 45, 97, 88),
        scale: clamp(item.scale, 0.18, 2.2, 0.7),
        elevation: clamp(item.elevation, 0, 55, 0), open: item.open === true,
        visible: item.visible !== false, container: item.container || '', holder: roles.includes(item.holder) ? item.holder : '',
        concealed: item.concealed === true
      });
    }
    for (const item of initial.values()) {
      if (!initial.has(item.container) || initial.get(item.container).place !== item.place || item.id === item.container || item.holder) item.container = '';
    }
    for(const item of initial.values()){
      if(item.holder||item.container||!canAttach(initial,item.id,item.on)) item.on='';
      if(item.container&&!canAttach(initial,item.id,item.container)) item.container='';
      if(item.on) item.place=item.home=initial.get(item.on).place;
    }
    const shots = new Map(raw.shots.filter(shot => Number.isInteger(shot?.id)).map(shot => [shot.id, shot]));
    const shotPlans = [];
    const current = new Map(initial);
    const locations = new Map(), ages={};

    for (const [index, scene] of scenes.entries()) {
      const shot = shots.get(index + 1);
      const prior=shotPlans.at(-1);
      const inset=!shot?.flashback&&(!!shot?.inset||/^(?:bên trên|trên (?:cùng|đống|chồng)|trong (?:tấm|bức) ảnh)/iu.test(scene.text||'') && /ảnh|hình cũ/iu.test(scene.text));
      const picture=current.get(shot?.inset||shot?.focus);
      const linked=picture?.on && current.get(picture.on);
      const place = places.get(inset&&linked ? linked.place : prior && (inset||shot?.samePlace===true) ? prior.id : stage(shot?.place));
      if(place && place.id!==shot?.place){
        for(const id of [...(shot?.show||[]),shot?.inset,shot?.focus,...(shot?.steps||[]).map(s=>s?.object)]){
          const p=current.get(id);
          if(p && p.place===shot.place) current.set(id,{...p,place:place.id});
        }
      }
      if (!place || !Array.isArray(shot?.steps)) return null;
      const narration = scene.text || '';
      const youngGirl = !inset&&actionAfterGirl.test(narration) ? girlRole(characters) : '';
      const laugh = youngGirl && laughingGirl.test(narration);
      const reaction = laugh && /^(?:cô bé|bé gái|em gái)(?:\s+(?:vừa|bỗng|liền))?\s+(?:bật cười|cười)[.!…\s]*$/iu.test(narration.trim());
      const people=Array.isArray(shot.cast)?shot.cast:scene.visibleCast||[];
      const visiblePeople=inset?people.filter(role=>picture?.holder===role||
        !Array.isArray(shot.depicted)||!shot.depicted.includes(role)):people;
      const fullCast = [...visiblePeople,...shot.steps.flatMap(s=>[s?.actor,s?.target])];
      for(const [role,state] of locations)
        if(state.carrier&&fullCast.includes(state.carrier)&&!fullCast.includes(role)) fullCast.push(role);
      const cast = reaction ? [youngGirl] : [...new Set([...fullCast.filter(role => roles.includes(role)), ...(youngGirl ? [youngGirl] : [])])].slice(0, 8);
      let actionsInShot = shot.steps;
      if (reaction) actionsInShot = [{ do: 'face', actor: youngGirl, face: 'happy', laugh: true, cue: 'bật cười' }];
      else if (youngGirl && /bước vào|đi vào|đẩy cửa/iu.test(narration)) {
        const hasEnter = actionsInShot.some(step => step?.do === 'enter');
        actionsInShot = hasEnter ? actionsInShot.map(step => step?.do === 'enter' ? { ...step, actor: youngGirl } : step)
          : [...actionsInShot, { do: 'enter', actor: youngGirl, x: 76, facing: 'left', cue: 'bước vào' }];
      }
      if (laugh && !reaction) actionsInShot = [...actionsInShot.filter(step => step?.do !== 'face' || step.actor === youngGirl), { do: 'face', actor: youngGirl, face: 'happy', laugh: true, cue: 'bật cười' }];
      const entrants = new Set(actionsInShot.filter(s => s?.do === 'enter').map(s => s.actor));
      const actorStarts = Object.fromEntries(cast.filter(role => locations.get(role)?.place === place.id || cast.includes(locations.get(role)?.carrier)).map(role => {
        const { x, floor, facing, hidden, rig, mount, pose, lift, carrier, size, wet } = locations.get(role);
        return [role, { x, floor, facing, rig,mount,pose,lift,carrier,size,wet, hidden: entrants.has(role) && hidden === true }];
      }));
      // Carried objects travel with a character when a shot changes location.
      for (const [id, item] of current) {
        let parent = item;
        const seen = new Set([id]);
        while (current.has(parent.container||parent.on)&&!seen.has(parent.container||parent.on)) {
          seen.add(parent.container||parent.on);
          parent=current.get(parent.container||parent.on);
        }
        const destination=cast.includes(parent.holder)?place.id:parent.place;
        if(item.place!==destination) current.set(id,{...item,place:destination});
      }
      const opening = [...current.values()].filter(item => item.place === place.id);
      const steps = [];
      actionsInShot = completeActions(narration, actionsInShot, current, place.id, cast, characters);
      for (const step of actionsInShot.slice(0, 10)) {
        if (!actions.includes(step?.do)) continue;
        const actor = cast.includes(step.actor) ? step.actor : '';
        const target = cast.includes(step.target) && step.target !== actor ? step.target : '';
        let item = current.get(step.object);
        if (item?.place !== place.id) item = null;
        const container = current.get(step.container);
        const next = item && { ...item };
        const x = clamp(step.x, 7, 93, null), floor = clamp(step.floor, 45, 97, null);
        const elevation = clamp(step.elevation, 0, 55, null);
        const facing = ['left','right'].includes(step.facing) ? step.facing : '';
        const face = ['neutral','happy','angry','sad','surprised','worried'].includes(step.face) ? step.face : '';
        const needsObject = ['flight','hang','light','extinguish','mount','take','put','give','roll','slide','pull','push','open','close','pack','hide','reveal','show'].includes(step.do);
        if (needsObject && !next || ['take','put','give','pack'].includes(step.do) && !actor ||
            step.do === 'give' && !target || step.do === 'pack' && (!container || container.id === item.id || container.place !== place.id)) continue;
        if (!actor && !needsObject) continue;
        if(item?.hung && ['show','reveal'].includes(step.do)){next.visible=true;current.set(item.id,next);continue;}
        if (next) {
          if(['take','give','pack','hang','slide','roll','pull','push','put'].includes(step.do)) {
            next.on='';
            next.onPile=false;
          }
          if(step.do==='put'&&step.on){
            if(!canAttach(current,item.id,step.on)||current.get(step.on).place!==place.id) continue;
            next.on=step.on;
            next.dx=clamp(step.dx,-45,45,0);
            next.rise=clamp(step.rise,0,55,0);
          }
          if(step.do==='pack'&&!canAttach(current,item.id,container.id)) continue;
          if (item.hung && ['put','roll','slide','push','pull','pack'].includes(step.do)) continue;
          switch (step.do) {
            case 'hang':
              Object.assign(next,{hung:true,visible:true,holder:'',container:'',concealed:false,
                x:x??item.x,floor:floor??item.floor,elevation:elevation||36}); break;
            case 'light': case 'extinguish': next.lit=step.do==='light'; break;
            case 'take':
              if (!item.visible || item.holder && item.holder !== actor ||
                  item.concealed && !item.container || item.container && !current.get(item.container)?.open) continue;
              Object.assign(next, { hung:false, holder: actor, container: '', visible: true, concealed: false, elevation: 0 });
              break;
            case 'give':
              if (item.holder !== actor) continue;
              Object.assign(next, { holder: target, concealed: false }); break;
            case 'put': case 'slide': case 'roll': case 'pull': case 'push':
              if (item.holder && item.holder !== actor) continue;
              Object.assign(next, { holder: '', container: '', x: x ?? item.x, floor: floor ?? item.floor,
                elevation: elevation ?? (item.holder ? 0 : item.elevation), visible: true, concealed: false }); break;
            case 'open': next.open = true; break;
            case 'close': next.open = false; break;
            case 'pack':
              if (item.holder !== actor) continue;
              Object.assign(next, { holder: '', container: container.id, visible: true, concealed: false });
              current.set(container.id, { ...container, open: false }); break;
            case 'hide':
              if (item.holder && item.holder !== actor) continue;
              Object.assign(next, item.holder ? { concealed: true, peek: /nơ|ribbon/iu.test(narration) } :
                { visible: false, holder: '', container: container?.place === place.id ? container.id : item.container });
              break;
            case 'reveal': case 'show':
              Object.assign(next, { visible: true, concealed: false, container: '', x: x ?? item.x, floor: floor ?? item.floor }); break;
          }
          current.set(next.id, next);
        }
        const previous = locations.get(actor);
        if (actor && (['walk','run','enter','leave','turn','look'].includes(step.do) || facing)) {
          locations.set(actor, { place: place.id, x: x ?? previous?.x, floor: floor ?? previous?.floor,
            facing: facing || previous?.facing, hidden: step.do === 'leave' });
        }
        const rig = {};
        for (const key of ['near','far','foot','back']) {
          if (Array.isArray(step[key])) rig[key]=[clamp(step[key][0],-160,160,0),clamp(step[key][1],-300,10,-100)];
        }
        rig.angle=clamp(step.angle,-105,105,0);
        const cut=['wide','medium','close','detail'].includes(step.cut?.scale)
          ? {focus:text(step.cut.focus,40),scale:step.cut.scale}:null;
        steps.push({from:current.get(step.from)?.place===place.id?step.from:'',
          arc:clamp(step.arc,2,38,18),shock:step.effect==='shock',age:['baby','child','teen','adult','elder'].includes(step.age)?step.age:'',
          splash:step.effect==='splash',gaze:text(step.look,40),cut,rig,size:clamp(step.size,.24,1.5,null), elevation, pose:['sit','kneel','bend','stand'].includes(step.pose)?step.pose:'stand',
          tempo:clamp(step.tempo,.6,1.6,step.style==='quick'?1.45:step.style==='gentle'?.78:1),
          prep:clamp(step.anticipation,0,1,.35), do: step.do, actor, target, object: next?.id || '', container: container?.id || '',
          next, x, floor, facing, face, laugh: step.laugh === true, cue: text(step.cue, 100) });
      }
      let boundary = 0;
      for (const [i, step] of steps.entries()) {
        const hint = i ? narration.indexOf(step.cue) : 0;
        const baseline = i / steps.length;
        step.start = Math.min(1 - (steps.length-i)*0.065, Math.max(boundary,
          step.cue && hint >= 0 ? mix(baseline, hint/Math.max(1,narration.length), 0.6) : baseline));
        boundary = step.start + 0.065;
      }

      const active = [...new Set(steps.flatMap(step => [step.object, step.container,step.from,step.next?.on]).filter(Boolean))];
      const matches = opening.filter(item => propTerms[item.type]?.test(narration) ||
        item.hung || cast.includes(item.holder) && !Array.isArray(shot.show) || steps.some(step => step.do === 'open' && step.object === item.container)).map(item => item.id);
      // World state and what the camera sees are separate. Include every interacted prop, then at most two supporting props.
      const support = [...new Set([shot.focus,...(Array.isArray(shot.show) ? shot.show : []), ...matches])]
        .filter(id => opening.some(item => item.id === id) && !active.includes(id)).slice(0, shot.subject?5:2);
      const show = reaction ? [] : [...active, ...support];
      for(const id of Array.isArray(shot.required)?shot.required:[])
        if(!show.includes(id)&&opening.some(o=>o.id===id)) show.push(id);
      if(!reaction && !['detail','close'].includes(shot.scale))
        for(const p of opening) if(p.hung&&!show.includes(p.id)) show.push(p.id);
      const follow = steps.find(step => step.do === 'roll' && current.get(step.object)?.type === 'marble')?.object || '';
      let focus = reaction ? youngGirl : cast.includes(shot.focus) || show.includes(shot.focus) ? shot.focus :
        active[0] || cast[0] || show[0] || '';
      const brief = scene.image || '';
      let scale = reaction ? 'close' : ['wide','medium','close','detail'].includes(shot.scale) ? shot.scale :
        /\[XCLOSE\]/i.test(brief) ? 'detail' : /\[CLOSE\]/i.test(brief) ? 'close' :
          /\[WIDE\]/i.test(brief) ? 'wide' : 'medium';
      for(const step of steps) if(step.do==='flight') step.cut={focus:step.actor,scale:'wide'};
      for(const step of steps) if(step.age&&!step.cut) step.cut={focus:step.actor,scale:'medium'};
      for (const start of Object.values(actorStarts)) if(start.mount && !show.includes(start.mount)) show.push(start.mount);
      if(inset){
        const photo=opening.find(o=>o.id===shot.inset)||
          opening.find(o=>o.id===shot.focus&&['photo','photograph','portrait'].includes(o.type))||
          opening.find(o=>['photo','photograph','portrait'].includes(o.type));
        if(photo){
          photo.foreheadKiss ||= /tóc bạc/iu.test(narration)&&/hôn.{0,18}trán/iu.test(narration)&&/bé gái/iu.test(narration);
          focus=photo.id; scale='detail';
          if(photo.foreheadKiss){
            current.get(photo.id).foreheadKiss=true;
            for(const step of steps) if(step.next?.id===photo.id) step.next.foreheadKiss=true;
          }
          if(!photo.on&&!photo.holder&&!photo.container&&/^(?:bên trên|trên)/iu.test(narration)){
            const supports=opening.filter(o=>o.id!==photo.id&&!o.holder&&
              (prior?.show.includes(o.id)||o.embedded||o.landmark));
            const base=supports.find(o=>o.id===prior?.focus)||(supports.length===1?supports[0]:null);
            if(base&&canAttach(current,photo.id,base.id)) photo.on=base.id;
          }
          if(!show.includes(focus)) show.push(focus);
          for(let k=index-1;photo.on&&k>=Math.max(0,index-2)&&shotPlans[k].id===place.id;k--){
            const earlier=shotPlans[k];
            if(!earlier.opening.some(o=>o.id===photo.id)) earlier.opening.push({...photo});
            const preview=earlier.opening.find(o=>o.id===photo.id);
            if(!preview.holder&&!preview.container&&!preview.on) preview.on=photo.on;
            preview.foreheadKiss=photo.foreheadKiss;
            if(!earlier.show.includes(photo.id)) earlier.show.push(photo.id);
          }
        }
      }
      for(const role of cast) if(['baby','child','teen','adult','elder'].includes(shot.ages?.[role])){
        ages[role]=shot.ages[role];
        if(actorStarts[role]) delete actorStarts[role].size;
      }
      // Landmark chỉ hiện lại khi cảnh này thật sự dùng tới nó (bước hành động, tiêu điểm hoặc vật bắt buộc),
      // không tự dán vào mọi cảnh cùng địa điểm.
      for(const item of opening) if(item.landmark&&!show.includes(item.id)&&(
        focus===item.id||(Array.isArray(shot.required)&&shot.required.includes(item.id))||
        steps.some(st=>[st.object,st.from,st.target,st.container,st.to].includes(item.id)))) show.push(item.id);
      for(const id of show){
        const parent=opening.find(o=>o.id===id);
        const key=parent?.on||parent?.container;
        if(key&&!show.includes(key)) show.push(key);
      }
      const plan={ ...place, inset:inset?focus:'', sourceShot:{...shot,place:place.id}, baseLight:place.light,ages:{...ages}, subject:text(shot.subject,180), scenery:text(shot.scenery,150),
        required:Array.isArray(shot.required)?shot.required.filter(id=>typeof id==='string'):[],poster:clamp(shot.poster,0,1,null), view:'', light:['day','evening','night'].includes(shot.light)?shot.light:place.light,
        cast, opening, steps, actorStarts, show, focus, scale, follow };
      shotPlans.push(plan);
      for(const step of steps) if(step.age) ages[step.actor]=step.age;
      const actors=cast.map((role,i)=>({role,x:cast.length===1?50:21+58*i/(cast.length-1),floor:84,scale:1,
        ...scene.composition?.actors?.find(a=>a.role===role)}));
      for(const a of sample({actors},plan,1).actors) {
        if(steps.some(s=>s.actor===a.role||s.target===a.role)||a.mount||a.carrier)
          locations.set(a.role,{...a,place:place.id});
      }
    }
    for (const plan of shotPlans) {
      plan.reserved = [...new Set(shotPlans.filter(shot => shot.id === plan.id)
        .flatMap(shot => shot.opening.filter(item=>!item.embedded).map(item => item.type)))].sort();
    }
    return shotPlans;
  }

  function canAttach(items,id,parent){
    if(!items.has(parent)) return false;
    const visited=new Set([id]);
    while(items.has(parent)){
      if(visited.has(parent)) return false;
      visited.add(parent);
      const node=items.get(parent);
      parent=node.on||node.container;
    }
    return true;
  }

  function sample(layout, plan, phase) {
    const factor=layout.personFactor||1;
    const sizes={baby:.32,child:.68,teen:.91,adult:1,elder:.96};
    const actors = layout.actors.map(a => {
      const start = plan.actorStarts?.[a.role];
      return { ...a, rig:start?.rig,size:start?.size,age:plan.ages?.[a.role],scale:factor*(sizes[plan.ages?.[a.role]]||start?.size||a.scale),wet:start?.wet,carrier:start?.carrier,mount:start?.mount,lift:start?.lift||0,pose:start?.pose||a.pose, x: start?.x ?? a.x, floor: start?.floor ?? a.floor, facing: start?.facing || a.facing, hidden: !!start?.hidden };
    });
    const items = new Map(plan.opening.map(item => [item.id, { ...item }]));
    const anchors=new Map((plan.painted||[]).map(p=>[p.id,p]));
    function anchored(item,depth=0){
      if(!item?.on||depth>12||item.holder||item.container) return item;
      const base=anchored(items.get(item.on),depth+1);
      if(!base) return item;
      const point=!base.holder&&(base.on||base.x===base.baseX)&&anchors.get(base.id);
      const photoCenter=item.type==='photo'&&point?57*item.scale*100/(layout.stageH||690):0;
      return {...item,visible:item.visible&&base.visible,x:(point?point.x:base.x)+(item.dx||0),
        floor:base.floor,elevation:(point?base.floor-point.y:base.elevation)+(item.rise||0)-photoCenter,
        order:(base.order||0)+1};
    }
    for (const [index, step] of plan.steps.entries()) {
      const end = plan.steps[index+1]?.start ?? 1;
      const fraction = Math.min(1, Math.max(0, (phase-step.start)/(end-step.start)));
      if(fraction<=0) break;
      const t=1-Math.pow(1-fraction,step.tempo||1);
      const progress=t*t*(3-2*t);
      const actor = actors.find(a=>a.role===step.actor);
      const target = actors.find(a=>a.role===step.target);
      const item = anchored(items.get(step.object));
      if (actor) {
        delete actor.aim;
        actor.acting = Math.sin(Math.PI*Math.min(1,t/.19))*(-9)*(step.prep??.35)
          + (t>.82?Math.sin((t-.82)*Math.PI/.18)*2:0);
        if(item && item.holder!==actor.role && !step.facing) actor.facing=item.x<actor.x?'left':'right';
        const gaze=items.get(step.gaze)||actors.find(p=>p.role===step.gaze)||target;
        if(gaze&&!step.facing) actor.facing=gaze.x<actor.x?'left':'right';
        if(step.age||step.size){
          actor.size=sizes[step.age]||step.size;
          actor.scale=mix(actor.scale,actor.size*factor,progress);
          if(step.age&&progress>.5) actor.age=step.age;
        }
        actor.shock=step.shock?Math.sin(progress*Math.PI):0;
        actor.splash=step.splash?Math.sin(progress*Math.PI):0;
        if(step.do==='carry' && target){
          target.carrier=actor.role;
          target.mount='';
          target.carryFraction=progress;
        }
        if(step.do==='release' && target){
          target.carrier='';
          if(['sad','worried'].includes(target.face)&&!step.face) actor.face='worried';
          const startX=actor.x+(actor.facing==='left'?-5:5);
          target.x=mix(startX,step.x??startX,progress);
          if(step.x!=null&&Math.abs(step.x-actor.x)<23)
            actor.x=mix(actor.x,clamp(step.x+(step.x>=actor.x?-25:25),7,93,actor.x),progress);
          target.floor=step.floor??actor.floor;
          target.lift=mix(9,step.elevation??0,progress);
          target.pose=step.pose;
          target.rig={angle:mix(-65,step.rig.angle,progress)};
        }
        if(['walk','run','enter','leave','mount','dismount'].includes(step.do)) actor.wet=false;
        if(step.do==='flight'&&item){
          const source=anchored(items.get(step.from));
          const begin=anchors.get(source?.id)||source;
          const dest=anchors.get(item.id);
          const u=Math.min(1,t/.76);
          const startX=begin?.x??actor.x,endX=dest?.x??item.x;
          actor.mount='';actor.carrier='';
          actor.x=mix(startX,endX,u);
          actor.floor=mix(source?.floor??actor.floor,dest?.y??item.floor,u);
          actor.facing=endX<startX?'left':'right';
          actor.lift=mix(actor.lift,item.elevation,u)+4*u*(1-u)*step.arc;
          actor.wet=u===1&&(step.splash||item.type==='pool');
          actor.pose=actor.wet?'sit':'stand';
          actor.rig=u===1?null:{angle:72*Math.sin(Math.PI*u),near:[82,-212],far:[-68,-172]};
          actor.splash=(step.splash||item.type==='pool')&&t>.72?Math.sin(Math.PI*(t-.72)/.28):0;
          actor.shock=source?.type==='laser-fence'&&t<.22?Math.sin(t*Math.PI/.22):0;
        }
        if(step.do==='mount' && item){
          actor.carrier='';
          actor.pose=step.pose;
          actor.x=mix(actor.x,item.x,progress);
          actor.floor=mix(actor.floor,item.floor,progress);
          const button=['gold-button','red-button'].includes(item.type);
          actor.lift=mix(actor.lift,step.elevation??(button?4:12),progress)
            +(button?Math.sin(progress*Math.PI)*13:0);
          if(progress===1) actor.mount=item.id;
        }
        if(step.do==='dismount'){
          actor.mount=''; actor.pose='stand';
          actor.lift*=1-progress;
          actor.x=mix(actor.x,step.x??actor.x,progress);
        }
        if(step.do==='pose'){
          actor.pose=step.pose;
          actor.x=mix(actor.x,step.x??actor.x,progress);
          actor.floor=mix(actor.floor,step.floor??actor.floor,progress);
          actor.lift=mix(actor.lift,step.elevation??actor.lift,progress);
          const defaults={near:[42,-110],far:[-33,-110],foot:[32,-4],back:[-32,-4]};
          const rig={angle:mix(actor.rig?.angle||0,step.rig.angle,progress)};
          for(const key of Object.keys(defaults)){
            if(step.rig[key]) rig[key]=step.rig[key].map((n,i)=>mix((actor.rig?.[key]||defaults[key])[i],n,progress));
          }
          actor.rig=rig;
        } else if(!['face','look','turn','light','flight'].includes(step.do)) actor.rig=null;
        if (step.do === 'hide' && item?.holder === actor.role) actor.hideProgress = progress;
        if (step.facing) actor.facing = step.facing;
        if (step.face && progress >= 0.2) actor.face = step.face;
        if (step.laugh) actor.laugh = Math.sin(progress * Math.PI * 4) * (1-progress);
        if (['walk','run','enter','leave'].includes(step.do)) {
          actor.mount=''; actor.lift=0;
          const edge = step.facing === 'left' ? 8 : 92;
          if (step.do === 'enter') { actor.x = mix(100-edge, step.x ?? actor.x, progress); actor.hidden = false; }
          else actor.x = mix(actor.x, step.x ?? (step.do === 'leave' ? edge : actor.x), progress);
          actor.floor = mix(actor.floor, step.floor ?? actor.floor, progress);
          for(const box of plan.blockers||[]){
            const distance=Math.max(box.left-actor.x,actor.x-box.right,0);
            if(distance<9&&actor.floor>=box.top-2&&actor.floor<box.bottom+3)
              actor.floor=mix(actor.floor,Math.min(97,box.bottom+3),1-distance/9);
          }
          actor.pose = progress < 1 ? 'walk' : 'stand';
          actor.stride = Math.sin(progress * Math.PI * (step.do === 'run' ? 8 : 4));
          if (step.do === 'leave' && progress === 1) actor.hidden = true;
        } else if (step.do === 'bend' || step.do === 'stand') {
          actor.pose = step.do === 'stand' && progress === 1 ? 'stand' : 'bend';
          actor.bend = step.do === 'bend' ? progress : 1-progress;
        } else if (['reach','take','give','put','open','close','pack','hide','pull','push'].includes(step.do)) {
          actor.pose = step.do === 'hide' ? 'stand' : 'reach';
          const at = ['give','reach'].includes(step.do) && target ? target : step.do === 'pack' ? items.get(step.container) : item;
          if (at && step.do !== 'hide' && at.holder !== actor.role) {
            actor.facing = at.x < actor.x ? 'left' : 'right';
            const receiving = step.do === 'take' && !at.holder;
            const support=items.get(at.container)||at;
            if(!actor.mount && !actor.carrier && !['pull','push'].includes(step.do)){
              const approach=Math.min(1,progress/.4);
              const gap=Math.min(15,Math.max(8,12*actor.scale));
              if(Math.abs(actor.x-support.x)>gap)
                actor.x=mix(actor.x,support.x+Math.sign(actor.x-support.x)*gap,approach);
              actor.floor=mix(actor.floor,support.floor,approach);
            }
            const originX = actor.x + (actor.facing === 'left' ? -7 : 7);
            const maxReachX = Math.max(actor.x-20, Math.min(actor.x+20, at.x));
            const container = receiving && items.get(at.container);
            const reachX = container ? container.x+(container.type==='drawer'?7:0) : receiving?at.x:maxReachX;
            const reachFloor = container?.floor ?? at.floor;
            const reachHeight = receiving ? Math.max(at.elevation || 0, container ? container.elevation+(container.type==='cabinet'?14:8) : 0)*(layout.stageH||690)/100-(at.grab?.[1]||0)*at.scale+(at.type==='lantern'&&!at.hung?116*at.scale:0) : at.grab?.[1] ? -at.grab[1]*at.scale : 85;
            const progressToContact = receiving ? Math.min(progress/0.56, (1-progress)/0.44) : Math.min(1, progress*3);
            actor.aim = { x: mix(originX,reachX,progressToContact), offset: (at.grab?.[0]||0)*(at.scale||1)*progressToContact, floor: mix(actor.floor-actor.lift,reachFloor,progressToContact),
              height: mix(128*actor.scale,reachHeight,progressToContact) };
            if (receiving && !container && (at.elevation || 0) < 7) { actor.pose = 'bend'; actor.bend = Math.sin(Math.PI*progress); }
          }
        }
      }
      if (item && step.next && ['pull','push'].includes(step.do)) {
        const slide=Math.max(0,(progress-.28)/.72);
        const x = mix(item.x, step.next.x, slide), floor = mix(item.floor, step.next.floor, slide);
        const grip = (person, side) => {
          person.pose = 'pull';
          person.x = mix(person.x, Math.max(7,Math.min(93,x+side*21)), Math.min(1,progress/.28));
          person.facing = side < 0 ? 'right' : 'left';
          person.aim = { x, offset: item.type === 'bench' ? side*73*item.scale : 0, floor, height: (item.type === 'bench' ? 52 : 48)*item.scale };
        };
        const side = actor && target ? (actor.x <= target.x ? -1 : 1) : actor?.x <= x ? -1 : 1;
        if (actor) grip(actor, side);
        if (target) grip(target, -side);
      }
      if (!item || !step.next) continue;
      let after = anchored({ ...step.next });
      if (['roll','slide','pull','push','put'].includes(step.do) && progress < 1) {
        const x = item.holder && actor ? actor.x + (actor.facing === 'left' ? -7 : 7) : item.x;
        const move=['pull','push'].includes(step.do)?Math.max(0,(progress-.28)/.72):progress;
        after = { ...after,on:'', x: mix(x, after.x, move), floor: mix(item.floor, after.floor, move),
          elevation: mix(item.holder ? 19 : item.elevation, after.elevation, progress) };
      } else if (['give','take','pack','hide','reveal','show'].includes(step.do) && progress < 0.56) after = { ...item };
      if(step.do==='hang' && actor){
        const u=Math.min(1,progress/.76);
        const sign=after.x>=actor.x?1:-1;
        actor.facing=sign>0?'right':'left';
        const height=(layout.stageH||690)/100;
        const rest=128*actor.scale/height;
        actor.x=mix(actor.x,clamp(after.x-sign*20,7,93,50),u);
        actor.floor=mix(actor.floor,after.floor,u);
        actor.pose='stand';
        after.x=mix(actor.x+sign*9,after.x,u);
        after.floor=actor.floor;
        after.elevation=mix(rest+actor.lift,after.elevation,u);
        after.hung=u===1; after.lifting=u<1;
        const release=Math.max(0,(progress-.76)/.24);
        actor.aim={x:mix(after.x,actor.x+sign*9,release),offset:0,floor:actor.floor,
          height:mix(after.elevation,rest+actor.lift,release)*height};
      }
      if(step.do==='put' && actor && progress<1){
        actor.aim={x:after.x,offset:0,floor:after.floor,height:after.elevation*(layout.stageH||690)/100};
        if(after.elevation<10){actor.pose='bend';actor.bend=1-after.elevation/10;}
      }
      if (step.do === 'hide' && item.holder && !item.concealed) after.hideProgress = progress;
      if (step.do === 'open' || step.do === 'close') after.door = mix(item.door ?? (item.open ? 1 : 0), step.do === 'open' ? 1 : 0, progress);
      if(actor && ['open','close'].includes(step.do) && ['door','drawer'].includes(item.type)){
        const door=item.type==='door', k=item.scale;
        actor.aim={x:item.x,floor:item.floor,
          offset:k*(door?50-105.6*after.door:-19+38*after.door),
          height:k*(door?127:53-9*after.door)};
        if(!door){actor.pose='bend';actor.bend=.65;}
      }
      if (step.do === 'roll') after.rotation = progress*900;
      if (step.do === 'pack' && progress >= 0.56 && items.has(step.container)) {
        items.set(step.container, { ...items.get(step.container), open: false });
      }
      items.set(after.id, after);
    }
    for(const step of plan.steps){
      if(step.do!=='carry'||phase>=step.start) continue;
      const helper=actors.find(a=>a.role===step.actor),person=actors.find(a=>a.role===step.target);
      if(helper?.face==='happy'&&['sad','worried'].includes(person?.face)) helper.face='worried';
    }
    for(const a of actors){
      const carrier=actors.find(p=>p.role===a.carrier);
      if(carrier){
        const u=a.carryFraction??1, sign=carrier.facing==='left'?-1:1;
        a.x=mix(a.x,carrier.x+sign*5,u);
        a.floor=mix(a.floor,carrier.floor+.1,u);
        a.lift=mix(a.lift,carrier.lift+Math.max(0,(135*carrier.scale-98*a.scale)*100/(layout.stageH||690)),u);
        a.facing=carrier.facing;
        a.rig={angle:-65*u,foot:[42,-23],back:[26,-29]};
        carrier.supporting=u;
        if(carrier.face==='happy'&&['sad','worried'].includes(a.face)) carrier.face='worried';
        carrier.aim={x:a.x,offset:20*sign,floor:a.floor,height:a.lift*(layout.stageH||690)/100+98*a.scale};
      }
      const seat=items.get(a.mount);
      if(seat){a.x=seat.x; a.floor=seat.floor;}
    }
    const props = [];
    const visibleIds = Array.isArray(plan.show) ? new Set(plan.show) : null;
    for (const value of items.values()) {
      const item=anchored(value);
      if (!item.visible || visibleIds && !visibleIds.has(item.id)) continue;
      const holder = actors.find(a=>a.role===item.holder && !a.hidden);
      if (item.holder && !holder) continue;
      const parent = items.get(item.container);
      const opening = parent?.door ?? (parent?.open ? 1 : 0);
      if (item.container && (!parent?.visible || parent.container || opening <= 0.35)) continue;
      const x = (parent?.x ?? item.x) + (parent?.type === 'drawer' ? 7*opening : 0);
      const floor = parent?.floor ?? item.floor;
      const elevation = parent ? Math.max(item.elevation, parent.elevation + (parent.type === 'cabinet' ? 14 : 8)) : item.elevation;
      const conceal = item.hideProgress ?? (item.concealed ? 1 : 0);
      const type = conceal >= 1 ? item.type === 'gift' && holder && item.peek !== false ? 'gift-ribbon' : '' : item.type;
      if (!type) continue;
      const painted=plan.painted?.find(p=>p.id===item.id);
      props.push({ painted:painted&&!holder&&!parent&&!item.hung&&
          !plan.steps.some(s=>s.object===item.id&&['roll','slide','push','pull','put','hang','open','close'].includes(s.do)) &&
          (item.on||item.baseX==null||item.x===item.baseX) ? painted:null,id: item.id, type, x, floor, hand: holder?.role || '', behind: conceal > 0.55, conceal, elevation,
        scale: item.scale, effect: { foreheadKiss:item.foreheadKiss,lifting:item.lifting,carried:!!holder,paths:item.paths,grab:item.grab,hung:item.hung,lit:item.lit,sway:Math.sin(phase*2*Math.PI)*4, phase: item.door ?? (item.open ? 1 : 0), rotation: item.rotation || 0 },
        order: parent ? 1 : item.order||0 });
    }
    return { ...layout, actors: actors.filter(a=>!a.hidden), props };
  }

  globalThis.StoryDirector = { compile, sample, completeCast };
})();
