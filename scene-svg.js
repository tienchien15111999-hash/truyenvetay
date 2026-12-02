(() => {
  'use strict';

  const roles = ['MAIN', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'CROWD'];
  const colors = ['#c65f45', '#417e80', '#b08137', '#697da0', '#a16887', '#5a8064', '#896752', '#746794', '#597388'];
  const poses = ['stand', 'sit', 'kneel', 'hips', 'reach', 'walk'];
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

  function inferProp(text) {
    const tags = [
      ['blocks', /xếp hình|khối gỗ|toy blocks|building blocks|\bblocks\b/iu],
      ['key', /chìa khóa|\bkeys?\b/iu], ['phone', /điện thoại|\bphone\b/iu],
      ['cup', /cái cốc|cốc nước|tách trà|\bcup\b|\bmug\b/iu], ['book', /quyển sách|cuốn sách|\bbook\b/iu],
      ['letter', /lá thư|phong bì|\benvelope\b|\bletter\b/iu], ['box', /cái hộp|chiếc hộp|\bbox\b/iu],
      ['cash', /tiền mặt|xấp tiền|\bcash\b/iu], ['bag', /túi xách|\bbag\b/iu]
    ];
    return tags.find(([, pattern]) => pattern.test(text))?.[0] || '';
  }

  function plan(scene, cast, acceptsProp) {
    const raw = scene.composition || {}, narration = scene.text || '', brief = scene.image || '';
    const type = brief.match(/^\[(PERSON|PLACE|OBJECT)\]/i)?.[1]?.toUpperCase();
    const referenced = [...new Set(brief.split('\n')[0].match(/\b(?:MAIN|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|CROWD)\b/g) || [])];
    const named = roles.filter(role => cast[role]?.nm && narration.toLocaleLowerCase().includes(cast[role].nm.toLocaleLowerCase()));
    const visible = Array.isArray(scene.visibleCast) ? scene.visibleCast : [...new Set([...referenced, ...named])];
    const wide = /^\[(?:PERSON|PLACE|OBJECT)\]\s*\[WIDE\]/i.test(brief);
    const close = /^\[(?:PERSON|PLACE|OBJECT)\]\s*\[(?:CLOSE|XCLOSE)\]/i.test(brief);
    const rawActors = Array.isArray(raw.actors) ? raw.actors : [];
    const actorRoles = [...new Set([...visible, ...rawActors.filter(a => a?.role === 'CROWD').map(a => a.role)])].filter(role => roles.includes(role));
    if (!actorRoles.length && type === 'PERSON' && !Array.isArray(scene.visibleCast)) actorRoles.push('MAIN');
    const chosen = actorRoles.slice(0, 6);
    const size = wide ? 0.79 : close && chosen.length < 2 ? 1.21 : 1;
    const actors = type === 'PLACE' || type === 'OBJECT' ? [] : chosen.map((role, index) => {
      const actor = rawActors.find(item => item?.role === role) || {};
      const x = chosen.length === 1 ? 50 : 21 + index * 58 / (chosen.length - 1);
      const personCue = chosen.length === 1 || index === 0 ? narration + ' ' + brief.split('\n')[0] : '';
      const inferredPose = /chống hông|hands on hips/iu.test(personCue) ? 'hips' : /ngồi|\bsits?\b/iu.test(personCue) ? 'sit' : /đi bộ|\bwalks?\b/iu.test(personCue) ? 'walk' : 'stand';
      const defaultSize = size * (chosen.length > 3 ? 0.67 : chosen.length === 3 ? 0.84 : 1);
      return {
        role, x: bounded(actor.x, x, ...edges), floor: bounded(actor.floor, chosen.length === 1 ? 84 : 81 + 5 * (index % 2), 70, 91),
        scale: bounded(actor.scale, defaultSize, 0.48, chosen.length > 3 ? 0.88 : 1.28),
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
      actors, props, place: clean(raw.place, 64).toLowerCase(), background: clean(raw.background, 300),
      light: ['day', 'evening', 'night'].includes(raw.light) ? raw.light : ''
    };
  }

  function foreground(layout, width, height, drawProp, cast) {
    const unit = Math.min(width / (height > width ? 390 : 640), height / 600);
    const stageWidth = width / unit;
    const y = a => a.floor * height / (100 * unit);
    const x = a => a.x * stageWidth / 100;
    const propAt = (prop, a, scale = 1) => drawProp(prop.type, a ? x(a) + (a.facing === 'left' ? -1 : 1) * 42 * scale : x(prop),
      a ? y(a) - (a.pose === 'sit' || a.pose === 'kneel' ? 74 : 133) * scale : y(prop), prop.scale, stageWidth);
    const layers = layout.props.filter(p => !p.hand).map(p => ({ floor: p.floor, svg: propAt(p) }));
    for (const actor of layout.actors) {
      const color = colors[roles.indexOf(actor.role)] || colors.at(-1);
      const dir = actor.facing === 'left' ? -1 : 1;
      const scale = actor.scale * (layout.actors.length > 3 && height > width ? 0.76 : 1);
      const held = layout.props.filter(p => p.hand === actor.role);
      const info = cast[actor.role] || {};
      const seated = actor.pose === 'sit' || actor.pose === 'kneel';
      const body = seated ? -54 : -98;
      const top = seated ? -111 : -181;
      const legs = actor.pose === 'kneel' ? 'M0 -54 Q35 -59 47 -31 Q37 -10 16 -2 H-14 M0 -54 Q-25 -40 -24 -14 L-6 -4'
        : seated ? 'M0 -54 Q28 -60 48 -45 L48 -4 H63 M0 -54 L-30 -29 L-20 -5 H-5'
        : actor.pose === 'walk' ? 'M0 -98 L-29 -51 L-58 -5 H-37 M0 -98 L38 -53 L53 -5 H71'
        : 'M0 -98 L-25 -47 L-32 -4 H-51 M0 -98 L24 -47 L38 -4 H57';
      const arm = actor.pose === 'hips' && !held.length ? `M0 ${top} L-52 ${top + 49} L-14 ${body - 4} M0 ${top} L51 ${top + 48} L17 ${body - 2}`
        : held.length || actor.pose === 'reach' ? `M0 ${top} Q-27 ${top + 24} -20 ${body - 10} M0 ${top} Q25 ${top + 38} 42 ${seated ? -81 : -140}`
        : `M0 ${top} Q-35 ${top + 35} -33 ${body - 8} M0 ${top} Q32 ${top + 29} 34 ${body - 5}`;
      const mouth = { neutral: 'M-6 20 H14', happy: 'M-10 15 Q5 40 23 15', angry: 'M-13 29 Q5 7 23 26',
        sad: 'M-10 27 Q6 11 21 27', surprised: 'M2 19 C2 7 15 7 15 19 C15 32 2 32 2 19Z', worried: 'M-9 23 Q6 12 21 24' }[actor.face];
      const brows = actor.face === 'angry' ? '<path d="M-23 -14l13 8m20-1 15-9"/>' :
        actor.face === 'sad' || actor.face === 'worried' ? '<path d="M-24 -9l13-7m19 1 16 7"/>' : '';
      const anger = actor.face === 'angry' ? '<path d="M-55 -26l-9-8m13 0-3-12m9 9 4-8" stroke="#a74738" stroke-width="3.2"/>' : '';
      const glasses = /đeo kính|glasses/i.test(info.visual || '') ? '<path d="M-31 -5h19v13h-19z M9-5h19v13H9z M-12 0H9" stroke-width="2.7"/>' : '';
      const scarf = '<path d="M-15 -3 Q0 4 15 -3 L14 7 Q1 14 -12 7Z M9 8L20 24 29 20 17 3Z" fill="' + color + '" stroke-width="3"/>';
      const drawing = `<ellipse cx="${x(actor)}" cy="${y(actor) + 2}" rx="${58 * scale}" ry="${10 * scale}" fill="#402b25" opacity=".21"/>
        <g transform="translate(${x(actor)} ${y(actor)}) scale(${dir * scale} ${scale})" fill="none" stroke="#211b1b" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">
          <path d="${legs} M0 ${body} L0 ${top} ${arm}"/>
          <g transform="translate(0 ${top - 40})">
            <ellipse rx="47" ry="44" fill="#fff6e6" stroke-width="6.5"/>
            <circle cx="-16" cy="1" r="4.5" fill="#211b1b" stroke="none"/><circle cx="16" cy="1" r="4.5" fill="#211b1b" stroke="none"/>
            <g stroke-width="4.7">${brows}<path d="${mouth}"/>${glasses}${anger}</g>
          </g><g transform="translate(0 ${top})">${scarf}</g>
        </g>${held.map(prop => propAt(prop, actor, scale)).join('')}`;
      layers.push({ floor: actor.floor, svg: drawing });
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g transform="scale(${unit})">${layers.sort((a, b) => a.floor - b.floor).map(layer => layer.svg).join('')}</g></svg>`;
  }

  function backgroundPrompt(aspect, description, light, objectBrief) {
    return [
      `A single ${aspect} illustrated story background, edge to edge. No people, faces, figures, silhouettes, lettering, numbers, or watermark.`,
      description, light && `Time and lighting: ${light}.`,
      'Hand-painted 2D picture-book environment with refined dark warm-brown outlines, softly textured surfaces, balanced terracotta, muted teal and warm neutral colors. Use natural color accents appropriate to the setting.',
      'Show environmental depth with coherent eye-level perspective. Keep the lower 40 percent an open ground plane for separately drawn characters. Put furniture and other fixed scenery to the sides and rear. Keep upper left relatively quiet.',
      objectBrief && `This scene centers on a visible physical detail of the setting: ${objectBrief}`
    ].filter(Boolean).join(' ');
  }

  globalThis.SceneSvg = { plan, foreground, backgroundPrompt, faces, poses };
})();
