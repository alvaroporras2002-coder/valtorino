(() => {
  'use strict';

  const TAU = 2*Math.PI;
  const mix = (a,b,t) => a.map((value,i)=>value*(1-t)+b[i]*t);
  const signedPower = (x,p) => Math.sign(x)*Math.abs(x)**p;
  const unit = (v) => {
    const d=Math.hypot(...v)||1;
    return v.map(x=>x/d);
  };
  const cross = ([a,b,c],[d,e,f]) => [b*f-c*e,c*d-a*f,a*e-b*d];
  const minus = (a,b) => a.map((value,i)=>value-b[i]);
  const rgba = (hex) => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const linear = x => x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4;
  const smooth = (a,b,c) => a.map((x,k)=>(x+2*b[k]+c[k])/4);

  class Surface {
    constructor(name,color,roughness,fabric=0,metallic=0) {
      this.name=name;
      this.color=color;
      this.roughness=roughness;
      this.fabric=fabric;
      this.metallic=metallic;
      this.positions=[];
      this.indices=[];
    }
    rings(rows, count) {
      const offset=this.positions.length/3;
      for (const ring of rows) for (const point of ring) this.positions.push(...point);
      for (let i=0;i<rows.length-1;i++) for(let j=0;j<count;j++){
        const a=offset+i*count+j, b=offset+i*count+(j+1)%count;
        const c=b+count, d=a+count;
        this.indices.push(a,d,c,a,c,b);
      }
    }
    finish() {
      const positions=new Float32Array(this.positions), normals=new Float32Array(positions.length);
      const triangles=[];
      for (let i=0;i<this.indices.length;i+=3){
        const a=this.indices[i]*3,b=this.indices[i+1]*3,c=this.indices[i+2]*3;
        const u=[positions[b]-positions[a],positions[b+1]-positions[a+1],positions[b+2]-positions[a+2]];
        const v=[positions[c]-positions[a],positions[c+1]-positions[a+1],positions[c+2]-positions[a+2]];
        const n=cross(u,v);
        if(Math.hypot(...n)<1e-12)continue;
        triangles.push(a/3,b/3,c/3);
        for (const slot of [a,b,c]) for(let j=0;j<3;j++) normals[slot+j]+=n[j];
      }
      for(let i=0;i<normals.length;i+=3){
        const v=[normals[i],normals[i+1],normals[i+2]];
        normals.set(v.some(Boolean)?unit(v):[0,1,0],i);
      }
      const indices=positions.length/3>65535 ? new Uint32Array(triangles) : new Uint16Array(triangles);
      return {name:this.name,color:this.color,roughness:this.roughness,fabric:this.fabric,metallic:this.metallic,positions,normals,indices};
    }
  }

  function ringPoints(count, build) {
    return Array.from({length:count},(_,i)=>build(i*TAU/count));
  }

  function loft(surface, rows, {segments=44, power=1, drape=0, bend=0}={}) {
    surface.rings(rows.map(([y,rx,rz,x=0,z=0,frontDip=0])=>ringPoints(segments, angle=>{
      const u=Math.cos(angle),v=Math.sin(angle);
      const ripple=drape*(Math.sin(5*angle+y*29)*.55+Math.cos(9*angle-y*21)*.45);
      return [x+(rx+ripple)*signedPower(u,power),y-frontDip*Math.max(0,v)**2,
        z+(rz+ripple)*signedPower(v,power)+bend*Math.cos(y*17+angle*2)];
    })),segments);
  }

  function solid(surface, x,y,z, w,h,d, power=.35) {
    const bottom=y-h/2, top=y+h/2;
    loft(surface,[
      [bottom,0,0,x,z],[bottom,w*.43,d*.43,x,z],
      [bottom+h*.12,w*.5,d*.5,x,z],[top-h*.12,w*.5,d*.5,x,z],
      [top,w*.43,d*.43,x,z],[top,0,0,x,z]
    ],{power,segments:28});
  }

  function oval(surface,x,y,z,w,h,d) {
    const rows=Array.from({length:15},(_,i)=>{
      const a=-Math.PI/2+i*Math.PI/14;
      return [y+Math.sin(a)*h/2,Math.cos(a)*w/2,Math.cos(a)*d/2,x,z];
    });
    loft(surface,rows,{segments:32});
  }

  function pipe(surface, points, radii, sides=10, aspect=1) {
    const values=Array.isArray(radii)?radii:points.map(()=>radii);
    surface.rings(points.map((center,i)=>{
      const axis=unit(minus(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]));
      const up=Math.abs(axis[2])<.97?[0,0,1]:[0,1,0];
      const u=unit(cross(axis,up)), v=cross(u,axis);
      return ringPoints(sides,a=>center.map((c,k)=>c+values[i]*(u[k]*Math.cos(a)+aspect*v[k]*Math.sin(a))));
    }),sides);
  }

  function arc(points, steps=12) {
    const out=[points[0]];
    for(let i=0;i<points.length-1;i++){
      const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
      for(let j=1;j<=steps;j++){
        const t=j/steps;
        out.push(b.map((x,k)=>(2*x+(-a[k]+c[k])*t+(2*a[k]-5*x+4*c[k]-d[k])*t*t+(-a[k]+3*x-3*c[k]+d[k])*t*t*t)/2));
      }
    }
    return out;
  }

  function stitch(surface, points, radius=.0007) {
    const path=arc(points,10);
    for(let i=0;i<path.length-1;i+=2) pipe(surface,[path[i],path[i+1]],radius,6);
  }

  function patch(surface,x,y,w,h,zAt,corner=.32,bulge=.003) {
    const perimeter=ringPoints(28,a=>[x+w/2*signedPower(Math.cos(a),corner),y+h/2*signedPower(Math.sin(a),corner)]);
    const rings=[1,.91,.58,.01].map(scale=>perimeter.map(([px,py])=>{
      const u=x+(px-x)*scale, v=y+(py-y)*scale;
      return [u,v,zAt(u,v)+bulge*(1-scale*scale)];
    }).reverse());
    surface.rings(rings,perimeter.length);
  }

  const glyphs = {
    '0':[[[0,0],[0,1],[.62,1],[.62,0],[0,0]]], '1':[[[.12,.76],[.34,1],[.34,0]]],
    '2':[[[0,.8],[.1,1],[.57,1],[.62,.7],[0,0],[.65,0]]],
    '3':[[[0,1],[.62,1],[.35,.51],[.61,.49],[.62,.17],[.5,0],[0,0]]],
    '5':[[[.62,1],[0,1],[0,.55],[.6,.55],[.62,.1],[.51,0],[0,0]]],
    '6':[[[.62,1],[.18,1],[0,.77],[0,.07],[.17,0],[.55,0],[.62,.1],[.62,.48],[.5,.59],[0,.59]]],
    '7':[[[0,1],[.62,1],[.2,0]]], '8':[[[0,.5],[0,1],[.62,1],[.62,0],[0,0],[0,.5],[.62,.5]]],
    '9':[[[.62,.42],[.12,.42],[0,.52],[0,.9],[.11,1],[.51,1],[.62,.88],[.62,.12],[.47,0],[.08,0]]],
    'A':[[[0,0],[.31,1],[.62,0]],[[.13,.42],[.49,.42]]], 'B':[[[0,0],[0,1],[.44,1],[.62,.8],[.44,.5],[0,.5]],[[.44,.5],[.62,.27],[.52,0],[0,0]]],
    'D':[[[0,0],[0,1],[.38,1],[.62,.75],[.62,.25],[.38,0],[0,0]]],
    'E':[[[.62,1],[0,1],[0,0],[.62,0]],[[0,.52],[.46,.52]]],
    'L':[[[0,1],[0,0],[.62,0]]], 'N':[[[0,0],[0,1],[.62,0],[.62,1]]],
    'O':[[[.12,0],[0,.13],[0,.87],[.12,1],[.5,1],[.62,.87],[.62,.13],[.5,0],[.12,0]]],
    'P':[[[0,0],[0,1],[.44,1],[.62,.85],[.62,.65],[.45,.53],[0,.53]]],
    'S':[[[.62,1],[.09,1],[0,.86],[0,.59],[.62,.45],[.62,.12],[.5,0],[0,0]]],
    'T':[[[0,1],[.62,1]],[[.31,1],[.31,0]]], 'U':[[[0,1],[0,.13],[.13,0],[.5,0],[.62,.14],[.62,1]]],
    'V':[[[0,1],[.31,0],[.62,1]]], 'Y':[[[0,1],[.31,.52],[.62,1]],[[.31,.52],[.31,0]]],
    '-':[[[.04,.48],[.57,.48]]]
  };

  function embroider(surface,message,x,y,scale,zAt) {
    [...message].forEach((letter,i)=> (glyphs[letter]||[]).forEach(stroke=>{
      const mapped=stroke.map(([u,v])=>{
        const a=x+(i*.83+u)*scale,b=y+v*scale;
        return [a,b,zAt(a,b)];
      });
      pipe(surface,mapped,scale*.052,6);
    }));
  }

  const garmentSpecs = {
    '01':{shape:'tee',cut:[.257,.63,.12],detail:'gullwing-pocket'},
    '02':{shape:'tee',cut:[.241,.64,.114],detail:'bonnet'},
    '03':{shape:'tee',cut:[.238,.63,.116],detail:'tailfin-yoke'},
    '04':{shape:'tee',cut:[.239,.626,.117],detail:'round-pocket'},
    '05':{shape:'henley',cut:[.232,.655,.116],detail:'henley'},
    '06':{shape:'thermal',cut:[.214,.655,.113],detail:'kidneys'},
    '07':{shape:'tee',cut:[.234,.621,.115],detail:'windscreen'},
    '08':{shape:'hoodie',cut:[.274,.682,.139],detail:'hood-kidneys'},
    '09':{shape:'hoodie',cut:[.259,.666,.133],detail:'speed-hood'},
    '10':{shape:'zip',cut:[.253,.667,.129],detail:'vent'},
    '11':{shape:'sweat',cut:[.255,.65,.129],detail:'tailfin-cuff'},
    '12':{shape:'knit',cut:[.251,.65,.127],detail:'spoke'},
    '13':{shape:'cardigan',cut:[.251,.668,.126],detail:'grille'},
    '14':{shape:'sweat',cut:[.261,.683,.137],detail:'ds-panels'},
    '15':{shape:'chore',cut:[.262,.66,.131],detail:'four-pockets'},
    '16':{shape:'blouson',cut:[.266,.631,.133],detail:'two-flaps'},
    '17':{shape:'windbreaker',cut:[.264,.687,.122],detail:'tapered'},
    '18':{shape:'chore',cut:[.263,.699,.131],detail:'archive'},
    '19':{shape:'driving',cut:[.248,.641,.122],detail:'curved-opening'},
    '20':{shape:'blouson',cut:[.254,.643,.139],detail:'wheel-arches'},
    '21':{shape:'blouson',cut:[.248,.613,.128],detail:'fold-tab'}
  };

  function garment(id, m) {
    const {shape,cut,detail}=garmentSpecs[id];
    const [width,height,depth]=cut;
    const bottom=-height*.48, shoulder=height*.44;
    const long=!['tee','henley'].includes(shape);
    const collarType=['chore','driving','blouson'].includes(shape);
    const elastic=['hoodie','sweat','knit','blouson','windbreaker','zip'].includes(shape);
    const widthHem=width*(elastic?.89:.97);
    const bodyRows=[
      [bottom+.02,widthHem*.97,depth*.91],[bottom,widthHem,depth*.93],
      [bottom+.022,widthHem*1.01,depth*.95],[bottom+height*.18,width*.984,depth*.95],
      [bottom+height*.39,width*.97,depth],[bottom+height*.62,width*.99,depth*1.02],
      [shoulder-height*.062,width*1.01,depth*.95],[shoulder,width*.97,depth*.83],
      [shoulder+.019,width*.76,depth*.72],[shoulder+.043,width*.49,depth*.65,0,-.011,.017],
      [shoulder+.045,width*.395,depth*.624,0,-.014,.025],
      [shoulder+.041,width*.365,depth*.58,0,-.014,.025],
      [shoulder+.023,width*.365,depth*.579,0,-.014,.022]
    ];
    loft(m.body,bodyRows,{power:.62,drape:.0024,bend:.0016});
    loft(m.inner,[[bottom+.01,widthHem*.96,depth*.91],[bottom+.082,widthHem*.94,depth*.88]],{power:.62});
    const torso=bodyRows.slice(1,10).map(([y,rx,rz])=>[y,rx,rz]);
    function front(x,y){
      const edge=torso.findIndex(row=>row[0]>=y);
      const upper=edge<0?torso.length-1:Math.max(1,edge);
      const lo=torso[upper-1], hi=torso[upper];
      const proportion=Math.min(1,Math.max(0,(y-lo[0])/(hi[0]-lo[0])));
      const [,rx,rz]=mix(lo,hi,proportion);
      return rz*Math.max(.003,1-Math.abs(x/rx)**3.23)**.31+.002;
    }
    const back=(x,y)=>-front(x,y);
    const outward=(x,y)=>front(x,y)+.005;

    for (const s of [-1,1]) {
      const cuff=[s*(width+(long?.155:.10)),shoulder-(long?height*.875:.21),long?.014:.011];
      const upper=[s*(width*.65),shoulder-.109,-.004];
      const points=[upper,[s*(width-.019),shoulder-.097,-.002],
        [s*(width+.048),shoulder-.143,.004],[s*(width+(long?.104:.078)),shoulder-(long?.30:.171),.009],cuff];
      pipe(m.body,points,long?[.086,.108,.101,.079,.058]:[.078,.104,.099,.089,.082],36,long?.91:.90);
      const dir=unit(minus(cuff,points[3]));
      const rim=minus(cuff,dir.map(v=>v*(elastic?.031:.011)));
      pipe(m.trim,[rim,cuff,cuff.map((v,k)=>v+dir[k]*.003)],long?[.060,.059,.056]:[.083,.083,.077],34,.90);
      pipe(m.inner,[cuff.map((v,k)=>v+dir[k]*.002),cuff.map((v,k)=>v-dir[k]*.026)],long?[.055,.054]:[.077,.076],32,.89);
      const sign=s;
      stitch(m.thread,arc([[sign*width*.79,shoulder+.008,depth*.37],[sign*width*.96,shoulder-.031,depth*.57],
        [sign*(width+.047),shoulder-.091,.078]],3),.00068);
    }

    if(elastic) loft(m.trim,[[bottom-.003,widthHem*.989,depth*.925],[bottom+.013,widthHem*1.012,depth*.955],
      [bottom+.05,widthHem*1.025,depth*.98]],{power:.62});
    else loft(m.trim,[[bottom+.002,widthHem*1.002,depth*.938],[bottom+.009,widthHem*1.004,depth*.94]],{power:.62,drape:.0018});
    loft(m.trim,[[shoulder+.026,width*.44,depth*.676,0,-.011,.027],
      [shoulder+.043,width*.409,depth*.649,0,-.014,.027],
      [shoulder+.048,width*.384,depth*.619,0,-.014,.026]],{power:.9});

    if(shape==='hoodie'){
      const rim=(a,z,scale,y)=>[.119*scale*Math.cos(a),y+.14*scale*Math.sin(a),
        z+.022*scale*Math.sin(a)-.014*scale*Math.cos(a)**2];
      const hoodRings=[
        [-.203,0,shoulder+.096],[-.200,.43,shoulder+.105],[-.177,.83,shoulder+.135],
        [-.127,1.08,shoulder+.124],[-.065,1.08,shoulder+.128],[-.018,1.00,shoulder+.131],
        [.016,.89,shoulder+.137]
      ];
      m.body.rings(hoodRings.map(params=>ringPoints(48,a=>rim(a,...params))),48);
      m.inner.rings(hoodRings.slice(1).map(([z,s,y])=>ringPoints(48,a=>rim(a,z+.009,s*.91,y))).reverse(),48);
      const edging=ringPoints(48,a=>rim(a,.016,.89,shoulder+.137));
      pipe(m.trim,[...edging,edging[0]],.005,8);
    }
    if(collarType || shape==='zip' || shape==='windbreaker'){
      const raised=shape==='zip'||shape==='windbreaker';
      loft(m.trim,[[shoulder+.035,width*.39,depth*.605,0,-.013,.02],[shoulder+(raised?.092:.068),width*.375,depth*.587,0,-.013,.023]],{segments:36});
      if(!raised)for(const s of [-1,1]){
        const collar=[[s*.023,shoulder-.104,depth*.99],[s*.105,shoulder-.041,depth*.94],
          [s*.103,shoulder+.052,depth*.46],[s*.046,shoulder+.066,depth*.5]];
        pipe(m.body,arc(collar,5),[.022,.022,.022,.02,.019,.018,.018,.017,.016,.014,.013,.01,.008,.006,.005,.003],8,.35);
      }
    }
    const fullOpening=['chore','driving','blouson','windbreaker','cardigan'].includes(shape);
    const zipper=['zip','driving','blouson','windbreaker'].includes(shape);
    if(fullOpening || zipper || shape==='henley') {
      const end=fullOpening?bottom+.035:shoulder-.175;
      const top=shoulder+.039;
      const placket=Array.from({length:19},(_,i)=>{
        const y=end+(top-end)*i/18,x=detail==='curved-opening'?Math.sin(i*Math.PI/18)*.016:0;
        return [x,y,front(x,y)+.007];
      });
      pipe(m.trim,placket,.009,8,.34);
      if(zipper){
        pipe(m.hardware,placket,.0022,8,.72);
        solid(m.hardware,.009,top-.061,front(.009,top-.061)+.012,.010,.024,.008,.56);
      } else {
        const n=fullOpening?6:3;
        for(let i=0;i<n;i++){
          const y=end+.023+(top-end-.065)*i/Math.max(1,n-1);
          oval(m.hardware,0,y,front(0,y)+.012,.013,.013,.005);
        }
      }
    }

    function pocket(x,y,w,h,flap=false,power=.32){
      patch(m.body,x,y,w,h,outward,power,.005);
      const top=y+h*.5;
      stitch(m.thread,[[x-w*.44,top-.012,outward(x-w*.44,top-.012)+.004],
        [x-w*.42,y-h*.39,outward(x-w*.42,y-h*.39)+.004],[x+w*.4,y-h*.39,outward(x+w*.4,y-h*.39)+.004],
        [x+w*.44,top-.012,outward(x+w*.44,top-.012)+.004]]);
      if(flap) patch(m.trim,x,top-.013,w*1.04,.04,(u,v)=>outward(u,v)+.006,.52,.006);
    }
    function line(surface,path,onBack=false,r=.0014){
      const at=onBack?back:front;
      pipe(surface,arc(path.map(([x,y])=>[x,y,at(x,y)+(onBack?-.004:.004)]),7),r,8);
    }
    const chest=shoulder-.16, mid=bottom+.17, b=bottom+.11;
    switch(detail){
      case 'gullwing-pocket':
        pocket(.146,b,.099,.106,true,.61);
        embroider(m.thread,'300 SL',.113,b+.025,.008,(x,y)=>outward(x,y)+.015);
        break;
      case 'bonnet':
        line(m.thread,[[-.172,b],[-.109,b+.025],[.046,b+.023],[.144,b+.014],[.179,b]],true,.0013);
        embroider(m.thread,'E-TYPE',.103,b-.019,.008,(x,y)=>back(x,y)-.006);
        break;
      case 'tailfin-yoke':
        line(m.trim,[[-.218,chest+.105],[-.10,chest+.09],[.02,chest+.063],[.216,chest+.033]],true);
        embroider(m.thread,'P1800',.12,chest+.021,.008,(x,y)=>back(x,y)-.005);
        break;
      case 'round-pocket':
        pocket(.132,chest-.031,.095,.090,false,.65);
        embroider(m.thread,'500',.111,chest-.031,.008,(x,y)=>outward(x,y)+.006);
        break;
      case 'henley':
        embroider(m.thread,'DB5',.009,chest+.006,.007,(x,y)=>outward(x,y)+.004);
        break;
      case 'kidneys':
        for(const s of [-1,1]) for(let i=0;i<7;i++){
          const x=s*(.135+i*.006);
          line(m.trim,[[x,mid-.069],[x,mid+.014],[x,mid+.075]],false,.0012);
        }
        break;
      case 'windscreen':
        line(m.thread,[[.099,b+.012],[.124,b+.028],[.163,b+.028],[.185,b+.009]]);
        embroider(m.thread,'356',.136,b-.006,.007,outward);
        break;
      case 'hood-kidneys':
        for(const s of [-1,1]) pocket(s*.109,mid,.148,.111,false,.76);
        embroider(m.thread,'507',.076,mid+.021,.007,(x,y)=>outward(x,y)+.006);
        break;
      case 'speed-hood':
        pocket(0,mid,.272,.105,false,.69);
        line(m.thread,[[-.078,chest+.06],[-.044,chest+.082],[.043,chest+.083],[.081,chest+.063]],true);
        break;
      case 'vent':
        for(let i=0;i<3;i++) line(m.thread,[[.123,shoulder-.066-i*.011],[.177,shoulder-.059-i*.011]],false,.0012);
        embroider(m.thread,'300 SL',.122,shoulder-.112,.007,outward);
        break;
      case 'tailfin-cuff':
        line(m.trim,[[.185,chest-.077],[.115,chest+.036],[.095,shoulder-.01]],true,.0016);
        break;
      case 'spoke':
        for(let i=0;i<11;i++){
          const a=i*Math.PI/10;
          line(m.trim,[[.17,b],[.17+Math.cos(a)*.043,b+Math.sin(a)*.045],[.17+Math.cos(a)*.07,b+Math.sin(a)*.071]],true,.0013);
        }
        break;
      case 'grille':
        for(const s of [-1,1]){
          pocket(s*.13,mid,.148,.102);
          line(m.trim,[[s*.064,mid+.033],[s*.126,mid+.036],[s*.197,mid+.034]],false,.003);
        }
        break;
      case 'ds-panels':
      case 'tapered':
        for(const s of [-1,1]) line(m.trim,[[s*.201,b-.031],[s*.167,mid+.11],[s*.201,chest],[s*.228,shoulder-.041]],true,.003);
        if(detail==='tapered') embroider(m.thread,'DS 19',.156,chest-.09,.007,outward);
        break;
      case 'four-pockets':
        for(const s of [-1,1]) {pocket(s*.133,chest-.016,.154,.116,true,.45);pocket(s*.135,mid-.012,.164,.118,true,.45);}
        break;
      case 'two-flaps':
        for(const s of [-1,1]) {
          pocket(s*.129,chest-.022,.157,.093,false,.36);
          line(m.trim,[[s*.052,chest+.035],[s*.13,chest+.066],[s*.203,chest+.052]],false,.007);
        }
        embroider(m.thread,'300 SL',.103,chest+.046,.007,outward);
        break;
      case 'archive':
        for(const s of [-1,1]) pocket(s*.137,mid,.163,.132);
        embroider(m.thread,'E-TYPE',-.027,shoulder-.069,.008,(x,y)=>back(x,y)-.006);
        break;
      case 'curved-opening':
        for(const s of [-1,1]) line(m.trim,[[s*.087,b-.025],[s*.132,mid-.013],[s*.183,mid+.034]],false,.005);
        embroider(m.thread,'DB5',.018,chest-.038,.007,outward);
        break;
      case 'wheel-arches':
        for(const s of [-1,1]) line(m.trim,[[s*.064,b-.033],[s*.108,mid+.032],[s*.154,mid+.046],[s*.206,mid+.006]],false,.005);
        embroider(m.thread,'356',.145,mid-.012,.008,outward);
        break;
      case 'fold-tab':
        for(const s of [-1,1]) pocket(s*.154,b,.092,.036,true);
        embroider(m.thread,'507',.135,b-.015,.007,(x,y)=>outward(x,y)+.009);
        break;
    }
  }

  function ballCap(id,m) {
    const five=id==='23';
    const cord=id==='24';
    const radius=cord?.102:.099;
    const crown=[[-.031,.091,.104],[-.026,.098,.109],[-.011,radius,.107],
      [.017,radius,.105],[.046,.094,.096],[.070,.083,.085],
      [.088,.066,.069],[.102,.046,.050],[.108,.021,.028],[.111,0,0]];
    loft(m.body,crown,{power:.93,drape:.0006});
    loft(m.inner,[[-.021,.089,.099],[-.031,.091,.104],[-.032,.098,.108],[-.025,.099,.107]],{power:.92});
    loft(m.trim,[[-.028,.098,.110],[-.022,.100,.108]],{power:.93});
    const billFront=five?.169:.178;
    const bill=[
      [0,0,.078],[.092,.0005,.083],[.091,.003,.111],[.085,.013,.137],
      [.073,.022,.155],[.053,.026,billFront],[.024,.028,billFront+.009],[0,.028,billFront+.012]
    ];
    m.body.rings(bill.map(([w,bend,z])=>ringPoints(32,a=>{
      const x=Math.cos(a)*w;
      return [x,-.021+Math.sin(a)*(.0029+Math.abs(x)*.006)-bend*(x/.092)**2,z];
    })),32);
    function billY(x,z,above){
      const next=bill.findIndex(row=>row[2]>=z);
      const upper=Math.max(1,next<0?bill.length-1:next);
      const before=bill[upper-1],after=bill[upper];
      const [w,bend]=mix(before,after,Math.max(0,Math.min(1,(z-before[2])/(after[2]-before[2]))));
      const edge=Math.sqrt(Math.max(0,1-(x/Math.max(.001,w))**2));
      return -.021-bend*(x/.092)**2+(above?1:-1)*(edge*(.0029+Math.abs(x)*.006)+.00035);
    }
    for (let offset=0;offset<3;offset++){
      const w=.084-offset*.005,z=billFront-offset*.0051;
      const trace=arc([[-w,.103],[-w*.86,.136],[-w*.52,z-.004],[0,z+.005],[w*.52,z-.004],[w*.86,.136],[w,.103]],8)
        .map(([x,z])=>[x,billY(x,z,true),z]);
      for(let i=0;i<trace.length-1;i+=2)pipe(m.thread,[trace[i],trace[i+1]],.00043,6);
    }
    oval(m.trim,0,.110,-.001,.013,.007,.014);
    for(let i=0;i<(five?5:6);i++){
      const a=i*TAU/(five?5:6)+.22;
      const trace=crown.slice(1,-1).map(([y,xr,zr])=>[
        Math.cos(a)*(xr+.0014),y,Math.sin(a)*(zr+.0014)
      ]);
      pipe(m.trim,trace,.00085,6);
    }
    solid(m.trim,0,-.028,-.104,.100,.015,.008,.25);
    pipe(m.hardware,[[-.017,-.022,-.111],[-.005,-.022,-.111],[-.005,-.035,-.111],[-.017,-.035,-.111],[-.017,-.022,-.111]],.00165,8);
    if(id==='22'){
      const ovalLine=ringPoints(60,a=>[.099,.016+.010*Math.sin(a),.016+.024*Math.cos(a)]);
      pipe(m.thread,[...ovalLine,ovalLine[0]],.00065,6);
    }
    if(five){
      embroider(m.thread,'356',.009,-.026,.007,()=>-.109);
      const windscreen=arc([[-.047,.116],[-.027,.135],[.002,.140],[.034,.132],[.050,.118]],8)
        .map(([x,z])=>[x,billY(x,z,false),z]);
      pipe(m.thread,windscreen,.00085,6);
    }
    if(cord)for(let i=-13;i<=13;i++){
      const a=i*.077;
      pipe(m.trim,crown.slice(1,-1).map(([y,xr,zr])=>[Math.sin(a)*(xr+.0006),y,Math.cos(a)*(zr+.0006)]),.00053,6);
    }
  }

  function knitCap(m) {
    const rows=[[-.090,.083,.096],[-.064,.092,.097],[-.032,.096,.097],[.028,.099,.096],
      [.081,.093,.093],[.113,.066,.066],[.125,.029,.029],[.128,0,0]];
    loft(m.body,rows,{segments:60,power:1,drape:.0006});
    loft(m.trim,[[-.091,.079,.091],[-.092,.097,.102],[-.086,.102,.104],[-.041,.103,.104],[-.037,.100,.103]],{segments:60});
    for(let i=0;i<58;i++){
      const a=i*TAU/58,y=i>13&&i<23 ? -.047-(1-Math.abs(i-18)/6)*.010 : -.040;
      pipe(m.thread,[[Math.cos(a)*.102,-.085,Math.sin(a)*.104],[Math.cos(a)*.104,y,Math.sin(a)*.106]],.00085,6);
    }
  }

  function tote(m) {
    loft(m.body,[[-.183,0,0],[-.183,.162,.048],[-.167,.176,.059],[-.082,.175,.063],
      [.007,.183,.062],[.124,.199,.055],[.171,.205,.051],[.183,.204,.047],
      [.18,.198,.041],[.138,.192,.036]],{segments:44,power:.31,drape:.0018});
    const at=(x)=>.068*(1-.12*Math.abs(x/.166)**4);
    patch(m.trim,0,-.006,.287,.140,(x)=>at(x),.47,.005);
    pipe(m.thread,arc([[-.14,.032,.069],[-.074,.038,.074],[.075,.038,.074],[.14,.032,.069]]),.0015,8);
    embroider(m.thread,'DB5',.092,-.039,.010,x=>at(x)+.006);
    for(const z of [-.054,.054]){
      pipe(m.body,arc([[-.116,.123,z],[-.124,.234,z],[-.099,.327,z],[-.042,.362,z],
        [.053,.362,z],[.108,.327,z],[.134,.232,z],[.124,.123,z]],5),.013,10,.44);
      for(const x of [-.120,.124]){
        solid(m.trim,x,.135,z,.034,.084,.009,.45);
        stitch(m.thread,[[x-.012,.104,z*1.12],[x-.012,.154,z*1.12],[x+.012,.154,z*1.12],[x+.012,.104,z*1.12]]);
      }
    }
  }

  function holdall(m) {
    loft(m.body,[[-.145,0,0],[-.145,.219,.100],[-.113,.258,.126],[-.061,.270,.134],
      [.042,.267,.128],[.107,.252,.103],[.133,.230,.079],[.137,0,0]],{power:.48,segments:52,drape:.0017});
    for(const z of [-.067,.067]){
      const s=Math.sign(z);
      solid(m.trim,0,.119,z,.438,.035,.098,.36);
      pipe(m.hardware,[[-.217,.136,z*.43],[.217,.136,z*.43]],.0019,6);
      pipe(m.trim,arc([[-.133,.079,s*.108],[-.128,.196,s*.096],[-.083,.254,s*.078],
        [.088,.254,s*.078],[.131,.184,s*.095],[.145,.077,s*.111]],6),.011,10,.71);
      for(const x of [-.136,.136])solid(m.trim,x,.027,s*.130,.034,.149,.008,.38);
    }
    solid(m.hardware,.188,.144,.006,.034,.007,.013,.55);
  }

  function keyring(m) {
    for(const x of [-.021,.021]){
      oval(m.body,x,-.011,0,.046,.060,.010);
      const seam=ringPoints(38,a=>[x+.019*Math.cos(a),-.011+.025*Math.sin(a),.0046]);
      stitch(m.thread,[...seam,seam[0]],.00045);
    }
    solid(m.trim,0,.025,0,.030,.044,.013,.47);
    const ring=ringPoints(60,a=>[.017*Math.cos(a),.060+.018*Math.sin(a),.001]);
    pipe(m.hardware,[...ring,ring[0]],.0024,10);
    embroider(m.thread,'507',-.012,-.017,.009,()=>.0052);
  }

  function pouch(m) {
    solid(m.body,0,-.003,0,.253,.174,.046,.31);
    patch(m.trim,0,.027,.248,.102,(x,y)=>.025+.002*Math.cos(x*18)+.001*Math.sin(y*14),.48,.006);
    stitch(m.thread,[[-.120,.040,.029],[-.074,-.006,.031],[.052,-.011,.032],[.122,.018,.031]]);
    embroider(m.thread,'P1800',.052,-.003,.007,()=>.032);
    solid(m.hardware,0,-.012,.032,.014,.014,.003,.9);
    for(let i=0;i<3;i++) solid(m.inner,0,.069+i*.003,-.014+i*.009,.229,.014,.003,.3);
  }

  function organizer(m) {
    loft(m.body,[[-.058,0,0],[-.058,.162,.028],[-.049,.169,.049],[-.020,.169,.059],
      [.030,.166,.056],[.061,.164,.041],[.063,0,0]],{power:.52});
    for(const x of [-.091,.091]){
      const belt=ringPoints(42,a=>[x,-.001+.063*Math.cos(a),.064*Math.sin(a)]);
      for (const dx of [-.010,0,.010]) pipe(m.trim,[...belt,belt[0]].map(([xx,y,z])=>[xx+dx,y,z]),.0058,8);
      solid(m.hardware,x,.019,.063,.035,.028,.008,.28);
      solid(m.trim,x,.019,.068,.022,.018,.004,.22);
    }
    for(let i=0;i<3;i++){
      const r=.026+i*.008;
      const seam=ringPoints(32,a=>[.167,-.002+r*Math.cos(a),r*Math.sin(a)]);
      pipe(m.thread,[...seam,seam[0]],.0007,6);
    }
  }

  function licenseFrame(m) {
    const trace=[[-.212,-.065,.001],[-.226,-.064,.001],[-.232,-.047,.001],[-.232,.049,.001],
      [-.222,.064,.001],[-.206,.067,.001],[.208,.067,.001],[.225,.064,.001],
      [.232,.05,.001],[.232,-.048,.001],[.222,-.063,.001],[.205,-.065,.001],[-.212,-.065,.001]];
    pipe(m.hardware,trace,.0072,10,1.27);
    solid(m.hardware,0,-.061,.002,.447,.014,.008,.26);
    for(const side of [-1,1]) solid(m.trim,side*.115,-.060,.008,.195,.0028,.0022,.27);
    embroider(m.thread,'E-TYPE',.172,-.063,.005,()=>.0085);
  }

  function jacquard(m) {
    solid(m.body,0,-.037,0,.379,.069,.252,.27);
    solid(m.trim,-.005,-.001,.003,.379,.019,.249,.27);
    const bounds=[[-.175,-.103],[.17,-.103],[.17,.107],[-.175,.107],[-.175,-.103]];
    pipe(m.thread,bounds.map(([x,z])=>[x,.009,z]),.00165,6);
    for(const [x,z,w,d] of [[-.117,-.034,.065,.114],[-.041,-.012,.066,.143],[.042,.009,.075,.144],[.127,.032,.059,.153]]){
      solid(m.pattern,x,.009,z,w,.0027,d,.25);
      for(let i=-3;i<=3;i++) pipe(m.thread,[[x+i*w/9,.010,z-d*.44],[x+i*w/9,.010,z+d*.44]],.00045,6);
    }
    for(let i=0;i<20;i++){
      const x=-.161+i*.017;
      pipe(m.thread,[[x,-.012,.117],[x,-.017,.128],[x+.001,-.022,.138]],.00112,6);
    }
  }

  function slippers(m) {
    for(const x of [-.081,.081]){
      loft(m.trim,[[-.029,0,0,x],[-.029,.059,.130,x],[-.024,.064,.139,x],[-.014,.066,.142,x],
        [-.008,.062,.138,x],[-.006,0,0,x]],{power:.68});
      solid(m.inner,x,-.006,-.003,.119,.014,.254,.68);
      loft(m.body,[[.001,.063,.063,x,.068],[.012,.062,.068,x,.072],[.035,.059,.067,x,.071],
        [.053,.050,.061,x,.067],[.063,.035,.039,x,.059],[.069,0,0,x,.051]],{power:.72,segments:36,drape:.0013});
      pipe(m.thread,arc([[x-.054,.024,.046],[x-.028,.051,.019],[x+.006,.057,.003],[x+.034,.045,.014],[x+.054,.024,.044]],8),.00115,6);
    }
  }

  function tray(m) {
    solid(m.body,0,-.014,0,.211,.009,.160,.28);
    loft(m.body,[[-.015,.105,.080],[-.005,.114,.088],[.016,.133,.099],[.023,.137,.100],
      [.025,.132,.096],[.017,.126,.090],[.003,.109,.083],[-.008,.100,.073]],{power:.24,segments:64});
    for(const x of [-.115,.115])for(const z of [-.079,.079]) oval(m.hardware,x,.020,z,.013,.006,.013);
    for(const s of [-1,1]) pipe(m.thread,arc([[s*.053,-.009,-.038],[s*.040,-.009,-.008],[s*.048,-.009,.020],[s*.062,-.009,.024]]),.001,6);
  }

  function incense(m) {
    solid(m.body,0,-.021,0,.289,.041,.078,.27);
    loft(m.trim,[[.001,0,0],[.001,.140,.037],[.006,.143,.039],[.017,.140,.036],[.019,0,0]],{power:.30});
    for(const side of [-1,1]) for(let i=0;i<5;i++){
      const x=side*.064+(i-2)*.0105;
      pipe(m.inner,[[x,.019,-.018],[x,.020, .018]],.0022,8,.43);
    }
    embroider(m.thread,'507',.109,-.013,.006,()=>.039);
  }

  const accessories={
    '22':ballCap,'23':ballCap,'24':ballCap,'25':(_,m)=>knitCap(m),
    '26':(_,m)=>tote(m),'27':(_,m)=>holdall(m),'28':(_,m)=>keyring(m),
    '29':(_,m)=>pouch(m),'30':(_,m)=>organizer(m),'31':(_,m)=>licenseFrame(m),
    '32':(_,m)=>jacquard(m),'33':(_,m)=>slippers(m),'34':(_,m)=>tray(m),'35':(_,m)=>incense(m)
  };

  const cotton=[.91,1], twill=[.85,2], knit=[.96,3], leather=[.67,4];
  const textileById={
    '06':knit,'08':knit,'09':knit,'10':knit,'11':knit,'12':knit,'13':knit,'14':knit,
    '15':twill,'16':twill,'17':[.69,1],'18':twill,'19':twill,'20':[.94,5],'21':twill,
    '22':twill,'23':twill,'24':[.94,5],'25':knit,'26':twill,'27':twill,'28':leather,'29':twill,
    '30':twill,'31':[.45,0],'32':knit,'33':[.93,4],'34':leather,'35':[.84,0]
  };
  const nearBlack=[.075,.062,.051], cream=[.80,.74,.62];

  function bounds(surfaces) {
    const minimum=[Infinity,Infinity,Infinity],maximum=[-Infinity,-Infinity,-Infinity];
    for (const s of surfaces) for(let i=0;i<s.positions.length;i++){
      const axis=i%3,n=s.positions[i];
      minimum[axis]=Math.min(n,minimum[axis]); maximum[axis]=Math.max(n,maximum[axis]);
    }
    return {minimum,maximum,center:mix(minimum,maximum,.5),radius:Math.hypot(...minus(maximum,minimum))*.5};
  }

  function recolor(style,product,colorIndex) {
    const color=product.colors[colorIndex];
    if(!color || !/^#[\da-f]{6}$/i.test(color.hex)) throw Error('Unknown color');
    const base=rgba(color.hex);
    const model={...style,surfaces:style.surfaces.map(s=>{
      const color = s.material==='Base'?base :
        s.material==='Acabado'?mix(base,nearBlack,.17):
        s.material==='Interior'?mix(base,nearBlack,.50):
        s.material==='Pespunte'?mix(base,cream,.22):
        s.material==='Motivo'?mix(base,rgba('#233044'),.65):
        product.id==='31'?mix(base,[.57,.58,.56],.24):
        ['24','27','28','30','34'].includes(product.id)?[.51,.43,.30]:mix(base,nearBlack,.72);
      return {...s,color};
    })};
    return model;
  }

  const cache = new Map();
  function create(product,colorIndex=0) {
    if (!garmentSpecs[product.id] && !accessories[product.id]) throw Error('Unknown 3D product');
    if (!cache.has(product.id)){
      const [rough,fabric]=textileById[product.id]||cotton;
      const m={
        body:new Surface('Base',[],rough,fabric), trim:new Surface('Acabado',[],rough,fabric),
        inner:new Surface('Interior',[],.96,fabric), thread:new Surface('Pespunte',[],.94,fabric),
        hardware:new Surface('Herrajes',[],.44,0,['24','27','28','30','31','34'].includes(product.id)?.56:.12),
        pattern:new Surface('Motivo',[],rough,fabric)
      };
      if (garmentSpecs[product.id]) garment(product.id,m);
      else accessories[product.id](product.id,m);
      const surfaces=Object.values(m).filter(s=>s.indices.length).map(s=>({...s.finish(),material:s.name}));
      if(cache.size>=5) cache.delete(cache.keys().next().value);
      cache.set(product.id,{surfaces,...bounds(surfaces)});
    }
    return recolor(cache.get(product.id),product,colorIndex);
  }

  function glb(model,label) {
    const encoder=new TextEncoder();
    const chunks=[];
    let size=0;
    const g={asset:{version:'2.0',generator:'Valtorino',extras:{representation:'conceptual'}},scene:0,scenes:[{nodes:[0]}],
      nodes:[{name:label,mesh:0,translation:[0,-model.minimum[1],0]}],
      meshes:[{name:label,primitives:[]}],buffers:[],bufferViews:[],accessors:[],materials:[]};
    function accessor(array,count,type,componentType,target,range) {
      const data=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
      const view=g.bufferViews.length;
      g.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.byteLength,target});
      const buffer=new Uint8Array(Math.ceil(data.byteLength/4)*4);buffer.set(data);
      chunks.push(buffer);size+=buffer.length;
      const id=g.accessors.length;
      g.accessors.push({bufferView:view,componentType,count,type,...range});
      return id;
    }
    for (const surface of model.surfaces){
      const {minimum,maximum}=bounds([surface]);
      const position=accessor(surface.positions,surface.positions.length/3,'VEC3',5126,34962,{min:minimum,max:maximum});
      const normal=accessor(surface.normals,surface.normals.length/3,'VEC3',5126,34962);
      const indices=accessor(surface.indices,surface.indices.length,'SCALAR',surface.indices instanceof Uint32Array?5125:5123,34963);
      const material=g.materials.length;
      g.materials.push({name:surface.name,doubleSided:true,pbrMetallicRoughness:{
        baseColorFactor:[...surface.color.map(linear),1],roughnessFactor:surface.roughness,metallicFactor:surface.metallic}});
      g.meshes[0].primitives.push({attributes:{POSITION:position,NORMAL:normal},indices,material});
    }
    g.buffers.push({byteLength:size});
    const json=encoder.encode(JSON.stringify(g)), jsonLength=Math.ceil(json.length/4)*4;
    const total=12+8+jsonLength+8+size;
    const out=new Uint8Array(total), data=new DataView(out.buffer);
    data.setUint32(0,0x46546c67,true);data.setUint32(4,2,true);data.setUint32(8,total,true);
    data.setUint32(12,jsonLength,true);data.setUint32(16,0x4e4f534a,true);
    out.fill(32,20,20+jsonLength);out.set(json,20);
    let offset=20+jsonLength;
    data.setUint32(offset,size,true);data.setUint32(offset+4,0x004e4942,true);offset+=8;
    for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.length;}
    return out;
  }

  const api={create,glb};
  if(typeof module==='object' && module.exports) module.exports=api;
  else window.valtorinoModels=api;
})();
