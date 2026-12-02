(() => {
  'use strict';

  const roles = ['MAIN','SECOND','THIRD','FOURTH','FIFTH','SIXTH','SEVENTH','EIGHTH','CROWD'];
  const actions = ['walk','run','turn','look','bend','stand','reach','take','put','give','roll','pull','push','open','close','pack','hide','reveal','show','face','leave','enter'];
  const slug = /^[a-z][a-z0-9_-]{0,39}$/;
  const clamp = (n, low, high, fallback) => Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
  const text = (value, max) => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ').slice(0,max) : '';
  const mix = (a,b,t) => a + (b-a)*t;

  function compile(raw, scenes, acceptsProp) {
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
      const cast = Array.isArray(shot.cast) ? [...new Set(shot.cast.filter(role => roles.includes(role)))].slice(0, 8)
        : Array.isArray(scene.visibleCast) ? scene.visibleCast.filter(role => roles.includes(role)) : [];
      const entrants = new Set(shot.steps.filter(s => s?.do === 'enter').map(s => s.actor));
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
      for (const step of shot.steps.slice(0, 8)) {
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
              Object.assign(next, item.holder ? { concealed: true } :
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
          next, x, floor, facing, face, cue: text(step.cue, 100) });
      }
      let boundary = 0;
      const narration = scene.text || '';
      for (const [i, step] of steps.entries()) {
        const hint = i ? narration.indexOf(step.cue) : 0;
        const baseline = i / steps.length;
        step.start = Math.min(1 - (steps.length-i)*0.065, Math.max(boundary,
          step.cue && hint >= 0 ? mix(baseline, hint/Math.max(1,narration.length), 0.6) : baseline));
        boundary = step.start + 0.065;
      }
      motionCount += steps.length;
      shotPlans.push({ ...place, cast, opening, steps, actorStarts });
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
        if (step.facing) actor.facing = step.facing;
        if (step.face) actor.face = step.face;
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
            const reachX = Math.max(actor.x-16, Math.min(actor.x+16, at.x));
            actor.aim = { x: mix(actor.x, reachX, Math.min(1, progress*3)), offset: 0,
              floor: Math.min(at.floor, actor.floor), height: step.do === 'take' && !at.holder ? (at.elevation || 0)*5 : 85 };
            if (step.do === 'take' && !at.holder && (at.elevation || 0) < 7) { actor.pose = 'bend'; actor.bend = Math.sin(Math.PI*progress); }
          }
        }
      }
      if (target && item && ['pull','push'].includes(step.do)) {
        const x = mix(item.x, step.next.x, progress);
        target.pose = 'reach';
        target.facing = x < target.x ? 'left' : 'right';
        target.aim = { x: Math.max(target.x-17, Math.min(target.x+17, x)), offset: 0, floor: item.floor, height: 58 };
      }
      if (!item || !step.next) continue;
      let after = { ...step.next };
      if (['roll','pull','push','put'].includes(step.do) && progress < 1) {
        const x = item.holder && actor ? actor.x + (actor.facing === 'left' ? -7 : 7) : item.x;
        after = { ...after, x: mix(x, after.x, progress), floor: mix(item.floor, after.floor, progress),
          elevation: mix(item.holder ? 19 : item.elevation, after.elevation, progress) };
      } else if (['give','take','pack','hide','reveal','show'].includes(step.do) && progress < 0.56) after = { ...item };
      if (step.do === 'open' || step.do === 'close') after.door = mix(item.door ?? (item.open ? 1 : 0), step.do === 'open' ? 1 : 0, progress);
      if (step.do === 'roll') after.rotation = progress*900;
      if (step.do === 'pack' && progress >= 0.56 && items.has(step.container)) {
        items.set(step.container, { ...items.get(step.container), open: false });
      }
      items.set(after.id, after);
    }
    const props = [];
    for (const item of items.values()) {
      if (!item.visible) continue;
      const holder = actors.find(a=>a.role===item.holder && !a.hidden);
      if (item.holder && !holder) continue;
      const parent = items.get(item.container);
      if (item.container && (!parent?.visible || parent.container || !parent.open && !(parent.door > 0.35))) continue;
      const x = parent?.x ?? item.x, floor = parent?.floor ?? item.floor;
      const elevation = parent ? Math.max(item.elevation, parent.elevation + (parent.type === 'cabinet' ? 14 : 8)) : item.elevation;
      const type = item.concealed ? item.type === 'gift' && holder ? 'gift-ribbon' : '' : item.type;
      if (!type) continue;
      props.push({ type, x, floor, hand: holder?.role || '', behind: item.concealed, elevation,
        scale: item.scale, effect: { phase: item.door ?? (item.open ? 1 : 0), rotation: item.rotation || 0 },
        order: parent ? 1 : 0 });
    }
    return { ...layout, actors: actors.filter(a=>!a.hidden), props };
  }

  globalThis.StoryDirector = { compile, sample };
})();
