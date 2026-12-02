(() => {
  'use strict';

  const roles = ['MAIN', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'CROWD'];
  const colors = ['#c65f45', '#417e80', '#b08137', '#697da0', '#a16887', '#5a8064', '#896752', '#746794', '#597388'];
  const poses = ['stand', 'sit', 'kneel', 'hips', 'reach', 'walk', 'bend', 'pull', 'unlock'];
  const faces = ['neutral', 'happy', 'angry', 'sad', 'surprised', 'worried'];
  const edges = [17, 83];
  const clean = (value, limit) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '';
  const bounded = (value, fallback, lo, hi) => Number.isFinite(value) ? Math.max(lo, Math.min(hi, value)) : fallback;

  function chooseFace(text) {
    if (/tức giận|nổi giận|giận dữ|bực|\bangry\b|\bfurious\b/iu.test(text)) return 'angry';
    if (/lo lắng|lo sợ|\bworried\b/iu.test(text)) return 'worried';
    if (/buồn|khóc|\bsad\b|\bcries\b/iu.test(text)) return 'sad';
    if (/ngạc nhiên|bất ngờ|\bsurprised\b/iu.test(text)) return 'surprised';
    return /vui vẻ|mỉm cười|cười|\bsmiles?\b|\bhappy\b/iu.test(text) ? 'happy' : 'neutral';
  }

  const hairOptions = ['swept', 'short', 'long', 'curly', 'bald'];
  const headOptions = ['round', 'long', 'square'];
  const hairColors = { blonde: '#d9ab57', gray: '#9d938d', dark: '#382c29', brown: '#73513d', red: '#a05d40' };
  const outfits = { suit: '#273549', blue: '#496f91', red: '#ad5546', green: '#527b5f', yellow: '#cc9947', pink: '#ac7087', purple: '#786893', brown: '#83644e' };
  function profile(info = {}, role = 'MAIN') {
    const name = String(info.nm || role), visual = String(info.visual || '');
    const i = [...name].reduce((n, char) => (n * 31 + char.codePointAt(0)) >>> 0, 0);
    const trump = /donald trump|^trump$/i.test(name);
    const sample = info.profile || {};
    const identity=visual.split('=')[1]?.trim().split(/[:(]/)[0]||name;
    const baby=/^(?:em bé|bé sơ sinh|trẻ sơ sinh|newborn|infant|baby)(?:$| )/iu.test(identity);
    const mother=/^(?:mẹ|bà mẹ|mother|mom)(?: |$)/iu.test(name)||/= *(?:mẹ|mother|mom)[: (]/iu.test(visual);
    const hair = (hairOptions.includes(sample.hair) && sample.hair) || (trump ? 'swept' :
      baby || /bald|hói/i.test(visual) ? 'bald' : /long hair|tóc dài/i.test(visual) ? 'long' :
      /curly|tóc xoăn/i.test(visual) ? 'curly' : mother?'long':hairOptions[i % 4]);
    const hairColor = Object.hasOwn(hairColors, sample.hairColor) ? sample.hairColor :
      trump || /blond|tóc vàng/i.test(visual) ? 'blonde' : /gray hair|grey hair|white hair|tóc bạc/i.test(visual) ? 'gray' : 'dark';
    const head = headOptions.includes(sample.head) ? sample.head : trump ? 'square' : headOptions[i % headOptions.length];
    const child = /\bbé\b|cậu bé|cô bé|child|young boy|young girl|little boy|little girl|^bé /iu.test(identity) ||
      /\b(child|kid|boy|girl)\b|trẻ em/iu.test(visual);
    const suit = trump || /\bsuit\b|vest/i.test(visual);
    const cloth = suit ? 'suit' : Object.keys(outfits).slice(1).find(color => new RegExp('\\b' + color + '\\s+(?:shirt|hoodie|dress|jacket|coat|sweater|blouse)', 'i').test(visual));
    return { hair, hairColor, head, child,baby, suit, cloth,
      glasses: typeof sample.glasses === 'boolean' ? sample.glasses : /đeo kính|glasses/i.test(visual),
      beard: typeof sample.beard === 'boolean' ? sample.beard : /\bbeard\b|có râu/iu.test(visual),
      warm: trump || /tan skin|warm skin|da ngăm/i.test(visual) };
  }

  const actionRules = [
    ['bendSearch', /(?:cúi(?: xuống)? (?:nhìn|tìm)|nhìn dưới gầm|cúi người|bends? (?:down|to look)|looks? under)/iu],
    ['placeMarble', /(?:đặt|để|hạ)(?:\s+(?:nhẹ|chiếc|nhỏ))?\s+viên bi[^.!?]{0,35}(?:sàn|đất|gầm|dưới bàn|dưới quầy)|(?:places?|sets?) (?:the |a )?marble (?:on|under|down)/iu],
    ['rollMarble', /(?:viên bi[^.!?]{0,75}(?:lăn|chui)|(?:lăn|thả) viên bi|marble[^.!?]{0,50}rolls?)/iu],
    ['pullBench', /(?:kéo (?:cái |chiếc )?(?:ghế|nghế|băng ghế)|pulls? (?:the |a )?(?:bench|seat))/iu],
    ['openCabinet', /(?:mở (?:cửa )?tủ|(?:opens?|unlocks?) (?:the |a )?(?:glass )?cabinet)/iu],
    ['handOver', /(?:(?:trao|đưa|chuyền) [^.!?]{1,50} cho |hands? [^.!?]{1,50} to )/iu],
    ['pickUp', /(?:nhặt (?:lấy )?(?:chiếc |cái )?|picks? up )/iu]
  ];
  const actionProps = { bendSearch: ['counter','marble'], placeMarble: ['marble'], rollMarble: ['bench','marble'], pullBench: ['bench','key','blocks'],
    openCabinet: ['cabinet','key','gift'], handOver: [], pickUp: [] };
  function detectAction(scene, continuity) {
    const text = String(scene.text || ''), brief = String(scene.image || ''), raw = scene.composition?.action;
    const matches = actionRules.map(([id, pattern]) => {
      const match = pattern.exec(text);
      return { id, match: match && !/(?:chưa|không|đừng|định|muốn|sắp)\s+(?:[\p{L}]+\s+){0,2}$/iu.test(text.slice(0, match.index)) ? match : null };
    }).filter(rule => rule.match).sort((a, b) => a.match.index - b.match.index);
    const rolling = /(?:^|[.!?]\s*)(?:nó|viên bi|it|the marble)\s+lăn[^.!?]*/iu.exec(text);
    if (rolling && /viên bi|\bmarble\b/iu.test(text + ' ' + brief + ' ' + continuity.previousText)) {
      matches.push({ id: 'rollMarble', match: rolling });
    }
    return matches.find(rule => rule.id === raw?.id) || matches.sort((a, b) => a.match.index - b.match.index)[0];
  }

  function actionPlan(scene, actors, selected, firstRole) {
    const text = String(scene.text || ''), brief = String(scene.image || ''), raw = scene.composition?.action;
    if (!selected) return null;
    const id = selected.id;
    const eligible = id !== 'rollMarble' && !actors.length;
    if (eligible) return null;
    const roleMatch = brief.split('\n')[0].match(/\b(?:MAIN|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH)\b/)?.[0];
    const actor = actors.find(a => a.role === firstRole) || actors.find(a => a.role === raw?.actor) || actors.find(a => a.role === roleMatch) || actors[0];
    const target = actors.find(a => a.role === raw?.target && a !== actor) || actors.find(a => a !== actor);
    if (id === 'handOver' && !target) return null;
    const cue = clean(raw?.cue, 80);
    const start = text.indexOf(cue);
    return { id, actor: actor?.role || '', target: target?.role || '', item: inferProp(selected.match[0]),
      at: Math.max(0.08, Math.min(0.8, (cue && start >= 0 ? start : selected.match.index) / Math.max(text.length, 1))),
      props: actionProps[id].filter(type => {
        const detail = text + ' ' + brief;
        if (type === 'marble' && id === 'bendSearch') return /viên bi|marble/iu.test(detail);
        if (type === 'bench' && id === 'rollMarble') return /gầm ghế|ghế dài|bench/iu.test(detail);
        if (type === 'counter') return /dưới quầy|gầm quầy|dưới bàn|counter/iu.test(detail);
        if (type === 'blocks') return /khối gỗ|xếp hình|blocks/iu.test(detail);
        if (type === 'key') return /chìa khóa|\bkey\b/iu.test(detail);
        if (type === 'gift') return /hộp quà|món quà|\bgift\b/iu.test(detail);
        return true;
      }) };
  }

  function inferProp(text) {
    const tags = [
      ['marble', /viên bi|\bmarble\b/iu], ['gift', /hộp quà|món quà|\bgift\b/iu],
      ['blocks', /xếp hình|khối gỗ|toy blocks|building blocks|\bblocks\b/iu],
      ['key', /chìa khóa|\bkeys?\b/iu], ['phone', /điện thoại|\bphone\b/iu],
      ['cup', /cái cốc|cốc nước|tách trà|\bcup\b|\bmug\b/iu], ['book', /quyển sách|cuốn sách|\bbook\b/iu],
      ['letter', /lá thư|phong bì|\benvelope\b|\bletter\b/iu], ['box', /cái hộp|chiếc hộp|\bbox\b/iu],
      ['cash', /tiền mặt|xấp tiền|\bcash\b/iu], ['bag', /túi xách|\bbag\b/iu]
    ];
    return tags.find(([, pattern]) => pattern.test(text))?.[0] || '';
  }

  function mentionedActors(text, cast) {
    const title = value => value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') || '';
    const haystack = ' ' + title(text) + ' ';
    return roles.flatMap(role => {
      const full = title(String(cast[role]?.nm || ''));
      if (!full) return [];
      const last = full.split(' ').at(-1);
      const forms = [full];
      const visual = String(cast[role]?.visual || '');
      if (/cậu bé|bé trai|\b(?:boy|son)\b/iu.test(full + ' ' + visual)) forms.push('cậu bé', 'bé trai');
      if (/cô bé|bé gái|\b(?:girl|daughter)\b/iu.test(full + ' ' + visual)) forms.push('cô bé', 'bé gái');
      if (last.length >= 3 && !['boy','girl','bé','child','man','woman'].includes(last)) forms.push(last);
      const index = Math.min(...forms.map(name => haystack.indexOf(' ' + name + ' ')).filter(i => i >= 0));
      return Number.isFinite(index) ? [{role,index}] : [];
    }).sort((a,b) => a.index-b.index).map(a => a.role);
  }

  function plan(scene, cast, acceptsProp, continuity = { previousText: '', previousRoles: [] }) {
    const raw = scene.composition || {}, narration = scene.text || '', brief = scene.image || '';
    const type = brief.match(/^\[(PERSON|PLACE|OBJECT)\]/i)?.[1]?.toUpperCase();
    const referenced = [...new Set(brief.split('\n')[0].match(/\b(?:MAIN|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|CROWD)\b/g) || [])];
    const named = mentionedActors(narration, cast);
    const visible = Array.isArray(scene.visibleCast) ? scene.visibleCast : [...new Set([...referenced, ...named])];
    const wide = /^\[(?:PERSON|PLACE|OBJECT)\]\s*\[WIDE\]/i.test(brief);
    const close = /^\[(?:PERSON|PLACE|OBJECT)\]\s*\[(?:CLOSE|XCLOSE)\]/i.test(brief);
    const rawActors = Array.isArray(raw.actors) ? raw.actors : [];
    const selected = detectAction(scene, continuity);
    const active = selected?.id;
    const needsPair = active === 'pullBench' && /hai người|cả hai|hai cha con|hai mẹ con|together|both/iu.test(narration);
    const acting = ['bendSearch', 'placeMarble', 'pullBench', 'openCabinet'].includes(active);
    let firstRole = acting ? named[0] : '';
    if (!firstRole && acting && /^(?:ông|bà|anh ấy|cô ấy|cậu ấy)\s/iu.test(narration)) {
      firstRole = continuity.previousRoles[0] || mentionedActors(continuity.previousText, cast)[0] || 'MAIN';
    }
    const recovered = active === 'rollMarble' ? [...named, ...visible] : acting
      ? [...named, firstRole, raw.action?.actor, ...visible, ...rawActors.map(a => a?.role), ...referenced] : visible;
    const actorRoles = [...new Set([...recovered, ...rawActors.filter(a => a?.role === 'CROWD').map(a => a.role)])].filter(role => roles.includes(role));
    if (acting && !actorRoles.length) actorRoles.push(continuity.previousRoles[0] || 'MAIN');
    if (needsPair && actorRoles.length < 2) {
      const partner = [...continuity.previousRoles, ...roles.filter(role => cast[role]?.nm), 'MAIN', 'SECOND']
        .find(role => roles.includes(role) && role !== 'CROWD' && !actorRoles.includes(role));
      if (partner) actorRoles.push(partner);
    }
    firstRole ||= acting ? actorRoles[0] : '';
    if (!actorRoles.length && type === 'PERSON' && !Array.isArray(scene.visibleCast) && active !== 'rollMarble') actorRoles.push('MAIN');
    const chosen = actorRoles.slice(0, 6);
    const size = wide ? 0.79 : close && chosen.length < 2 ? 1.21 : 1;
    const actors = !acting && active !== 'rollMarble' && (type === 'PLACE' || type === 'OBJECT') ? [] : chosen.map((role, index) => {
      const actor = rawActors.find(item => item?.role === role) || {};
      const x = chosen.length === 1 ? 50 : 21 + index * 58 / (chosen.length - 1);
      const personCue = chosen.length === 1 || index === 0 ? narration + ' ' + brief.split('\n')[0] : '';
      const inferredPose = /chống hông|hands on hips/iu.test(personCue) ? 'hips' : /ngồi|\bsits?\b/iu.test(personCue) ? 'sit' : /đi bộ|\bwalks?\b/iu.test(personCue) ? 'walk' : 'stand';
      const childScale = profile(cast[role], role).child ? 0.66 : 1;
      const defaultSize = (scene.direction ? 1 : size) * (chosen.length > 3 ? 0.67 : chosen.length === 3 ? 0.84 : 1) * childScale;
      return {
        role, x: bounded(actor.x, x, ...edges), floor: bounded(actor.floor, chosen.length === 1 ? 84 : 81 + 5 * (index % 2), 70, 91),
        scale: profile(cast[role],role).baby?.29:bounded(actor.scale, defaultSize, 0.48, Math.min(chosen.length > 3 ? 0.88 : 1.28, childScale < 1 ? 0.82 : 1.28)),
        facing: ['left', 'right'].includes(actor.facing) ? actor.facing : x > 50 ? 'left' : 'right',
        face: faces.includes(actor.face) ? actor.face : chooseFace(personCue),
        pose: poses.includes(actor.pose) ? actor.pose : inferredPose
      };
    });
    const props = [];
    for (const item of (Array.isArray(raw.props) ? raw.props : []).slice(0, 4)) {
      const type = clean(item?.type, 30);
      if (!acceptsProp(type)) continue;
      const hand = actors.some(a => a.role === item.hand) ? item.hand : '';
      props.push({ type, hand, x: bounded(item.x, 53, 13, 87), floor: bounded(item.floor, 87, 65, 95),
        scale: bounded(item.scale, hand ? 0.45 : actors.length ? 0.8 : 1.65, 0.28, 2.2) });
    }
    const guessedProp = inferProp(brief + ' ' + narration);
    if (!props.length && guessedProp && type !== 'PLACE' && acceptsProp(guessedProp)) {
      props.push({ type: guessedProp, hand: '', x: 53, floor: 88, scale: actors.length ? 0.8 : 1.65 });
    }
    return {
      actors, props, action: actionPlan(scene, actors, selected, firstRole), place: clean(raw.place, 64).toLowerCase(), background: clean(raw.background, 300),
      light: ['day', 'evening', 'night'].includes(raw.light) ? raw.light : ''
    };
  }

  function staged(layout, phase) {
    const action = layout.action;
    if (!action) return layout;
    const { id, actor, target } = action;
    const picked = () => {
      if (!action.item) return props.find(p => p.hand === actor);
      return props.find(p => p.type === action.item) || { type: action.item, scale: 0.55 };
    };
    const left = layout.actors.find(a => a.role === actor);
    const right = layout.actors.find(a => a.role === target);
    const shift = (from, to) => from + (to - from) * phase;
    let props = layout.props.filter(p => !action.props.includes(p.type));
    let actors = layout.actors.map(a => ({ ...a }));
    const add = (type, x, floor, scale, effect, alpha) => {
      if (action.props.includes(type)) props.push({ type, x, floor, scale, effect, alpha });
    };
    const placeActor = (role, changes) => { const a = actors.find(item => item.role === role); if (a) Object.assign(a, changes); };
    if (id === 'bendSearch') {
      placeActor(actor, { pose: 'bend', bend: phase, x: 29, facing: 'right' });
      add('counter', 65, 88, 1.26);
      add('marble', 51, 89, 0.8);
    } else if (id === 'placeMarble') {
      placeActor(actor, { pose: 'bend', bend: 0.78 + 0.22 * phase, x: 35, facing: 'right', aim: { x: 60, offset: 0, floor: 89, height: 52 * (1 - phase) } });
      add('marble', 60, 89, 1, { lift: 52 * (1 - phase) });
    } else if (id === 'rollMarble') {
      const bench = action.props.includes('bench');
      if (actors.length === 1) actors[0] = { ...actors[0], x: 40, floor: 84, facing: 'right' };
      add('marble', shift(18, bench ? 74 : 85), shift(90, 85.6), 1 + 0.2 * phase, { rotation: phase * 900 });
      add('bench', 74, 88, 1.3);
    } else if (id === 'pullBench') {
      const bench = shift(55, 35);
      placeActor(actor, { x: shift(23, 17), pose: 'pull', facing: 'right', aim: { x: bench, offset: -74, floor: 89, height: 57 } });
      placeActor(target, { x: shift(86, 67), pose: 'pull', facing: 'left', aim: { x: bench, offset: 74, floor: 89, height: 57 } });
      add('key', 55, 86, 0.86, 0, Math.max(0, phase * 2 - 0.55));
      if (action.props.includes('blocks')) add('blocks', 61, 91, 0.44);
      add('bench', shift(55, 35), 89, 1.1);
    } else if (id === 'openCabinet') {
      placeActor(actor, { x: 83, pose: 'unlock', facing: 'left', aim: { x: 56, offset: (38 - 77 * phase) * 1.18, floor: 89, height: (79 - 6 * phase) * 1.18 } });
      add('cabinet', 56, 89, 1.18, { phase, gift: action.props.includes('gift') });
      if (action.props.includes('key')) props.push({ type: 'key', hand: actor, x: 0, floor: 0, scale: 0.36 });
    } else if (id === 'handOver' && left && right) {
      const item = picked();
      if (item) {
        props = props.filter(p => p !== item && p.type !== item.type);
        placeActor(actor, { pose: 'reach', facing: left.x < right.x ? 'right' : 'left' });
        placeActor(target, { pose: 'reach', facing: left.x < right.x ? 'left' : 'right' });
        props.push({ ...item, hand: '', x: shift(0.66 * left.x + 0.34 * right.x, 0.34 * left.x + 0.66 * right.x),
          floor: shift(left.floor - 13, right.floor - 13), scale: Math.min(item.scale, 0.62) });
      }
    } else if (id === 'pickUp' && left) {
      const item = picked();
      if (item) {
        placeActor(actor, { pose: 'bend', bend: Math.sin(Math.PI * phase) });
        props = props.filter(p => p !== item && p.type !== item.type);
        props.push({ ...item, hand: '', x: left.x + (left.facing === 'left' ? -8 : 8),
          floor: shift(left.floor, left.floor - 12), scale: Math.min(item.scale, 0.6) });
      }
    }
    return { ...layout, actors, props };
  }

  function foreground(layout, width, height, drawProp, cast, phase = 0.65) {
    layout.stageH=height/Math.min(width/(height>width?390:640),height/600);
    layout = layout.direction && globalThis.StoryDirector ? StoryDirector.sample(layout, layout.direction, phase) : staged(layout, phase);
    const unit = Math.min(width / (height > width ? 390 : 640), height / 600);
    const stageWidth = width / unit;
    const y = a => (a.floor-(a.lift||0)) * height / (100 * unit);
    const x = a => a.x * stageWidth / 100;
    const handPoint = (a, prop, scale) => {
      const dir = a.facing === 'left' ? -1 : 1;
      const conceal = prop?.conceal || 0;
      if (conceal) return [x(a) + dir*scale*(47-89*conceal), y(a) - scale*(128-20*conceal)];
      if (a.aim) return [x(a.aim)+a.aim.offset, y(a.aim)-a.aim.height];
      if(a.rig?.near){
        const [u,v]=a.rig.near, angle=(a.rig.angle||0)*Math.PI/180;
        return [x(a)+dir*scale*(u*Math.cos(angle)-(v+98)*Math.sin(angle)),y(a)+scale*(u*Math.sin(angle)+(v+98)*Math.cos(angle)-98)];
      }
      return [x(a)+dir*45*scale, y(a)-(['sit','kneel'].includes(a.pose) ? 79 : 128)*scale];
    };
    const propAt = (prop, a, scale = 1) => {
      let [px,py] = a ? handPoint(a,prop,scale) : [x(prop),y(prop)-(prop.elevation||0)*height/(100*unit)];
      const size = a && ['gift','gift-ribbon','box'].includes(prop.type) ? Math.min(prop.scale,1.1*scale) : prop.scale;
      if (a && prop.type === 'gift-ribbon') py -= 22*scale;
      if(a && prop.effect?.grab){px-=prop.effect.grab[0]*size;py-=prop.effect.grab[1]*size;}
      if(prop.type==='conveyor'&&!a&&!prop.effect?.paths?.length){
        const ends=layout.props.filter(p=>['printer','safe'].includes(p.type)&&Math.abs(p.floor-prop.floor)<6)
          .sort((l,r)=>l.x-r.x);
        if(ends.length===2&&ends[0].x<prop.x&&ends[1].x>prop.x){
          const edge=p=>(p.type==='printer'?91:78)*p.scale;
          const left=x(ends[0])+edge(ends[0]),right=x(ends[1])-edge(ends[1]);
          if(right>left) return `<g transform="translate(${(right+left)/2} 0) scale(${(right-left)/(242*size)} 1)">${drawProp(prop.type,0,py,size,stageWidth,prop.effect)}</g>`;
        }
      }
      return drawProp(prop.type,px,py,size,stageWidth,prop.effect);
    };
    const layers = layout.props.filter(p => !p.hand&&!p.painted).map(p => ({ floor: (p.type==='pool'?0:p.floor) + (p.order || 0) * 0.01,
      svg: Number.isFinite(p.alpha) ? `<g opacity="${Math.min(1, p.alpha)}">${propAt(p)}</g>` : propAt(p) }));
    for (const actor of layout.actors) {
      const faceProfile = profile(cast[actor.role], actor.role);
      if(actor.age==='elder') faceProfile.hairColor='gray';
      if(actor.age==='baby'){faceProfile.hair='bald';faceProfile.beard=false;faceProfile.suit=false;}
      if(actor.shock>.02) layers.push({floor:actor.floor+2,svg:`<g transform="translate(${x(actor)} ${y(actor)}) scale(${actor.scale})" opacity="${actor.shock}" fill="#fff797" stroke="#65dafa" stroke-width="4">
        <path d="M-88-260l18 71-24 2 38 74-14-52 27-3Z M98-220l-37 65 25 2-36 65 57-81-25-2Z"/></g>`});
      if(actor.wet) layers.push({floor:actor.floor+.2,svg:`<g transform="translate(${x(actor)} ${y(actor)}) scale(${actor.scale})">
        <ellipse cy="-25" rx="75" ry="32" fill="#43b5c4"/><path d="M-70-39q22-22 40-18m8 0h29m31 3q35 8 38 23M-46-8q44 13 95-2" stroke="#c3f8ed" stroke-width="4" fill="none"/></g>`});
      if(actor.splash>.02) layers.push({floor:actor.floor+1,svg:`<g transform="translate(${x(actor)} ${y(actor)}) scale(${actor.splash})" fill="#7cdce4" stroke="#dcffff" stroke-width="4"><ellipse rx="130" ry="19"/><path d="M-76 0Q-108-88-144-100Q-67-84-28-20L0-5Q80-92 113-87L54 0"/><circle cx="-100" cy="-121" r="7"/><circle cx="123" cy="-104" r="9"/></g>`});
      const color = outfits[faceProfile.cloth] || colors[roles.indexOf(actor.role)] || colors.at(-1);
      const dir = actor.facing === 'left' ? -1 : 1;
      const scale = actor.scale * (layout.actors.length > 3 && height > width ? 0.76 : 1);
      const held = layout.props.filter(p => p.hand === actor.role);
      const infant=actor.age==='baby'||(!actor.age&&faceProfile.baby);
      const seated = infant || actor.pose === 'sit' || actor.pose === 'kneel';
      const clock=phase*(layout.seconds||3)+roles.indexOf(actor.role)*.57;
      const clip=layout.reference;
      const rig=clip?.role===actor.role && clip.frames?.length
        ? clip.frames[Math.round(phase*(clip.frames.length-1))] : actor.rig||{};
      const angle=actor.aim||held.length&&!actor.rig?.near?0:actor.rig?.angle||0;
      const bob=Math.abs(actor.stride||0)*4;
      const body = infant?-34:seated ? -54 : -98;
      const bending = actor.pose === 'bend' ? Math.max(0.15, actor.bend ?? 0.8) : 0;
      const top = (seated ? -111 : -181 + bending * 61)+Math.sin(clock*3)*1.6-bob+(rig.crouch||0);
      const shoulder = bending*68+(actor.acting||0)+Math.sin(clock*2)*1.4+(rig.lean||0);
      const stride = actor.stride || 0;
      // Two equal bones meet at the intersection of circles around the joints.
      // Allow extension on distant contacts so a locked grip stays connected.
      const chain=(sx,sy,[tx,ty],length,bend)=>{
        const dx=tx-sx, dy=ty-sy, distance=Math.hypot(dx,dy)||1;
        const arc=bend*Math.sqrt(Math.max(0,length*length-distance*distance/4));
        return `M${sx} ${sy} L${(sx+tx)/2+dy*arc/distance} ${(sy+ty)/2-dx*arc/distance} L${tx} ${ty}`;
      };
      const foot=(side)=>{
        const track=side>0?rig.foot:rig.back;
        const end=track&&!actor.mount?track:seated?[side>0?42:-18,-4]:
          actor.pose==='walk'?[side*stride*40,-4-Math.max(0,side*stride)*9]:[side*25,-4];
        return chain(side*6,body,end,seated?42:49,1)+'h15';
      };
      const legs=infant?'M-9-33 Q-46-24-29-8h12 M9-33 Q46-24 29-8h12':foot(1)+foot(-1);
      const location = (actor.aim || held.length) ? handPoint(actor,held[0],scale) : null;
      const nearHand = location ? angle && actor.rig?.near ? actor.rig.near :
        [(location[0]-x(actor))/(dir*scale),(location[1]-y(actor))/scale]
        : rig.near || (actor.pose==='hips'?[22,body-7]:[shoulder+31-stride*28,top+86]);
      const farHand = actor.supporting ? [-32,body-10-35*actor.supporting] : rig.far || (actor.pose==='hips'?[-20,body-8]:[shoulder-31+stride*28,top+86]);
      const arm=(side,hand)=>{
        const path=chain(shoulder+side*19,top+9,hand,41,side);
        return `<path d="${path}" stroke="#211b1b" stroke-width="12"/><path d="${path}" stroke="${color}" stroke-width="6.5"/>`;
      };
      const palm = (hand, radius=5.8) => `<circle cx="${hand[0]}" cy="${hand[1]}" r="${radius}" fill="#f3d3aa" stroke-width="2.4"/>`;
      const mouth = { neutral: 'M-6 20 H14', happy: 'M-10 15 Q5 40 23 15', angry: 'M-13 29 Q5 7 23 26',
        sad: 'M-10 27 Q6 11 21 27', surprised: 'M2 19 C2 7 15 7 15 19 C15 32 2 32 2 19Z', worried: 'M-9 23 Q6 12 21 24' }[actor.face];
      const brows = actor.face === 'angry' ? '<path d="M-23 -14l13 8m20-1 15-9"/>' :
        actor.face === 'sad' || actor.face === 'worried' ? '<path d="M-24 -9l13-7m19 1 16 7"/>' : '';
      const anger = actor.face === 'angry' ? '<path d="M-55 -26l-9-8m13 0-3-12m9 9 4-8" stroke="#a74738" stroke-width="3.2"/>' : '';
      const glasses = faceProfile.glasses ? '<path d="M-31 -5h19v13h-19z M9-5h19v13H9z M-12 0H9" stroke-width="2.7"/>' : '';
      const hairPath = {
        swept: 'M-45 -16 Q-54 -49 -25 -51 Q-5 -63 28 -46 Q54 -47 50 -30 Q40 -17 24 -22 L36 -35 Q23 -34 14 -20 Q17 -31 6 -28 L-18 -11 L-19 -26 Q-29 -19 -43 -16Z',
        short: 'M-45 -14 Q-48 -42 -27 -47 Q-6 -54 19 -48 Q41 -52 47 -20 L37 -14 L28 -27 L16 -20 L8 -28 L-5 -19 L-16 -27 L-35 -12Z',
        long: 'M-48 17 Q-64 -21 -37 -43 Q-5 -62 26 -46 Q56 -43 53 18 L48 42 L30 41 Q42 20 34 -10 L10 -30 Q-6 -13 -35 -11 L-36 37 L-51 42Z',
        curly: 'M-47 -10 Q-60 -21 -45 -34 Q-42 -52 -24 -46 Q-8 -61 7 -49 Q25 -61 32 -44 Q50 -48 51 -29 Q56 -16 40 -13 L26 -27 Q11 -16 2 -26 Q-12 -15 -23 -25Z',
        bald: ''
      }[faceProfile.hair];
      const head = faceProfile.head === 'square' ? '<path d="M-44 -18Q-41 -44 0 -45Q43 -44 46 -18L42 20Q39 41 17 44H-17Q-43 40-44 20Z"/>' :
        faceProfile.head === 'long' ? '<ellipse rx="42" ry="48"/>' : '<ellipse rx="47" ry="44"/>';
      const hair = hairPath ? `<path d="${hairPath}" fill="${hairColors[faceProfile.hairColor]}" stroke-width="4"/>` : '';
      const beard = faceProfile.beard ? '<path d="M-29 22 Q0 52 29 22 Q24 45 0 47 Q-24 44 -29 22Z" fill="#594238" stroke-width="2.8"/>' : '';
      const torsoLength = Math.hypot(shoulder, body - top);
      const tilt = Math.atan2(shoulder, body - top) * 180 / Math.PI;
      const hem = Math.max(40, torsoLength - 4);
      const torso = faceProfile.suit
        ? `<path d="M-23 0Q-27 4-26 14L-20 ${hem}Q0 ${hem + 5} 20 ${hem}L26 14Q26 4 23 0Z" fill="${color}"/>
          <path d="M-10 1L0 30L10 1" fill="#f7efe5"/><path d="M-3 5h6l2 22-5 5-5-5Z" fill="#a1453b"/>
          <path d="M-20 6l9 11m31-11-9 11" stroke="#62738a" stroke-width="2"/><circle cy="${hem - 10}" r="1.7" fill="#c2cad0" stroke="none"/>`
        : `<path d="M-20 1Q-24 2-24 12L-19 ${hem}Q0 ${hem + 4} 19 ${hem}L24 12Q24 2 20 1Z" fill="${color}"/>
          <path d="M-9 1Q0 12 9 1" stroke="#fff6e6" stroke-width="2.5"/><path d="M-15 ${hem - 7}Q0 ${hem - 4} 15 ${hem - 7}" stroke="#211b1b" stroke-opacity=".35" stroke-width="2"/>`;
      const drawing = `<ellipse cx="${x(actor)}" cy="${actor.floor*height/(100*unit)+2}" rx="${58 * scale}" ry="${10 * scale}" fill="#402b25" opacity="${actor.carrier?0:.21}"/>
        <g transform="translate(${x(actor)} ${y(actor)}) scale(${dir * scale} ${scale}) rotate(${angle} 0 -98)" fill="none" stroke="#211b1b" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">
          <path d="${legs} M0 ${body} L${shoulder} ${top}"/>
          ${arm(-1,farHand)}${palm(farHand)}
          <g transform="translate(${shoulder} ${top - (infant?60:40) - Math.abs(actor.laugh || 0) * 9}) rotate(${Math.sin(clock)*1.8+(actor.aim?Math.max(-21,Math.min(18,(nearHand[1]+160)*.26)):0)+bending * 21 + (actor.laugh || 0) * 8}) scale(${infant?1.42:1})">
            <g fill="${faceProfile.warm ? '#f3d3aa' : '#fff6e6'}" stroke-width="6.5">${head}</g>${hair}${beard}
            ${infant?'<path d="M-7-40q20 4 10 15q-8 5-10-3" stroke-width="3"/><path d="M-30 10h9m41 0h9" stroke="#efa992" stroke-width="6"/>':''}
            <g transform="translate(4 0) scale(1 ${phase<.96&&clock%3.2>2.98?.16:1})"><circle cx="-16" cy="1" r="4.5" fill="#211b1b" stroke="none"/><circle cx="16" cy="1" r="4.5" fill="#211b1b" stroke="none"/></g>
            <g stroke-width="4.7">${brows}<path d="${mouth}"/>${glasses}${anger}</g>
          </g><g transform="translate(${shoulder} ${top}) rotate(${tilt})" stroke-width="3.5">${torso}</g>
          ${arm(1,nearHand)}${!actor.aim && !held.length ? palm(nearHand) : ''}
        </g>${held.filter(prop=>!prop.behind).map(prop=>propAt(prop,actor,scale)).join('')}`;
      const behind = held.filter(prop=>prop.behind).map(prop=>propAt(prop,actor,scale)).join('');
      layers.push({ floor: actor.floor, svg: behind+drawing });
      if (location && (!held[0]?.behind || actor.aim)) {
        const gripSvg = `<circle cx="${location[0]}" cy="${location[1]}" r="${6*scale}" fill="#f3d3aa" stroke="#211b1b" stroke-width="${2.4*scale}"/>`;
        layers.push({ floor: Math.max(actor.floor,actor.aim?.floor || 0)+0.025, svg: gripSvg });
      }
    }
    const p=layout.direction;
    if(p?.baseLight&&p.light!==p.baseLight){
      const color=p.light==='night'?'#152550':p.light==='evening'?'#f08e50':'#fff1cd';
      layers.push({floor:999,svg:`<rect width="${stageWidth}" height="${height/unit}" fill="${color}" opacity="${p.light==='night'?.48:.22}"/>`});
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g transform="scale(${unit})">${layers.sort((a, b) => a.floor - b.floor).map(layer => layer.svg).join('')}</g></svg>`;
  }

  function backgroundPrompt(aspect, description, light, objectBrief, excluded = []) {
    return [
      `A single ${aspect} illustrated story background, edge to edge. No people, faces, figures, silhouettes, lettering, numbers, or watermark.`,
      description, light && `Time and lighting: ${light}.`,
      'Hand-painted 2D picture-book environment with refined dark warm-brown outlines, softly textured surfaces, balanced terracotta, muted teal and warm neutral colors. Use natural color accents appropriate to the setting.',
      'Show environmental depth with coherent eye-level perspective. Keep the lower 40 percent an open ground plane for separately drawn characters. Put furniture and other fixed scenery to the sides and rear. Keep upper left relatively quiet.',
      excluded.length && `Keep the foreground clear. Omit these objects anywhere in the background because they will be illustrated separately: ${excluded.join(', ')}.`,
      objectBrief && `This scene centers on a visible physical detail of the setting: ${objectBrief}`
    ].filter(Boolean).join(' ');
  }

  globalThis.SceneSvg = { plan, foreground, backgroundPrompt, profile, hairOptions, headOptions, faces, poses };
})();
