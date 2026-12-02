(() => {
  const limit=(n,min,max)=>Math.min(max,Math.max(min,n));
  function ground(plan,map) {
    if (!map || !plan) return plan;
    const floor=y=>Number.isFinite(y)?Math.min(96,Math.max(map.floor,y)):y;
    const correct=item=>{
      if(!item) return item;
      const p={...item,floor:floor(item.floor)};
      const anchor=map.points.find(a=>a.id===p.id && (p.hung?a.kind==='hook':!p.holder&&!p.container&&p.elevation>0&&a.kind==='surface'));
      const base=map.points.find(a=>a.id===p.id&&a.kind==='base'&&['door','cabinet','drawer','counter','bench','chair','bed'].includes(p.type));
      if(base&&!p.holder&&(!p.home||p.home===p.place)){
        p.x=limit(base.x+p.x-(p.baseX??p.x),7,93);
        p.floor=floor(base.y+item.floor-(p.baseFloor??item.floor));
      }
      if(anchor){p.x=anchor.x;p.elevation=limit(p.floor-anchor.y,0,65);}
      return p;
    };
    return {...plan,blockers:map.blockers,opening:plan.opening.map(correct),
      actorStarts:Object.fromEntries(Object.entries(plan.actorStarts||{}).map(([k,a])=>[k,{...a,floor:floor(a.floor)}])),
      steps:plan.steps.map(s=>({...s,floor:floor(s.floor),next:correct(s.next)}))};
  }

  function pose(points,aspect) {
    const ids=[11,12,15,16,23,24,27,28];
    if(ids.some(i=>!Number.isFinite(points?.[i]?.x)||!Number.isFinite(points[i].y)||points[i].visibility<.35)) return null;
    const mid=(a,b,k)=>(points[a][k]+points[b][k])/2;
    const x=mid(23,24,'x'), y=mid(23,24,'y');
    const dx=(mid(11,12,'x')-x)*aspect,dy=mid(11,12,'y')-y;
    const torso=Math.hypot(dx,dy);
    if(torso<.04) return null;
    const k=83/torso;
    const ankle=Math.max(points[27].y,points[28].y);
    const joint=(i,foot=false)=>[limit((points[i].x-x)*aspect*k,-145,145),
      limit(foot?(points[i].y-ankle)*k-4:(points[i].y-y)*k-98,-295,-4)];
    return {near:joint(15),far:joint(16),foot:joint(27,true),back:joint(28,true),
      lean:dx*k,crouch:limit(83+dy*k,0,65)};
  }

  async function extract(file,role) {
    const video=document.createElement('video');
    video.muted=true;
    video.playsInline=true;
    video.preload='auto';
    const url=URL.createObjectURL(file);
    let model;
    const wait=(event,run)=>new Promise((resolve,reject)=>{
      const done=ok=>{
        clearTimeout(timer);
        video['on'+event]=video.onerror=null;
        ok?resolve():reject(Error('Không đọc được clip. Hãy thử MP4.'));
      };
      const timer=setTimeout(()=>done(false),15000);
      video['on'+event]=()=>done(true);
      video.onerror=()=>done(false);
      run();
    });
    try {
      await wait('loadeddata',()=>video.src=url);
      if(!(video.duration>.25 && video.duration<=30)) throw Error('Chọn clip dài 1–30 giây.');
      const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
      const {PoseLandmarker,FilesetResolver}=await import(base+'/vision_bundle.mjs');
      model=await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base+'/wasm'),{
        baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'},
        runningMode:'VIDEO',numPoses:1
      });
      const frames=[];
      for(let i=0;i<32;i++){
        const t=(video.duration-.04)*i/31;
        if(i) await wait('seeked',()=>video.currentTime=t);
        const result=model.detectForVideo(video,t*1000);
        frames.push(pose(result.landmarks[0],video.videoWidth/video.videoHeight));
        result.close?.();
      }
      if(frames.filter(Boolean).length<20) throw Error('Cần thấy rõ cả người, bàn tay và chân trong clip.');
      let last=frames.find(Boolean);
      return {role,frames:frames.map(frame=>(last=frame||last))};
    } finally {
      model?.close();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    }
  }
  globalThis.StageMotion={ground,pose,extract};
})();
