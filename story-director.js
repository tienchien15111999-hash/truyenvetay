(() => {
  'use strict';

  const roles = ['MAIN','SECOND','THIRD','FOURTH','FIFTH','SIXTH','SEVENTH','EIGHTH','CROWD'];
  const actions = ['walk','run','turn','look','bend','stand','reach','take','put','give','roll','pull','push','open','close','pack','hide','reveal','show','face','leave','enter'];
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
    for (const place of raw.places.slice(0, 40)) {
      if (!slug.test(place?.id || '') || !text(place.background, 300)) continue;
      if (!places.has(place.id)) places.set(place.id, {
        id: place.id, background: text(place.background, 300),
        light: ['day','evening','night'].includes(place.light) ? place.light : 'day'
      });
    }
    if (!places.size) return null;
    const initial = new Map();
    for (const item of raw.objects.slice(0, 100)) {
      if (!slug.test(item?.id || '') || initial.has(item.id) || !places.has(item.place) || !slug.test(item.type || '') || !acceptsProp(item.type)) continue;
      initial.set(item.id, {
        id: item.id, type: item.type, place: item.place,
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
    const shots = new Map(raw.shots.filter(shot => Number.isInteger(shot?.id)).map(shot => [shot.id, shot]));
    const shotPlans = [];
    const current = new Map(initial);
    const locations = new Map();
    let motionCount = 0;
    for (const [index, scene] of scenes.entries()) {
      const shot = shots.get(index + 1);
      const place = places.get(shot?.place);
      if (!place || !Array.isArray(shot.steps)) return null;
      const narration = scene.text || '';
      const youngGirl = actionAfterGirl.test(narration) ? girlRole(characters) : '';
      const laugh = youngGirl && laughingGirl.test(narration);
      const reaction = laugh && /^(?:cô bé|bé gái|em gái)(?:\s+(?:vừa|bỗng|liền))?\s+(?:bật cười|cười)[.!…\s]*$/iu.test(narration.trim());
      const fullCast = Array.isArray(shot.cast) ? shot.cast : scene.visibleCast || [];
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
      const actorStarts = Object.fromEntries(cast.filter(role => locations.get(role)?.place === place.id).map(role => {
        const { x, floor, facing, hidden } = locations.get(role);
        return [role, { x, floor, facing, hidden: entrants.has(role) && hidden === true }];
      }));
      // Carried objects travel with a character when a shot changes location.
      for (const [id, item] of current) {
        let parent = item;
        const seen = new Set([id]);
        while (parent.container && !seen.has(parent.container) && current.has(parent.container)) {
          seen.add(parent.container);
          parent = current.get(parent.container);
        }
        if (cast.includes(parent.holder) && item.place !== place.id) current.set(id, { ...item, place: place.id });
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
        const needsObject = ['take','put','give','roll','pull','push','open','close','pack','hide','reveal','show'].includes(step.do);
        if (needsObject && !next || ['take','put','give','pack'].includes(step.do) && !actor ||
            step.do === 'give' && !target || step.do === 'pack' && (!container || container.id === item.id || container.place !== place.id)) continue;
        if (!actor && !needsObject) continue;
        if (next) {
          switch (step.do) {
            case 'take':
              if (!item.visible || item.holder && item.holder !== actor ||
                  item.concealed && !item.container || item.container && !current.get(item.container)?.open) continue;
              Object.assign(next, { holder: actor, container: '', visible: true, concealed: false, elevation: 0 });
              break;
            case 'give':
              if (item.holder !== actor) continue;
              Object.assign(next, { holder: target, concealed: false }); break;
            case 'put': case 'roll': case 'pull': case 'push':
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
        steps.push({ do: step.do, actor, target, object: next?.id || '', container: container?.id || '',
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
      motionCount += steps.length;
      const active = [...new Set(steps.flatMap(step => [step.object, step.container]).filter(Boolean))];
      const matches = opening.filter(item => propTerms[item.type]?.test(narration) ||
        cast.includes(item.holder) || steps.some(step => step.do === 'open' && step.object === item.container)).map(item => item.id);
      // World state and what the camera sees are separate. Include every interacted prop, then at most two supporting props.
      const support = [...new Set([...(Array.isArray(shot.show) ? shot.show : []), ...matches])]
        .filter(id => opening.some(item => item.id === id) && !active.includes(id)).slice(0, 2);
      const show = reaction ? [] : [...active, ...support];
      const follow = steps.find(step => step.do === 'roll' && current.get(step.object)?.type === 'marble')?.object || '';
      const focus = reaction ? youngGirl : cast.includes(shot.focus) || show.includes(shot.focus) ? shot.focus :
        active[0] || cast[0] || show[0] || '';
      const brief = scene.image || '';
      const scale = reaction ? 'close' : ['wide','medium','close','detail'].includes(shot.scale) ? shot.scale :
        /\[XCLOSE\]/i.test(brief) ? 'detail' : /\[CLOSE\]/i.test(brief) ? 'close' :
          /\[WIDE\]/i.test(brief) ? 'wide' : 'medium';
      shotPlans.push({ ...place, cast, opening, steps, actorStarts, show, focus, scale, follow });
    }
    for (const plan of shotPlans) {
      plan.reserved = [...new Set(shotPlans.filter(shot => shot.id === plan.id)
        .flatMap(shot => shot.opening.map(item => item.type)))].sort();
    }
    return motionCount || initial.size ? shotPlans : null;
  }

  function sample(layout, plan, phase) {
    const actors = layout.actors.map(a => {
      const start = plan.actorStarts?.[a.role];
      return { ...a, x: start?.x ?? a.x, floor: start?.floor ?? a.floor, facing: start?.facing || a.facing, hidden: !!start?.hidden };
    });
    const items = new Map(plan.opening.map(item => [item.id, { ...item }]));
    for (const [index, step] of plan.steps.entries()) {
      const end = plan.steps[index+1]?.start ?? 1;
      const progress = Math.min(1, Math.max(0, (phase-step.start)/(end-step.start)));
      if (progress <= 0) break;
      const actor = actors.find(a=>a.role===step.actor);
      const target = actors.find(a=>a.role===step.target);
      const item = items.get(step.object);
      if (actor) {
        delete actor.aim;
        if (step.do === 'hide' && item?.holder === actor.role) actor.hideProgress = progress;
        if (step.facing) actor.facing = step.facing;
        if (step.face && progress >= 0.2) actor.face = step.face;
        if (step.laugh) actor.laugh = Math.sin(progress * Math.PI * 4) * (1-progress);
        if (['walk','run','enter','leave'].includes(step.do)) {
          const edge = step.facing === 'left' ? 8 : 92;
          if (step.do === 'enter') { actor.x = mix(100-edge, step.x ?? actor.x, progress); actor.hidden = false; }
          else actor.x = mix(actor.x, step.x ?? (step.do === 'leave' ? edge : actor.x), progress);
          actor.floor = mix(actor.floor, step.floor ?? actor.floor, progress);
          actor.pose = progress < 1 ? 'walk' : 'stand';
          actor.stride = Math.sin(progress * Math.PI * (step.do === 'run' ? 8 : 4));
          if (step.do === 'leave' && progress === 1) actor.hidden = true;
        } else if (step.do === 'bend' || step.do === 'stand') {
          actor.pose = step.do === 'stand' && progress === 1 ? 'stand' : 'bend';
          actor.bend = step.do === 'bend' ? progress : 1-progress;
        } else if (['reach','take','give','put','open','close','pack','hide','pull','push'].includes(step.do)) {
          actor.pose = step.do === 'hide' ? 'stand' : 'reach';
          const at = step.do === 'give' && target ? target : step.do === 'pack' ? items.get(step.container) : item;
          if (at && step.do !== 'hide' && at.holder !== actor.role) {
            actor.facing = at.x < actor.x ? 'left' : 'right';
            const receiving = step.do === 'take' && !at.holder;
            const originX = actor.x + (actor.facing === 'left' ? -7 : 7);
            const maxReachX = Math.max(actor.x-20, Math.min(actor.x+20, at.x));
            const container = receiving && items.get(at.container);
            const reachX = container?.x ?? (receiving ? at.x : maxReachX);
            const reachFloor = container?.floor ?? at.floor;
            const reachHeight = receiving ? Math.max(at.elevation || 0, container?.type === 'cabinet' ? 14 : 0)*5+5 : 85;
            const progressToContact = receiving ? Math.min(progress/0.56, (1-progress)/0.44) : Math.min(1, progress*3);
            actor.aim = { x: mix(originX,reachX,progressToContact), offset: 0, floor: mix(actor.floor,reachFloor,progressToContact),
              height: mix(128*actor.scale,reachHeight,progressToContact) };
            if (receiving && !container && (at.elevation || 0) < 7) { actor.pose = 'bend'; actor.bend = Math.sin(Math.PI*progress); }
          }
        }
      }
      if (item && step.next && ['pull','push'].includes(step.do)) {
        const x = mix(item.x, step.next.x, progress), floor = mix(item.floor, step.next.floor, progress);
        const grip = (person, side) => {
          person.pose = 'pull';
          person.x = mix(person.x, Math.max(7,Math.min(93,x+side*21)), Math.min(1,progress*2));
          person.facing = side < 0 ? 'right' : 'left';
          person.aim = { x, offset: item.type === 'bench' ? side*73*item.scale : 0, floor, height: (item.type === 'bench' ? 52 : 48)*item.scale };
        };
        const side = actor && target ? (actor.x <= target.x ? -1 : 1) : actor?.x <= x ? -1 : 1;
        if (actor) grip(actor, side);
        if (target) grip(target, -side);
      }
      if (!item || !step.next) continue;
      let after = { ...step.next };
      if (['roll','pull','push','put'].includes(step.do) && progress < 1) {
        const x = item.holder && actor ? actor.x + (actor.facing === 'left' ? -7 : 7) : item.x;
        after = { ...after, x: mix(x, after.x, progress), floor: mix(item.floor, after.floor, progress),
          elevation: mix(item.holder ? 19 : item.elevation, after.elevation, progress) };
      } else if (['give','take','pack','hide','reveal','show'].includes(step.do) && progress < 0.56) after = { ...item };
      if (step.do === 'hide' && item.holder && !item.concealed) after.hideProgress = progress;
      if (step.do === 'open' || step.do === 'close') after.door = mix(item.door ?? (item.open ? 1 : 0), step.do === 'open' ? 1 : 0, progress);
      if (step.do === 'roll') after.rotation = progress*900;
      if (step.do === 'pack' && progress >= 0.56 && items.has(step.container)) {
        items.set(step.container, { ...items.get(step.container), open: false });
      }
      items.set(after.id, after);
    }
    const props = [];
    const visibleIds = Array.isArray(plan.show) ? new Set(plan.show) : null;
    for (const item of items.values()) {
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
      props.push({ id: item.id, type, x, floor, hand: holder?.role || '', behind: conceal > 0.55, conceal, elevation,
        scale: item.scale, effect: { phase: item.door ?? (item.open ? 1 : 0), rotation: item.rotation || 0 },
        order: parent ? 1 : 0 });
    }
    return { ...layout, actors: actors.filter(a=>!a.hidden), props };
  }

  globalThis.StoryDirector = { compile, sample, completeCast };
})();
